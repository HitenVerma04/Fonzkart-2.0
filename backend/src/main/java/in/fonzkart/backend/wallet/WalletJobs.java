package in.fonzkart.backend.wallet;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

/**
 * Every 5 minutes: release holds of pickups that are no longer open, and follow up customer payouts RazorpayX has not
 * confirmed (sent again with the same idempotency key, or fetched). Off with {@code fonzkart.wallet.jobs=false}.
 */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "fonzkart.wallet.jobs", havingValue = "true", matchIfMissing = true)
public class WalletJobs {

    private static final Logger LOG = LoggerFactory.getLogger(WalletJobs.class);
    private final WalletService wallets;
    private final CustomerPayoutService payouts;

    public WalletJobs(WalletService wallets, CustomerPayoutService payouts) {
        this.wallets = wallets;
        this.payouts = payouts;
    }

    @Scheduled(initialDelay = 120_000, fixedDelay = 300_000)
    public void upkeep() {
        try {
            int released = wallets.releaseStaleHolds();
            if (released > 0) {
                LOG.info("[wallet] released {} stale holds", released);
            }
        } catch (RuntimeException e) {
            LOG.error("[wallet] releasing stale holds failed", e);
        }
        try {
            payouts.recheckSending(2);
        } catch (RuntimeException e) {
            LOG.error("[wallet] payout recheck failed", e);
        }
    }
}
