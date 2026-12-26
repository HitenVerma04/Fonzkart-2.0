package in.fonzkart.backend.wallet;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.fonzkart.backend.order.service.OrderNotifications;
import in.fonzkart.backend.shared.time.JsDates;
import in.fonzkart.backend.shared.web.ActionException;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Razorpay and RazorpayX webhooks (one URL for both). The signature is checked over the raw body; each event id
 * (X-Razorpay-Event-Id) is recorded in the same transaction as its effect, so a delivery that comes twice changes
 * nothing the second time (also when both arrive at the same moment: the second waits on the first's row).
 * <pre>
 *   payment.captured, order.paid          credit the top-up's wallet (once per payment, whichever comes first)
 *   payment.failed                        mark the top-up failed
 *   refund.created / processed,
 *   payment.refunded                      take a refunded top-up back out of the wallet (once per refund)
 *   refund.failed                         give it back
 *   payout.*                              move the customer payout on (processed → paid, failed / reversed → failed)
 * </pre>
 * Handling that fails is rolled back as a whole and the delivery is kept in the retry queue (RazorpayEvent status
 * retry, with its body), and Razorpay gets 200 at once: Razorpay disables a webhook that keeps failing, and every
 * other event would then be lost. {@link #retryDue} applies queued events again with exponential backoff; after
 * {@link #MAX_ATTEMPTS} an event is dead and shown to the admins, who retry or dismiss it.
 * <p>
 * Answers never carry internals: 400 for a bad signature or body, 503 when the secrets are missing or the event could
 * not even be recorded (Razorpay then sends it again), otherwise 200.
 */
@Service
public class RazorpayWebhookService {

    /** Handling cannot finish yet (what it needs is not there yet): queued and tried again later. */
    public static class RetryLater extends RuntimeException {
        public RetryLater(String message) {
            super(message);
        }
    }

    public static final String DONE = "done";
    public static final String RETRY = "retry";
    public static final String DEAD = "dead";
    public static final String DISMISSED = "dismissed";
    public static final int MAX_ATTEMPTS = 10;
    /** Razorpay's events are a few KB; anything far larger is not one of them. */
    static final int MAX_BODY_BYTES = 1_000_000;
    static final Duration RETRY_BACKOFF = Duration.ofMinutes(1);
    static final Duration RETRY_BACKOFF_CAP = Duration.ofHours(6);

    public record QueuedEvent(String eventId, String event, String status, int attempts, String lastError,
                              LocalDateTime receivedAt, LocalDateTime nextAttemptAt, LocalDateTime updatedAt) {
    }

    private static final Logger LOG = LoggerFactory.getLogger(RazorpayWebhookService.class);

    private final WalletProperties props;
    private final ObjectMapper mapper;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final WalletTopUpService topUps;
    private final CustomerPayoutService payouts;
    private final OrderNotifications notify;

    public RazorpayWebhookService(WalletProperties props, ObjectMapper mapper, JdbcTemplate jdbc, TransactionTemplate tx,
                                  WalletTopUpService topUps, CustomerPayoutService payouts, OrderNotifications notify) {
        this.props = props;
        this.mapper = mapper;
        this.jdbc = jdbc;
        this.tx = tx;
        this.topUps = topUps;
        this.payouts = payouts;
        this.notify = notify;
    }

    public Map<String, Object> handle(byte[] rawBody, String signature, String eventIdHeader) {
        String[] secrets = Stream.of(props.webhookSecret(), props.payoutWebhookSecret())
                .filter(s -> !s.isEmpty()).distinct().toArray(String[]::new);
        if (secrets.length == 0) {
            throw new ActionException(HttpStatus.SERVICE_UNAVAILABLE, "Razorpay webhooks are not set up");
        }
        if (rawBody.length > MAX_BODY_BYTES) {
            throw new ActionException(HttpStatus.BAD_REQUEST, "Invalid body");
        }
        boolean valid = false;
        for (String secret : secrets) {
            valid |= RazorpaySignatures.webhookValid(secret, rawBody, signature); // every secret is checked: same time
        }
        if (!valid) {
            throw new ActionException(HttpStatus.BAD_REQUEST, "Invalid signature");
        }
        JsonNode body;
        try {
            body = mapper.readTree(rawBody);
        } catch (IOException e) {
            throw new ActionException(HttpStatus.BAD_REQUEST, "Invalid body");
        }
        if (body == null || !body.isObject()) {
            throw new ActionException(HttpStatus.BAD_REQUEST, "Invalid body");
        }
        String event = body.path("event").asText("");
        String eventId = eventId(eventIdHeader, rawBody);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("ok", true);
        Boolean fresh;
        try {
            fresh = tx.execute(s -> {
                int inserted = jdbc.update("INSERT INTO \"RazorpayEvent\" (\"eventId\", event, \"receivedAt\", status, attempts, "
                        + "\"updatedAt\") VALUES (?, ?, ?, ?, 1, ?) ON CONFLICT (\"eventId\") DO NOTHING",
                        eventId, cut(event, 100), now(), DONE, now());
                if (inserted == 0) {
                    return false;
                }
                apply(event, body.path("payload"));
                return true;
            });
        } catch (RuntimeException e) {
            // Everything it did was rolled back; keep it for the retry queue and answer 200.
            queue(eventId, event, rawBody, e);
            result.put("queued", true);
            return result;
        }
        if (!Boolean.TRUE.equals(fresh)) {
            result.put("duplicate", true);
        }
        return result;
    }

    /** WalletJobs: applies queued events whose time has come. @return how many were applied */
    public int retryDue() {
        List<String> due = jdbc.queryForList("SELECT \"eventId\" FROM \"RazorpayEvent\" WHERE status = ? AND \"nextAttemptAt\" <= ? "
                + "ORDER BY \"nextAttemptAt\" LIMIT 50", String.class, RETRY, now());
        int applied = 0;
        for (String eventId : due) {
            if (processQueued(eventId)) {
                applied++;
            }
        }
        return applied;
    }

    /** An admin sends a dead (or waiting) event through again now. @return true when it was applied */
    public boolean retryNow(String eventId) {
        int updated = jdbc.update("UPDATE \"RazorpayEvent\" SET status = ?, \"nextAttemptAt\" = ?, \"updatedAt\" = ? "
                + "WHERE \"eventId\" = ? AND status IN (?, ?) AND payload IS NOT NULL", RETRY, now(), now(), eventId, DEAD, RETRY);
        if (updated == 0) {
            throw new ActionException(HttpStatus.NOT_FOUND, "Event not found in the retry queue");
        }
        return processQueued(eventId);
    }

    /** An admin decides a dead or waiting event needs nothing more (its body is dropped). */
    public void dismiss(String eventId) {
        int updated = jdbc.update("UPDATE \"RazorpayEvent\" SET status = ?, payload = NULL, \"nextAttemptAt\" = NULL, "
                + "\"updatedAt\" = ? WHERE \"eventId\" = ? AND status IN (?, ?)", DISMISSED, now(), eventId, DEAD, RETRY);
        if (updated == 0) {
            throw new ActionException(HttpStatus.NOT_FOUND, "Event not found in the retry queue");
        }
    }

    /** The queue for the admins (no bodies: they can hold customer details). Empty statuses: retry and dead. */
    public List<QueuedEvent> queued(List<String> statuses, int limit) {
        List<String> wanted = statuses == null || statuses.isEmpty() ? List.of(RETRY, DEAD) : statuses;
        List<Object> args = new java.util.ArrayList<>(wanted);
        args.add(limit);
        return jdbc.query("SELECT * FROM \"RazorpayEvent\" WHERE status IN (" + String.join(",", wanted.stream().map(s -> "?").toList())
                + ") ORDER BY \"receivedAt\" DESC LIMIT ?", (rs, i) -> new QueuedEvent(rs.getString("eventId"),
                rs.getString("event"), rs.getString("status"), rs.getInt("attempts"), rs.getString("lastError"),
                WalletLedger.time(rs, "receivedAt"), WalletLedger.time(rs, "nextAttemptAt"), WalletLedger.time(rs, "updatedAt")),
                args.toArray());
    }

    public int count(String status) {
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM \"RazorpayEvent\" WHERE status = ?", Integer.class, status);
        return n == null ? 0 : n;
    }

    // ------------------------------------------------------------------------------------------------ helpers

    /**
     * One queued event, under a row lock (SKIP LOCKED: two job runs never take the same one). Applied and marked done
     * in one transaction; when it fails again its attempt is counted in a second one.
     */
    private boolean processQueued(String eventId) {
        try {
            Boolean applied = tx.execute(s -> {
                List<Map<String, Object>> rows = jdbc.queryForList("SELECT event, payload FROM \"RazorpayEvent\" "
                        + "WHERE \"eventId\" = ? AND status = ? FOR UPDATE SKIP LOCKED", eventId, RETRY);
                if (rows.isEmpty() || rows.get(0).get("payload") == null) {
                    return false;
                }
                JsonNode body;
                try {
                    body = mapper.readTree((String) rows.get(0).get("payload"));
                } catch (IOException e) {
                    throw new IllegalStateException("The stored body is not JSON");
                }
                apply((String) rows.get(0).get("event"), body.path("payload"));
                jdbc.update("UPDATE \"RazorpayEvent\" SET status = ?, payload = NULL, \"lastError\" = NULL, "
                        + "\"nextAttemptAt\" = NULL, attempts = attempts + 1, \"updatedAt\" = ? WHERE \"eventId\" = ?",
                        DONE, now(), eventId);
                return true;
            });
            return Boolean.TRUE.equals(applied);
        } catch (Exception e) {
            failedAgain(eventId, e);
            return false;
        }
    }

    private void failedAgain(String eventId, Exception e) {
        Map<String, Object> row = tx.execute(s -> {
            List<Map<String, Object>> rows = jdbc.queryForList("SELECT event, attempts FROM \"RazorpayEvent\" "
                    + "WHERE \"eventId\" = ? AND status = ? FOR UPDATE", eventId, RETRY);
            if (rows.isEmpty()) {
                return null;
            }
            int attempts = ((Number) rows.get(0).get("attempts")).intValue() + 1;
            boolean dead = attempts >= MAX_ATTEMPTS;
            jdbc.update("UPDATE \"RazorpayEvent\" SET status = ?, attempts = ?, \"lastError\" = ?, \"nextAttemptAt\" = ?, "
                            + "\"updatedAt\" = ? WHERE \"eventId\" = ?", dead ? DEAD : RETRY, attempts, reason(e),
                    dead ? null : Timestamp.valueOf(JsDates.nowUtc().plus(PayoutTransitions.backoff(attempts, RETRY_BACKOFF,
                            RETRY_BACKOFF_CAP))), now(), eventId);
            return dead ? rows.get(0) : null;
        });
        if (e instanceof RetryLater) {
            LOG.warn("[wallet] webhook {} still waiting: {}", eventId, e.getMessage());
        } else {
            LOG.error("[wallet] webhook {} failed again", eventId, e);
        }
        if (row != null) {
            notify.notifyUsers(notify.adminIds(), "Razorpay event not applied",
                    "Razorpay event " + row.get("event") + " (" + eventId + ") could not be applied after " + MAX_ATTEMPTS
                            + " tries: " + reason(e) + ". Retry or dismiss it in Wallets → Webhook events.",
                    "wallet_webhook", null);
        }
    }

    /** The first failure of a fresh delivery: kept with its body for the retry queue. */
    private void queue(String eventId, String event, byte[] rawBody, RuntimeException e) {
        if (e instanceof RetryLater) {
            LOG.warn("[wallet] webhook {} {} queued: {}", event, eventId, e.getMessage());
        } else {
            LOG.error("[wallet] webhook {} {} failed; queued for a retry", event, eventId, e);
        }
        try {
            jdbc.update("INSERT INTO \"RazorpayEvent\" (\"eventId\", event, \"receivedAt\", status, attempts, \"nextAttemptAt\", "
                            + "\"lastError\", payload, \"updatedAt\") VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?) "
                            + "ON CONFLICT (\"eventId\") DO NOTHING", eventId, cut(event, 100), now(), RETRY,
                    Timestamp.valueOf(JsDates.nowUtc().plus(PayoutTransitions.backoff(1, RETRY_BACKOFF, RETRY_BACKOFF_CAP))),
                    reason(e), new String(rawBody, StandardCharsets.UTF_8), now());
        } catch (RuntimeException queueFailed) {
            // Not even recorded (the database is down): let Razorpay send it again.
            LOG.error("[wallet] webhook {} could not be queued", eventId, queueFailed);
            throw new ActionException(HttpStatus.SERVICE_UNAVAILABLE, "Try again later");
        }
    }

    private void apply(String event, JsonNode payload) {
        JsonNode payment = payload.path("payment").path("entity");
        JsonNode order = payload.path("order").path("entity");
        switch (event) {
            case "payment.captured", "order.paid" -> {
                String status = CustomerPayoutService.text(payment.get("status"));
                // A late delivery can show a payment already refunded: it was still captured (refunds are separate events).
                boolean captured = status == null || "captured".equals(status)
                        || ("refunded".equals(status) && payment.path("captured").asBoolean(false));
                if (!captured) {
                    return;
                }
                String orderId = CustomerPayoutService.text(payment.get("order_id"));
                if (orderId == null) {
                    orderId = CustomerPayoutService.text(order.get("id"));
                }
                String hint = firstText(order.get("receipt"), order.path("notes").get("topUpId"),
                        payment.path("notes").get("topUpId"));
                WalletTopUpService.Capture done = topUps.capture(orderId, CustomerPayoutService.text(payment.get("id")),
                        payment.path("amount").asLong(), CustomerPayoutService.text(payment.get("currency")),
                        CustomerPayoutService.text(payment.get("method")), hint);
                boolean topUp = "wallet_topup".equals(CustomerPayoutService.text(order.path("notes").get("purpose")))
                        || "wallet_topup".equals(CustomerPayoutService.text(payment.path("notes").get("purpose")));
                if (done == WalletTopUpService.Capture.NOT_FOUND && topUp) {
                    throw new RetryLater("The top-up of Razorpay order " + orderId + " is not recorded yet");
                }
            }
            case "payment.failed" -> topUps.markFailed(CustomerPayoutService.text(payment.get("order_id")),
                    CustomerPayoutService.text(payment.get("error_description")));
            case "refund.created", "refund.processed", "payment.refunded" ->
                    topUps.applyRefund(payload.path("refund").path("entity"), payment);
            case "refund.failed" -> topUps.applyRefundFailed(payload.path("refund").path("entity"));
            default -> {
                if (event.startsWith("payout.")) {
                    payouts.applyRazorpayPayout(payload.path("payout").path("entity"));
                } else {
                    LOG.debug("[wallet] webhook {} ignored", event);
                }
            }
        }
    }

    /** X-Razorpay-Event-Id, or (without one, or an absurd one) a hash of the body: the same delivery, the same id. */
    static String eventId(String header, byte[] rawBody) {
        String h = header == null ? "" : header.trim();
        if (!h.isEmpty() && h.length() <= 100) {
            return h;
        }
        return "sha256:" + sha256(rawBody);
    }

    private static String firstText(JsonNode... values) {
        for (JsonNode v : values) {
            String t = CustomerPayoutService.text(v);
            if (t != null && !t.isEmpty()) {
                return t;
            }
        }
        return null;
    }

    /** For the admins and the log: the exception's own message, never a stack trace. */
    private static String reason(Exception e) {
        String m = e.getMessage();
        String text = e.getClass().getSimpleName() + (m == null ? "" : ": " + m);
        return cut(text, 500);
    }

    private static String cut(String s, int max) {
        return s == null ? null : s.length() > max ? s.substring(0, max) : s;
    }

    private static Timestamp now() {
        return Timestamp.valueOf(JsDates.nowUtc());
    }

    private static String sha256(byte[] body) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(body));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
