package in.fonzkart.backend.wallet;

import com.fasterxml.jackson.databind.JsonNode;
import in.fonzkart.backend.auth.rules.Roles;
import in.fonzkart.backend.auth.rules.StaffAccess;
import in.fonzkart.backend.auth.rules.StaffAccess.Staff;
import in.fonzkart.backend.auth.session.SessionPayload;
import in.fonzkart.backend.order.entity.CustomerOrder;
import in.fonzkart.backend.order.repository.CustomerOrderRepository;
import in.fonzkart.backend.order.repository.OrderPeopleRepository;
import in.fonzkart.backend.order.rules.OrderJson;
import in.fonzkart.backend.order.rules.OrderStatus;
import in.fonzkart.backend.shared.time.JsDates;
import in.fonzkart.backend.shared.web.ActionException;
import in.fonzkart.backend.user.entity.User;
import in.fonzkart.backend.user.repository.UserRepository;
import in.fonzkart.backend.wallet.CustomerPayoutService.Destination;
import in.fonzkart.backend.wallet.CustomerPayoutService.Payout;
import in.fonzkart.backend.wallet.WalletLedger.Balance;
import in.fonzkart.backend.wallet.WalletLedger.Entry;
import in.fonzkart.backend.wallet.WalletLedger.Hold;
import in.fonzkart.backend.wallet.WalletLedger.PartnerBalance;
import in.fonzkart.backend.wallet.WalletTopUpService.TopUp;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * The wallet screens: a partner's own wallet (Partner app, website admin for partners) and the admins' view of every
 * wallet and customer payout (Admin app, website admin). Amounts are rupees (paise / 100). Admins only for the
 * overview, adjustments, instant pay and payouts: money is moved by Fonzkart, not by zonal heads or RMs.
 */
@Service
public class WalletService {

    private static final Logger LOG = LoggerFactory.getLogger(WalletService.class);
    static final List<String> OPEN_PAYOUTS = List.of(CustomerPayoutService.DUE, CustomerPayoutService.FAILED,
            CustomerPayoutService.SENDING);

    private final StaffAccess staffAccess;
    private final WalletLedger ledger;
    private final WalletAccounts accounts;
    private final WalletTopUpService topUps;
    private final CustomerPayoutService payouts;
    private final WalletOrderHooks hooks;
    private final WalletProperties props;
    private final UserRepository users;
    private final OrderPeopleRepository people;
    private final CustomerOrderRepository orders;
    private final OrderJson json;
    private final RazorpayWebhookService webhooks;

    public WalletService(StaffAccess staffAccess, WalletLedger ledger, WalletAccounts accounts, WalletTopUpService topUps,
                         CustomerPayoutService payouts, WalletOrderHooks hooks, WalletProperties props,
                         UserRepository users, OrderPeopleRepository people, CustomerOrderRepository orders,
                         OrderJson json, RazorpayWebhookService webhooks) {
        this.staffAccess = staffAccess;
        this.ledger = ledger;
        this.accounts = accounts;
        this.topUps = topUps;
        this.payouts = payouts;
        this.hooks = hooks;
        this.props = props;
        this.users = users;
        this.people = people;
        this.orders = orders;
        this.json = json;
        this.webhooks = webhooks;
    }

    // ------------------------------------------------------------------------------------------------ partner

    /** GET /api/wallet: the signed-in partner's wallet. */
    public Map<String, Object> mine(Optional<SessionPayload> session) {
        Staff partner = staffAccess.requireRole(session, List.of(Roles.PARTNER));
        return walletView(partner.id(), false);
    }

    /** POST /api/wallet/topups {amount}: starts a top-up; the app opens checkoutUrl. */
    public Map<String, Object> startTopUp(Optional<SessionPayload> session, JsonNode amount) {
        Staff partner = staffAccess.requireRole(session, List.of(Roles.PARTNER));
        return topUpView(topUps.create(partner.id(), amount));
    }

    /** GET /api/wallet/topups/{id}: one of the partner's own top-ups. */
    public Map<String, Object> myTopUp(Optional<SessionPayload> session, String id) {
        Staff partner = staffAccess.requireRole(session, List.of(Roles.PARTNER));
        TopUp t = topUps.byId(id).filter(x -> x.partnerId().equals(partner.id()))
                .orElseThrow(() -> new ActionException(HttpStatus.NOT_FOUND, "Top-up not found"));
        return topUpView(t);
    }

    // ------------------------------------------------------------------------------------------------ admins

    /** GET /api/staff/wallets: every partner with its balance and instant pay setting. */
    public Map<String, Object> overview(Optional<SessionPayload> session) {
        staffAccess.requireRole(session, StaffAccess.ADMINS);
        Map<String, PartnerBalance> balances = ledger.balances();
        Map<String, Boolean> instant = accounts.all();
        List<Map<String, Object>> partners = new ArrayList<>();
        long available = 0;
        long held = 0;
        for (User p : people.findAllPartnersByName()) {
            PartnerBalance b = balances.get(p.getId());
            Map<String, Object> m = partnerSummary(p);
            m.put("available", rupees(b == null ? 0 : b.availablePaise()));
            m.put("held", rupees(b == null ? 0 : b.heldPaise()));
            m.put("heldOrders", b == null ? 0 : b.heldOrders());
            m.put("lastEntryAt", b == null || b.lastEntryAt() == null ? null : JsDates.toIsoString(b.lastEntryAt()));
            m.put("instantPay", instant.getOrDefault(p.getId(), false));
            partners.add(m);
            if (b != null) {
                available += b.availablePaise();
                held += b.heldPaise();
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("partners", partners);
        out.put("totals", Map.of("available", rupees(available), "held", rupees(held)));
        // Payouts an admin has to finish (sending ones finish by themselves).
        out.put("openPayouts", payouts.list(null, List.of(CustomerPayoutService.DUE, CustomerPayoutService.FAILED), 500).size());
        // Payouts stopped until an admin checks them at RazorpayX, and Razorpay events that could not be applied.
        out.put("payoutsToCheck", payouts.needingReview(500).size());
        out.put("deadWebhookEvents", webhooks.count(RazorpayWebhookService.DEAD));
        out.put("settings", settings());
        return out;
    }

    /** GET /api/staff/wallets/{partnerId}: one partner's wallet as the partner sees it, plus who they are. */
    public Map<String, Object> partnerWallet(Optional<SessionPayload> session, String partnerId) {
        staffAccess.requireRole(session, StaffAccess.ADMINS);
        User partner = requirePartner(partnerId);
        Map<String, Object> out = walletView(partner.getId(), true);
        out.put("partner", partnerSummary(partner));
        return out;
    }

    /** POST /api/staff/wallets/{partnerId}/instant-pay {on} */
    public Map<String, Object> setInstantPay(Optional<SessionPayload> session, String partnerId, boolean on) {
        Staff admin = staffAccess.requireRole(session, StaffAccess.ADMINS);
        requirePartner(partnerId);
        accounts.setInstantPay(partnerId, on, admin.role() + ":" + admin.id());
        return Map.of("success", true, "instantPay", on);
    }

    /** POST /api/staff/wallets/{partnerId}/adjust {amount (rupees, + adds / − takes), note} */
    public Map<String, Object> adjust(Optional<SessionPayload> session, String partnerId, JsonNode amount, String note) {
        Staff admin = staffAccess.requireRole(session, StaffAccess.ADMINS);
        requirePartner(partnerId);
        long rupees = WalletTopUpService.wholeRupees(amount);
        if (rupees == 0) {
            throw new ActionException(HttpStatus.BAD_REQUEST, "Invalid: Enter an amount other than zero");
        }
        String reason = note == null ? "" : note.trim();
        if (reason.isEmpty()) {
            throw new ActionException(HttpStatus.BAD_REQUEST, "Invalid: Say why the balance is corrected");
        }
        ledger.adjust(partnerId, rupees * 100, reason, admin.role() + ":" + admin.id());
        Balance b = ledger.balance(partnerId);
        return Map.of("success", true, "available", rupees(b.availablePaise()), "held", rupees(b.heldPaise()));
    }

    /** GET /api/staff/wallets/payouts?status=open|paid|all: customer payouts, with the full details to transfer by hand. */
    public List<Map<String, Object>> payoutList(Optional<SessionPayload> session, String status) {
        staffAccess.requireRole(session, StaffAccess.ADMINS);
        List<String> statuses = "paid".equals(status) ? List.of(CustomerPayoutService.PAID)
                : "all".equals(status) ? List.of() : OPEN_PAYOUTS;
        List<Payout> list = "review".equals(status) ? payouts.needingReview(200) : payouts.list(null, statuses, 200);
        Map<String, User> partners = byId(list.stream().map(Payout::partnerId).toList());
        Map<String, User> customers = byId(list.stream().map(Payout::customerId).filter(x -> x != null).toList());
        Map<String, CustomerOrder> orderById = orders.findAllById(list.stream().map(Payout::orderId).distinct().toList())
                .stream().collect(Collectors.toMap(CustomerOrder::getId, Function.identity()));
        List<Map<String, Object>> out = new ArrayList<>();
        for (Payout p : list) {
            Map<String, Object> m = payoutView(p);
            User partner = partners.get(p.partnerId());
            User customer = p.customerId() == null ? null : customers.get(p.customerId());
            m.put("partnerName", partner == null ? null : partner.getName());
            m.put("customerName", customer == null ? null : customer.getName());
            CustomerOrder order = orderById.get(p.orderId());
            if (order != null) {
                Destination d = CustomerPayoutService.destinationOf(json.parseAnswers(order.getAnswers()));
                Map<String, Object> details = new LinkedHashMap<>();
                details.put("upiId", d.upiId());
                details.put("bankAccount", d.bankAccount());
                details.put("ifsc", d.ifsc());
                details.put("accountName", d.accountName());
                m.put("details", details);
            }
            out.add(m);
        }
        return out;
    }

    /** POST /api/staff/wallets/payouts/{id}/paid {reference}: transferred by hand. */
    public Map<String, Object> payoutPaid(Optional<SessionPayload> session, String id, String reference) {
        Staff admin = staffAccess.requireRole(session, StaffAccess.ADMINS);
        String name = admin.user().getName() == null || admin.user().getName().isBlank() ? admin.role() : admin.user().getName();
        return Map.of("success", true, "payout", payoutView(payouts.markPaidManually(id, reference, name)));
    }

    /** POST /api/staff/wallets/payouts/{id}/retry: send again through RazorpayX. */
    public Map<String, Object> payoutRetry(Optional<SessionPayload> session, String id) {
        staffAccess.requireRole(session, StaffAccess.ADMINS);
        return Map.of("success", true, "payout", payoutView(payouts.retry(id)));
    }

    /** GET /api/staff/wallets/webhook-events?status=open|dead|retry: Razorpay events in the retry queue (no bodies). */
    public List<Map<String, Object>> webhookEvents(Optional<SessionPayload> session, String status) {
        staffAccess.requireRole(session, StaffAccess.ADMINS);
        List<String> statuses = RazorpayWebhookService.DEAD.equals(status) || RazorpayWebhookService.RETRY.equals(status)
                ? List.of(status) : List.of();
        return webhooks.queued(statuses, 200).stream().map(e -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("eventId", e.eventId());
            m.put("event", e.event());
            m.put("status", e.status());
            m.put("attempts", e.attempts());
            m.put("lastError", e.lastError());
            m.put("receivedAt", time(e.receivedAt()));
            m.put("nextAttemptAt", time(e.nextAttemptAt()));
            m.put("updatedAt", time(e.updatedAt()));
            return m;
        }).toList();
    }

    /** POST /api/staff/wallets/webhook-events/{eventId}/retry: apply it again now. */
    public Map<String, Object> webhookEventRetry(Optional<SessionPayload> session, String eventId) {
        staffAccess.requireRole(session, StaffAccess.ADMINS);
        return Map.of("success", true, "applied", webhooks.retryNow(eventId));
    }

    /** POST /api/staff/wallets/webhook-events/{eventId}/dismiss: needs nothing more. */
    public Map<String, Object> webhookEventDismiss(Optional<SessionPayload> session, String eventId) {
        staffAccess.requireRole(session, StaffAccess.ADMINS);
        webhooks.dismiss(eventId);
        return Map.of("success", true);
    }

    // ------------------------------------------------------------------------------------------------ upkeep

    /**
     * Releases holds that no longer belong to an open pickup of that partner (order deleted, failed, re-routed, picked
     * up, back to unassigned, or no longer paid from the wallet). WalletJobs runs it every few minutes.
     *
     * @return the number of holds released
     */
    public int releaseStaleHolds() {
        int released = 0;
        for (Hold h : ledger.holds(null)) {
            if (h.heldPaise() <= 0) {
                continue;
            }
            CustomerOrder order = orders.findById(h.orderId()).orElse(null);
            String status = order == null ? "" : OrderStatus.normalize(order.getStatus());
            boolean open = order != null && h.partnerId().equals(order.getPartnerId())
                    && (OrderStatus.ASSIGNED.equals(status) || OrderStatus.PRICE_REVIEW.equals(status))
                    && hooks.covers(h.partnerId(), json.parseAnswers(order.getAnswers()));
            if (!open) {
                try {
                    ledger.setHold(h.partnerId(), h.orderId(), 0, "Pickup no longer open", "system");
                    released++;
                } catch (RuntimeException e) {
                    LOG.warn("[wallet] could not release hold on order {}: {}", h.orderId(), e.getMessage());
                }
            }
        }
        return released;
    }

    // ------------------------------------------------------------------------------------------------ views

    private Map<String, Object> walletView(String partnerId, boolean forAdmin) {
        Balance b = ledger.balance(partnerId);
        List<Hold> holds = ledger.holds(partnerId).stream().filter(h -> h.heldPaise() > 0).toList();
        Map<String, CustomerOrder> held = orders.findAllById(holds.stream().map(Hold::orderId).toList()).stream()
                .collect(Collectors.toMap(CustomerOrder::getId, Function.identity()));
        List<Payout> recentPayouts = payouts.list(partnerId, List.of(), 50);
        Map<String, Payout> payoutById = recentPayouts.stream().collect(Collectors.toMap(Payout::id, Function.identity()));

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("partnerId", partnerId);
        out.put("available", rupees(b.availablePaise()));
        out.put("held", rupees(b.heldPaise()));
        out.put("instantPay", accounts.instantPay(partnerId));
        out.put("holds", holds.stream().map(h -> {
            CustomerOrder o = held.get(h.orderId());
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("orderId", h.orderId());
            m.put("orderNumber", o == null ? null : o.getOrderNumber());
            m.put("orderRef", o == null ? null : o.ref());
            m.put("device", o == null ? null : o.getDevice());
            m.put("amount", rupees(h.heldPaise()));
            return m;
        }).toList());
        out.put("entries", ledger.entries(partnerId, 100, 0).stream().map(e -> entryView(e, payoutById, forAdmin)).toList());
        out.put("topUps", topUps.recent(partnerId, 10).stream().map(this::topUpView).toList());
        out.put("payouts", recentPayouts.stream().map(this::payoutView).toList());
        out.put("settings", settings());
        return out;
    }

    private Map<String, Object> entryView(Entry e, Map<String, Payout> payoutById, boolean forAdmin) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", e.id());
        m.put("kind", e.kind());
        // What the entry did to the partner's money: a top-up adds, a debit spends; holds only move money aside.
        m.put("available", rupees(e.availablePaise()));
        m.put("held", rupees(e.heldPaise()));
        m.put("amount", rupees(e.availablePaise() + e.heldPaise()));
        m.put("orderId", e.orderId());
        m.put("orderNumber", e.orderNumber());
        m.put("orderRef", e.orderRef());
        m.put("device", e.device());
        m.put("note", e.note());
        m.put("createdAt", e.createdAt() == null ? null : JsDates.toIsoString(e.createdAt()));
        if (forAdmin) {
            m.put("createdBy", e.createdBy());
        }
        Payout p = e.payoutId() == null ? null : payoutById.get(e.payoutId());
        if (p != null) {
            m.put("payout", payoutView(p));
        }
        return m;
    }

    private Map<String, Object> topUpView(TopUp t) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", t.id());
        m.put("amount", rupees(t.amountPaise()));
        m.put("status", t.status());
        m.put("method", t.method());
        m.put("failureReason", t.failureReason());
        m.put("createdAt", t.createdAt() == null ? null : JsDates.toIsoString(t.createdAt()));
        m.put("paidAt", t.paidAt() == null ? null : JsDates.toIsoString(t.paidAt()));
        m.put("checkoutUrl", WalletTopUpService.CREATED.equals(t.status()) && t.razorpayOrderId() != null
                ? topUps.checkoutUrl(t.id()) : null);
        return m;
    }

    private Map<String, Object> payoutView(Payout p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", p.id());
        m.put("orderId", p.orderId());
        m.put("orderNumber", p.orderNumber());
        m.put("orderRef", p.orderRef());
        m.put("device", p.device());
        m.put("partnerId", p.partnerId());
        m.put("amount", rupees(p.amountPaise()));
        m.put("method", p.method());
        m.put("destination", p.destination());
        m.put("mode", p.mode());
        m.put("status", p.status());
        m.put("attempts", p.attempts());
        m.put("utr", p.utr());
        m.put("failureReason", p.failureReason());
        // Set when RazorpayX's answer is unknown or does not match: nothing more is sent until an admin checks it.
        m.put("needsReview", p.reviewReason() != null);
        m.put("reviewReason", p.reviewReason());
        m.put("razorpayStatus", p.razorpayStatus());
        m.put("paidBy", p.paidBy());
        m.put("createdAt", time(p.createdAt()));
        m.put("paidAt", time(p.paidAt()));
        return m;
    }

    private Map<String, Object> settings() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("minTopUp", props.minTopUp());
        m.put("maxTopUp", props.maxTopUp());
        m.put("topUpsOn", props.topUpsOn());
        m.put("instantPayouts", props.razorpayXOn());
        m.put("testMode", props.testMode());
        return m;
    }

    private Map<String, Object> partnerSummary(User p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", p.getId());
        m.put("name", p.getName());
        m.put("email", p.getEmail());
        m.put("phone", p.getPhone());
        return m;
    }

    private User requirePartner(String partnerId) {
        User partner = partnerId == null ? null : users.findById(partnerId).orElse(null);
        if (partner == null || !Roles.PARTNER.equals(partner.getRole())) {
            throw new ActionException(HttpStatus.NOT_FOUND, "Partner not found");
        }
        return partner;
    }

    private Map<String, User> byId(List<String> ids) {
        List<String> distinct = ids.stream().distinct().toList();
        return distinct.isEmpty() ? Map.of()
                : users.findAllById(distinct).stream().collect(Collectors.toMap(User::getId, Function.identity()));
    }

    private static String time(LocalDateTime t) {
        return t == null ? null : JsDates.toIsoString(t);
    }

    /** Paise as rupees for the screens (₹1,250.50 → 1250.5). */
    static double rupees(long paise) {
        return paise / 100.0;
    }
}
