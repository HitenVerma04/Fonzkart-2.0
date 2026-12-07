package in.fonzkart.backend.order.service;

import com.fasterxml.jackson.databind.node.ObjectNode;
import in.fonzkart.backend.order.entity.CustomerOrder;
import in.fonzkart.backend.order.repository.CustomerOrderRepository;
import in.fonzkart.backend.order.repository.OrderPeopleRepository;
import in.fonzkart.backend.order.rules.OrderJson;
import in.fonzkart.backend.order.rules.OrderStatus;
import in.fonzkart.backend.partnercategory.PartnerCategories;
import in.fonzkart.backend.shared.text.JsText;
import in.fonzkart.backend.user.entity.User;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Orders nobody has picked up yet. {@code fonzkart.orders.waiting-alert-minutes} (10) after it was placed, an order
 * without an executive raises one loud alert:
 * <ul>
 *   <li>offered to several partners and none accepted: the admins, those partners' RMs and zonal heads ("route it by
 *   hand"), and the partners themselves once more ("still open");</li>
 *   <li>with a partner but no executive: the admins and the partner's caretakers (partner, RM, zonal head);</li>
 *   <li>no partner covers it: the admins and every RM.</li>
 * </ul>
 * Only orders placed in the last two hours are looked at, so older orders never alert (for example on the first run
 * after a deploy). The alert is recorded in the order's answers ({@code waitingAlertAt}), so it is raised once.
 */
@Service
public class OrderWaitingAlerts {

    private static final Logger LOG = LoggerFactory.getLogger(OrderWaitingAlerts.class);
    static final String ALERTED = "waitingAlertAt";

    private final CustomerOrderRepository orders;
    private final OrderPeopleRepository people;
    private final OrderNotifications notify;
    private final OrderJson json;
    private final TransactionTemplate tx;
    private final int minutes;

    public OrderWaitingAlerts(CustomerOrderRepository orders, OrderPeopleRepository people, OrderNotifications notify,
                              OrderJson json, TransactionTemplate tx,
                              @Value("${fonzkart.orders.waiting-alert-minutes:10}") int minutes) {
        this.orders = orders;
        this.people = people;
        this.notify = notify;
        this.json = json;
        this.tx = tx;
        this.minutes = minutes;
    }

    /** Raises the alerts that are due at {@code now} (UTC); returns how many. */
    public int run(LocalDateTime now) {
        if (minutes <= 0) {
            return 0;
        }
        int raised = 0;
        for (CustomerOrder order : orders.findWaitingForExecutive(now.minusHours(2), now.minusMinutes(minutes))) {
            try {
                if (alert(order.getId(), now)) {
                    raised++;
                }
            } catch (RuntimeException e) {
                LOG.warn("[orders] waiting alert for {} failed: {}", order.getId(), e.getMessage());
            }
        }
        return raised;
    }

    private boolean alert(String orderId, LocalDateTime now) {
        // Claimed under the order's row lock: one alert per order, even with two backends running.
        CustomerOrder order = tx.execute(s -> {
            CustomerOrder current = orders.lockById(orderId).orElse(null);
            if (current == null || JsText.truthy(current.getRiderId())
                    || !OrderStatus.PENDING.equals(current.getStatus())) {
                return null;
            }
            ObjectNode answers = json.parseAnswers(current.getAnswers());
            if (answers.has(ALERTED)) {
                return null;
            }
            answers.put(ALERTED, now.toString());
            current.setAnswers(json.stringify(answers));
            return orders.saveAndFlush(current);
        });
        if (order == null) {
            return false;
        }

        String number = "#" + order.getOrderNumber();
        String where = order.getDevice() + (JsText.truthy(order.getPincode()) ? " in " + order.getPincode() : "");
        String ago = minutes + " minutes";
        Set<String> staff = new LinkedHashSet<>(notify.adminIds());

        if (JsText.truthy(order.getPartnerId())) {
            staff.addAll(notify.caretakers(order.getPartnerId()));
            notify.notifyUsers(new ArrayList<>(staff), "Order waiting for an executive",
                    "Order " + number + " (" + where + ") has had no executive for " + ago + ". Assign one now.",
                    OrderNotifications.ORDER_WAITING, order.getId(), true);
            return true;
        }

        List<User> covering = JsText.truthy(order.getPincode())
                ? people.findPartnersForPincodeAndCategory(order.getPincode(), category(order)) : List.of();
        if (covering.isEmpty()) {
            staff.addAll(notify.caretakers(null));
            notify.notifyUsers(new ArrayList<>(staff), "Order waiting for a partner",
                    "Order " + number + " (" + where + ") was placed " + ago + " ago and no partner covers its pincode. "
                            + "Route it to a partner.", OrderNotifications.ORDER_WAITING, order.getId(), true);
            return true;
        }
        for (User p : covering) {
            if (JsText.truthy(p.getRelationshipManagerId())) {
                staff.add(p.getRelationshipManagerId());
            }
            if (JsText.truthy(p.getManagerId())) {
                staff.add(p.getManagerId());
            }
        }
        notify.notifyUsers(new ArrayList<>(staff), "No partner has accepted",
                "Order " + number + " (" + where + ") was placed " + ago + " ago and no partner has accepted it. "
                        + "Route it to a partner.", OrderNotifications.ORDER_WAITING, order.getId(), true);
        notify.notifyUsers(covering.stream().map(User::getId).filter(id -> !staff.contains(id)).toList(),
                "Pickup still open", "Order " + number + " (" + where + ") is still waiting. Accept it now.",
                OrderNotifications.ORDER_OPEN, order.getId(), true);
        return true;
    }

    /** The order's device category (recorded at booking); phones for orders from before categories. */
    private static String category(CustomerOrder order) {
        String category = PartnerCategories.ofOrderAnswers(order.getAnswers());
        return JsText.truthy(category) ? category : CustomerOrderService.sellCategory(null);
    }
}
