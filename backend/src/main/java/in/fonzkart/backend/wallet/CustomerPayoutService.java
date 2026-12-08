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
import in.fonzkart.backend.wallet.RazorpayClient.RazorpayException;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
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

    private static final Logger LOG = LoggerFactory.getLogger(CustomerPayoutService.class);
    private static final JsonNodeFactory F = JsonNodeFactory.instance;

    public record Payout(String id, String orderId, String partnerId, String customerId, long amountPaise, String method,
                         String destination, String mode, String status, int attempts, String razorpayPayoutId,
                         String utr, String failureReason, String paidBy, LocalDateTime createdAt,
                         LocalDateTime updatedAt, LocalDateTime paidAt, Integer orderNumber, String device,
                         String orderRef) {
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

    public CustomerPayoutService(JdbcTemplate jdbc, TransactionTemplate tx, RazorpayClient razorpay,
                                 WalletProperties props, CustomerOrderRepository orders, UserRepository users,
                                 OrderJson json, OrderNotifications notify) {
        this.jdbc = jdbc;
        this.tx = tx;
        this.razorpay = razorpay;
        this.props = props;
        this.orders = orders;
        this.users = users;
        this.json = json;
        this.notify = notify;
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
     * Sends a payout through RazorpayX (only in status sending). The idempotency key is the payout and its attempt, so
     * sending again after a timeout returns the payout RazorpayX already made instead of paying twice.
     */
    public void send(String payoutId) {
        Payout p = byId(payoutId).orElse(null);
        if (p == null || !MODE_RAZORPAYX.equals(p.mode()) || !SENDING.equals(p.status())) {
            return;
        }
        if (!props.razorpayXOn()) {
            fail(p, "RazorpayX is not set up; transfer by hand", false);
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
        try {
            JsonNode res = razorpay.createPayout(payoutBody(p, order, answers, d), p.id() + "-" + p.attempts());
            applyRazorpayPayout(res);
        } catch (RazorpayException e) {
            if (e.refused()) {
                fail(p, "RazorpayX refused the payout: " + e.getMessage(), false);
            } else {
                // Unknown outcome: stay "sending"; WalletJobs sends again with the same idempotency key.
                LOG.warn("[wallet] payout {} not confirmed yet: {}", p.id(), e.getMessage());
                jdbc.update("UPDATE \"CustomerPayout\" SET \"failureReason\" = ?, \"updatedAt\" = ? WHERE id = ? AND status = ?",
                        "Waiting for RazorpayX: " + e.getMessage(), Timestamp.valueOf(JsDates.nowUtc()), p.id(), SENDING);
            }
        } catch (RuntimeException e) {
            LOG.error("[wallet] payout {} could not be sent", p.id(), e);
        }
    }

    /**
     * A RazorpayX payout entity (create response, fetch, or a payout.* webhook): processed → paid; failed, reversed,
     * rejected, cancelled → failed; anything else keeps it sending. Paid stays paid, except a reversal.
     */
    public void applyRazorpayPayout(JsonNode entity) {
        if (entity == null || !entity.isObject()) {
            return;
        }
        String razorpayId = text(entity.get("id"));
        String reference = text(entity.get("reference_id"));
        Optional<Payout> found = notBlank(reference) ? byId(reference) : Optional.empty();
        if (found.isEmpty() && notBlank(razorpayId)) {
            found = one("p.\"razorpayPayoutId\" = ?", razorpayId);
        }
        if (found.isEmpty()) {
            return; // not one of ours
        }
        Payout p = found.get();
        String status = text(entity.get("status"));
        if (notBlank(razorpayId) && !razorpayId.equals(p.razorpayPayoutId())) {
            jdbc.update("UPDATE \"CustomerPayout\" SET \"razorpayPayoutId\" = ?, \"updatedAt\" = ? WHERE id = ?",
                    razorpayId, Timestamp.valueOf(JsDates.nowUtc()), p.id());
        }
        if ("processed".equals(status)) {
            if (SENDING.equals(p.status()) || FAILED.equals(p.status())) {
                finishPaid(p.id(), text(entity.get("utr")), PAID_BY_WALLET);
            }
        } else if (List.of("failed", "reversed", "rejected", "cancelled").contains(status)) {
            boolean reversal = "reversed".equals(status);
            if (SENDING.equals(p.status()) || (reversal && PAID.equals(p.status()))) {
                String why = text(entity.path("status_details").get("description"));
                if (!notBlank(why)) {
                    why = text(entity.get("failure_reason"));
                }
                fail(p, "RazorpayX payout " + status + (notBlank(why) ? ": " + why : ""), true);
            }
        }
    }

    // ------------------------------------------------------------------------------------------------ admin

    /** An admin transferred the money by hand (status due or failed) and gives the UTR. */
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
        if (SENDING.equals(p.status())) {
            throw new ActionException(HttpStatus.BAD_REQUEST,
                    "Invalid: RazorpayX is still sending this payout; wait for it to finish or fail");
        }
        finishPaid(p.id(), reference, paidBy);
        return byId(payoutId).orElseThrow();
    }

    /** Sends a failed payout through RazorpayX again (a new attempt, so a new idempotency key). */
    public Payout retry(String payoutId) {
        Payout p = byId(payoutId).orElseThrow(() -> new ActionException(HttpStatus.NOT_FOUND, "Payout not found"));
        if (!props.razorpayXOn()) {
            throw new ActionException(HttpStatus.BAD_REQUEST, "Invalid: RazorpayX is not set up; transfer by hand and enter the UTR");
        }
        if (!FAILED.equals(p.status()) && !DUE.equals(p.status())) {
            throw new ActionException(HttpStatus.BAD_REQUEST, "Invalid: Only a failed or due payout can be sent again");
        }
        int updated = jdbc.update("UPDATE \"CustomerPayout\" SET status = ?, mode = ?, attempts = attempts + 1, "
                        + "\"razorpayPayoutId\" = NULL, \"failureReason\" = NULL, \"updatedAt\" = ? WHERE id = ? AND status = ?",
                SENDING, MODE_RAZORPAYX, Timestamp.valueOf(JsDates.nowUtc()), p.id(), p.status());
        if (updated == 1) {
            writeOrderPayout(p.orderId(), byId(p.id()).orElseThrow());
            send(p.id());
        }
        return byId(payoutId).orElseThrow();
    }

    /** WalletJobs: payouts still sending — send again (same key) or ask RazorpayX how they went. */
    public void recheckSending(int olderThanMinutes) {
        LocalDateTime before = JsDates.nowUtc().minusMinutes(olderThanMinutes);
        List<Payout> stuck = jdbc.query(select() + " WHERE p.status = ? AND p.mode = ? AND p.\"updatedAt\" < ?",
                this::payout, SENDING, MODE_RAZORPAYX, Timestamp.valueOf(before));
        for (Payout p : stuck) {
            try {
                if (p.razorpayPayoutId() == null) {
                    send(p.id());
                } else {
                    applyRazorpayPayout(razorpay.fetchPayout(p.razorpayPayoutId()));
                    jdbc.update("UPDATE \"CustomerPayout\" SET \"updatedAt\" = ? WHERE id = ? AND status = ?",
                            Timestamp.valueOf(JsDates.nowUtc()), p.id(), SENDING);
                }
            } catch (RuntimeException e) {
                LOG.warn("[wallet] recheck of payout {} failed: {}", p.id(), e.getMessage());
            }
        }
    }

    // ------------------------------------------------------------------------------------------------ helpers

    private void finishPaid(String payoutId, String utr, String paidBy) {
        Payout paid = tx.execute(s -> {
            LocalDateTime now = JsDates.nowUtc();
            int updated = jdbc.update("UPDATE \"CustomerPayout\" SET status = ?, utr = ?, \"paidBy\" = ?, \"paidAt\" = ?, "
                            + "\"failureReason\" = NULL, \"updatedAt\" = ? WHERE id = ? AND status <> ?",
                    PAID, utr, paidBy, Timestamp.valueOf(now), Timestamp.valueOf(now), payoutId, PAID);
            if (updated == 0) {
                return null;
            }
            Payout p = byId(payoutId).orElseThrow();
            writeOrderPayout(p.orderId(), p);
            return p;
        });
        if (paid != null) {
            notify.notifyCustomer(paid.customerId(), "Payment sent",
                    WalletLedger.rupees(paid.amountPaise()) + " was sent to " + paid.destination()
                            + (notBlank(paid.utr()) ? " (UTR " + paid.utr() + ")" : "") + ".", paid.orderId());
        }
    }

    private void fail(Payout p, String reason, boolean tellPeople) {
        boolean changed = Boolean.TRUE.equals(tx.execute(s -> {
            int updated = jdbc.update("UPDATE \"CustomerPayout\" SET status = ?, \"failureReason\" = ?, \"updatedAt\" = ? "
                    + "WHERE id = ? AND status = ?", FAILED, reason, Timestamp.valueOf(JsDates.nowUtc()), p.id(), p.status());
            if (updated == 1) {
                writeOrderPayout(p.orderId(), byId(p.id()).orElseThrow());
            }
            return updated == 1;
        }));
        if (changed) {
            CustomerOrder order = orders.findById(p.orderId()).orElse(null);
            List<String> people = new ArrayList<>(notify.adminIds());
            if (tellPeople) {
                people.addAll(notify.caretakers(p.partnerId()));
            }
            notify.notifyUsers(people, "Customer payout failed",
                    "Order " + number(order) + ": " + WalletLedger.rupees(p.amountPaise()) + " to " + p.destination()
                            + " did not go through (" + reason + "). Retry it or transfer by hand in Wallets → Payouts.",
                    "wallet_payout", p.orderId());
        }
    }

    /** answers.payout = the payout's state (only the answers column and updatedAt are written). */
    private void writeOrderPayout(String orderId, Payout p) {
        tx.executeWithoutResult(s -> orders.findById(orderId).ifPresent(order -> {
            ObjectNode answers = json.parseAnswers(order.getAnswers());
            answers.set("payout", answersNode(p));
            order.setAnswers(json.stringify(answers));
            order.touch(JsDates.nowUtc());
            orders.saveAndFlush(order);
        }));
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
        body.put("reference_id", p.id());
        body.put("narration", "Fonzkart device sale"); // on the customer's statement: no order ID
        ObjectNode notes = body.putObject("notes");
        notes.put("orderId", order.getId());
        notes.put("partnerId", p.partnerId());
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
                orderNumber == null ? null : OrderRefs.display(rs.getString("orderAnswers"), orderNumber));
    }

    private static String number(CustomerOrder order) {
        return order == null ? "#?" : order.ref();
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
