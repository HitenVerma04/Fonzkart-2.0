package in.fonzkart.backend.wallet;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import in.fonzkart.backend.order.entity.CustomerOrder;
import in.fonzkart.backend.order.repository.CustomerOrderRepository;
import in.fonzkart.backend.order.rules.OrderJson;
import in.fonzkart.backend.shared.id.Cuid;
import in.fonzkart.backend.shared.time.JsDates;
import in.fonzkart.backend.support.PostgresTestBase;
import in.fonzkart.backend.wallet.CustomerPayoutService.Payout;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * The edge cases of Razorpay / RazorpayX webhooks, payout sending and the retry queue, on a real PostgreSQL with
 * RazorpayX replaced by a local stub (no real money, never the real Razorpay): duplicate and concurrent deliveries,
 * events out of order or of an earlier attempt, bad signatures, another amount or currency, a handler failing half-way,
 * a create call whose answer is lost, backoff and dead letters, reconciliation, refunds.
 */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(PostgresTestBase.RecordingMailConfig.class)
class PayoutWebhookEdgeCasesIntegrationTest {

    static final String WEBHOOK_SECRET = "test_webhook_secret";
    static final String PAYOUT_WEBHOOK_SECRET = "test_payout_webhook_secret";
    static final String PARTNER = "u-p3";

    @Container
    static final PostgreSQLContainer<?> POSTGRES = PostgresTestBase.prismaDatabaseWith(
            "db/02-catalog-data.sql", "db/03-staff-seed.sql", "db/04-pricing-rules-seed.sql");

    static final RazorpayXStub STUB = new RazorpayXStub();

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        PostgresTestBase.register(registry, POSTGRES);
        registry.add("fonzkart.wallet.razorpay-key-id", () -> "rzp_test_fonzkart");
        registry.add("fonzkart.wallet.razorpay-key-secret", () -> "test_key_secret");
        registry.add("fonzkart.wallet.webhook-secret", () -> WEBHOOK_SECRET);
        registry.add("fonzkart.wallet.payout-webhook-secret", () -> PAYOUT_WEBHOOK_SECRET);
        registry.add("fonzkart.wallet.razorpay-base-url", STUB::url);
        registry.add("fonzkart.wallet.payout-account", () -> "2323230000000000");
    }

    @AfterAll
    static void stopStub() {
        STUB.stop();
    }

    @LocalServerPort
    private int port;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private CustomerPayoutService payouts;
    @Autowired
    private RazorpayWebhookService webhooks;
    @Autowired
    private CustomerOrderRepository orders;
    @Autowired
    private OrderJson json;

    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newHttpClient();

    @BeforeEach
    void setUp() {
        STUB.reset();
        // A switchable fault: a row in test_fail makes every update of that table fail (a handler failing half-way).
        jdbc.execute("CREATE TABLE IF NOT EXISTS test_fail (tbl TEXT PRIMARY KEY)");
        jdbc.execute("CREATE OR REPLACE FUNCTION test_fail_fn() RETURNS trigger AS $$ BEGIN "
                + "IF EXISTS (SELECT 1 FROM test_fail WHERE tbl = TG_TABLE_NAME) THEN "
                + "RAISE EXCEPTION 'test fault in %', TG_TABLE_NAME; END IF; RETURN NEW; END $$ LANGUAGE plpgsql");
        jdbc.execute("DROP TRIGGER IF EXISTS test_fail_order ON \"Order\"");
        jdbc.execute("CREATE TRIGGER test_fail_order BEFORE UPDATE ON \"Order\" FOR EACH ROW EXECUTE FUNCTION test_fail_fn()");
        jdbc.execute("DROP TRIGGER IF EXISTS test_fail_topup ON \"WalletTopUp\"");
        jdbc.execute("CREATE TRIGGER test_fail_topup BEFORE UPDATE ON \"WalletTopUp\" FOR EACH ROW EXECUTE FUNCTION test_fail_fn()");
    }

    @AfterEach
    void noFaults() {
        jdbc.update("DELETE FROM test_fail");
    }

    // ------------------------------------------------------------------------------------------------ top-ups

    @Test
    void theSameEventTwiceIsANoOpAndTwoEventsForOnePaymentCreditOnce() throws Exception {
        TopUp t = topUp(300_000);
        String body = capturedBody("payment.captured", t, "pay_" + uid(), 300_000, "INR");
        Res first = webhook(body, "evt_" + uid());
        assertThat(first.status()).isEqualTo(200);
        assertThat(first.body().has("duplicate")).isFalse();
        String eventId = "evt_" + uid();
        webhook(body, eventId);
        Res again = webhook(body, eventId);
        assertThat(again.status()).isEqualTo(200);
        assertThat(again.body().get("duplicate").asBoolean()).isTrue();
        assertThat(credited(t)).isEqualTo(300_000);
        assertThat(entries(t)).isEqualTo(1);
    }

    @Test
    void concurrentDeliveriesOfOneEventApplyItOnce() throws Exception {
        TopUp t = topUp(150_000);
        String paymentId = "pay_" + uid();
        String body = capturedBody("payment.captured", t, paymentId, 150_000, "INR");
        String eventId = "evt_" + uid();
        List<Res> results = parallel(12, i -> webhook(body, eventId));
        assertThat(results).allMatch(r -> r.status() == 200);
        assertThat(results.stream().filter(r -> !r.body().has("duplicate")).count()).isEqualTo(1);
        assertThat(credited(t)).isEqualTo(150_000);

        // Different events for the same payment at the same moment (payment.captured, order.paid, redeliveries).
        TopUp t2 = topUp(120_000);
        String p2 = "pay_" + uid();
        List<Res> mixed = parallel(12, i -> webhook(capturedBody(i % 2 == 0 ? "payment.captured" : "order.paid", t2, p2,
                120_000, "INR"), "evt_" + uid()));
        assertThat(mixed).allMatch(r -> r.status() == 200);
        assertThat(credited(t2)).isEqualTo(120_000);
        assertThat(entries(t2)).isEqualTo(1);
        assertThat(notifications("Money added to your wallet", "₹1,200 was added")).isEqualTo(1);
    }

    @Test
    void badSignaturesChangeNothingAndSayNothingInternal() throws Exception {
        TopUp t = topUp(100_000);
        String body = capturedBody("payment.captured", t, "pay_" + uid(), 100_000, "INR");
        String eventId = "evt_" + uid();
        for (Map<String, String> headers : List.of(
                Map.of("X-Razorpay-Event-Id", eventId),
                Map.of("X-Razorpay-Signature", "", "X-Razorpay-Event-Id", eventId),
                Map.of("X-Razorpay-Signature", sign("wrong_secret", body), "X-Razorpay-Event-Id", eventId),
                Map.of("X-Razorpay-Signature", sign(WEBHOOK_SECRET, body + " "), "X-Razorpay-Event-Id", eventId))) {
            HttpResponse<String> res = post(body, headers);
            assertThat(res.statusCode()).isEqualTo(400);
            assertThat(res.body()).isEqualTo("{\"error\":\"Invalid signature\"}");
        }
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM \"RazorpayEvent\" WHERE \"eventId\" = ?", Integer.class, eventId)).isZero();
        assertThat(credited(t)).isZero();
        // Signed with the RazorpayX secret: accepted too.
        HttpResponse<String> ok = post(body, Map.of("X-Razorpay-Signature", sign(PAYOUT_WEBHOOK_SECRET, body),
                "X-Razorpay-Event-Id", eventId));
        assertThat(ok.statusCode()).isEqualTo(200);
        assertThat(credited(t)).isEqualTo(100_000);
    }

    @Test
    void aPaymentInAnotherCurrencyIsNotCredited() throws Exception {
        TopUp t = topUp(200_000);
        webhook(capturedBody("payment.captured", t, "pay_" + uid(), 200_000, "USD"), "evt_" + uid());
        assertThat(credited(t)).isZero();
        assertThat(jdbc.queryForObject("SELECT \"failureReason\" FROM \"WalletTopUp\" WHERE id = ?", String.class, t.id()))
                .contains("USD");
        assertThat(notifications("Top-up needs a check", t.id())).isGreaterThanOrEqualTo(1);
    }

    @Test
    void aCaptureBeforeOurTopUpRowIsQueuedAndAppliedLater() throws Exception {
        String topUpId = Cuid.next();
        String orderId = "order_" + uid();
        TopUp later = new TopUp(topUpId, orderId);
        String body = capturedBody("order.paid", later, "pay_" + uid(), 250_000, "INR");
        String eventId = "evt_" + uid();
        Res res = webhook(body, eventId);
        assertThat(res.status()).isEqualTo(200);
        assertThat(res.body().get("queued").asBoolean()).isTrue();
        assertThat(event(eventId).get("status")).isEqualTo("retry");
        assertThat(event(eventId).get("payload")).isNotNull();

        // Not due yet: nothing happens.
        assertThat(webhooks.retryDue()).isZero();
        // The row appears; once due, the queued event is applied (and its body dropped).
        insertTopUp(topUpId, orderId, 250_000);
        makeEventDue(eventId);
        assertThat(webhooks.retryDue()).isEqualTo(1);
        assertThat(event(eventId).get("status")).isEqualTo("done");
        assertThat(event(eventId).get("payload")).isNull();
        assertThat(credited(later)).isEqualTo(250_000);
        // Razorpay sending it once more changes nothing.
        assertThat(webhook(body, eventId).body().get("duplicate").asBoolean()).isTrue();
        assertThat(credited(later)).isEqualTo(250_000);
    }

    @Test
    void aTopUpHandlerFailingHalfWayIsRolledBackAndNeverCreditsTwice() throws Exception {
        TopUp t = topUp(180_000);
        String body = capturedBody("payment.captured", t, "pay_" + uid(), 180_000, "INR");
        String eventId = "evt_" + uid();
        fault("WalletTopUp"); // the ledger entry is written, then the top-up update fails
        Res res = webhook(body, eventId);
        assertThat(res.status()).isEqualTo(200);
        assertThat(res.body().get("queued").asBoolean()).isTrue();
        assertThat(res.body().toString()).doesNotContain("test fault");
        assertThat(entries(t)).isZero(); // rolled back with the rest
        noFaults();
        makeEventDue(eventId);
        webhooks.retryDue();
        webhooks.retryDue();
        assertThat(entries(t)).isEqualTo(1);
        assertThat(credited(t)).isEqualTo(180_000);
    }

    @Test
    void refundsTakeMoneyBackOnceAndNeverMoreThanThePaymentAdded() throws Exception {
        TopUp t = topUp(500_000);
        String paymentId = "pay_" + uid();
        webhook(capturedBody("payment.captured", t, paymentId, 500_000, "INR"), "evt_" + uid());
        assertThat(credited(t)).isEqualTo(500_000);

        String refund1 = "rfnd_" + uid();
        webhook(refundBody("refund.processed", refund1, paymentId, t.razorpayOrderId(), 200_000), "evt_" + uid());
        // The same refund as payment.refunded: already taken.
        webhook(refundBody("payment.refunded", refund1, paymentId, t.razorpayOrderId(), 200_000), "evt_" + uid());
        assertThat(credited(t)).isEqualTo(300_000);
        // A second refund larger than what is left: only what is left.
        String refund2 = "rfnd_" + uid();
        webhook(refundBody("refund.processed", refund2, paymentId, t.razorpayOrderId(), 400_000), "evt_" + uid());
        assertThat(credited(t)).isZero();
        // The first refund failed: its money comes back (once).
        String failed = refundBody("refund.failed", refund1, paymentId, t.razorpayOrderId(), 200_000);
        webhook(failed, "evt_" + uid());
        webhook(failed, "evt_" + uid());
        assertThat(credited(t)).isEqualTo(200_000);
        // A refund for a payment that is not a top-up is ignored.
        Res other = webhook(refundBody("refund.processed", "rfnd_" + uid(), "pay_" + uid(), null, 1_000), "evt_" + uid());
        assertThat(other.body().has("queued")).isFalse();
    }

    // ------------------------------------------------------------------------------------------------ payouts

    @Test
    void payoutEventsOutOfOrderNeverMoveItBackwards() throws Exception {
        Payout p = payout(1_200_000);
        // processed comes before queued: paid; the late queued changes nothing.
        payoutWebhook("payout.processed", entity(p, "pout_ooo1", "processed", 1_200_000).put("utr", "UTR1"));
        payoutWebhook("payout.queued", entity(p, "pout_ooo1", "queued", 1_200_000));
        assertThat(status(p)).isEqualTo("paid");
        assertThat(razorpayStatus(p)).isEqualTo("processed");
        assertThat(answers(p).path("payout").path("reference").asText()).isEqualTo("UTR1");
        // Reversed after processed: failed, the admins and the partner are told.
        payoutWebhook("payout.reversed", entity(p, "pout_ooo1", "reversed", 1_200_000));
        assertThat(status(p)).isEqualTo("failed");
        assertThat(answers(p).path("payout").path("status").asText()).isEqualTo("failed");
        // A late processed (another event id) cannot bring it back to paid.
        payoutWebhook("payout.processed", entity(p, "pout_ooo1", "processed", 1_200_000));
        assertThat(status(p)).isEqualTo("failed");
        assertThat(notifications("Payment sent", null, p.orderId())).isEqualTo(1);

        // Failed after processed: not a RazorpayX move; stays paid, the admins are asked to check.
        Payout q = payout(800_000);
        payoutWebhook("payout.processed", entity(q, "pout_ooo2", "processed", 800_000));
        payoutWebhook("payout.failed", entity(q, "pout_ooo2", "failed", 800_000));
        assertThat(status(q)).isEqualTo("paid");
        assertThat(notifications("Customer payout needs a check", null, q.orderId())).isEqualTo(1);
    }

    @Test
    void anEventOfAnEarlierAttemptDoesNotTouchTheCurrentOne() throws Exception {
        Payout p = payout(600_000);
        payouts.send(p.id());
        String firstId = payoutRow(p).get("razorpayPayoutId").toString();
        payoutWebhook("payout.failed", entity(p, firstId, "failed", 600_000));
        assertThat(status(p)).isEqualTo("failed");
        payouts.retry(p.id());
        Map<String, Object> now = payoutRow(p);
        assertThat(now.get("status")).isEqualTo("sending");
        assertThat(now.get("attempts")).isEqualTo(1);
        String secondId = now.get("razorpayPayoutId").toString();
        assertThat(secondId).isNotEqualTo(firstId);
        assertThat(STUB.createKeys).containsExactly(p.id() + "-0", p.id() + "-1");
        assertThat(STUB.madeOnlyFor(p.id() + "-1").path("notes").path("payoutAttempt").asText()).isEqualTo("1");

        // The first attempt's failure delivered again late (another event id): ignored.
        payoutWebhook("payout.failed", entity(p, firstId, "failed", 600_000));
        assertThat(status(p)).isEqualTo("sending");
        assertThat(payoutRow(p).get("razorpayPayoutId")).isEqualTo(secondId);
        // The second attempt's own events count.
        ObjectNode second = entity(p, secondId, "processed", 600_000);
        second.put("reference_id", p.id() + "-1");
        ((ObjectNode) second.get("notes")).put("payoutAttempt", "1");
        payoutWebhook("payout.processed", second);
        assertThat(status(p)).isEqualTo("paid");
    }

    @Test
    void anotherAmountIsNeverAppliedAndStopsEverythingForAnAdmin() throws Exception {
        Payout p = payout(900_000);
        payoutWebhook("payout.processed", entity(p, "pout_amt1", "processed", 90_000));
        Map<String, Object> row = payoutRow(p);
        assertThat(row.get("status")).isEqualTo("sending");
        assertThat((String) row.get("reviewReason")).contains("₹900").contains("₹9,000");
        assertThat(notifications("Customer payout needs a check", null, p.orderId())).isEqualTo(1);
        // Nothing automatic runs on it any more.
        payouts.send(p.id());
        backdate(p);
        payouts.reconcile(Duration.ofMinutes(10));
        assertThat(STUB.createKeys).isEmpty();
        // An admin who checked RazorpayX can record it by hand.
        payouts.markPaidManually(p.id(), "UTR-HAND", "Ops");
        assertThat(status(p)).isEqualTo("paid");
        assertThat(payoutRow(p).get("reviewReason")).isNull();
    }

    @Test
    void anUnknownPayoutIsIgnored() throws Exception {
        ObjectNode stranger = mapper.createObjectNode().put("id", "pout_" + uid()).put("status", "processed")
                .put("reference_id", "not-ours-" + uid()).put("amount", 100);
        Res res = payoutWebhook("payout.processed", stranger);
        assertThat(res.body().has("queued")).isFalse();
    }

    @Test
    void aCreateCallWhoseAnswerIsLostDoesNotPayTwice() throws Exception {
        // RazorpayX makes the payout, the answer never arrives.
        Payout p = payout(700_000);
        STUB.mode = RazorpayXStub.Mode.DROP_AFTER_CREATE;
        payouts.send(p.id());
        Map<String, Object> row = payoutRow(p);
        assertThat(row.get("status")).isEqualTo("sending");
        assertThat(row.get("sendTries")).isEqualTo(1);
        assertThat((String) row.get("failureReason")).startsWith("Waiting for RazorpayX");
        assertThat(((Timestamp) row.get("nextTryAt")).toLocalDateTime()).isAfter(JsDates.nowUtc().plusMinutes(1));
        // Before its backoff: nothing is sent.
        STUB.mode = RazorpayXStub.Mode.NORMAL;
        payouts.send(p.id());
        payouts.reconcile(Duration.ofMinutes(10));
        assertThat(STUB.createKeys).hasSize(1);
        // After it: looked up first, found, followed. Not sent again.
        backdate(p);
        payouts.reconcile(Duration.ofMinutes(10));
        assertThat(STUB.lookups.get()).isEqualTo(1);
        assertThat(STUB.createKeys).hasSize(1);
        assertThat(STUB.madeFor(p.id())).isEqualTo(1);
        row = payoutRow(p);
        assertThat(row.get("razorpayPayoutId")).isEqualTo(STUB.madeOnlyFor(p.id()).get("id").asText());
        assertThat(row.get("sendTries")).isEqualTo(0);
        assertThat(row.get("failureReason")).isNull();

        // Nothing made and the answer lost: sent again with the same key, made once.
        Payout q = payout(650_000);
        STUB.mode = RazorpayXStub.Mode.DROP_BEFORE_CREATE;
        payouts.send(q.id());
        STUB.mode = RazorpayXStub.Mode.FAIL_500;
        backdate(q);
        payouts.reconcile(Duration.ofMinutes(10));
        assertThat(payoutRow(q).get("sendTries")).isEqualTo(2);
        STUB.mode = RazorpayXStub.Mode.NORMAL;
        backdate(q);
        payouts.reconcile(Duration.ofMinutes(10));
        assertThat(STUB.createKeys.stream().filter(k -> k.startsWith(q.id())).distinct().toList()).containsExactly(q.id() + "-0");
        assertThat(STUB.madeFor(q.id())).isEqualTo(1);
        assertThat(payoutRow(q).get("razorpayStatus")).isEqualTo("processing");
    }

    @Test
    void afterTheLastTryAnAdminIsAskedAndARetryFollowsWhatRazorpayXMade() throws Exception {
        Payout p = payout(550_000);
        STUB.mode = RazorpayXStub.Mode.DROP_AFTER_CREATE;
        payouts.send(p.id());
        List<LocalDateTime> waits = new ArrayList<>();
        for (int i = 1; i < CustomerPayoutService.MAX_SEND_TRIES; i++) {
            Timestamp next = (Timestamp) payoutRow(p).get("nextTryAt");
            if (next != null) {
                waits.add(next.toLocalDateTime());
            }
            STUB.mode = RazorpayXStub.Mode.FAIL_500; // the lookup works, the stub's payout is found... unless hidden:
            backdate(p);
            hideFromLookup(p, true);
            payouts.reconcile(Duration.ofMinutes(10));
        }
        Map<String, Object> row = payoutRow(p);
        assertThat(row.get("sendTries")).isEqualTo(CustomerPayoutService.MAX_SEND_TRIES);
        assertThat((String) row.get("reviewReason")).contains("did not confirm").contains(p.id());
        assertThat(row.get("nextTryAt")).isNull();
        assertThat(notifications("Customer payout needs a check", null, p.orderId())).isEqualTo(1);
        // The waits grew (exponential backoff).
        assertThat(waits.get(1)).isAfter(waits.get(0));
        // Dead: nothing automatic.
        int creates = STUB.createKeys.size();
        backdate(p);
        payouts.reconcile(Duration.ofMinutes(10));
        assertThat(STUB.createKeys).hasSize(creates);
        // Every create call of this attempt used one key.
        assertThat(STUB.createKeys.stream().distinct().toList()).containsExactly(p.id() + "-0");

        // The admin retries: RazorpayX has the payout of the first call, so it is followed, no new attempt.
        hideFromLookup(p, false);
        STUB.mode = RazorpayXStub.Mode.NORMAL;
        Payout after = payouts.retry(p.id());
        assertThat(after.attempts()).isZero();
        assertThat(after.reviewReason()).isNull();
        assertThat(after.razorpayStatus()).isEqualTo("processing");
        assertThat(STUB.createKeys).hasSize(creates);
        assertThat(STUB.madeFor(p.id())).isEqualTo(1);
    }

    @Test
    void reconciliationFetchesQuietPayoutsAndAppliesWhatRazorpayXSays() throws Exception {
        Payout p = payout(480_000);
        payouts.send(p.id());
        String razorpayId = payoutRow(p).get("razorpayPayoutId").toString();
        STUB.byId.get(razorpayId).put("status", "processed").put("utr", "UTR-RECON");
        // Not quiet long enough: not fetched.
        payouts.reconcile(Duration.ofMinutes(10));
        assertThat(STUB.fetches.get()).isZero();
        backdate(p);
        payouts.reconcile(Duration.ofMinutes(10));
        assertThat(STUB.fetches.get()).isEqualTo(1);
        assertThat(status(p)).isEqualTo("paid");
        assertThat(answers(p).path("payout").path("reference").asText()).isEqualTo("UTR-RECON");
        // The webhook arriving afterwards changes nothing and does not notify again.
        payoutWebhook("payout.processed", entity(p, razorpayId, "processed", 480_000).put("utr", "UTR-RECON"));
        assertThat(notifications("Payment sent", null, p.orderId())).isEqualTo(1);

        // Queued for more than a day (often a low RazorpayX balance): shown to an admin.
        Payout q = payout(470_000);
        payouts.send(q.id());
        String qId = payoutRow(q).get("razorpayPayoutId").toString();
        STUB.byId.get(qId).put("status", "queued");
        backdate(q);
        payouts.reconcile(Duration.ofMinutes(10));
        assertThat(razorpayStatus(q)).isEqualTo("processing"); // queued after processing is not a forward move
        jdbc.update("UPDATE \"CustomerPayout\" SET \"razorpayStatus\" = 'queued', \"createdAt\" = ? WHERE id = ?",
                Timestamp.valueOf(JsDates.nowUtc().minusHours(25)), q.id());
        backdate(q);
        payouts.reconcile(Duration.ofMinutes(10));
        assertThat((String) payoutRow(q).get("reviewReason")).contains("more than a day");
    }

    @Test
    void aWebhookAndAFetchAtTheSameMomentPayAndNotifyOnce() throws Exception {
        Payout p = payout(420_000);
        payouts.send(p.id());
        String razorpayId = payoutRow(p).get("razorpayPayoutId").toString();
        ObjectNode processed = entity(p, razorpayId, "processed", 420_000).put("utr", "UTR-RACE");
        List<Res> results = parallel(10, i -> {
            if (i % 2 == 0) {
                return payoutWebhook("payout.processed", processed.deepCopy());
            }
            payouts.applyRazorpayPayout(processed.deepCopy());
            return new Res(200, mapper.createObjectNode());
        });
        assertThat(results).allMatch(r -> r.status() == 200);
        assertThat(status(p)).isEqualTo("paid");
        assertThat(notifications("Payment sent", null, p.orderId())).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM \"WalletEntry\" WHERE \"orderId\" = ?", Integer.class, p.orderId()))
                .isZero(); // payout events never touch the ledger
    }

    @Test
    void aPayoutHandlerFailingHalfWayIsQueuedRetriedWithBackoffAndDeadLetteredForAdmins() throws Exception {
        Payout p = payout(350_000);
        ObjectNode processed = entity(p, "pout_dead1", "processed", 350_000).put("utr", "UTR-DEAD");
        String eventId = "evt_" + uid();
        fault("Order"); // the payout row changes, then writing the order's answers fails
        Res res = webhook(eventBody("payout.processed", "payout", processed), eventId);
        assertThat(res.status()).isEqualTo(200);
        assertThat(res.body().get("queued").asBoolean()).isTrue();
        assertThat(status(p)).isEqualTo("sending"); // rolled back as a whole
        assertThat(notifications("Payment sent", null, p.orderId())).isZero();

        // Each failed run counts an attempt and waits longer; the last one makes it dead.
        Duration previous = Duration.ZERO;
        for (int attempt = 2; attempt <= RazorpayWebhookService.MAX_ATTEMPTS; attempt++) {
            makeEventDue(eventId);
            webhooks.retryDue();
            Map<String, Object> e = event(eventId);
            assertThat(e.get("attempts")).isEqualTo(attempt);
            assertThat((String) e.get("lastError")).contains("test fault");
            if (attempt < RazorpayWebhookService.MAX_ATTEMPTS) {
                assertThat(e.get("status")).isEqualTo("retry");
                Duration wait = Duration.between(JsDates.nowUtc(), ((Timestamp) e.get("nextAttemptAt")).toLocalDateTime());
                assertThat(wait).isGreaterThan(previous);
                previous = wait;
            } else {
                assertThat(e.get("status")).isEqualTo("dead");
                assertThat(e.get("nextAttemptAt")).isNull();
            }
        }
        assertThat(notifications("Razorpay event not applied", eventId)).isGreaterThanOrEqualTo(1);
        makeEventDue(eventId);
        assertThat(webhooks.retryDue()).isZero(); // dead events wait for an admin

        // The admins see it (without its body) and retry it once the fault is fixed.
        String admin = token("ops@example.test", "pw");
        JsonNode dead = call("GET", "/api/staff/wallets/webhook-events?status=dead", admin);
        JsonNode listed = null;
        for (JsonNode e : dead) {
            if (eventId.equals(e.get("eventId").asText())) {
                listed = e;
            }
        }
        assertThat(listed).isNotNull();
        assertThat(listed.has("payload")).isFalse();
        assertThat(call("GET", "/api/staff/wallets", admin).get("deadWebhookEvents").asInt()).isGreaterThanOrEqualTo(1);
        noFaults();
        JsonNode retried = call("POST", "/api/staff/wallets/webhook-events/" + eventId + "/retry", admin);
        assertThat(retried.get("applied").asBoolean()).isTrue();
        assertThat(status(p)).isEqualTo("paid");
        assertThat(notifications("Payment sent", null, p.orderId())).isEqualTo(1);
        assertThat(event(eventId).get("status")).isEqualTo("done");

        // Another dead one is dismissed.
        fault("Order");
        Payout q = payout(340_000);
        String other = "evt_" + uid();
        webhook(eventBody("payout.processed", "payout", entity(q, "pout_dead2", "processed", 340_000)), other);
        jdbc.update("UPDATE \"RazorpayEvent\" SET status = 'dead' WHERE \"eventId\" = ?", other);
        assertThat(call("POST", "/api/staff/wallets/webhook-events/" + other + "/dismiss", admin).get("success").asBoolean()).isTrue();
        assertThat(event(other).get("status")).isEqualTo("dismissed");
        assertThat(event(other).get("payload")).isNull();
    }

    // ------------------------------------------------------------------------------------------------ helpers

    private record TopUp(String id, String razorpayOrderId) {
    }

    private record Res(int status, JsonNode body) {
    }

    private interface Call {
        Res run(int i) throws Exception;
    }

    private List<Res> parallel(int n, Call call) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(n);
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<Res>> futures = new ArrayList<>();
            for (int i = 0; i < n; i++) {
                int index = i;
                futures.add(pool.submit(() -> {
                    start.await();
                    return call.run(index);
                }));
            }
            start.countDown();
            List<Res> out = new ArrayList<>();
            for (Future<Res> f : futures) {
                out.add(f.get(60, TimeUnit.SECONDS));
            }
            return out;
        } finally {
            pool.shutdownNow();
        }
    }

    private static String uid() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 14);
    }

    private void fault(String table) {
        jdbc.update("INSERT INTO test_fail (tbl) VALUES (?) ON CONFLICT DO NOTHING", table);
    }

    private TopUp topUp(long paise) {
        TopUp t = new TopUp(Cuid.next(), "order_" + uid());
        insertTopUp(t.id(), t.razorpayOrderId(), paise);
        return t;
    }

    private void insertTopUp(String id, String razorpayOrderId, long paise) {
        Timestamp now = Timestamp.valueOf(JsDates.nowUtc());
        jdbc.update("INSERT INTO \"WalletTopUp\" (id, \"partnerId\", \"amountPaise\", \"feePaise\", status, \"razorpayOrderId\", "
                + "\"createdAt\", \"updatedAt\") VALUES (?, ?, ?, 0, 'created', ?, ?, ?)", id, PARTNER, paise, razorpayOrderId, now, now);
    }

    /** What this top-up's payments added to the wallet, less refunds. */
    private long credited(TopUp t) {
        return jdbc.queryForObject("SELECT COALESCE(SUM(\"availablePaise\"), 0) FROM \"WalletEntry\" WHERE \"topUpId\" = ?",
                Long.class, t.id());
    }

    private int entries(TopUp t) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM \"WalletEntry\" WHERE \"topUpId\" = ? AND kind = 'TOPUP'",
                Integer.class, t.id());
    }

    private String capturedBody(String event, TopUp t, String paymentId, long amount, String currency) throws Exception {
        ObjectNode body = mapper.createObjectNode().put("entity", "event").put("event", event);
        ObjectNode payload = body.putObject("payload");
        ObjectNode payment = payload.putObject("payment").putObject("entity");
        payment.put("id", paymentId).put("order_id", t.razorpayOrderId()).put("amount", amount).put("currency", currency)
                .put("status", "captured").put("captured", true).put("method", "upi");
        ObjectNode order = payload.putObject("order").putObject("entity");
        order.put("id", t.razorpayOrderId()).put("receipt", t.id()).put("amount", amount);
        order.putObject("notes").put("purpose", "wallet_topup").put("topUpId", t.id());
        return mapper.writeValueAsString(body);
    }

    private String refundBody(String event, String refundId, String paymentId, String orderId, long amount) throws Exception {
        ObjectNode body = mapper.createObjectNode().put("entity", "event").put("event", event);
        ObjectNode payload = body.putObject("payload");
        payload.putObject("refund").putObject("entity").put("id", refundId).put("payment_id", paymentId)
                .put("amount", amount).put("currency", "INR");
        if (orderId != null) {
            payload.putObject("payment").putObject("entity").put("id", paymentId).put("order_id", orderId)
                    .put("status", "refunded");
        }
        return mapper.writeValueAsString(body);
    }

    private String eventBody(String event, String entityName, JsonNode entity) throws Exception {
        ObjectNode body = mapper.createObjectNode().put("entity", "event").put("event", event);
        body.putObject("payload").putObject(entityName).set("entity", entity);
        return mapper.writeValueAsString(body);
    }

    private Res payoutWebhook(String event, ObjectNode entity) throws Exception {
        return webhook(eventBody(event, "payout", entity), "evt_" + uid());
    }

    private ObjectNode entity(Payout p, String razorpayId, String status, long amount) {
        ObjectNode e = mapper.createObjectNode().put("id", razorpayId).put("entity", "payout").put("status", status)
                .put("reference_id", p.id()).put("amount", amount).put("currency", "INR");
        e.putObject("notes").put("payoutAttempt", "0");
        return e;
    }

    /** A picked-up order with a RazorpayX payout recorded (sending, nothing sent yet). */
    private Payout payout(long paise) {
        String orderId = "w-" + UUID.randomUUID();
        jdbc.update("INSERT INTO \"Order\" (id, \"userId\", device, price, status, address, answers, \"createdAt\", "
                        + "\"updatedAt\", pincode, \"partnerId\") VALUES (?, 'u-cust', 'Pixel 7', ?, 'picked_up', "
                        + "'1 Test St, Chennai', ?, now(), now(), '600001', ?)", orderId, paise / 100,
                "{\"paymentMethod\":\"upi\",\"upiId\":\"edge." + uid() + "@okaxis\",\"phone\":\"6000000009\"}", PARTNER);
        CustomerOrder order = orders.findById(orderId).orElseThrow();
        ObjectNode answers = json.parseAnswers(order.getAnswers());
        Payout p = payouts.createAtPickup(order, Cuid.next(), PARTNER, paise, answers);
        assertThat(p.status()).isEqualTo("sending");
        return p;
    }

    private Map<String, Object> payoutRow(Payout p) {
        return jdbc.queryForMap("SELECT * FROM \"CustomerPayout\" WHERE id = ?", p.id());
    }

    private String status(Payout p) {
        return (String) payoutRow(p).get("status");
    }

    private String razorpayStatus(Payout p) {
        return (String) payoutRow(p).get("razorpayStatus");
    }

    private JsonNode answers(Payout p) throws Exception {
        return mapper.readTree(jdbc.queryForObject("SELECT answers FROM \"Order\" WHERE id = ?", String.class, p.orderId()));
    }

    /** Moves the payout's clocks back so its backoff has passed and it counts as quiet. */
    private void backdate(Payout p) {
        LocalDateTime past = JsDates.nowUtc().minusMinutes(30);
        jdbc.update("UPDATE \"CustomerPayout\" SET \"nextTryAt\" = ?, \"updatedAt\" = ?, \"lastCheckedAt\" = ? WHERE id = ?",
                Timestamp.valueOf(past.plusMinutes(1)), Timestamp.valueOf(past), Timestamp.valueOf(past), p.id());
    }

    /** Hides (or shows again) the stub's payouts of this payout from lookups by reference, as if RazorpayX had none. */
    private void hideFromLookup(Payout p, boolean hide) {
        STUB.byId.values().stream()
                .filter(x -> x.path("reference_id").asText().startsWith(hide ? p.id() : "hidden-" + p.id()))
                .forEach(x -> x.put("reference_id", hide ? "hidden-" + x.path("reference_id").asText()
                        : x.path("reference_id").asText().substring("hidden-".length())));
    }

    private Map<String, Object> event(String eventId) {
        return jdbc.queryForMap("SELECT * FROM \"RazorpayEvent\" WHERE \"eventId\" = ?", eventId);
    }

    private void makeEventDue(String eventId) {
        jdbc.update("UPDATE \"RazorpayEvent\" SET \"nextAttemptAt\" = ? WHERE \"eventId\" = ?",
                Timestamp.valueOf(JsDates.nowUtc().minusSeconds(5)), eventId);
    }

    private int notifications(String title, String messagePart) {
        return jdbc.queryForObject("SELECT COALESCE(MAX(n), 0) FROM (SELECT COUNT(*) n FROM \"Notification\" "
                + "WHERE title = ? AND message LIKE ? GROUP BY \"userId\") x", Integer.class,
                title, "%" + messagePart + "%");
    }

    private int notifications(String title, String messagePart, String orderId) {
        return jdbc.queryForObject("SELECT COALESCE(MAX(n), 0) FROM (SELECT COUNT(*) n FROM \"Notification\" "
                + "WHERE title = ? AND \"orderId\" = ? GROUP BY \"userId\") x",
                Integer.class, title, orderId);
    }

    private static String sign(String secret, String body) {
        return RazorpaySignatures.hmacSha256Hex(secret, body.getBytes(StandardCharsets.UTF_8));
    }

    private Res webhook(String body, String eventId) throws Exception {
        HttpResponse<String> res = post(body, Map.of("X-Razorpay-Signature", sign(WEBHOOK_SECRET, body),
                "X-Razorpay-Event-Id", eventId));
        return new Res(res.statusCode(), mapper.readTree(res.body()));
    }

    private HttpResponse<String> post(String body, Map<String, String> headers) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/wallet/razorpay/webhook"))
                .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(body));
        headers.forEach(b::header);
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private String token(String email, String password) throws Exception {
        HttpResponse<String> res = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/auth/signin"))
                        .header("Content-Type", "application/json").header("X-Client", "mobile")
                        .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(Map.of("email", email, "password", password))))
                        .build(), HttpResponse.BodyHandlers.ofString());
        return res.headers().firstValue("X-Auth-Token").orElseThrow();
    }

    private JsonNode call(String method, String path, String bearer) throws Exception {
        HttpResponse<String> res = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("X-Client", "mobile").header("Authorization", "Bearer " + bearer)
                .method(method, HttpRequest.BodyPublishers.noBody()).build(), HttpResponse.BodyHandlers.ofString());
        assertThat(res.statusCode()).as(path + " → " + res.body()).isEqualTo(200);
        return mapper.readTree(res.body());
    }
}
