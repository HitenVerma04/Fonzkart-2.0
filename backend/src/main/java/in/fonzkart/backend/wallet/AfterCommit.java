package in.fonzkart.backend.wallet;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Runs something (a notification) only once the current transaction has committed, so a change that is rolled back
 * never tells anyone anything, and a webhook that is applied twice does not notify twice. Without a transaction it
 * runs at once. It runs in a new transaction of its own (work joined to the finished one would never be saved), and
 * its failure is logged, never thrown.
 */
@Component
public class AfterCommit {

    private static final Logger LOG = LoggerFactory.getLogger(AfterCommit.class);
    private final TransactionTemplate fresh;

    public AfterCommit(PlatformTransactionManager transactions) {
        this.fresh = new TransactionTemplate(transactions);
        this.fresh.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public void run(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()
                && TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    now(action);
                }
            });
        } else {
            now(action);
        }
    }

    private void now(Runnable action) {
        try {
            fresh.executeWithoutResult(s -> action.run());
        } catch (RuntimeException e) {
            LOG.error("[wallet] notification after commit failed", e);
        }
    }
}
