package in.fonzkart.backend.wallet;

import in.fonzkart.backend.order.rules.OrderRefs;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;
import in.fonzkart.backend.order.entity.CustomerOrder;
import in.fonzkart.backend.order.repository.CustomerOrderRepository;
import in.fonzkart.backend.order.rules.OrderJson;
import in.fonzkart.backend.order.service.OrderNotifications;
import in.fonzkart.backend.shared.time.JsDates;
import in.fonzkart.backend.shared.web.ActionException;
import in.fonzkart.backend.user.entity.User;
import in.fonzkart.backend.user.repository.UserRepository;
import in.fonzkart.backend.wallet.PayoutTransitions.Reference;
import in.fonzkart.backend.wallet.RazorpayClient.RazorpayException;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Paying a customer from the partner's wallet ("CustomerPayout", one per order). Created in the pickup's transaction,
 * right after the wallet is charged. Then:
 * <pre>
 *   RazorpayX set up (RAZORPAYX_ACCOUNT_NUMBER):  sending ──(payout.processed)──> paid
 *                                                    └──(failed / reversed / refused)──> failed ──(admin retries)──> sending
 *   otherwise:                                    due ──(an admin transfers by hand and enters the UTR)──> paid
 * </pre>
 * A failed payout keeps the wallet debit: the partner bought the device and Fonzkart still owes the customer, so an
 * admin retries it or transfers by hand. The order's {@code answers.payout} follows the payout (status paid once the
 * money arrived, with the UTR as reference), so every order screen shows it without knowing about wallets.
 * <p>
 * Never paying twice:
 * <ul>
 *   <li>Every attempt has one idempotency key (X-Payout-Idempotency = payout id + attempt) and one reference_id, so a
 *       call repeated after a timeout returns the payout RazorpayX already made.</li>
 *   <li>A call whose outcome is unknown (timeout, 5xx) is not failed: it is looked up by reference_id and only then
 *       sent again, with exponential backoff; after {@link #MAX_SEND_TRIES} it stops and asks an admin
 *       ({@code reviewReason}) instead of guessing.</li>
 *   <li>RazorpayX statuses (create answer, fetch, webhooks in any order) are applied under a row lock and only along
 *       {@link PayoutTransitions}; events of an earlier attempt, or with another amount or currency, change nothing.</li>
 * </ul>
 */
@Service
public class CustomerPayoutService {

    public static final String SENDING = "sending";
    public static final String DUE = "due";
    public static final String PAID = "paid";
    public static final String FAILED = "failed";
    public static final String MODE_RAZORPAYX = "razorpayx";
    public static final String MODE_MANUAL = "manual";
    /** Shown as "paid by" on orders the wallet paid through RazorpayX. */
    public static final String PAID_BY_WALLET = "Fonzkart (partner wallet)";

    /** Create calls with an unknown outcome before an admin is asked to check. */
    public static final int MAX_SEND_TRIES = 8;
    static final Duration SEND_BACKOFF = Duration.ofMinutes(2);
    static final Duration SEND_BACKOFF_CAP = Duration.ofHours(2);
    /** How long one send holds its claim on a payout (no second send of the same payout meanwhile). */
    static final Duration CLAIM = Duration.ofMinutes(2);
    /** A payout RazorpayX keeps queued or pending this long is shown to an admin (often a low RazorpayX balance). */
    static final Duration STUCK_AFTER = Duration.ofHours(24);

    private static final Logger LOG = LoggerFactory.getLogger(CustomerPayoutService.class);
    private static final JsonNodeFactory F = JsonNodeFactory.instance;

    public record Payout(String id, String orderId, String partnerId, String customerId, long amountPaise, String method,
                         String destination, String mode, String status, int attempts, String razorpayPayoutId,
                         String utr, String failureReason, String paidBy, LocalDateTime createdAt,
                         LocalDateTime updatedAt, LocalDateTime paidAt, Integer orderNumber, String device,
                         String orderRef, String razorpayStatus, int sendTries, LocalDateTime nextTryAt,
                         LocalDateTime lastCheckedAt, String reviewReason) {
    }

    /** Where the money goes, read from the order (what the customer gave at booking). */
    public record Destination(String method, String upiId, String bankAccount, String ifsc, String accountName) {
        public boolean complete() {
            return "upi".equals(method) ? notBlank(upiId) : notBlank(bankAccount) && notBlank(ifsc);
        }

        /** Masked, for lists and the partner: "UPI ra***@okhdfcbank", "A/c ••••6789 · HDFC0001234". */
        public String masked() {
            if ("upi".equals(method)) {
                if (!notBlank(upiId)) {
                    return "UPI (no UPI ID given)";
                }
                int at = upiId.indexOf('@');
                String name = at < 0 ? upiId : upiId.substring(0, at);
                String handle = at < 0 ? "" : upiId.substring(at);
                return "UPI " + (name.length() <= 2 ? name : name.substring(0, 2)) + "***" + handle;
            }
            String account = bankAccount == null ? "" : bankAccount.replaceAll("\\s", "");
            String last = account.length() <= 4 ? account : account.substring(account.length() - 4);
            return "A/c ••••" + last + (notBlank(ifsc) ? " · " + ifsc : "");
        }
    }

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final RazorpayClient razorpay;
    private final WalletProperties props;
    private final CustomerOrderRepository orders;
    private final UserRepository users;
    private final OrderJson json;
    private final OrderNotifications notify;
    private final AfterCommit afterCommit;

    public CustomerPayoutService(JdbcTemplate jdbc, TransactionTemplate tx, RazorpayClient razorpay,
                                 WalletProperties props, CustomerOrderRepository orders, UserRepository users,
                                 OrderJson json, OrderNotifications notify, AfterCommit afterCommit) {
        this.jdbc = jdbc;
        this.tx = tx;
        this.razorpay = razorpay;
        this.props = props;
        this.orders = orders;
        this.users = users;
        this.json = json;
        this.notify = notify;
        this.afterCommit = afterCommit;
    }

    // ------------------------------------------------------------------------------------------------ reading

    public Optional<Payout> byId(String id) {
        return one("p.id = ?", id);
    }

    public Optional<Payout> byOrder(String orderId) {
        return one("p.\"orderId\" = ?", orderId);
    }

    /** Payouts of one partner (or all when null) in these statuses (all when empty), newest first. */
    public List<Payout> list(String partnerId, Collection<String> statuses, int limit) {
        List<Object> args = new ArrayList<>();
        StringBuilder where = new StringBuilder("TRUE");
        if (partnerId != null) {
            where.append(" AND p.\"partnerId\" = ?");
            args.add(partnerId);
        }
        if (statuses != null && !statuses.isEmpty()) {
            where.append(" AND p.status IN (").append(String.join(",", statuses.stream().map(s -> "?").toList())).append(")");
            args.addAll(statuses);
        }
        args.add(limit);
        return jdbc.query(select() + " WHERE " + where + " ORDER BY p.\"createdAt\" DESC LIMIT ?", this::payout, args.toArray());
    }

    /** Payouts an admin has to check before anything else is sent (reviewReason set), newest first. */
    public List<Payout> needingReview(int limit) {
        return jdbc.query(select() + " WHERE p.\"reviewReason\" IS NOT NULL ORDER BY p.\"updatedAt\" DESC LIMIT ?",
                this::payout, limit);
    }

    public static Destination destinationOf(ObjectNode answers) {
        String method = text(answers.get("paymentMethod"));
        return new Destination(method, text(answers.get("upiId")), text(answers.get("bankAccount")),
                upper(text(answers.get("bankIfsc"))), text(answers.get("bankAccountName")));
    }

    // ------------------------------------------------------------------------------------------------ pickup

    /**
     * Records the payout in the pickup's transaction (the wallet was just charged). Once per order: a second call
     * returns the payout already there.
     */
    public Payout createAtPickup(CustomerOrder order, String payoutId, String partnerId, long amountPaise, ObjectNode answers) {
        Destination d = destinationOf(answers);
        boolean viaX = props.razorpayXOn() && d.complete();
        Timestamp now = Timestamp.valueOf(JsDates.nowUtc());
        jdbc.update("INSERT INTO \"CustomerPayout\" (id, \"orderId\", \"partnerId\", \"customerId\", \"amountPaise\", method, "
                        + "destination, mode, status, attempts, \"failureReason\", \"createdAt\", \"updatedAt\") "
                        + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?) ON CONFLICT (\"orderId\") DO NOTHING",
                payoutId, order.getId(), partnerId, order.getUserId(), amountPaise, d.method(), d.masked(),
                viaX ? MODE_RAZORPAYX : MODE_MANUAL, viaX ? SENDING : DUE,
                props.razorpayXOn() && !d.complete() ? "The order has no complete UPI ID or bank details" : null, now, now);
        return byOrder(order.getId()).orElseThrow();
    }

    /** What the order's answers.payout says about a wallet payout. */
    public ObjectNode answersNode(Payout p) {
        ObjectNode node = F.objectNode();
        node.put("status", p.status());
        node.put("via", "wallet");
        node.put("method", p.method());
        node.put("amount", p.amountPaise() / 100);
        node.put("payoutId", p.id());
        node.put("destination", p.destination());
        if (PAID.equals(p.status())) {
            node.put("reference", p.utr());
            node.put("paidAt", p.paidAt() == null ? null : JsDates.toIsoString(p.paidAt()));
            node.put("paidBy", p.paidBy());
        }
        if (FAILED.equals(p.status()) && p.failureReason() != null) {
            node.put("failureReason", p.failureReason());
        }
        return node;
    }

    /** After the pickup committed: tell the customer and, with RazorpayX, send the money now. */
    public void afterPickup(String orderId) {
        Optional<Payout> found = byOrder(orderId);
        if (found.isEmpty()) {
            return;
        }
        Payout p = found.get();
        CustomerOrder order = orders.findById(orderId).orElse(null);
        String device = order == null ? "device" : order.getDevice();
        if (SENDING.equals(p.status())) {
            notify.notifyCustomer(p.customerId(), "Payment on its way",
                    WalletLedger.rupees(p.amountPaise()) + " for your " + device + " is being sent to " + p.destination() + ".",
                    orderId);
            send(p.id());
        } else if (DUE.equals(p.status())) {
            notify.notifyCustomer(p.customerId(), "Payment on its way",
                    "Fonzkart will transfer " + WalletLedger.rupees(p.amountPaise()) + " for your " + device + " to "
                            + p.destination() + " shortly.", orderId);
            notify.notifyUsers(notify.adminIds(), "Customer transfer due",
                    "Order " + number(order) + ": transfer " + WalletLedger.rupees(p.amountPaise()) + " to "
                            + p.destination() + " and enter the UTR in Wallets → Payouts.", "wallet_payout", orderId);
        }
    }

    /**
     * Sends a payout through RazorpayX (only in status sending, never while an admin has to check it). One send per
     * payout at a time (a short claim), and never before its backoff has passed. When an earlier call of this attempt
     * had no answer, RazorpayX is asked first whether it made the payout; only when it did not is the same request
     * sent again, with the same idempotency key.
     */
    public void send(String payoutId) {
        Payout p = byId(payoutId).orElse(null);
        if (p == null || !MODE_RAZORPAYX.equals(p.mode()) || !SENDING.equals(p.status()) || p.reviewReason() != null) {
            return;
        }
        if (!props.razorpayXOn()) {
            fail(p, "RazorpayX is not set up; transfer by hand", false);
            return;
        }
        if (!claim(p.id())) {
            return; // another send of this payout is running, or its backoff has not passed yet
        }
        p = byId(payoutId).orElseThrow();
        if (!SENDING.equals(p.status()) || p.reviewReason() != null) {
            return;
        }
        if (p.razorpayPayoutId() != null) {
            // Already made: only ask how it is going.
            try {
                applyRazorpayPayout(razorpay.fetchPayout(p.razorpayPayoutId()));
                markChecked(p.id());
            } catch (RazorpayException e) {
                LOG.warn("[wallet] could not fetch payout {}: {}", p.id(), e.getMessage());
                markChecked(p.id());
            }
            return;
        }
        CustomerOrder order = orders.findById(p.orderId()).orElse(null);
        if (order == null) {
            fail(p, "The order no longer exists", false);
            return;
        }
        ObjectNode answers = json.parseAnswers(order.getAnswers());
        Destination d = destinationOf(answers);
        if (!d.complete()) {
            fail(p, "The order has no complete UPI ID or bank details", false);
            return;
        }
        String reference = PayoutTransitions.reference(p.id(), p.attempts());
        if (p.sendTries() > 0) {
            // An earlier call of this attempt had no answer: RazorpayX may have made the payout.
            try {
                Optional<JsonNode> made = findAttempt(p);
                if (made.isPresent()) {
                    applyRazorpayPayout(made.get());
                    return;
                }
            } catch (RazorpayException e) {
                unknownOutcome(p, "could not look the payout up: " + e.getMessage());
                return;
            }
        }
        try {
            JsonNode res = razorpay.createPayout(payoutBody(p, order, answers, d),
                    PayoutTransitions.idempotencyKey(p.id(), p.attempts()));
            applyRazorpayPayout(res);
        } catch (RazorpayException e) {
            if (e.refused() && p.sendTries() == 0) {
                fail(p, "RazorpayX refused the payout: " + e.getMessage(), false);
            } else if (e.refused()) {
                // A refusal after an unanswered call is not proof that nothing was paid.
                needsReview(p, "RazorpayX refused a resend (" + e.getMessage() + ") after an earlier call got no answer. "
                        + "Check the RazorpayX dashboard for reference " + reference + " before sending again.");
            } else {
                unknownOutcome(p, e.getMessage());
            }
        } catch (RuntimeException e) {
            // Razorpay may have accepted it before this went wrong: treated like a call without an answer.
            LOG.error("[wallet] payout {} could not be sent", p.id(), e);
            unknownOutcome(p, "an error on our side");
        }
    }

    /**
     * A RazorpayX payout entity (create answer, fetch, or a payout.* webhook), applied under a lock on the payout:
     * processed → paid; failed, reversed, rejected, cancelled → failed; anything else keeps it sending. Ignored: events
     * of another attempt, moves {@link PayoutTransitions} does not allow (an earlier state after a later one), and
     * payouts that are not ours. Another amount or currency is never applied: an admin is asked to check it.
     *
     * @return false when the payout is not one of ours
     */
    public boolean applyRazorpayPayout(JsonNode entity) {
        if (entity == null || !entity.isObject()) {
            return false;
        }
        return Boolean.TRUE.equals(tx.execute(s -> applyLocked(entity)));
    }

    private boolean applyLocked(JsonNode entity) {
        String razorpayId = text(entity.get("id"));
        Reference ref = PayoutTransitions.parseReference(text(entity.get("reference_id")));
        Payout p = ref == null ? null : lock("id = ?", ref.payoutId());
        if (p == null && ref != null && ref.attempt() > 0) {
            p = lock("id = ?", text(entity.get("reference_id"))); // a payout id that happens to end in -<digits>
            ref = p == null ? ref : new Reference(p.id(), 0);
        }
        if (p == null && notBlank(razorpayId)) {
            p = lock("\"razorpayPayoutId\" = ?", razorpayId);
            ref = null;
        }
        if (p == null) {
            LOG.info("[wallet] RazorpayX payout {} is not one of ours", razorpayId);
            return false;
        }
        String status = text(entity.get("status"));
        int attempt = attemptOf(entity, ref, p, razorpayId);
        if (attempt != p.attempts()) {
            LOG.warn("[wallet] payout {}: {} of attempt {} ignored (current attempt {})", p.id(), status, attempt, p.attempts());
            if ("processed".equals(status)) {
                alertAdmins(p, "RazorpayX reports an earlier attempt (" + razorpayId + ") as processed. Check the "
                        + "RazorpayX dashboard: the customer may have been paid twice.");
            }
            return true;
        }
        if (notBlank(razorpayId) && p.razorpayPayoutId() != null && !razorpayId.equals(p.razorpayPayoutId())) {
            needsReview(p, "RazorpayX has two payouts for one attempt (" + p.razorpayPayoutId() + " and " + razorpayId
                    + "). Check the RazorpayX dashboard.");
            return true;
        }
        Long amount = entity.path("amount").isNumber() ? entity.path("amount").asLong() : null;
        String currency = text(entity.get("currency"));
        if ((amount != null && amount != p.amountPaise()) || (currency != null && !"INR".equalsIgnoreCase(currency))) {
            rememberRazorpayId(p, razorpayId);
            needsReview(p, "RazorpayX reports " + (amount == null ? "?" : WalletLedger.rupees(amount))
                    + (currency == null ? "" : " " + currency) + " for this payout (" + status + "), but "
                    + WalletLedger.rupees(p.amountPaise()) + " is owed. Check the RazorpayX dashboard.");
            return true;
        }
        if (!PayoutTransitions.allowed(p.razorpayStatus(), status)) {
            rememberRazorpayId(p, razorpayId);
            LOG.info("[wallet] payout {}: {} after {} ignored", p.id(), status, p.razorpayStatus());
            if ("processed".equals(p.razorpayStatus()) && PayoutTransitions.isFinal(status) && !"reversed".equals(status)) {
                alertAdmins(p, "RazorpayX reported this payout " + status + " after it was processed. Check the RazorpayX dashboard.");
            }
            return true;
        }
        Timestamp now = Timestamp.valueOf(JsDates.nowUtc());
        jdbc.update("UPDATE \"CustomerPayout\" SET \"razorpayPayoutId\" = COALESCE(\"razorpayPayoutId\", ?), "
                + "\"razorpayStatus\" = ?, \"lastCheckedAt\" = ?, \"updatedAt\" = ? WHERE id = ?", razorpayId, status, now, now, p.id());
        if ("processed".equals(status)) {
            if (SENDING.equals(p.status()) || FAILED.equals(p.status())) {
                finishPaid(p.id(), text(entity.get("utr")), PAID_BY_WALLET);
            }
        } else if (PayoutTransitions.isFinal(status)) {
            boolean reversal = "reversed".equals(status);
            if (SENDING.equals(p.status()) || (reversal && PAID.equals(p.status()) && PAID_BY_WALLET.equals(p.paidBy()))) {
                String why = text(entity.path("status_details").get("description"));
                if (!notBlank(why)) {
                    why = text(entity.get("failure_reason"));
                }
                fail(p, "RazorpayX payout " + status + (notBlank(why) ? ": " + why : ""), true);
            }
        } else if (p.sendTries() > 0 || p.failureReason() != null || p.reviewReason() != null) {
            // RazorpayX has it and it is moving: the "waiting" note, the unanswered calls and a check asked for
            // because of them no longer matter (a wrong amount never gets here).
            jdbc.update("UPDATE \"CustomerPayout\" SET \"sendTries\" = 0, \"failureReason\" = NULL, \"reviewReason\" = NULL "
                    + "WHERE id = ? AND status = ?", p.id(), SENDING);
        }
        return true;
    }

    // ------------------------------------------------------------------------------------------------ admin

    /**
     * An admin transferred the money by hand (status due or failed, or sending while it waits for an admin's check)
     * and gives the UTR.
     */
    public Payout markPaidManually(String payoutId, String utr, String paidBy) {
        Payout p = byId(payoutId).orElseThrow(() -> new ActionException(HttpStatus.NOT_FOUND, "Payout not found"));
        String reference = utr == null ? "" : utr.trim();
        if (reference.isEmpty()) {
            throw new ActionException(HttpStatus.BAD_REQUEST, "Invalid: Enter the UTR or reference of the transfer");
        }
        if (reference.length() > 100) {
            reference = reference.substring(0, 100);
        }
        if (PAID.equals(p.status())) {
            throw new ActionException(HttpStatus.BAD_REQUEST, "Invalid: Payout already recorded");
        }
        if (SENDING.equals(p.status()) && p.reviewReason() == null) {
            throw new ActionException(HttpStatus.BAD_REQUEST,
                    "Invalid: RazorpayX is still sending this payout; wait for it to finish or fail");
        }
        finishPaid(p.id(), reference, paidBy);
        return byId(payoutId).orElseThrow();
    }

    /**
     * Sends a payout through RazorpayX again: a new attempt, so a new idempotency key. A failed or due payout goes at
     * once. One waiting for an admin's check is first looked up at RazorpayX: when the attempt exists there it is
     * followed instead (nothing new is sent); only when RazorpayX has none is a new attempt made.
     */
    public Payout retry(String payoutId) {
        Payout p = byId(payoutId).orElseThrow(() -> new ActionException(HttpStatus.NOT_FOUND, "Payout not found"));
        if (!props.razorpayXOn()) {
            throw new ActionException(HttpStatus.BAD_REQUEST, "Invalid: RazorpayX is not set up; transfer by hand and enter the UTR");
        }
        if (SENDING.equals(p.status()) && p.reviewReason() != null) {
            Optional<JsonNode> made;
            try {
                made = MODE_RAZORPAYX.equals(p.mode()) ? findAttempt(p) : Optional.empty();
            } catch (RazorpayException e) {
                throw new ActionException(HttpStatus.BAD_GATEWAY, "Could not check this payout with RazorpayX. Try again in a minute.");
            }
            if (made.isPresent()) {
                applyRazorpayPayout(made.get());
                Payout now = byId(payoutId).orElseThrow();
                if (!FAILED.equals(now.status()) || now.reviewReason() != null) {
                    return now; // RazorpayX has it: followed, nothing new sent
                }
                p = now;
            }
        } else if (!FAILED.equals(p.status()) && !DUE.equals(p.status())) {
            throw new ActionException(HttpStatus.BAD_REQUEST, "Invalid: Only a failed or due payout can be sent again");
        }
        int updated = jdbc.update("UPDATE \"CustomerPayout\" SET status = ?, mode = ?, attempts = attempts + 1, "
                        + "\"razorpayPayoutId\" = NULL, \"razorpayStatus\" = NULL, \"sendTries\" = 0, \"nextTryAt\" = NULL, "
                        + "\"reviewReason\" = NULL, \"failureReason\" = NULL, \"updatedAt\" = ? "
                        + "WHERE id = ? AND status = ? AND attempts = ?",
                SENDING, MODE_RAZORPAYX, Timestamp.valueOf(JsDates.nowUtc()), p.id(), p.status(), p.attempts());
        if (updated == 1) {
            writeOrderPayout(p.orderId(), byId(p.id()).orElseThrow());
            send(p.id());
        }
        return byId(payoutId).orElseThrow();
    }

    /**
     * WalletJobs' reconciliation. Payouts still sending: never made (or made without an answer) are sent again once
     * their backoff has passed; made ones RazorpayX has not reported on for {@code olderThan} are fetched and
     * applied; ones RazorpayX keeps queued for a day go to an admin.
     *
     * @return how many payouts were followed up
     */
    public int reconcile(Duration olderThan) {
        LocalDateTime now = JsDates.nowUtc();
        Timestamp quiet = Timestamp.valueOf(now.minus(olderThan));
        List<Payout> open = jdbc.query(select() + " WHERE p.status = ? AND p.mode = ? AND p.\"reviewReason\" IS NULL "
                        + "AND (p.\"nextTryAt\" IS NULL OR p.\"nextTryAt\" <= ?) AND p.\"updatedAt\" < ? "
                        + "AND (p.\"razorpayPayoutId\" IS NULL OR p.\"lastCheckedAt\" IS NULL OR p.\"lastCheckedAt\" < ?) "
                        + "ORDER BY p.\"updatedAt\" LIMIT 200",
                this::payout, SENDING, MODE_RAZORPAYX, Timestamp.valueOf(now), Timestamp.valueOf(now.minusMinutes(1)),
                quiet);
        int followed = 0;
        for (Payout p : open) {
            try {
                if (p.razorpayPayoutId() != null && p.createdAt() != null && p.createdAt().isBefore(now.minus(STUCK_AFTER))
                        && ("queued".equals(p.razorpayStatus()) || "pending".equals(p.razorpayStatus()))) {
                    needsReview(p, "RazorpayX has kept this payout " + p.razorpayStatus() + " for more than a day "
                            + "(often a low RazorpayX balance). Check the RazorpayX dashboard.");
                } else {
                    send(p.id());
                }
                followed++;
            } catch (RuntimeException e) {
                LOG.warn("[wallet] follow-up of payout {} failed: {}", p.id(), e.getMessage());
            }
        }
        return followed;
    }

    // ------------------------------------------------------------------------------------------------ helpers

    /** Takes the payout for one send (true), unless another send holds it or its backoff has not passed. */
    private boolean claim(String payoutId) {
        LocalDateTime now = JsDates.nowUtc();
        return jdbc.update("UPDATE \"CustomerPayout\" SET \"nextTryAt\" = ? WHERE id = ? AND status = ? "
                        + "AND \"reviewReason\" IS NULL AND (\"nextTryAt\" IS NULL OR \"nextTryAt\" <= ?)",
                Timestamp.valueOf(now.plus(CLAIM)), payoutId, SENDING, Timestamp.valueOf(now)) == 1;
    }

    private void markChecked(String payoutId) {
        jdbc.update("UPDATE \"CustomerPayout\" SET \"lastCheckedAt\" = ? WHERE id = ?",
                Timestamp.valueOf(JsDates.nowUtc()), payoutId);
    }

    /** A call without an answer: try again after the backoff, or after the last try ask an admin. */
    private void unknownOutcome(Payout p, String why) {
        int tries = p.sendTries() + 1;
        LOG.warn("[wallet] payout {} not confirmed yet (try {} of {}): {}", p.id(), tries, MAX_SEND_TRIES, why);
        if (tries >= MAX_SEND_TRIES) {
            jdbc.update("UPDATE \"CustomerPayout\" SET \"sendTries\" = ?, \"nextTryAt\" = NULL, \"updatedAt\" = ? "
                    + "WHERE id = ? AND status = ?", tries, Timestamp.valueOf(JsDates.nowUtc()), p.id(), SENDING);
            needsReview(p, "RazorpayX did not confirm this payout after " + tries + " tries (" + why + "). Check the "
                    + "RazorpayX dashboard for reference " + PayoutTransitions.reference(p.id(), p.attempts())
                    + ", then retry or mark it paid.");
            return;
        }
        LocalDateTime now = JsDates.nowUtc();
        jdbc.update("UPDATE \"CustomerPayout\" SET \"sendTries\" = ?, \"nextTryAt\" = ?, \"failureReason\" = ?, "
                        + "\"updatedAt\" = ? WHERE id = ? AND status = ?", tries,
                Timestamp.valueOf(now.plus(PayoutTransitions.backoff(tries, SEND_BACKOFF, SEND_BACKOFF_CAP))),
                cut("Waiting for RazorpayX: " + why), Timestamp.valueOf(now), p.id(), SENDING);
    }

    /** Stops every automatic step on this payout until an admin has checked it; the admins are told once. */
    private void needsReview(Payout p, String reason) {
        String why = cut(reason);
        boolean changed = Boolean.TRUE.equals(tx.execute(s -> jdbc.update("UPDATE \"CustomerPayout\" SET \"reviewReason\" = ?, "
                        + "\"failureReason\" = ?, \"nextTryAt\" = NULL, \"updatedAt\" = ? WHERE id = ? AND \"reviewReason\" IS NULL",
                why, why, Timestamp.valueOf(JsDates.nowUtc()), p.id()) == 1));
        if (changed) {
            LOG.warn("[wallet] payout {} needs an admin's check: {}", p.id(), why);
            alertAdmins(p, why);
        }
    }

    private void alertAdmins(Payout p, String message) {
        afterCommit.run(() -> {
            CustomerOrder order = orders.findById(p.orderId()).orElse(null);
            notify.notifyUsers(notify.adminIds(), "Customer payout needs a check",
                    "Order " + number(order) + ", " + WalletLedger.rupees(p.amountPaise()) + " to " + p.destination()
                            + ": " + message, "wallet_payout", p.orderId());
        });
    }

    private void rememberRazorpayId(Payout p, String razorpayId) {
        if (notBlank(razorpayId) && p.razorpayPayoutId() == null) {
            jdbc.update("UPDATE \"CustomerPayout\" SET \"razorpayPayoutId\" = ? WHERE id = ? AND \"razorpayPayoutId\" IS NULL",
                    razorpayId, p.id());
        }
    }

    /** The payout RazorpayX made for the current attempt, if any (looked up by reference_id). */
    private Optional<JsonNode> findAttempt(Payout p) {
        String reference = PayoutTransitions.reference(p.id(), p.attempts());
        JsonNode best = null;
        for (JsonNode item : razorpay.findPayouts(reference)) {
            if (!reference.equals(text(item.get("reference_id")))) {
                continue;
            }
            if (attemptOf(item, PayoutTransitions.parseReference(reference), p, text(item.get("id"))) != p.attempts()) {
                continue;
            }
            if (best == null || PayoutTransitions.isFinal(text(best.get("status")))) {
                best = item;
            }
        }
        return Optional.ofNullable(best);
    }

    /**
     * The attempt an entity belongs to: notes.payoutAttempt when there (sent since 2026-12), else the reference_id's
     * suffix. A bare reference with no note is attempt 0. Found only by RazorpayX id: the current attempt when it is
     * the id we know, otherwise -1 (another one).
     */
    private static int attemptOf(JsonNode entity, Reference ref, Payout p, String razorpayId) {
        JsonNode note = entity.path("notes").get("payoutAttempt");
        if (note != null && (note.isNumber() || (note.isTextual() && note.asText().matches("\\d{1,4}")))) {
            return note.asInt();
        }
        if (ref != null && ref.payoutId().equals(p.id())) {
            return ref.attempt();
        }
        return razorpayId != null && razorpayId.equals(p.razorpayPayoutId()) ? p.attempts() : -1;
    }

    /** The payout locked for this transaction, or null. */
    private Payout lock(String where, Object arg) {
        List<String> ids = jdbc.queryForList("SELECT id FROM \"CustomerPayout\" WHERE " + where + " FOR UPDATE",
                String.class, arg);
        return ids.isEmpty() ? null : byId(ids.get(0)).orElse(null);
    }

    private void finishPaid(String payoutId, String utr, String paidBy) {
        tx.executeWithoutResult(s -> {
            LocalDateTime now = JsDates.nowUtc();
            int updated = jdbc.update("UPDATE \"CustomerPayout\" SET status = ?, utr = ?, \"paidBy\" = ?, \"paidAt\" = ?, "
                            + "\"failureReason\" = NULL, \"reviewReason\" = NULL, \"sendTries\" = 0, \"nextTryAt\" = NULL, "
                            + "\"updatedAt\" = ? WHERE id = ? AND status <> ?",
                    PAID, utr, paidBy, Timestamp.valueOf(now), Timestamp.valueOf(now), payoutId, PAID);
            if (updated == 0) {
                return;
            }
            Payout paid = byId(payoutId).orElseThrow();
            writeOrderPayout(paid.orderId(), paid);
            afterCommit.run(() -> notify.notifyCustomer(paid.customerId(), "Payment sent",
                    WalletLedger.rupees(paid.amountPaise()) + " was sent to " + paid.destination()
                            + (notBlank(paid.utr()) ? " (UTR " + paid.utr() + ")" : "") + ".", paid.orderId()));
        });
    }

    private void fail(Payout p, String reason, boolean tellPeople) {
        String why = cut(reason);
        tx.executeWithoutResult(s -> {
            int updated = jdbc.update("UPDATE \"CustomerPayout\" SET status = ?, \"failureReason\" = ?, \"reviewReason\" = NULL, "
                            + "\"nextTryAt\" = NULL, \"updatedAt\" = ? WHERE id = ? AND status = ?",
                    FAILED, why, Timestamp.valueOf(JsDates.nowUtc()), p.id(), p.status());
            if (updated != 1) {
                return;
            }
            writeOrderPayout(p.orderId(), byId(p.id()).orElseThrow());
            afterCommit.run(() -> {
                CustomerOrder order = orders.findById(p.orderId()).orElse(null);
                List<String> people = new ArrayList<>(notify.adminIds());
                if (tellPeople) {
                    people.addAll(notify.caretakers(p.partnerId()));
                }
                notify.notifyUsers(people, "Customer payout failed",
                        "Order " + number(order) + ": " + WalletLedger.rupees(p.amountPaise()) + " to " + p.destination()
                                + " did not go through (" + why + "). Retry it or transfer by hand in Wallets → Payouts.",
                        "wallet_payout", p.orderId());
            });
        });
    }

    /**
     * answers.payout = the payout's state (only the answers column and updatedAt are written). The order row is locked
     * first, so two payout changes at the same moment cannot overwrite each other's answers.
     */
    private void writeOrderPayout(String orderId, Payout p) {
        tx.executeWithoutResult(s -> {
            jdbc.queryForList("SELECT id FROM \"Order\" WHERE id = ? FOR UPDATE", String.class, orderId);
            orders.findById(orderId).ifPresent(order -> {
                ObjectNode answers = json.parseAnswers(order.getAnswers());
                answers.set("payout", answersNode(p));
                order.setAnswers(json.stringify(answers));
                order.touch(JsDates.nowUtc());
                orders.saveAndFlush(order);
            });
        });
    }

    private ObjectNode payoutBody(Payout p, CustomerOrder order, ObjectNode answers, Destination d) {
        User customer = order.getUserId() == null ? null : users.findById(order.getUserId()).orElse(null);
        String name = contactName("upi".equals(d.method()) ? (customer == null ? null : customer.getName()) : d.accountName(),
                customer == null ? null : customer.getName());
        ObjectNode body = F.objectNode();
        body.put("account_number", props.payoutAccount());
        body.put("amount", p.amountPaise());
        body.put("currency", "INR");
        body.put("mode", "upi".equals(d.method()) ? "UPI" : "IMPS");
        body.put("purpose", "payout");
        body.put("queue_if_low_balance", true);
        body.put("reference_id", PayoutTransitions.reference(p.id(), p.attempts()));
        body.put("narration", "Fonzkart device sale"); // on the customer's statement: no order ID
        ObjectNode notes = body.putObject("notes");
        notes.put("orderId", order.getId());
        notes.put("partnerId", p.partnerId());
        notes.put("payoutAttempt", String.valueOf(p.attempts()));
        ObjectNode fund = body.putObject("fund_account");
        if ("upi".equals(d.method())) {
            fund.put("account_type", "vpa");
            fund.putObject("vpa").put("address", d.upiId());
        } else {
            fund.put("account_type", "bank_account");
            ObjectNode bank = fund.putObject("bank_account");
            bank.put("name", name);
            bank.put("ifsc", d.ifsc());
            bank.put("account_number", d.bankAccount().replaceAll("\\s", ""));
        }
        ObjectNode contact = fund.putObject("contact");
        contact.put("name", name);
        contact.put("type", "customer");
        if (notBlank(order.getUserId())) {
            contact.put("reference_id", order.getUserId());
        }
        String phone = text(answers.get("phone"));
        if (!notBlank(phone) && customer != null) {
            phone = customer.getPhone();
        }
        String digits = phone == null ? "" : phone.replaceAll("\\D", "");
        if (digits.length() >= 10) {
            contact.put("contact", digits.substring(digits.length() - 10));
        }
        return body;
    }

    /** RazorpayX contact names: letters, digits, spaces and . ' - only, 3 to 50 characters. */
    static String contactName(String preferred, String fallback) {
        for (String candidate : new String[]{preferred, fallback}) {
            String clean = candidate == null ? "" : candidate.replaceAll("[^\\p{L}0-9 .'-]", " ").replaceAll("\\s+", " ").trim();
            if (clean.length() >= 3) {
                return clean.length() > 50 ? clean.substring(0, 50).trim() : clean;
            }
        }
        return "Fonzkart Customer";
    }

    private Optional<Payout> one(String where, Object arg) {
        List<Payout> found = jdbc.query(select() + " WHERE " + where, this::payout, arg);
        return found.isEmpty() ? Optional.empty() : Optional.of(found.get(0));
    }

    private static String select() {
        return "SELECT p.*, o.\"orderNumber\" AS \"orderNumber\", o.device AS device, o.answers AS \"orderAnswers\" FROM \"CustomerPayout\" p "
                + "LEFT JOIN \"Order\" o ON o.id = p.\"orderId\"";
    }

    private Payout payout(ResultSet rs, int i) throws SQLException {
        int number = rs.getInt("orderNumber");
        Integer orderNumber = rs.wasNull() ? null : number;
        return new Payout(rs.getString("id"), rs.getString("orderId"), rs.getString("partnerId"),
                rs.getString("customerId"), rs.getLong("amountPaise"), rs.getString("method"),
                rs.getString("destination"), rs.getString("mode"), rs.getString("status"), rs.getInt("attempts"),
                rs.getString("razorpayPayoutId"), rs.getString("utr"), rs.getString("failureReason"),
                rs.getString("paidBy"), WalletLedger.time(rs, "createdAt"), WalletLedger.time(rs, "updatedAt"),
                WalletLedger.time(rs, "paidAt"), orderNumber, rs.getString("device"),
                orderNumber == null ? null : OrderRefs.display(rs.getString("orderAnswers"), orderNumber),
                rs.getString("razorpayStatus"), rs.getInt("sendTries"), WalletLedger.time(rs, "nextTryAt"),
                WalletLedger.time(rs, "lastCheckedAt"), rs.getString("reviewReason"));
    }

    private static String number(CustomerOrder order) {
        return order == null ? "#?" : order.ref();
    }

    private static String cut(String s) {
        return s == null ? null : s.length() > 500 ? s.substring(0, 500) : s;
    }

    static String text(JsonNode v) {
        return v != null && v.isTextual() ? v.asText().trim() : null;
    }

    private static String upper(String s) {
        return s == null ? null : s.toUpperCase();
    }

    static boolean notBlank(String s) {
        return s != null && !s.isBlank();
    }
}
