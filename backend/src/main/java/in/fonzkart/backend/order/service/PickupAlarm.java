package in.fonzkart.backend.order.service;

import in.fonzkart.backend.order.entity.CustomerOrder;
import in.fonzkart.backend.order.repository.CustomerOrderRepository;
import in.fonzkart.backend.order.rules.OrderStatus;
import in.fonzkart.backend.push.PushService;
import in.fonzkart.backend.shared.text.JsText;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * A new pickup rings on its partners' phones until each of them accepts it or pauses it: the loud push (the honk) is
 * sent again every half minute, for {@link #LIMIT} at most. It stops for everyone once a partner accepts, an executive
 * is assigned, another partner has it, or the order is cancelled. The Partner app shows a full-screen alarm with the
 * honk looping while it rings ({@link #ringing}), with Accept and Pause, and the pushes carry the same two buttons
 * ({@link #CATEGORY}).
 * <p>
 * Kept in memory (one backend instance): a restart stops the ringing; the inbox and the order list still have it.
 */
@Service
public class PickupAlarm {

    /** The notification category the Partner app sets up with Accept and Pause buttons. */
    public static final String CATEGORY = "pickup_alarm";
    static final Duration LIMIT = Duration.ofMinutes(10);

    private static final Logger log = LoggerFactory.getLogger(PickupAlarm.class);

    private record Ring(String title, String body, String type, Instant started, Set<String> partners) {
    }

    private final Map<String, Ring> rings = new ConcurrentHashMap<>();
    private final CustomerOrderRepository orders;
    private final PushService push;

    public PickupAlarm(CustomerOrderRepository orders, PushService push) {
        this.orders = orders;
        this.push = push;
    }

    /** Starts ringing for these partners (the first push has already gone out with the new-order alert). */
    public void ring(String orderId, Collection<String> partnerIds, String title, String body, String type) {
        Set<String> partners = ConcurrentHashMap.newKeySet();
        partnerIds.stream().filter(JsText::truthy).forEach(partners::add);
        if (JsText.truthy(orderId) && !partners.isEmpty()) {
            rings.put(orderId, new Ring(title, body, type, Instant.now(), partners));
        }
    }

    /** This partner pressed Pause: their phone stops ringing for this order (the others keep ringing). */
    public void pause(String orderId, String partnerId) {
        Ring ring = rings.get(orderId);
        if (ring != null) {
            ring.partners().remove(partnerId);
            if (ring.partners().isEmpty()) {
                rings.remove(orderId);
            }
        }
    }

    /** Someone accepted it (or it otherwise needs no more ringing): stops it for everyone. */
    public void stop(String orderId) {
        if (orderId != null) {
            rings.remove(orderId);
        }
    }

    /** What is ringing for this partner now, oldest first: {orderId, title, body}. */
    public List<Map<String, Object>> ringing(String partnerId) {
        List<Map<String, Object>> out = new ArrayList<>();
        rings.entrySet().stream()
                .filter(e -> e.getValue().partners().contains(partnerId) && stillRings(e.getKey(), e.getValue(), partnerId))
                .sorted(Map.Entry.comparingByValue((a, b) -> a.started().compareTo(b.started())))
                .forEach(e -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("orderId", e.getKey());
                    m.put("title", e.getValue().title());
                    m.put("body", e.getValue().body());
                    out.add(m);
                });
        return out;
    }

    /** Every half minute: ring again where it still should, forget the rest. */
    @Scheduled(initialDelay = 30_000, fixedDelay = 30_000)
    public void tick() {
        for (Map.Entry<String, Ring> e : List.copyOf(rings.entrySet())) {
            try {
                String orderId = e.getKey();
                Ring ring = e.getValue();
                List<String> due = ring.partners().stream().filter(p -> stillRings(orderId, ring, p)).toList();
                if (due.isEmpty()) {
                    rings.remove(orderId);
                    continue;
                }
                Map<String, Object> data = Map.of("type", ring.type(), "orderId", orderId, "ring", true);
                push.toStaff(due, ring.title(), ring.body(), data, true, CATEGORY);
            } catch (RuntimeException ex) {
                log.warn("[pickup-alarm] order {}: {}", e.getKey(), ex.getMessage());
            }
        }
    }

    /** Within the time limit, still waiting for a partner, and not someone else's. */
    private boolean stillRings(String orderId, Ring ring, String partnerId) {
        if (Duration.between(ring.started(), Instant.now()).compareTo(LIMIT) > 0) {
            return false;
        }
        Optional<CustomerOrder> order = orders.findById(orderId);
        if (order.isEmpty() || !OrderStatus.PENDING.equals(order.get().getStatus())) {
            return false;
        }
        String owner = order.get().getPartnerId();
        return !JsText.truthy(owner) || Objects.equals(owner, partnerId);
    }
}
