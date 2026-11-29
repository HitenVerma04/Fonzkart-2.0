package in.fonzkart.backend.wallet;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.fonzkart.backend.shared.time.JsDates;
import in.fonzkart.backend.shared.web.ActionException;
import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.util.HexFormat;
import java.util.LinkedHashMap;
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
 * nothing the second time, and a delivery that fails half-way is rolled back and applied when Razorpay retries.
 * <pre>
 *   payment.captured, order.paid   credit the top-up's wallet (once per payment, whichever comes first)
 *   payment.failed                 mark the top-up failed
 *   payout.*                       move the customer payout on (processed → paid, failed / reversed → failed)
 * </pre>
 */
@Service
public class RazorpayWebhookService {

    private static final Logger LOG = LoggerFactory.getLogger(RazorpayWebhookService.class);

    private final WalletProperties props;
    private final ObjectMapper mapper;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final WalletTopUpService topUps;
    private final CustomerPayoutService payouts;

    public RazorpayWebhookService(WalletProperties props, ObjectMapper mapper, JdbcTemplate jdbc, TransactionTemplate tx,
                                  WalletTopUpService topUps, CustomerPayoutService payouts) {
        this.props = props;
        this.mapper = mapper;
        this.jdbc = jdbc;
        this.tx = tx;
        this.topUps = topUps;
        this.payouts = payouts;
    }

    public Map<String, Object> handle(byte[] rawBody, String signature, String eventIdHeader) {
        String[] secrets = Stream.of(props.webhookSecret(), props.payoutWebhookSecret())
                .filter(s -> !s.isEmpty()).distinct().toArray(String[]::new);
        if (secrets.length == 0) {
            throw new ActionException(HttpStatus.SERVICE_UNAVAILABLE, "Razorpay webhooks are not set up");
        }
        boolean valid = false;
        for (String secret : secrets) {
            valid |= RazorpaySignatures.webhookValid(secret, rawBody, signature);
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
        String event = body.path("event").asText("");
        String eventId = eventIdHeader != null && !eventIdHeader.isBlank() ? eventIdHeader.trim() : "sha256:" + sha256(rawBody);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("ok", true);
        Boolean fresh = tx.execute(s -> {
            int inserted = jdbc.update("INSERT INTO \"RazorpayEvent\" (\"eventId\", event, \"receivedAt\") VALUES (?, ?, ?) "
                    + "ON CONFLICT (\"eventId\") DO NOTHING", eventId, event, Timestamp.valueOf(JsDates.nowUtc()));
            if (inserted == 0) {
                return false;
            }
            apply(event, body.path("payload"));
            return true;
        });
        if (!Boolean.TRUE.equals(fresh)) {
            result.put("duplicate", true);
        }
        return result;
    }

    private void apply(String event, JsonNode payload) {
        JsonNode payment = payload.path("payment").path("entity");
        switch (event) {
            case "payment.captured", "order.paid" -> {
                String status = CustomerPayoutService.text(payment.get("status"));
                if (status == null || "captured".equals(status)) {
                    topUps.applyCaptured(CustomerPayoutService.text(payment.get("order_id")),
                            CustomerPayoutService.text(payment.get("id")), payment.path("amount").asLong(),
                            CustomerPayoutService.text(payment.get("method")));
                }
            }
            case "payment.failed" -> topUps.markFailed(CustomerPayoutService.text(payment.get("order_id")),
                    CustomerPayoutService.text(payment.get("error_description")));
            default -> {
                if (event.startsWith("payout.")) {
                    payouts.applyRazorpayPayout(payload.path("payout").path("entity"));
                } else {
                    LOG.debug("[wallet] webhook {} ignored", event);
                }
            }
        }
    }

    private static String sha256(byte[] body) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(body));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
