package in.fonzkart.backend.wallet;

import com.fasterxml.jackson.databind.node.ObjectNode;
import in.fonzkart.backend.order.entity.CustomerOrder;
import in.fonzkart.backend.order.rules.OrderJson;
import in.fonzkart.backend.shared.id.Cuid;
import in.fonzkart.backend.wallet.CustomerPayoutService.Payout;
import in.fonzkart.backend.wallet.WalletLedger.InsufficientBalance;
import java.util.List;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * What an order's changes do to the partner wallet ({@code OrderWorkflow} calls these inside the order change's
 * transaction). The wallet pays an order's customer when the order's partner has instant pay on and the customer chose
 * UPI or a bank transfer; every other order keeps today's flow (the executive pays and marks it paid).
 * <pre>
 *   partner takes it up  hold the price (refused when the wallet is too low: the partner adds money first)
 *   executive assigned   hold the price (refused when the wallet is too low: the partner adds money first)
 *   price approved       hold the approved price instead (refused when too low)
 *   re-routed, failed,
 *   deleted              release the hold
 *   paying the customer  the partner's code by email first (PriceCodes payment code; needsPartnerCode)
 *   picked up            charge the wallet and pay the customer (payout), in the same transaction as the status
 * </pre>
 */
@Component
public class WalletOrderHooks {

    private static final Logger LOG = LoggerFactory.getLogger(WalletOrderHooks.class);
    public static final List<String> ONLINE_METHODS = List.of("upi", "bank_transfer");

    private final WalletLedger ledger;
    private final WalletAccounts accounts;
    private final CustomerPayoutService payouts;
    private final OrderJson json;

    public WalletOrderHooks(WalletLedger ledger, WalletAccounts accounts, CustomerPayoutService payouts, OrderJson json) {
        this.ledger = ledger;
        this.accounts = accounts;
        this.payouts = payouts;
        this.json = json;
    }

    /** The wallet pays this order's customer: instant pay is on for the partner and the customer chose UPI / bank. */
    public boolean covers(String partnerId, ObjectNode answers) {
        String method = CustomerPayoutService.text(answers.get("paymentMethod"));
        // (List.of(...).contains(null) throws: most orders have no payment method in their answers.)
        return partnerId != null && !partnerId.isEmpty() && method != null && ONLINE_METHODS.contains(method)
                && accounts.instantPay(partnerId);
    }

    /**
     * A partner accepts an order: refused when the wallet will pay this customer and cannot hold the price, so the
     * partner tops up first instead of being stuck at "Assign executive".
     */
    public void requireCanHold(String partnerId, CustomerOrder order) {
        if (ledger.isCharged(order.getId()) || !covers(partnerId, json.parseAnswers(order.getAnswers()))) {
            return;
        }
        long needed = order.getPrice() * 100L;
        long available = ledger.balance(partnerId).availablePaise();
        if (available < needed) {
            throw new WalletLedger.InsufficientBalance(needed, available);
        }
    }

    /** An executive was assigned and the order now belongs to {@code partnerId}: hold its price there. */
    public void onExecutiveAssigned(CustomerOrder order, String partnerId, String by) {
        hold(order, partnerId, "executive assigned", by);
    }

    /** A partner took up (accepted) the order: hold its price in their wallet now. */
    public void onTakenUp(CustomerOrder order, String partnerId, String by) {
        hold(order, partnerId, "accepted", by);
    }

    private void hold(CustomerOrder order, String partnerId, String why, String by) {
        if (ledger.isCharged(order.getId())) {
            return;
        }
        boolean covered = covers(partnerId, json.parseAnswers(order.getAnswers()));
        ledger.releaseOrder(order.getId(), covered ? partnerId : null, "Order moved to another partner", by);
        if (covered) {
            ledger.setHold(partnerId, order.getId(), order.getPrice() * 100L,
                    "Held for order " + order.ref() + " (" + why + ")", by);
        }
    }

    /**
     * Whether paying this customer {@code price} from the wallet still waits for the partner's code: the wallet pays
     * this order and has not paid it yet. Refused ({@link InsufficientBalance}) when the hold plus the balance cannot
     * cover the price, so no code goes out for a payment that would fail.
     *
     * @param answers the order's answers as the pickup will save them
     */
    public boolean needsPartnerCode(CustomerOrder order, long price, ObjectNode answers) {
        String partnerId = order.getPartnerId();
        if (price <= 0 || !covers(partnerId, answers) || ledger.isCharged(order.getId())
                || payouts.byOrder(order.getId()).isPresent()) {
            return false;
        }
        long missing = price * 100L - Math.max(0, ledger.heldFor(partnerId, order.getId()));
        if (missing > 0) {
            long available = ledger.balance(partnerId).availablePaise();
            if (available < missing) {
                throw new InsufficientBalance(missing, Math.max(0, available));
            }
        }
        return true;
    }

    /** Where the wallet will send the customer's money, masked ("UPI cu***@okaxis"). */
    public static String destinationOf(ObjectNode answers) {
        return CustomerPayoutService.destinationOf(answers).masked();
    }

    /** A revised price was approved: hold the new price (more, or release the difference). */
    public void onPriceApproved(CustomerOrder order, long price, String by) {
        if (ledger.isCharged(order.getId()) || !covers(order.getPartnerId(), json.parseAnswers(order.getAnswers()))) {
            return;
        }
        ledger.setHold(order.getPartnerId(), order.getId(), price * 100L,
                "Held for order " + order.ref() + " (price changed to " + WalletLedger.rupees(price * 100L) + ")", by);
    }

    /**
     * A failed order came back to its executive: hold its price again when the wallet can. Never stops the restore;
     * without a hold, the pickup charges the wallet directly. Call it OUTSIDE the order's transaction.
     */
    public void onRestored(CustomerOrder order, String by) {
        try {
            onExecutiveAssigned(order, order.getPartnerId(), by);
        } catch (InsufficientBalance e) {
            LOG.info("[wallet] order {} restored without a hold: {}", order.getId(), e.getMessage());
        }
    }

    /** The order was failed, re-routed or deleted: release every hold on it. */
    public void onClosed(String orderId, String note, String by) {
        ledger.releaseOrder(orderId, null, note, by);
    }

    /**
     * The device is being picked up at {@code price}: charge the partner's wallet and record the customer's payout.
     * Returns the order's new answers.payout, or null when the wallet does not pay this order (any hold is then
     * released). Refused (nothing changes, the pickup stays open) when hold plus balance do not cover the price.
     *
     * @param answers the order's answers as the pickup will save them (the customer's payout details)
     */
    public ObjectNode chargeAtPickup(CustomerOrder order, long price, ObjectNode answers, String by) {
        String partnerId = order.getPartnerId();
        Optional<Payout> existing = payouts.byOrder(order.getId());
        if (existing.isPresent()) {
            return payouts.answersNode(existing.get());
        }
        if (!covers(partnerId, answers) || price <= 0) {
            ledger.releaseOrder(order.getId(), null, "Customer not paid from the wallet", by);
            return null;
        }
        String payoutId = Cuid.next();
        ledger.charge(partnerId, order.getId(), price * 100L, payoutId,
                "Paid the customer of order " + order.ref(), by);
        Payout payout = payouts.createAtPickup(order, payoutId, partnerId, price * 100L, answers);
        return payouts.answersNode(payout);
    }

    /** After the pickup committed: tell the customer and send the money (RazorpayX) or ask an admin to. */
    public void afterPickup(String orderId) {
        try {
            payouts.afterPickup(orderId);
        } catch (RuntimeException e) {
            LOG.error("[wallet] payout after pickup of order {} failed", orderId, e);
        }
    }

    /** The order's wallet payout, if the wallet pays its customer. */
    public Optional<Payout> payoutOf(String orderId) {
        return payouts.byOrder(orderId);
    }

    /** "Mark paid" by an admin on a wallet order: the money was transferred by hand. */
    public ObjectNode markPaidByHand(String orderId, String reference, String paidBy) {
        Payout p = payouts.byOrder(orderId).orElseThrow();
        return payouts.answersNode(payouts.markPaidManually(p.id(), reference, paidBy));
    }
}
