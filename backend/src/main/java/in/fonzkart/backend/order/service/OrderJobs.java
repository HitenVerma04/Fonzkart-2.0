package in.fonzkart.backend.order.service;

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

    public OrderJobs(OrderWaitingAlerts waiting) {
        this.waiting = waiting;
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
