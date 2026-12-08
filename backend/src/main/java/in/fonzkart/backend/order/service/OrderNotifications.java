package in.fonzkart.backend.order.service;

import in.fonzkart.backend.auth.rules.Roles;
import in.fonzkart.backend.order.entity.Notification;
import in.fonzkart.backend.order.repository.NotificationRepository;
import in.fonzkart.backend.order.repository.OrderPeopleRepository;
import in.fonzkart.backend.push.PushService;
import in.fonzkart.backend.shared.id.Cuid;
import in.fonzkart.backend.shared.text.JsText;
import in.fonzkart.backend.shared.time.JsDates;
import in.fonzkart.backend.user.entity.User;
import in.fonzkart.backend.user.repository.UserRepository;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * The notifications of lib/order-workflow.ts (notifyUsers, notifyRider, orderCaretakers) and lib/store.ts → addOrder.
 * Like the original, a failed notification is logged and never fails the order change that caused it.
 * <p>
 * {@link #notifyCustomer} is new: order updates for the customer's inbox in the Customer app ({@code order_update}).
 * <p>
 * Loud notifications ({@code loud = true}) honk on the phone (PushService): a new order for partners and admins, a new
 * pickup for an executive, an order nobody has taken. The types below are written only by this backend (the website
 * never had them), so the parity tests leave them out like {@code order_update}.
 */
@Service
public class OrderNotifications {

    public static final String CUSTOMER_UPDATE = "order_update";
    /** An order offered to every partner covering its pincode: the first to accept gets it. */
    public static final String ORDER_OPEN = "order_open";
    /** Progress on a partner's order: picked up, delivered to the hub. */
    public static final String ORDER_PROGRESS = "order_progress";
    /** An order still waiting for a partner or an executive (OrderWaitingAlerts). */
    public static final String ORDER_WAITING = "order_waiting";
    /** The types only this backend writes. */
    public static final java.util.List<String> BACKEND_ONLY_TYPES = java.util.List.of(CUSTOMER_UPDATE, ORDER_OPEN,
            ORDER_PROGRESS, ORDER_WAITING);

    private static final Logger log = LoggerFactory.getLogger(OrderNotifications.class);

    private final NotificationRepository notifications;
    private final OrderPeopleRepository people;
    private final UserRepository users;
    private final PushService push;

    public OrderNotifications(NotificationRepository notifications, OrderPeopleRepository people, UserRepository users,
                              PushService push) {
        this.notifications = notifications;
        this.people = people;
        this.users = users;
        this.push = push;
    }

    /** notifyUsers(userIds, title, message, type, orderId): one notification per distinct id. */
    public void notifyUsers(List<String> userIds, String title, String message, String type, String orderId) {
        notifyUsers(userIds, title, message, type, orderId, false);
    }

    /** The same; {@code loud}: the phones honk. */
    public void notifyUsers(List<String> userIds, String title, String message, String type, String orderId,
                            boolean loud) {
        notifyUsers(userIds, title, message, type, orderId, loud, null);
    }

    /** The same; {@code category}: the push shows that category's buttons (PickupAlarm: Accept / Pause). */
    public void notifyUsers(List<String> userIds, String title, String message, String type, String orderId,
                            boolean loud, String category) {
        Set<String> ids = new LinkedHashSet<>();
        for (String id : userIds) {
            if (JsText.truthy(id)) {
                ids.add(id);
            }
        }
        try {
            for (String userId : ids) {
                notifications.save(Notification.create(Cuid.next(), userId, null, null, title, message, type, orderId,
                        JsDates.nowUtc()));
            }
        } catch (RuntimeException e) {
            log.error("Order notification failed: {}", e.getMessage());
        }
        push.toStaff(ids, title, message, data(type, orderId), loud, category);
    }

    /** notifyRider(riderId, ...): nothing when there is no executive. */
    public void notifyRider(String riderId, String title, String message, String type, String orderId) {
        notifyRider(riderId, title, message, type, orderId, false);
    }

    /** The same; {@code loud}: the executive's phone honks. */
    public void notifyRider(String riderId, String title, String message, String type, String orderId, boolean loud) {
        if (!JsText.truthy(riderId)) {
            return;
        }
        try {
            notifications.save(Notification.create(Cuid.next(), null, null, riderId, title, message, type, orderId,
                    JsDates.nowUtc()));
        } catch (RuntimeException e) {
            log.error("Rider notification failed: {}", e.getMessage());
        }
        push.toRider(riderId, title, message, data(type, orderId), loud);
    }

    /**
     * A broadcast to everyone with a role (addOrder's "New Order Placed" for ADMIN): one row in the role's inbox on
     * the website. No phone push: the caller pushes to those people itself (addOrder already notifies every admin by
     * name, so a push here would reach their phones twice).
     */
    public void notifyRole(String role, String title, String message, String type, String orderId) {
        notifications.save(Notification.create(Cuid.next(), null, role, null, title, message, type, orderId,
                JsDates.nowUtc()));
    }

    /** What the app needs to open the right screen when the notification is tapped. */
    private static Map<String, Object> data(String type, String orderId) {
        Map<String, Object> data = new HashMap<>();
        if (JsText.truthy(type)) {
            data.put("type", type);
        }
        if (JsText.truthy(orderId)) {
            data.put("orderId", orderId);
        }
        return data;
    }

    /** An update for the customer's own inbox (Customer app). Never fails the order change. */
    public void notifyCustomer(String userId, String title, String message, String orderId) {
        if (!JsText.truthy(userId)) {
            return;
        }
        try {
            notifications.save(Notification.create(Cuid.next(), userId, null, null, title, message, CUSTOMER_UPDATE,
                    orderId, JsDates.nowUtc()));
        } catch (RuntimeException e) {
            log.error("Customer notification failed: {}", e.getMessage());
        }
        push.toCustomer(userId, title, message, data(CUSTOMER_UPDATE, orderId));
    }

    /** orderCaretakers(partnerId): the partner, the partner's RM and zonal head; all RMs when unrouted. */
    public List<String> caretakers(String partnerId) {
        if (JsText.truthy(partnerId)) {
            Optional<User> partner = users.findById(partnerId);
            if (partner.isPresent()) {
                List<String> ids = new ArrayList<>();
                for (String id : new String[]{partner.get().getId(), partner.get().getRelationshipManagerId(),
                        partner.get().getManagerId()}) {
                    if (JsText.truthy(id)) {
                        ids.add(id);
                    }
                }
                return ids;
            }
        }
        return people.findByRoleIn(List.of(Roles.RELATIONSHIP_MANAGER)).stream().map(User::getId).toList();
    }

    /** adminIds(): every SUPER_ADMIN and ADMIN account. */
    public List<String> adminIds() {
        return people.findByRoleIn(List.of(Roles.SUPER_ADMIN, Roles.ADMIN)).stream().map(User::getId).toList();
    }
}
