package in.fonzkart.backend.wallet;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import in.fonzkart.backend.support.PostgresTestBase;
import in.fonzkart.backend.support.RecordingMailTransport;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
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
 * The partner wallet end to end over HTTP, with Razorpay and RazorpayX replaced by a local stub (test keys, no real
 * money): top-up through Checkout + verify + webhook (credited once however often it arrives), the hold at executive
 * assignment, the debit and instant payout at pickup, the payout webhook, releases, and a payout an admin finishes by hand.
 */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(PostgresTestBase.RecordingMailConfig.class)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class WalletFlowIntegrationTest {

    static final String KEY_SECRET = "test_key_secret";
    static final String WEBHOOK_SECRET = "test_webhook_secret";

    @Container
    static final PostgreSQLContainer<?> POSTGRES = PostgresTestBase.prismaDatabaseWith(
            "db/02-catalog-data.sql", "db/03-staff-seed.sql", "db/04-pricing-rules-seed.sql");

    static final RazorpayStub STUB = new RazorpayStub();

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        PostgresTestBase.register(registry, POSTGRES);
        registry.add("fonzkart.wallet.razorpay-key-id", () -> "rzp_test_fonzkart");
        registry.add("fonzkart.wallet.razorpay-key-secret", () -> KEY_SECRET);
        registry.add("fonzkart.wallet.webhook-secret", () -> WEBHOOK_SECRET);
        registry.add("fonzkart.wallet.razorpay-base-url", STUB::url);
        registry.add("fonzkart.wallet.payout-account", () -> "2323230000000000");
        registry.add("fonzkart.wallet.checkout-url", () -> "https://www.fonzkart.in/wallet/pay/");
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
    private WalletService wallets;
    @Autowired
    private RecordingMailTransport mail;

    /** The 6-digit code in a code email (PriceCodes). */
    private static final Pattern EMAILED_CODE = Pattern.compile("letter-spacing: 8px[^>]*>(\\d{6})<");

    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newHttpClient();

    private String p1;
    private String p2;
    private String admin;
    private String rider;

    @BeforeEach
    void signIn() throws Exception {
        p1 = token("/api/auth/signin", Map.of("email", "p1@example.test", "password", "pw"));
        p2 = token("/api/auth/signin", Map.of("email", "p2@example.test", "password", "pw"));
        admin = token("/api/auth/signin", Map.of("email", "ops@example.test", "password", "pw"));
        rider = token("/api/executive/login", Map.of("phone", "+917000000001", "password", "riderpw"));
    }

    // ------------------------------------------------------------------------------------------------ top-ups

    @Test
    @Order(1)
    void aTopUpIsCreditedOnceWhetherCheckoutOrTheWebhookComesFirst() throws Exception {
        Res tooSmall = call("POST", "/api/wallet/topups", p2, Map.of("amount", 999));
        assertThat(tooSmall.status()).isEqualTo(400);
        assertThat(tooSmall.body().get("error").asText()).contains("₹1,000");
        assertThat(call("POST", "/api/wallet/topups", admin, Map.of("amount", 5000)).status()).isEqualTo(403);

        Res started = call("POST", "/api/wallet/topups", p2, Map.of("amount", 5000));
        assertThat(started.status()).isEqualTo(200);
        String topUpId = started.body().get("id").asText();
        assertThat(started.body().get("checkoutUrl").asText()).isEqualTo("https://www.fonzkart.in/wallet/pay/" + topUpId);
        assertThat(STUB.lastOrderAmount.get()).isEqualTo(500_000);

        // The checkout page (no sign-in) gets what Razorpay Checkout needs, never the secret.
        JsonNode checkout = call("GET", "/api/wallet/topups/" + topUpId + "/checkout", null, null).body();
        assertThat(checkout.get("keyId").asText()).isEqualTo("rzp_test_fonzkart");
        assertThat(checkout.get("amountPaise").asLong()).isEqualTo(500_000);
        assertThat(checkout.get("testMode").asBoolean()).isTrue();
        assertThat(checkout.toString()).doesNotContain(KEY_SECRET);
        String orderId = checkout.get("razorpayOrderId").asText();

        // A forged Checkout result is refused.
        Res forged = call("POST", "/api/wallet/topups/verify", null, Map.of("razorpay_order_id", orderId,
                "razorpay_payment_id", "pay_A", "razorpay_signature", "00ff"));
        assertThat(forged.status()).isEqualTo(400);
        assertThat(available("u-p2")).isZero();

        // The real one: verified, fetched from Razorpay, credited.
        STUB.payments.put("pay_A", payment("pay_A", orderId, 500_000, "captured"));
        Res verified = call("POST", "/api/wallet/topups/verify", null, Map.of("razorpay_order_id", orderId,
                "razorpay_payment_id", "pay_A", "razorpay_signature", checkoutSignature(orderId, "pay_A")));
        assertThat(verified.status()).isEqualTo(200);
        assertThat(verified.body().get("status").asText()).isEqualTo("paid");
        assertThat(available("u-p2")).isEqualTo(5000);

        // The webhook for the same payment, then the same delivery again: nothing more is added.
        String captured = webhookBody("payment.captured", "payment", payment("pay_A", orderId, 500_000, "captured"));
        assertThat(webhook(captured, "evt_A1").body().has("duplicate")).isFalse();
        assertThat(webhook(captured, "evt_A1").body().get("duplicate").asBoolean()).isTrue();
        assertThat(available("u-p2")).isEqualTo(5000);

        // A second top-up that only the webhooks report (the app was closed), as payment.captured AND order.paid.
        String second = call("POST", "/api/wallet/topups", p2, Map.of("amount", "2000")).body().get("id").asText();
        String secondOrder = call("GET", "/api/wallet/topups/" + second + "/checkout", null, null).body()
                .get("razorpayOrderId").asText();
        webhook(webhookBody("payment.captured", "payment", payment("pay_B", secondOrder, 200_000, "captured")), "evt_B1");
        webhook(webhookBody("order.paid", "payment", payment("pay_B", secondOrder, 200_000, "captured")), "evt_B2");
        webhook(webhookBody("payment.captured", "payment", payment("pay_B", secondOrder, 200_000, "captured")), "evt_B1");
        assertThat(available("u-p2")).isEqualTo(7000);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM \"WalletEntry\" WHERE \"partnerId\" = 'u-p2' AND kind = 'TOPUP'",
                Integer.class)).isEqualTo(2);
        assertThat(call("GET", "/api/wallet/topups/" + second, p2, null).body().get("status").asText()).isEqualTo("paid");

        // A webhook with a wrong signature changes nothing.
        HttpResponse<String> bad = raw("POST", "/api/wallet/razorpay/webhook", null, captured,
                Map.of("X-Razorpay-Signature", "deadbeef", "X-Razorpay-Event-Id", "evt_bad"));
        assertThat(bad.statusCode()).isEqualTo(400);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM \"RazorpayEvent\" WHERE \"eventId\" = 'evt_bad'", Integer.class)).isZero();
    }

    // ------------------------------------------------------------------------------------------------ pickups

    @Test
    @Order(2)
    void theWalletPaysTheCustomerInstantlyAtPickup() throws Exception {
        assertThat(call("POST", "/api/staff/wallets/u-p1/instant-pay", p1, Map.of("on", true)).status()).isEqualTo(403);
        assertThat(call("POST", "/api/staff/wallets/u-p1/instant-pay", admin, Map.of("on", true)).status()).isEqualTo(200);
        setAvailable("u-p1", 30000);

        String upi = order(20000, "{\"paymentMethod\":\"upi\",\"upiId\":\"cust.one@okaxis\",\"phone\":\"6000000001\"}");
        String second = order(15000, "{\"paymentMethod\":\"upi\",\"upiId\":\"cust.two@okaxis\"}");
        String cash = order(50000, "{\"paymentMethod\":\"cash\"}");

        // Assigning the executive holds the price.
        assertThat(call("POST", "/api/staff/orders/" + upi + "/rider", p1, Map.of("riderId", "r1")).status()).isEqualTo(200);
        assertThat(available("u-p1")).isEqualTo(10000);
        assertThat(held("u-p1")).isEqualTo(20000);

        // Not enough left for the next one: refused, nothing changes.
        Res low = call("POST", "/api/staff/orders/" + second + "/rider", p1, Map.of("riderId", "r1"));
        assertThat(low.status()).isEqualTo(400);
        assertThat(low.body().get("error").asText()).startsWith("Wallet balance too low: add ₹5,000");
        assertThat(status(second)).isEqualTo("Pending Pickup");
        assertThat(held("u-p1")).isEqualTo(20000);

        // A cash order does not use the wallet.
        assertThat(call("POST", "/api/staff/orders/" + cash + "/rider", p1, Map.of("riderId", "r1")).status()).isEqualTo(200);
        assertThat(held("u-p1")).isEqualTo(20000);

        // The executive goes to pay at the quoted price: the partner gets the amount and a code by email first;
        // nothing is paid or picked up yet.
        mail.clear();
        Res waiting = call("POST", "/api/executive/orders/" + upi + "/verification", rider, Map.of("offeredPrice", 20000,
                "riderAnswers", Map.of("answers", Map.of(), "notes", "", "imei", "356789104512345"), "verificationImages", List.of()));
        assertThat(waiting.status()).isEqualTo(200);
        assertThat(waiting.body().get("status").asText()).isEqualTo("awaiting_payment_code");
        assertThat(waiting.body().get("emailed").asBoolean()).isTrue();
        assertThat(status(upi)).isEqualTo("assigned");
        assertThat(held("u-p1")).isEqualTo(20000);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM \"CustomerPayout\" WHERE \"orderId\" = ?", Integer.class, upi)).isZero();
        RecordingMailTransport.Sent toPartner = codeEmail("p1@example.test");
        assertThat(toPartner.message().subject()).startsWith("Payment code: ₹20,000 for order #");
        assertThat(toPartner.message().html()).contains("font-size: 44px").contains("UPI cu***@okaxis").contains("Ravi");
        String code = codeIn(toPartner);
        JsonNode forRider = call("GET", "/api/executive/orders/" + upi, rider, null).body().at("/answers/paymentConfirm");
        assertThat(forRider.get("status").asText()).isEqualTo("pending");
        assertThat(forRider.get("price").asLong()).isEqualTo(20000);
        assertThat(forRider.get("sentTo").asText()).isEqualTo("p***@example.test");
        assertThat(forRider.has("codeMac")).isFalse();
        // Asking again before the code does not send another one.
        assertThat(call("POST", "/api/executive/orders/" + upi + "/status", rider, Map.of("status", "picked_up")).body()
                .get("status").asText()).isEqualTo("awaiting_payment_code");
        assertThat(mail.sent().stream().filter(s -> s.message().subject().startsWith("Payment code")).count()).isEqualTo(1);
        Res wrong = call("POST", "/api/executive/orders/" + upi + "/payment-code", rider, Map.of("code", code.equals("000000") ? "111111" : "000000"));
        assertThat(wrong.status()).isEqualTo(400);
        assertThat(wrong.body().get("error").asText()).isEqualTo("That code is not right. 4 tries left.");
        assertThat(held("u-p1")).isEqualTo(20000);

        // The partner's code: wallet charged, customer paid through RazorpayX at once, device picked up.
        Res picked = call("POST", "/api/executive/orders/" + upi + "/payment-code", rider, Map.of("code", code));
        assertThat(picked.status()).isEqualTo(200);
        assertThat(picked.body().get("status").asText()).isEqualTo("picked_up");
        assertThat(status(upi)).isEqualTo("picked_up");
        assertThat(answers(upi).path("paymentConfirm").path("status").asText()).isEqualTo("confirmed");
        assertThat(available("u-p1")).isEqualTo(10000);
        assertThat(held("u-p1")).isZero();

        Map<String, Object> payout = jdbc.queryForMap("SELECT * FROM \"CustomerPayout\" WHERE \"orderId\" = ?", upi);
        assertThat(payout.get("status")).isEqualTo("sending");
        assertThat(payout.get("amountPaise")).isEqualTo(2_000_000L);
        assertThat(payout.get("destination")).isEqualTo("UPI cu***@okaxis");
        String razorpayPayoutId = (String) payout.get("razorpayPayoutId");
        assertThat(razorpayPayoutId).startsWith("pout_");
        JsonNode sent = STUB.payouts.get(0);
        assertThat(sent.get("mode").asText()).isEqualTo("UPI");
        assertThat(sent.get("amount").asLong()).isEqualTo(2_000_000);
        assertThat(sent.get("account_number").asText()).isEqualTo("2323230000000000");
        assertThat(sent.path("fund_account").path("vpa").path("address").asText()).isEqualTo("cust.one@okaxis");
        assertThat(STUB.idempotencyKeys.get(0)).isEqualTo(payout.get("id") + "-0");
        assertThat(answers(upi).path("payout").path("status").asText()).isEqualTo("sending");
        assertThat(answers(upi).path("payout").path("via").asText()).isEqualTo("wallet");

        // The executive cannot mark it paid: Fonzkart pays it.
        Res markByRider = call("POST", "/api/executive/orders/" + upi + "/payout", rider, Map.of("reference", "x"));
        assertThat(markByRider.status()).isEqualTo(400);
        assertThat(markByRider.body().get("error").asText()).contains("partner wallet");

        // RazorpayX reports it processed (twice): paid once, with the UTR on the order.
        ObjectNode processed = (ObjectNode) mapper.createObjectNode().put("id", razorpayPayoutId).put("status", "processed")
                .put("utr", "UTR000111").put("reference_id", (String) payout.get("id")).put("amount", 2_000_000);
        String body = webhookBody("payout.processed", "payout", processed);
        webhook(body, "evt_P1");
        assertThat(webhook(body, "evt_P1").body().get("duplicate").asBoolean()).isTrue();
        JsonNode orderPayout = answers(upi).path("payout");
        assertThat(orderPayout.path("status").asText()).isEqualTo("paid");
        assertThat(orderPayout.path("reference").asText()).isEqualTo("UTR000111");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM \"Notification\" WHERE \"orderId\" = ? AND title = 'Payment sent'",
                Integer.class, upi)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM \"WalletEntry\" WHERE \"orderId\" = ? AND kind = 'DEBIT'",
                Integer.class, upi)).isEqualTo(1);

        // What the partner and the admins see.
        JsonNode mine = call("GET", "/api/wallet", p1, null).body();
        assertThat(mine.get("available").asDouble()).isEqualTo(10000);
        assertThat(mine.get("instantPay").asBoolean()).isTrue();
        JsonNode debit = null;
        for (JsonNode e : mine.get("entries")) {
            if ("DEBIT".equals(e.get("kind").asText())) {
                debit = e;
            }
        }
        assertThat(debit).isNotNull();
        assertThat(debit.get("amount").asDouble()).isEqualTo(-20000);
        assertThat(debit.path("payout").path("status").asText()).isEqualTo("paid");
        JsonNode overview = call("GET", "/api/staff/wallets", admin, null).body();
        JsonNode one = null;
        for (JsonNode p : overview.get("partners")) {
            if ("u-p1".equals(p.get("id").asText())) {
                one = p;
            }
        }
        assertThat(one.get("available").asDouble()).isEqualTo(10000);
        assertThat(one.get("instantPay").asBoolean()).isTrue();
        assertThat(call("GET", "/api/staff/wallets", p1, null).status()).isEqualTo(403);
    }

    @Test
    @Order(3)
    void holdsFollowThePickupAndAreReleasedWhenItEnds() throws Exception {
        setAvailable("u-p1", 10000);
        long heldBefore = held("u-p1");
        String o = order(4000, "{\"paymentMethod\":\"bank_transfer\",\"bankAccount\":\"123456789012\",\"bankIfsc\":\"HDFC0001234\",\"bankAccountName\":\"Cust One\"}");
        call("POST", "/api/staff/orders/" + o + "/rider", p1, Map.of("riderId", "r1"));
        assertThat(held("u-p1") - heldBefore).isEqualTo(4000);

        // A higher price is approved: the hold follows it.
        call("POST", "/api/executive/orders/" + o + "/verification", rider, Map.of("offeredPrice", 5000,
                "riderAnswers", Map.of("answers", Map.of(), "notes", "", "imei", "356789104512345"), "verificationImages", List.of()));
        assertThat(status(o)).isEqualTo("pending_verification");
        assertThat(call("POST", "/api/staff/orders/" + o, admin, Map.of("action", "approve_verification")).status()).isEqualTo(200);
        assertThat(held("u-p1") - heldBefore).isEqualTo(5000);

        // Cancelled: released. Restored: held again.
        call("POST", "/api/staff/orders/" + o, p1, Map.of("action", "fail_order", "reason", "Customer away"));
        assertThat(held("u-p1")).isEqualTo(heldBefore);
        call("POST", "/api/staff/orders/" + o, admin, Map.of("action", "restore_order"));
        assertThat(held("u-p1") - heldBefore).isEqualTo(5000);

        // Re-routed to another partner: released.
        assertThat(call("POST", "/api/staff/orders/" + o + "/partner", admin, Map.of("partnerId", "u-p2")).status()).isEqualTo(200);
        assertThat(held("u-p1")).isEqualTo(heldBefore);

        // A hold whose order vanished (deleted outside the app) is released by the upkeep job.
        String gone = order(1000, "{\"paymentMethod\":\"upi\",\"upiId\":\"x@okaxis\"}");
        call("POST", "/api/staff/orders/" + gone + "/rider", p1, Map.of("riderId", "r1"));
        assertThat(held("u-p1") - heldBefore).isEqualTo(1000);
        jdbc.update("DELETE FROM \"Order\" WHERE id = ?", gone);
        assertThat(wallets.releaseStaleHolds()).isGreaterThanOrEqualTo(1);
        assertThat(held("u-p1")).isEqualTo(heldBefore);
        assertThat(available("u-p1")).isEqualTo(10000);
    }

    @Test
    @Order(4)
    void aRefusedPayoutIsFinishedByAnAdminByHand() throws Exception {
        setAvailable("u-p1", 10000);
        String o = order(1500, "{\"paymentMethod\":\"upi\",\"upiId\":\"refuse@okaxis\"}");
        call("POST", "/api/staff/orders/" + o + "/rider", p1, Map.of("riderId", "r1"));
        // "Confirm pickup" (the other way to pick up): the partner's code, then charged the same way; RazorpayX
        // refuses the UPI ID.
        mail.clear();
        Res waiting = call("POST", "/api/executive/orders/" + o + "/status", rider, Map.of("status", "picked_up"));
        assertThat(waiting.status()).isEqualTo(200);
        assertThat(waiting.body().get("status").asText()).isEqualTo("awaiting_payment_code");
        assertThat(status(o)).isEqualTo("assigned");
        Res resent = call("POST", "/api/executive/orders/" + o + "/payment-code/resend", rider, null);
        assertThat(resent.status()).isEqualTo(200);
        assertThat(resent.body().get("sentTo").asText()).isEqualTo("p***@example.test");
        // Only the newest code works.
        assertThat(call("POST", "/api/executive/orders/" + o + "/payment-code", rider,
                Map.of("code", codeIn(mail.sent().get(mail.sent().size() - 1)))).status()).isEqualTo(200);
        assertThat(status(o)).isEqualTo("picked_up");
        Map<String, Object> payout = jdbc.queryForMap("SELECT * FROM \"CustomerPayout\" WHERE \"orderId\" = ?", o);
        assertThat(payout.get("status")).isEqualTo("failed");
        assertThat((String) payout.get("failureReason")).contains("Invalid VPA");
        assertThat(available("u-p1")).isEqualTo(8500); // the partner bought the device; Fonzkart still owes the customer

        JsonNode open = call("GET", "/api/staff/wallets/payouts?status=open", admin, null).body();
        JsonNode listed = null;
        for (JsonNode p : open) {
            if (o.equals(p.get("orderId").asText())) {
                listed = p;
            }
        }
        assertThat(listed.path("details").path("upiId").asText()).isEqualTo("refuse@okaxis");
        String payoutId = listed.get("id").asText();

        Res noUtr = call("POST", "/api/staff/wallets/payouts/" + payoutId + "/paid", admin, Map.of("reference", " "));
        assertThat(noUtr.status()).isEqualTo(400);
        assertThat(call("POST", "/api/staff/wallets/payouts/" + payoutId + "/paid", p1, Map.of("reference", "UTR9")).status())
                .isEqualTo(403);
        Res paid = call("POST", "/api/staff/wallets/payouts/" + payoutId + "/paid", admin, Map.of("reference", "UTR999"));
        assertThat(paid.status()).isEqualTo(200);
        assertThat(answers(o).path("payout").path("status").asText()).isEqualTo("paid");
        assertThat(answers(o).path("payout").path("reference").asText()).isEqualTo("UTR999");
        assertThat(call("POST", "/api/staff/wallets/payouts/" + payoutId + "/paid", admin, Map.of("reference", "UTR999")).status())
                .isEqualTo(400);
    }

    @Test
    @Order(5)
    void takingUpAnOrderHoldsItsPriceAndALowWalletCannotTakeItUp() throws Exception {
        setAvailable("u-p1", 3000);
        long heldBefore = held("u-p1");
        String open = openOrder(2000, "{\"paymentMethod\":\"upi\",\"upiId\":\"open@okaxis\"}");
        Res accepted = call("POST", "/api/staff/orders/" + open + "/accept", p1, null);
        assertThat(accepted.status()).isEqualTo(200);
        assertThat(held("u-p1") - heldBefore).isEqualTo(2000);
        assertThat(available("u-p1")).isEqualTo(1000);
        // Assigning the executive afterwards holds nothing more.
        assertThat(call("POST", "/api/staff/orders/" + open + "/rider", p1, Map.of("riderId", "r1")).status()).isEqualTo(200);
        assertThat(held("u-p1") - heldBefore).isEqualTo(2000);

        String tooBig = openOrder(5000, "{\"paymentMethod\":\"upi\",\"upiId\":\"big@okaxis\"}");
        Res refused = call("POST", "/api/staff/orders/" + tooBig + "/accept", p1, null);
        assertThat(refused.status()).isEqualTo(400);
        assertThat(refused.body().get("error").asText()).startsWith("Wallet balance too low");
        assertThat(jdbc.queryForObject("SELECT \"partnerId\" FROM \"Order\" WHERE id = ?", String.class, tooBig)).isNull();
    }

    // ------------------------------------------------------------------------------------------------ helpers

    private RecordingMailTransport.Sent codeEmail(String to) {
        return mail.sent().stream().filter(s -> s.message().to().equals(to) && s.message().subject().startsWith("Payment code"))
                .reduce((a, b) -> b).orElseThrow(() -> new AssertionError("no payment code emailed to " + to));
    }

    private static String codeIn(RecordingMailTransport.Sent email) {
        Matcher m = EMAILED_CODE.matcher(email.message().html());
        assertThat(m.find()).as("a code in the email").isTrue();
        return m.group(1);
    }

    /** An order offered to every partner covering its pincode (no partner yet). */
    private String openOrder(int price, String answers) {
        String id = "w-" + UUID.randomUUID();
        jdbc.update("INSERT INTO \"Order\" (id, \"userId\", device, price, status, address, answers, \"createdAt\", "
                        + "\"updatedAt\", pincode) VALUES (?, 'u-cust', 'iPhone 13 (128GB)', ?, 'Pending Pickup', "
                        + "'2 Open St, Chennai', ?, now(), now(), '600001')", id, price, answers);
        return id;
    }

    private record Res(int status, JsonNode body) {
    }

    private String order(int price, String answers) {
        String id = "w-" + UUID.randomUUID();
        jdbc.update("INSERT INTO \"Order\" (id, \"userId\", device, price, status, address, answers, \"createdAt\", "
                        + "\"updatedAt\", pincode, \"partnerId\") VALUES (?, 'u-cust', 'iPhone 13 (128GB)', ?, 'Pending Pickup', "
                        + "'1 Wallet St, Chennai', ?, now(), now(), '600001', 'u-p1')", id, price, answers);
        return id;
    }

    private void setAvailable(String partnerId, long rupees) throws Exception {
        long now = available(partnerId);
        if (now != rupees) {
            assertThat(call("POST", "/api/staff/wallets/" + partnerId + "/adjust", admin,
                    Map.of("amount", rupees - now, "note", "test setup")).status()).isEqualTo(200);
        }
    }

    private long available(String partnerId) {
        Long paise = jdbc.queryForObject("SELECT COALESCE(SUM(\"availablePaise\"), 0) FROM \"WalletEntry\" WHERE \"partnerId\" = ?",
                Long.class, partnerId);
        return paise / 100;
    }

    private long held(String partnerId) {
        Long paise = jdbc.queryForObject("SELECT COALESCE(SUM(\"heldPaise\"), 0) FROM \"WalletEntry\" WHERE \"partnerId\" = ?",
                Long.class, partnerId);
        return paise / 100;
    }

    private String status(String orderId) {
        return jdbc.queryForObject("SELECT status FROM \"Order\" WHERE id = ?", String.class, orderId);
    }

    private JsonNode answers(String orderId) throws Exception {
        return mapper.readTree(jdbc.queryForObject("SELECT answers FROM \"Order\" WHERE id = ?", String.class, orderId));
    }

    private static ObjectNode payment(String id, String orderId, long amount, String status) {
        return new ObjectMapper().createObjectNode().put("id", id).put("order_id", orderId).put("amount", amount)
                .put("status", status).put("method", "upi");
    }

    private String webhookBody(String event, String entityName, JsonNode entity) throws Exception {
        ObjectNode body = mapper.createObjectNode();
        body.put("entity", "event");
        body.put("event", event);
        body.putObject("payload").putObject(entityName).set("entity", entity);
        return mapper.writeValueAsString(body);
    }

    private Res webhook(String body, String eventId) throws Exception {
        String signature = RazorpaySignatures.hmacSha256Hex(WEBHOOK_SECRET, body.getBytes(StandardCharsets.UTF_8));
        HttpResponse<String> res = raw("POST", "/api/wallet/razorpay/webhook", null, body,
                Map.of("X-Razorpay-Signature", signature, "X-Razorpay-Event-Id", eventId));
        assertThat(res.statusCode()).isEqualTo(200);
        return new Res(res.statusCode(), mapper.readTree(res.body()));
    }

    private static String checkoutSignature(String orderId, String paymentId) {
        return RazorpaySignatures.hmacSha256Hex(KEY_SECRET, (orderId + "|" + paymentId).getBytes(StandardCharsets.UTF_8));
    }

    private String token(String path, Map<String, Object> body) throws Exception {
        HttpResponse<String> res = http.send(HttpRequest.newBuilder(uri(path))
                        .header("Content-Type", "application/json").header("X-Client", "mobile")
                        .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body))).build(),
                HttpResponse.BodyHandlers.ofString());
        return res.headers().firstValue("X-Auth-Token").orElseThrow(() -> new IllegalStateException("no token for " + body));
    }

    private Res call(String method, String path, String bearer, Object body) throws Exception {
        HttpResponse<String> res = raw(method, path, bearer, body == null ? null : mapper.writeValueAsString(body), Map.of());
        return new Res(res.statusCode(), res.body() == null || res.body().isEmpty() ? null : mapper.readTree(res.body()));
    }

    private HttpResponse<String> raw(String method, String path, String bearer, String json, Map<String, String> headers)
            throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(uri(path)).header("X-Client", "mobile");
        if (bearer != null) {
            b.header("Authorization", "Bearer " + bearer);
        }
        headers.forEach(b::header);
        if (json != null) {
            b.header("Content-Type", "application/json").method(method, HttpRequest.BodyPublishers.ofString(json));
        } else {
            b.method(method, HttpRequest.BodyPublishers.noBody());
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }

    /**
     * Razorpay and RazorpayX as far as the wallet uses them. Payouts to a UPI ID starting with "refuse" are refused
     * (400, as RazorpayX answers a bad VPA); the same idempotency key returns the same payout.
     */
    static final class RazorpayStub {
        final Map<String, ObjectNode> payments = new ConcurrentHashMap<>();
        final List<JsonNode> payouts = new CopyOnWriteArrayList<>();
        final List<String> idempotencyKeys = new CopyOnWriteArrayList<>();
        final java.util.concurrent.atomic.AtomicLong lastOrderAmount = new java.util.concurrent.atomic.AtomicLong();
        private final Map<String, String> payoutByKey = new ConcurrentHashMap<>();
        private final AtomicInteger counter = new AtomicInteger();
        private final ObjectMapper mapper = new ObjectMapper();
        private final HttpServer server;

        RazorpayStub() {
            try {
                server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
            } catch (IOException e) {
                throw new IllegalStateException(e);
            }
            server.createContext("/v1/", this::handle);
            server.start();
        }

        String url() {
            return "http://localhost:" + server.getAddress().getPort();
        }

        void stop() {
            server.stop(0);
        }

        private void handle(HttpExchange ex) throws IOException {
            String path = ex.getRequestURI().getPath();
            String method = ex.getRequestMethod();
            byte[] in = ex.getRequestBody().readAllBytes();
            JsonNode body = in.length == 0 ? mapper.createObjectNode() : mapper.readTree(in);
            if (ex.getRequestHeaders().getFirst("Authorization") == null) {
                send(ex, 401, "{\"error\":{\"description\":\"no auth\"}}");
                return;
            }
            if ("POST".equals(method) && path.equals("/v1/orders")) {
                lastOrderAmount.set(body.path("amount").asLong());
                send(ex, 200, mapper.createObjectNode().put("id", "order_" + counter.incrementAndGet())
                        .put("amount", body.path("amount").asLong()).put("status", "created").toString());
            } else if ("GET".equals(method) && path.startsWith("/v1/payments/")) {
                ObjectNode p = payments.get(path.substring("/v1/payments/".length()));
                send(ex, p == null ? 404 : 200, p == null ? "{\"error\":{\"description\":\"not found\"}}" : p.toString());
            } else if ("POST".equals(method) && path.endsWith("/capture")) {
                String id = path.substring("/v1/payments/".length(), path.length() - "/capture".length());
                ObjectNode p = payments.get(id);
                p.put("status", "captured");
                send(ex, 200, p.toString());
            } else if ("POST".equals(method) && path.equals("/v1/payouts")) {
                String key = ex.getRequestHeaders().getFirst("X-Payout-Idempotency");
                payouts.add(body);
                idempotencyKeys.add(key);
                if (body.path("fund_account").path("vpa").path("address").asText().startsWith("refuse")) {
                    send(ex, 400, "{\"error\":{\"code\":\"BAD_REQUEST_ERROR\",\"description\":\"Invalid VPA\"}}");
                    return;
                }
                String id = payoutByKey.computeIfAbsent(key, k -> "pout_" + counter.incrementAndGet());
                send(ex, 200, mapper.createObjectNode().put("id", id).put("status", "processing")
                        .put("reference_id", body.path("reference_id").asText()).put("amount", body.path("amount").asLong())
                        .toString());
            } else {
                send(ex, 404, "{\"error\":{\"description\":\"unknown\"}}");
            }
        }

        private static void send(HttpExchange ex, int status, String json) throws IOException {
            byte[] out = json.getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().add("Content-Type", "application/json");
            ex.sendResponseHeaders(status, out.length);
            ex.getResponseBody().write(out);
            ex.close();
        }
    }
}
