package in.fonzkart.backend.wallet;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import in.fonzkart.backend.support.PostgresTestBase;
import in.fonzkart.backend.wallet.WalletLedger.Balance;
import in.fonzkart.backend.wallet.WalletLedger.InsufficientBalance;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** The wallet ledger on a real PostgreSQL: balances are sums of entries, every change happens once, nothing overdraws. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest
@Import(PostgresTestBase.RecordingMailConfig.class)
class WalletLedgerIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = PostgresTestBase.emptyPrismaDatabase();

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        PostgresTestBase.register(registry, POSTGRES);
    }

    @Autowired
    private WalletLedger ledger;
    @Autowired
    private JdbcTemplate jdbc;

    private String partner;

    @BeforeEach
    void freshPartner() {
        partner = "p-" + UUID.randomUUID();
    }

    @Test
    void theBalanceIsTheSumOfTheEntriesAndNotStored() {
        assertThat(ledger.balance(partner)).isEqualTo(new Balance(0, 0));
        ledger.credit(partner, 500_000, "topup:a", null, null, "test");
        ledger.credit(partner, 250_050, "topup:b", null, null, "test");
        assertThat(ledger.balance(partner).availablePaise()).isEqualTo(750_050);
        Long sum = jdbc.queryForObject("SELECT SUM(\"availablePaise\") FROM \"WalletEntry\" WHERE \"partnerId\" = ?",
                Long.class, partner);
        assertThat(sum).isEqualTo(750_050);
        List<String> columns = jdbc.queryForList("SELECT column_name FROM information_schema.columns "
                + "WHERE table_name IN ('WalletAccount', 'WalletTopUp') AND column_name ILIKE '%balance%'", String.class);
        assertThat(columns).isEmpty();
    }

    @Test
    void aCreditIsAppliedOncePerKey() {
        assertThat(ledger.credit(partner, 100_000, "topup:pay_same-" + partner, null, null, "test")).isTrue();
        assertThat(ledger.credit(partner, 100_000, "topup:pay_same-" + partner, null, null, "test")).isFalse();
        assertThat(ledger.balance(partner).availablePaise()).isEqualTo(100_000);
    }

    @Test
    void aHoldSetsMoneyAsideAndIsRefusedWhenTheWalletIsTooLow() {
        ledger.credit(partner, 1_000_000, "topup:" + partner, null, null, "test");
        assertThat(ledger.setHold(partner, "o1", 600_000, null, "test")).isEqualTo(600_000);
        assertThat(ledger.balance(partner)).isEqualTo(new Balance(400_000, 600_000));

        assertThatThrownBy(() -> ledger.setHold(partner, "o2", 500_000, null, "test"))
                .isInstanceOf(InsufficientBalance.class)
                .hasMessageContaining("add ₹1,000")
                .satisfies(e -> assertThat(((InsufficientBalance) e).shortfallPaise()).isEqualTo(100_000));
        assertThat(ledger.balance(partner)).isEqualTo(new Balance(400_000, 600_000));
        assertThat(ledger.heldFor(partner, "o2")).isZero();
    }

    @Test
    void holdingTheSameAmountAgainChangesNothingAndAReleaseGivesItBack() {
        ledger.credit(partner, 1_000_000, "topup:" + partner, null, null, "test");
        ledger.setHold(partner, "o1", 300_000, null, "test");
        assertThat(ledger.setHold(partner, "o1", 300_000, null, "test")).isZero();
        assertThat(entries("HOLD")).isEqualTo(1);
        // The price went up, then down.
        assertThat(ledger.setHold(partner, "o1", 350_000, null, "test")).isEqualTo(50_000);
        assertThat(ledger.setHold(partner, "o1", 320_000, null, "test")).isEqualTo(-30_000);
        assertThat(ledger.heldFor(partner, "o1")).isEqualTo(320_000);

        ledger.releaseOrder("o1", null, "cancelled", "test");
        ledger.releaseOrder("o1", null, "cancelled again", "test");
        assertThat(ledger.balance(partner)).isEqualTo(new Balance(1_000_000, 0));
        assertThat(ledger.holds(partner)).isEmpty();
    }

    @Test
    void aChargeTakesTheHoldReleasesTheRestAndHappensOncePerOrder() {
        ledger.credit(partner, 1_000_000, "topup:" + partner, null, null, "test");
        ledger.setHold(partner, "o-charge-" + partner, 400_000, null, "test");
        assertThat(ledger.charge(partner, "o-charge-" + partner, 350_000, "pay-1", null, "test")).isTrue();
        // 4,000 held, 3,500 paid: 500 back to available.
        assertThat(ledger.balance(partner)).isEqualTo(new Balance(650_000, 0));
        assertThat(ledger.isCharged("o-charge-" + partner)).isTrue();

        assertThat(ledger.charge(partner, "o-charge-" + partner, 350_000, "pay-2", null, "test")).isFalse();
        assertThat(ledger.balance(partner)).isEqualTo(new Balance(650_000, 0));
    }

    @Test
    void aChargeWithoutAHoldUsesTheAvailableMoneyOrIsRefused() {
        ledger.credit(partner, 300_000, "topup:" + partner, null, null, "test");
        ledger.setHold(partner, "o-small-" + partner, 100_000, null, "test");
        // The approved price is higher than what is held: the rest comes from available.
        assertThat(ledger.charge(partner, "o-small-" + partner, 250_000, "p", null, "test")).isTrue();
        assertThat(ledger.balance(partner)).isEqualTo(new Balance(50_000, 0));

        assertThatThrownBy(() -> ledger.charge(partner, "o-big-" + partner, 60_000, "p", null, "test"))
                .isInstanceOf(InsufficientBalance.class);
        assertThat(ledger.isCharged("o-big-" + partner)).isFalse();
        assertThat(ledger.balance(partner)).isEqualTo(new Balance(50_000, 0));
    }

    @Test
    void pickupsAtTheSameMomentNeverOverdrawTheWallet() throws Exception {
        ledger.credit(partner, 3_000_000, "topup:" + partner, null, null, "test");
        int pickups = 6;
        ExecutorService pool = Executors.newFixedThreadPool(pickups);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<Boolean>> results = new ArrayList<>();
        for (int i = 0; i < pickups; i++) {
            String order = "race-" + i + "-" + partner;
            results.add(pool.submit(() -> {
                start.await();
                try {
                    return ledger.charge(partner, order, 1_000_000, "p", null, "test");
                } catch (InsufficientBalance e) {
                    return false;
                }
            }));
        }
        start.countDown();
        int paid = 0;
        for (Future<Boolean> r : results) {
            if (r.get(30, TimeUnit.SECONDS)) {
                paid++;
            }
        }
        pool.shutdown();
        assertThat(paid).isEqualTo(3);
        assertThat(ledger.balance(partner)).isEqualTo(new Balance(0, 0));
    }

    @Test
    void anAdjustmentCannotTakeMoreThanIsAvailable() {
        ledger.credit(partner, 100_000, "topup:" + partner, null, null, "test");
        ledger.setHold(partner, "o1", 80_000, null, "test");
        assertThatThrownBy(() -> ledger.adjust(partner, -50_000, "correction", "admin"))
                .isInstanceOf(InsufficientBalance.class);
        ledger.adjust(partner, -20_000, "correction", "admin");
        ledger.adjust(partner, 5_000, "goodwill", "admin");
        assertThat(ledger.balance(partner)).isEqualTo(new Balance(5_000, 80_000));
    }

    private int entries(String kind) {
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM \"WalletEntry\" WHERE \"partnerId\" = ? AND kind = ?",
                Integer.class, partner, kind);
        return n == null ? 0 : n;
    }
}
