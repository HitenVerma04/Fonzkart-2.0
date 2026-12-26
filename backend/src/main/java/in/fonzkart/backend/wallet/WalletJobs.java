package in.fonzkart.backend.wallet;

import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

/**
 * Wallet upkeep. Every 5 minutes: release holds of pickups that are no longer open, and reconcile customer payouts
 * RazorpayX has not confirmed (sent again with the same idempotency key after their backoff, or fetched when RazorpayX
 * has said nothing for {@link #PAYOUT_QUIET}). Every minute: apply webhook events waiting in the retry queue. Off with
 * {@code fonzkart.wallet.jobs=false}.
 */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "fonzkart.wallet.jobs", havingValue = "true", matchIfMissing = true)
public class WalletJobs {

    /** A payout RazorpayX has not reported on for this long is fetched. */
    static final Duration PAYOUT_QUIET = Duration.ofMinutes(10);

    private static final Logger LOG = LoggerFactory.getLogger(WalletJobs.class);
    private final WalletService wallets;
    private final CustomerPayoutService payouts;
    private final RazorpayWebhookService webhooks;

    public WalletJobs(WalletService wallets, CustomerPayoutService payouts, RazorpayWebhookService webhooks) {
        this.wallets = wallets;
        this.payouts = payouts;
        this.webhooks = webhooks;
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
            payouts.reconcile(PAYOUT_QUIET);
        } catch (RuntimeException e) {
            LOG.error("[wallet] payout reconciliation failed", e);
        }
    }

    @Scheduled(initialDelay = 90_000, fixedDelay = 60_000)
    public void webhookRetries() {
        try {
            int applied = webhooks.retryDue();
            if (applied > 0) {
                LOG.info("[wallet] applied {} queued webhook events", applied);
            }
        } catch (RuntimeException e) {
            LOG.error("[wallet] webhook retry run failed", e);
        }
    }
}
