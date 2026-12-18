package in.fonzkart.backend.order.service;

import in.fonzkart.backend.order.rules.OrderJson;
import in.fonzkart.backend.shared.time.JsDates;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

/** Every minute: the alerts for orders still waiting for a partner or an executive. Off with {@code fonzkart.orders.jobs=false}. */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "fonzkart.orders.jobs", havingValue = "true", matchIfMissing = true)
public class OrderJobs {

    private static final Logger LOG = LoggerFactory.getLogger(OrderJobs.class);
    private final OrderWaitingAlerts waiting;
    private final CustomerOrderService customerOrders;
    private final in.fonzkart.backend.order.repository.CustomerOrderRepository orders;
    private final OrderJson json;

    public OrderJobs(OrderWaitingAlerts waiting, CustomerOrderService customerOrders,
                     in.fonzkart.backend.order.repository.CustomerOrderRepository orders, OrderJson json) {
        this.waiting = waiting;
        this.customerOrders = customerOrders;
        this.orders = orders;
        this.json = json;
    }

    /** Every 20 s: new orders whose admin hold is over go to the partners. */
    @Scheduled(initialDelay = 20_000, fixedDelay = 20_000)
    public void releaseHeldOrders() {
        long now = System.currentTimeMillis();
        for (String id : orders.findHeldForAdmins()) {
            try {
                long at = orders.findById(id).map(o -> json.parseAnswers(o.getAnswers())
                        .path(CustomerOrderService.PARTNERS_AT).asLong(0)).orElse(Long.MAX_VALUE);
                if (at <= now && customerOrders.releaseToPartners(id)) {
                    LOG.info("[orders] {} released to partners", id);
                }
            } catch (RuntimeException e) {
                LOG.error("[orders] releasing {} to partners failed", id, e);
            }
        }
    }

    @Scheduled(initialDelay = 60_000, fixedDelay = 60_000)
    public void waitingOrders() {
        try {
            int raised = waiting.run(JsDates.nowUtc());
            if (raised > 0) {
                LOG.info("[orders] {} waiting-order alerts", raised);
            }
        } catch (RuntimeException e) {
            LOG.error("[orders] waiting-order alerts failed", e);
        }
    }
}
