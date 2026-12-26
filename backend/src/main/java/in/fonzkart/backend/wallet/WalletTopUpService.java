package in.fonzkart.backend.wallet;

import com.fasterxml.jackson.databind.JsonNode;
import in.fonzkart.backend.order.service.OrderNotifications;
import in.fonzkart.backend.shared.id.Cuid;
import in.fonzkart.backend.shared.time.JsDates;
import in.fonzkart.backend.shared.web.ActionException;
import in.fonzkart.backend.user.entity.User;
import in.fonzkart.backend.user.repository.UserRepository;
import in.fonzkart.backend.wallet.RazorpayClient.RazorpayException;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Adding money to a partner wallet with Razorpay (Orders API + Checkout):
 * <ol>
 *   <li>The Partner app asks for a top-up: a Razorpay order is created for the amount ({@link #create}).</li>
 *   <li>The app opens the checkout page (website /wallet/pay/&lt;id&gt;), which runs Razorpay Checkout.</li>
 *   <li>Checkout's handler sends order id, payment id and signature to {@link #verify}: the signature is checked
 *       with the key secret, the payment is fetched from Razorpay (captured if only authorised) and the wallet credited.</li>
 *   <li>The {@code payment.captured} / {@code order.paid} webhook credits the same payment if the page never came back
 *       ({@link #applyCaptured}). A payment is credited once, whichever arrives first (ledger key topup:&lt;paymentId&gt;).</li>
 * </ol>
 */
@Service
public class WalletTopUpService {

    public static final String CREATED = "created";
    public static final String PAID = "paid";
    public static final String FAILED = "failed";

    private static final Logger LOG = LoggerFactory.getLogger(WalletTopUpService.class);

    public record TopUp(String id, String partnerId, long amountPaise, long feePaise, String status,
                        String razorpayOrderId, String razorpayPaymentId, String method, String failureReason,
                        LocalDateTime createdAt, LocalDateTime paidAt) {
    }

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final WalletLedger ledger;
    private final RazorpayClient razorpay;
    private final WalletProperties props;
    private final UserRepository users;
    private final OrderNotifications notify;
    private final AfterCommit afterCommit;

    public WalletTopUpService(JdbcTemplate jdbc, TransactionTemplate tx, WalletLedger ledger, RazorpayClient razorpay,
                              WalletProperties props, UserRepository users, OrderNotifications notify,
                              AfterCommit afterCommit) {
        this.jdbc = jdbc;
        this.tx = tx;
        this.ledger = ledger;
        this.razorpay = razorpay;
        this.props = props;
        this.users = users;
        this.notify = notify;
        this.afterCommit = afterCommit;
    }

    // ------------------------------------------------------------------------------------------------ reading

    public Optional<TopUp> byId(String id) {
        return one("SELECT * FROM \"WalletTopUp\" WHERE id = ?", id);
    }

    public Optional<TopUp> byRazorpayOrder(String razorpayOrderId) {
        return one("SELECT * FROM \"WalletTopUp\" WHERE \"razorpayOrderId\" = ?", razorpayOrderId);
    }

    public List<TopUp> recent(String partnerId, int limit) {
        return jdbc.query("SELECT * FROM \"WalletTopUp\" WHERE \"partnerId\" = ? ORDER BY \"createdAt\" DESC LIMIT ?",
                this::topUp, partnerId, limit);
    }

    public String checkoutUrl(String topUpId) {
        return props.checkoutUrl() + topUpId;
    }

    // ------------------------------------------------------------------------------------------------ steps

    /** Starts a top-up of {@code amountInput} whole rupees (minimum and maximum from the settings). */
    public TopUp create(String partnerId, JsonNode amountInput) {
        if (!props.topUpsOn()) {
            throw new ActionException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Adding money online is not switched on yet: Fonzkart still has to add its Razorpay keys.");
        }
        long rupees = wholeRupees(amountInput);
        if (rupees < props.minTopUp()) {
            throw new ActionException(HttpStatus.BAD_REQUEST, "Invalid: The smallest top-up is " + WalletLedger.rupees(props.minTopUpPaise()));
        }
        if (rupees > props.maxTopUp()) {
            throw new ActionException(HttpStatus.BAD_REQUEST, "Invalid: The largest top-up is " + WalletLedger.rupees(props.maxTopUpPaise()));
        }
        long paise = rupees * 100;
        String id = Cuid.next();
        Timestamp now = Timestamp.valueOf(JsDates.nowUtc());
        jdbc.update("INSERT INTO \"WalletTopUp\" (id, \"partnerId\", \"amountPaise\", \"feePaise\", status, \"createdAt\", \"updatedAt\") "
                + "VALUES (?, ?, ?, 0, ?, ?, ?)", id, partnerId, paise, CREATED, now, now);
        try {
            JsonNode order = razorpay.createOrder(paise, id, Map.of("purpose", "wallet_topup", "topUpId", id, "partnerId", partnerId));
            String orderId = CustomerPayoutService.text(order.get("id"));
            if (orderId == null) {
                throw new RazorpayException(0, "Razorpay did not return an order id");
            }
            jdbc.update("UPDATE \"WalletTopUp\" SET \"razorpayOrderId\" = ?, \"updatedAt\" = ? WHERE id = ?", orderId, now, id);
        } catch (RazorpayException e) {
            LOG.warn("[wallet] Razorpay order for top-up {} failed: {}", id, e.getMessage());
            jdbc.update("UPDATE \"WalletTopUp\" SET status = ?, \"failureReason\" = ?, \"updatedAt\" = ? WHERE id = ?",
                    FAILED, "Could not start the payment: " + e.getMessage(), now, id);
            throw new ActionException(HttpStatus.BAD_GATEWAY, "Could not start the payment with Razorpay. Please try again in a minute.");
        }
        return byId(id).orElseThrow();
    }

    /** What the checkout page needs (public: the id is the top-up's own, the key id is public by design). */
    public Map<String, Object> checkout(String topUpId) {
        TopUp t = byId(topUpId).orElseThrow(() -> new ActionException(HttpStatus.NOT_FOUND, "Top-up not found"));
        User partner = users.findById(t.partnerId()).orElse(null);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", t.id());
        m.put("status", t.status());
        m.put("amount", t.amountPaise() / 100.0);
        m.put("amountPaise", t.amountPaise() + t.feePaise());
        m.put("currency", "INR");
        m.put("keyId", props.razorpayKeyId());
        m.put("razorpayOrderId", t.razorpayOrderId());
        m.put("testMode", props.testMode());
        // Public page: the partner's name only (no email or phone); Razorpay asks for the contact itself.
        m.put("partnerName", partner == null ? null : partner.getName());
        m.put("email", null);
        m.put("phone", null);
        return m;
    }

    /**
     * Checkout's handler result. A wrong signature is refused. A good one: the payment is fetched (and captured when
     * only authorised) and the wallet credited. When Razorpay cannot be reached the answer is "processing" and the
     * webhook credits the wallet later.
     */
    public Map<String, Object> verify(String razorpayOrderId, String paymentId, String signature) {
        TopUp t = razorpayOrderId == null ? null : byRazorpayOrder(razorpayOrderId).orElse(null);
        if (t == null) {
            throw new ActionException(HttpStatus.NOT_FOUND, "Top-up not found");
        }
        if (!RazorpaySignatures.checkoutValid(props.razorpayKeySecret(), razorpayOrderId, paymentId, signature)) {
            throw new ActionException(HttpStatus.BAD_REQUEST, "Invalid: Payment signature");
        }
        if (!PAID.equals(t.status())) {
            try {
                JsonNode payment = razorpay.fetchPayment(paymentId);
                if (!razorpayOrderId.equals(CustomerPayoutService.text(payment.get("order_id")))) {
                    throw new ActionException(HttpStatus.BAD_REQUEST, "Invalid: The payment is not for this top-up");
                }
                if ("authorized".equals(CustomerPayoutService.text(payment.get("status")))) {
                    payment = razorpay.capturePayment(paymentId, payment.path("amount").asLong());
                }
                if ("captured".equals(CustomerPayoutService.text(payment.get("status")))) {
                    capture(razorpayOrderId, paymentId, payment.path("amount").asLong(),
                            CustomerPayoutService.text(payment.get("currency")),
                            CustomerPayoutService.text(payment.get("method")), null);
                }
            } catch (RazorpayException e) {
                LOG.warn("[wallet] could not confirm payment {} of top-up {}: {}", paymentId, t.id(), e.getMessage());
            }
        }
        TopUp now = byId(t.id()).orElseThrow();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", now.id());
        m.put("status", PAID.equals(now.status()) ? PAID : "processing");
        m.put("amount", now.amountPaise() / 100.0);
        return m;
    }

    /** What a captured payment did to its top-up. */
    public enum Capture {
        /** Credited now. */
        CREDITED,
        /** Already credited (a second delivery, or verify and the webhook both). */
        ALREADY,
        /** Paid in another currency: not credited, the admins are asked to check. */
        CURRENCY_MISMATCH,
        /** No top-up has this Razorpay order. */
        NOT_FOUND
    }

    /**
     * A captured payment for one of our top-ups (verify or webhook): credits the wallet once per payment and marks
     * the top-up paid. Returns false when the order is not a top-up or the payment was already credited.
     */
    public boolean applyCaptured(String razorpayOrderId, String paymentId, long amountPaise, String method) {
        return capture(razorpayOrderId, paymentId, amountPaise, null, method, null) == Capture.CREDITED;
    }

    /**
     * The same with the payment's currency and a hint of the top-up (the order's receipt or notes.topUpId), used when
     * no top-up has this Razorpay order yet. The amount credited is what Razorpay captured (less the fee): money that
     * arrived is never ignored, but another amount than the top-up's is reported to the admins. Another currency is
     * never credited.
     */
    public Capture capture(String razorpayOrderId, String paymentId, long amountPaise, String currency, String method,
                           String topUpHint) {
        if (razorpayOrderId == null || paymentId == null || amountPaise <= 0) {
            return Capture.NOT_FOUND;
        }
        return tx.execute(s -> {
            List<TopUp> locked = jdbc.query("SELECT * FROM \"WalletTopUp\" WHERE \"razorpayOrderId\" = ? FOR UPDATE",
                    this::topUp, razorpayOrderId);
            if (locked.isEmpty() && topUpHint != null) {
                locked = jdbc.query("SELECT * FROM \"WalletTopUp\" WHERE id = ? FOR UPDATE", this::topUp, topUpHint);
                if (!locked.isEmpty() && locked.get(0).razorpayOrderId() != null) {
                    LOG.warn("[wallet] payment {} names top-up {}, which belongs to another Razorpay order", paymentId, topUpHint);
                    return Capture.NOT_FOUND;
                }
                if (!locked.isEmpty()) {
                    // The order was made but its answer never reached us (a timeout): the payment tells us its id.
                    jdbc.update("UPDATE \"WalletTopUp\" SET \"razorpayOrderId\" = ? WHERE id = ? AND \"razorpayOrderId\" IS NULL",
                            razorpayOrderId, topUpHint);
                }
            }
            if (locked.isEmpty()) {
                return Capture.NOT_FOUND;
            }
            TopUp t = locked.get(0);
            if (currency != null && !"INR".equalsIgnoreCase(currency)) {
                String why = "Paid in " + currency + ", not INR: not added. Check the payment in Razorpay.";
                jdbc.update("UPDATE \"WalletTopUp\" SET \"failureReason\" = ?, \"updatedAt\" = ? WHERE id = ?", why,
                        Timestamp.valueOf(JsDates.nowUtc()), t.id());
                alertAdmins("Top-up " + t.id() + " (payment " + paymentId + "): " + why);
                return Capture.CURRENCY_MISMATCH;
            }
            long expected = t.amountPaise() + t.feePaise();
            if (amountPaise != expected) {
                LOG.warn("[wallet] top-up {}: paid {} paise, expected {}", t.id(), amountPaise, expected);
            }
            long creditPaise = Math.max(0, amountPaise - t.feePaise());
            boolean added = creditPaise > 0 && ledger.credit(t.partnerId(), creditPaise, WalletLedger.topUpKey(paymentId), t.id(),
                    "Added with Razorpay" + (method == null ? "" : " (" + method + ")"), "razorpay");
            Timestamp now = Timestamp.valueOf(JsDates.nowUtc());
            jdbc.update("UPDATE \"WalletTopUp\" SET status = ?, \"razorpayPaymentId\" = COALESCE(\"razorpayPaymentId\", ?), "
                            + "method = COALESCE(method, ?), \"paidAt\" = COALESCE(\"paidAt\", ?), \"failureReason\" = NULL, "
                            + "\"updatedAt\" = ? WHERE id = ?", PAID, paymentId, method, now, now, t.id());
            if (!added) {
                return Capture.ALREADY;
            }
            if (amountPaise != expected) {
                alertAdmins("Top-up " + t.id() + ": Razorpay captured " + WalletLedger.rupees(amountPaise) + " but "
                        + WalletLedger.rupees(expected) + " was asked for; " + WalletLedger.rupees(creditPaise) + " was added.");
            }
            afterCommit.run(() -> notify.notifyUsers(List.of(t.partnerId()), "Money added to your wallet",
                    WalletLedger.rupees(creditPaise) + " was added to your Fonzkart wallet.", "wallet_topup", null));
            return Capture.CREDITED;
        });
    }

    /**
     * refund.created, refund.processed or payment.refunded for a top-up payment: the refunded money leaves the wallet,
     * once per refund and never more than the payment added. A refund that comes before its payment was credited is
     * kept for later ({@link RazorpayWebhookService.RetryLater}); one for a payment that is not a top-up is ignored.
     */
    public void applyRefund(JsonNode refund, JsonNode payment) {
        String refundId = CustomerPayoutService.text(refund.get("id"));
        String paymentId = CustomerPayoutService.text(refund.get("payment_id"));
        if (paymentId == null) {
            paymentId = CustomerPayoutService.text(payment.get("id"));
        }
        long amount = refund.path("amount").asLong();
        if (refundId == null || paymentId == null || amount <= 0) {
            return;
        }
        Optional<WalletLedger.Entry> credit = ledger.byKey(WalletLedger.topUpKey(paymentId));
        if (credit.isEmpty()) {
            String orderId = CustomerPayoutService.text(payment.get("order_id"));
            if (orderId != null && byRazorpayOrder(orderId).isPresent()) {
                throw new RazorpayWebhookService.RetryLater("Refund " + refundId + " came before its top-up payment was added");
            }
            LOG.info("[wallet] refund {} of payment {} is not for a top-up", refundId, paymentId);
            return;
        }
        WalletLedger.Entry e = credit.get();
        long taken = ledger.takeRefund(e.partnerId(), amount, refundKey(paymentId, refundId), "refund:" + paymentId + ":",
                e.availablePaise(), e.topUpId(), "Top-up refunded through Razorpay");
        if (taken > 0) {
            String partnerId = e.partnerId();
            afterCommit.run(() -> {
                notify.notifyUsers(List.of(partnerId), "Top-up refunded",
                        WalletLedger.rupees(taken) + " of a top-up was refunded to you, so it was taken out of your Fonzkart wallet.",
                        "wallet_topup", null);
                notify.notifyUsers(notify.adminIds(), "Top-up refunded",
                        WalletLedger.rupees(taken) + " refunded through Razorpay was taken out of a partner wallet.",
                        "wallet_topup", null);
            });
        }
    }

    /** refund.failed: the money a refund took goes back to the wallet (once). */
    public void applyRefundFailed(JsonNode refund) {
        String refundId = CustomerPayoutService.text(refund.get("id"));
        String paymentId = CustomerPayoutService.text(refund.get("payment_id"));
        if (refundId == null || paymentId == null) {
            return;
        }
        String key = refundKey(paymentId, refundId);
        ledger.byKey(key).ifPresent(taken -> ledger.returnRefund(taken.partnerId(), -taken.availablePaise(), key + ":back",
                taken.topUpId(), "Refund failed: the money is back in the wallet"));
    }

    static String refundKey(String paymentId, String refundId) {
        return "refund:" + paymentId + ":" + refundId;
    }

    private void alertAdmins(String message) {
        afterCommit.run(() -> notify.notifyUsers(notify.adminIds(), "Top-up needs a check", message, "wallet_topup", null));
    }

    /** payment.failed: the top-up shows as failed (a later successful try on the same order still credits it). */
    public void markFailed(String razorpayOrderId, String reason) {
        if (razorpayOrderId == null) {
            return;
        }
        jdbc.update("UPDATE \"WalletTopUp\" SET status = ?, \"failureReason\" = ?, \"updatedAt\" = ? "
                        + "WHERE \"razorpayOrderId\" = ? AND status = ?", FAILED,
                reason == null || reason.isBlank() ? "Payment failed" : reason.length() > 300 ? reason.substring(0, 300) : reason,
                Timestamp.valueOf(JsDates.nowUtc()), razorpayOrderId, CREATED);
    }

    // ------------------------------------------------------------------------------------------------ helpers

    static long wholeRupees(JsonNode input) {
        double value;
        if (input == null || input.isNull()) {
            value = Double.NaN;
        } else if (input.isNumber()) {
            value = input.asDouble();
        } else if (input.isTextual()) {
            try {
                value = Double.parseDouble(input.asText().replace(",", "").replace("₹", "").trim());
            } catch (NumberFormatException e) {
                value = Double.NaN;
            }
        } else {
            value = Double.NaN;
        }
        if (Double.isNaN(value) || Double.isInfinite(value) || value != Math.rint(value)) {
            throw new ActionException(HttpStatus.BAD_REQUEST, "Invalid: Enter a whole amount in rupees");
        }
        return (long) value;
    }

    private Optional<TopUp> one(String sql, Object arg) {
        List<TopUp> found = jdbc.query(sql, this::topUp, arg);
        return found.isEmpty() ? Optional.empty() : Optional.of(found.get(0));
    }

    private TopUp topUp(ResultSet rs, int i) throws SQLException {
        return new TopUp(rs.getString("id"), rs.getString("partnerId"), rs.getLong("amountPaise"), rs.getLong("feePaise"),
                rs.getString("status"), rs.getString("razorpayOrderId"), rs.getString("razorpayPaymentId"),
                rs.getString("method"), rs.getString("failureReason"), WalletLedger.time(rs, "createdAt"),
                WalletLedger.time(rs, "paidAt"));
    }
}
