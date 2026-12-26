package in.fonzkart.backend.order;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.fonzkart.backend.support.PostgresTestBase;
import in.fonzkart.backend.support.RecordingMailTransport;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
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
 * A changed price at pickup, over HTTP: a price the check worked out needs no approval, only the customer's code from
 * their email; a price the executive typed needs approval first, then the code. Without the right code the device is
 * not picked up, wrong codes run out, and the code never shows in an order anyone can read.
 */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(PostgresTestBase.RecordingMailConfig.class)
class PriceCodeFlowIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = PostgresTestBase.prismaDatabaseWith(
            "db/02-catalog-data.sql", "db/03-staff-seed.sql", "db/04-pricing-rules-seed.sql");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        PostgresTestBase.register(registry, POSTGRES);
    }

    private static final Pattern EMAILED_CODE = Pattern.compile("letter-spacing: 8px[^>]*>(\\d{6})<");
    private static final Map<String, Object> BOOKED = Map.of("physical_condition", "good", "body_condition", "flawless",
            "accessories", List.of("charger", "box", "bill"), "paymentMethod", "upi", "upiId", "cust@upi", "phone", "9000000001");

    @LocalServerPort
    private int port;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private RecordingMailTransport mail;

    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newHttpClient();

    private String admin;
    private String customer;
    private String rider;

    @BeforeEach
    void signIn() throws Exception {
        admin = token("/api/auth/signin", Map.of("email", "ops@example.test", "password", "pw"));
        customer = token("/api/auth/signin", Map.of("email", "cust@example.test", "password", "pw"));
        rider = token("/api/executive/login", Map.of("phone", "+917000000001", "password", "riderpw"));
    }

    @Test
    void aPriceTheCheckWorkedOutNeedsOnlyTheCustomersCode() throws Exception {
        Booked o = book();
        long checked = checkedPrice();
        assertThat(checked).isLessThan(o.quote());

        mail.clear();
        Res sent = check(o.id(), checked);
        assertThat(sent.status()).isEqualTo(200);
        assertThat(sent.body().get("status").asText()).isEqualTo("awaiting_customer_code");
        assertThat(sent.body().get("emailed").asBoolean()).isTrue();

        // No approval: still with the executive, nobody asked to approve, the quote unchanged until the code.
        assertThat(column(o.id(), "status")).isEqualTo("assigned");
        assertThat(column(o.id(), "price")).isEqualTo(String.valueOf(o.quote()));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM \"Notification\" WHERE \"orderId\" = ? AND type = 'order_price_review'",
                Integer.class, o.id())).isZero();

        // The email: the new price large and bold, the quote, and the code.
        List<RecordingMailTransport.Sent> emails = priceEmails();
        assertThat(emails).hasSize(1);
        assertThat(emails.get(0).message().subject()).startsWith("Confirm your price: ₹").endsWith("for your iPhone 13");
        assertThat(emails.get(0).message().html()).contains("font-size: 44px").contains("Your quote was ₹");

        // Both sides see the price waiting for the code, never the code or its hash.
        JsonNode forExecutive = call("GET", "/api/executive/orders/" + o.id(), rider, null).body();
        JsonNode confirm = forExecutive.at("/answers/priceConfirm");
        assertThat(confirm.get("status").asText()).isEqualTo("pending");
        assertThat(confirm.get("price").asLong()).isEqualTo(checked);
        assertThat(confirm.get("quotedPrice").asLong()).isEqualTo(o.quote());
        assertThat(confirm.get("sentTo").asText()).isEqualTo("c***@example.test");
        String code = codeIn(emails.get(0));
        assertThat(forExecutive.toString()).doesNotContain("codeMac").doesNotContain(code);
        assertThat(call("GET", "/api/orders/" + o.id(), customer, null).body().toString()).doesNotContain("codeMac").doesNotContain(code);

        // Not without the code; a wrong code counts.
        Res early = call("POST", "/api/executive/orders/" + o.id() + "/status", rider, Map.of("status", "picked_up"));
        assertThat(early.status()).isEqualTo(400);
        assertThat(early.body().get("error").asText()).isEqualTo("Enter the customer's code to confirm the new price.");
        assertThat(enter(o.id(), wrong(code)).body().get("error").asText()).isEqualTo("That code is not right. 4 tries left.");

        // A new code replaces the old one.
        Res again = call("POST", "/api/executive/orders/" + o.id() + "/price-code/resend", rider, null);
        assertThat(again.status()).isEqualTo(200);
        assertThat(again.body().get("emailed").asBoolean()).isTrue();
        assertThat(again.body().get("sentTo").asText()).isEqualTo("c***@example.test");
        String fresh = codeIn(priceEmails().get(1));
        if (!fresh.equals(code)) {
            assertThat(enter(o.id(), code).status()).isEqualTo(400);
        }

        // The right code: picked up at the checked price.
        Res done = enter(o.id(), fresh);
        assertThat(done.status()).isEqualTo(200);
        assertThat(done.body().get("status").asText()).isEqualTo("picked_up");
        assertThat(column(o.id(), "status")).isEqualTo("picked_up");
        assertThat(column(o.id(), "price")).isEqualTo(String.valueOf(checked));
        JsonNode after = call("GET", "/api/executive/orders/" + o.id(), rider, null).body().at("/answers/priceConfirm");
        assertThat(after.get("status").asText()).isEqualTo("confirmed");
        assertThat(after.has("codeMac")).isFalse();
        assertThat(enter(o.id(), fresh).body().get("error").asText()).isEqualTo("Invalid: Not possible in the order's current status");
    }

    @Test
    void wrongCodesRunOutUntilANewCodeIsSent() throws Exception {
        Booked o = book();
        mail.clear();
        check(o.id(), checkedPrice());
        String code = codeIn(priceEmails().get(0));
        for (String left : List.of("4 tries", "3 tries", "2 tries", "1 try")) {
            assertThat(enter(o.id(), wrong(code)).body().get("error").asText()).isEqualTo("That code is not right. " + left + " left.");
        }
        assertThat(enter(o.id(), wrong(code)).body().get("error").asText()).isEqualTo("That code is not right. Send the customer a new code.");
        // Even the right code no longer works.
        assertThat(enter(o.id(), code).body().get("error").asText()).isEqualTo("Too many wrong codes. Send the customer a new code.");
        assertThat(column(o.id(), "status")).isEqualTo("assigned");

        call("POST", "/api/executive/orders/" + o.id() + "/price-code/resend", rider, null);
        assertThat(enter(o.id(), codeIn(priceEmails().get(1))).body().get("status").asText()).isEqualTo("picked_up");
    }

    @Test
    void aPriceTheExecutiveTypedNeedsApprovalThenTheCode() throws Exception {
        Booked o = book();
        long checked = checkedPrice();
        long typed = checked - 500;

        mail.clear();
        Res review = check(o.id(), typed);
        assertThat(review.body().get("status").asText()).isEqualTo("pending_verification");
        JsonNode pending = call("GET", "/api/executive/orders/" + o.id(), rider, null).body().at("/answers/priceReview");
        assertThat(pending.get("requestedPrice").asLong()).isEqualTo(typed);
        assertThat(pending.get("systemPrice").asLong()).as("the approver sees the system's price").isEqualTo(checked);
        assertThat(priceEmails()).isEmpty();

        Res approved = call("POST", "/api/staff/orders/" + o.id(), admin, Map.of("action", "approve_verification"));
        assertThat(approved.status()).isEqualTo(200);
        assertThat(column(o.id(), "status")).isEqualTo("assigned");
        assertThat(priceEmails()).hasSize(1);
        Res early = call("POST", "/api/executive/orders/" + o.id() + "/status", rider, Map.of("status", "picked_up"));
        assertThat(early.body().get("error").asText()).isEqualTo("Enter the customer's code to confirm the new price.");

        assertThat(enter(o.id(), codeIn(priceEmails().get(0))).body().get("status").asText()).isEqualTo("picked_up");
        assertThat(column(o.id(), "price")).isEqualTo(String.valueOf(typed));
    }

    @Test
    void pickAnywayWaitsForTheApprovalEvenAtTheQuotedPrice() throws Exception {
        Booked o = book();
        mail.clear();
        Res asked = call("POST", "/api/executive/orders/" + o.id() + "/verification", rider, Map.of("offeredPrice", o.quote(),
                "riderAnswers", Map.of("answers", Map.of(), "notes", "", "imei", "356789104512345"),
                "verificationImages", List.of("/uploads/front.jpg", "/uploads/back.jpg"),
                "pickAnyway", Map.of("reason", "Customer swapped the SIM tray", "issues", List.of("IMEI 1 is another phone"))));
        assertThat(asked.status()).isEqualTo(200);
        assertThat(asked.body().get("status").asText()).isEqualTo("pending_verification");
        JsonNode review = call("GET", "/api/executive/orders/" + o.id(), rider, null).body().at("/answers/priceReview");
        assertThat(review.get("pickAnyway").asBoolean()).isTrue();
        assertThat(review.get("note").asText()).isEqualTo("Customer swapped the SIM tray");
        assertThat(review.at("/issues/0").asText()).isEqualTo("IMEI 1 is another phone");
        assertThat(review.has("skipCustomerCode")).isFalse();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM \"Notification\" WHERE \"orderId\" = ? AND type = 'order_price_review'"
                + " AND title = 'Pick up anyway?'", Integer.class, o.id())).isPositive();

        // Not before the approval.
        assertThat(call("POST", "/api/executive/orders/" + o.id() + "/status", rider, Map.of("status", "picked_up")).status())
                .isEqualTo(400);
        assertThat(call("POST", "/api/staff/orders/" + o.id(), admin, Map.of("action", "approve_verification")).status())
                .isEqualTo(200);
        assertThat(column(o.id(), "status")).isEqualTo("assigned");
        assertThat(priceEmails()).as("the quoted price: no customer code").isEmpty();
        Res picked = call("POST", "/api/executive/orders/" + o.id() + "/status", rider, Map.of("status", "picked_up"));
        assertThat(picked.status()).isEqualTo(200);
        assertThat(column(o.id(), "status")).isEqualTo("picked_up");
        assertThat(column(o.id(), "price")).isEqualTo(String.valueOf(o.quote()));
    }

    /** The invoice names the device by it: no ordinary pickup with a missing or half-typed number. */
    @Test
    void aPickupNeedsTheWholeImeiOrASerialNumber() throws Exception {
        Booked o = book();
        Map<String, String> refused = Map.of(
                "", "Enter the IMEI (dial *#06#) or the serial number. Can't read it? Use Pick anyway to ask the partner.",
                "000001", "An IMEI has 15 digits; this has 6.");
        for (Map.Entry<String, String> number : refused.entrySet()) {
            Res r = call("POST", "/api/executive/orders/" + o.id() + "/verification", rider, Map.of("offeredPrice", o.quote(),
                    "riderAnswers", Map.of("answers", Map.of(), "notes", "", "imei", number.getKey()),
                    "verificationImages", List.of("/uploads/front.jpg", "/uploads/back.jpg")));
            assertThat(r.status()).isEqualTo(400);
            assertThat(r.body().get("error").asText()).isEqualTo(number.getValue());
        }
        assertThat(column(o.id(), "status")).isEqualTo("assigned");

        // A phone that will not start: the partner decides.
        Res asked = call("POST", "/api/executive/orders/" + o.id() + "/verification", rider, Map.of("offeredPrice", o.quote(),
                "riderAnswers", Map.of("answers", Map.of(), "notes", "", "imei", ""),
                "verificationImages", List.of("/uploads/front.jpg", "/uploads/back.jpg"),
                "pickAnyway", Map.of("reason", "The phone does not start", "issues", List.of("IMEI 1: could not be read."))));
        assertThat(asked.status()).isEqualTo(200);
        assertThat(asked.body().get("status").asText()).isEqualTo("pending_verification");

        // Devices without an IMEI: the serial number.
        Booked laptop = book();
        Res bySerial = call("POST", "/api/executive/orders/" + laptop.id() + "/verification", rider, Map.of("offeredPrice", laptop.quote(),
                "riderAnswers", Map.of("answers", Map.of(), "notes", "", "imei", "", "serial", "C02XK1ABJGH5"),
                "verificationImages", List.of("/uploads/front.jpg", "/uploads/back.jpg")));
        assertThat(bySerial.status()).isEqualTo(200);
        assertThat(column(laptop.id(), "status")).isEqualTo("picked_up");
    }

    @Test
    void pickAnywayNeedsAReason() throws Exception {
        Booked o = book();
        Res refused = call("POST", "/api/executive/orders/" + o.id() + "/verification", rider, Map.of("offeredPrice", o.quote(),
                "riderAnswers", Map.of("answers", Map.of()), "verificationImages", List.of(),
                "pickAnyway", Map.of("reason", " ", "issues", List.of("IMEI 1 is another phone"))));
        assertThat(refused.status()).isEqualTo(400);
        assertThat(refused.body().get("error").asText()).isEqualTo("Say why the device should be picked up anyway.");
        assertThat(column(o.id(), "status")).isEqualTo("assigned");
    }

    @Test
    void withoutTheCustomersCodeThePartnersApprovalLetsThePickupGoAhead() throws Exception {
        Booked o = book();
        long checked = checkedPrice();
        mail.clear();
        check(o.id(), checked);
        assertThat(priceEmails()).hasSize(1);

        Res asked = call("POST", "/api/executive/orders/" + o.id() + "/pick-anyway", rider,
                Map.of("reason", "Customer has no email on this phone; agreed the price in person"));
        assertThat(asked.status()).isEqualTo(200);
        assertThat(asked.body().get("status").asText()).isEqualTo("pending_verification");
        JsonNode order = call("GET", "/api/executive/orders/" + o.id(), rider, null).body();
        assertThat(order.at("/answers/priceReview/skipCustomerCode").asBoolean()).isTrue();
        assertThat(order.at("/answers/priceReview/requestedPrice").asLong()).isEqualTo(checked);
        assertThat(order.at("/answers/priceConfirm/status").asText()).isEqualTo("set_aside");
        assertThat(order.toString()).doesNotContain("codeMac");

        assertThat(call("POST", "/api/staff/orders/" + o.id(), admin, Map.of("action", "approve_verification")).status())
                .isEqualTo(200);
        assertThat(priceEmails()).as("no second code for the customer").hasSize(1);
        Res picked = call("POST", "/api/executive/orders/" + o.id() + "/status", rider, Map.of("status", "picked_up"));
        assertThat(picked.status()).isEqualTo(200);
        assertThat(column(o.id(), "status")).isEqualTo("picked_up");
        assertThat(column(o.id(), "price")).isEqualTo(String.valueOf(checked));

        // Only while a code is waiting.
        Booked other = book();
        Res nothing = call("POST", "/api/executive/orders/" + other.id() + "/pick-anyway", rider, Map.of("reason", "x"));
        assertThat(nothing.status()).isEqualTo(400);
    }

    @Test
    void aRejectedPickAnywaySendsTheExecutiveBackToTheCheck() throws Exception {
        Booked o = book();
        call("POST", "/api/executive/orders/" + o.id() + "/verification", rider, Map.of("offeredPrice", o.quote(),
                "riderAnswers", Map.of("answers", Map.of()), "verificationImages", List.of("/uploads/front.jpg", "/uploads/back.jpg"),
                "pickAnyway", Map.of("reason", "Serial label worn off", "issues", List.of())));
        Res rejected = call("POST", "/api/staff/orders/" + o.id(), admin, Map.of("action", "reject_verification", "reason", "Bring it to the hub instead"));
        assertThat(rejected.status()).isEqualTo(200);
        assertThat(column(o.id(), "status")).isEqualTo("assigned");
        JsonNode review = call("GET", "/api/executive/orders/" + o.id(), rider, null).body().at("/answers/priceReview");
        assertThat(review.get("decision").asText()).isEqualTo("rejected");
        assertThat(review.get("pickAnyway").asBoolean()).isTrue();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM \"Notification\" WHERE \"orderId\" = ? AND title = 'Pickup not approved'",
                Integer.class, o.id())).isPositive();
    }

    @Test
    void theQuotedPriceNeedsNoCode() throws Exception {
        Booked o = book();
        mail.clear();
        Res picked = check(o.id(), o.quote());
        assertThat(picked.body().get("status").asText()).isEqualTo("picked_up");
        assertThat(priceEmails()).isEmpty();
    }

    // ------------------------------------------------------------------------------------------------ helpers

    private record Res(int status, JsonNode body) {
    }

    private record Booked(String id, long quote) {
    }

    /** An iPhone 13 booked as good and flawless with its bill, assigned to Ravi (r1). */
    private Booked book() throws Exception {
        Res placed = call("POST", "/api/orders", customer, Map.of("device", "iPhone 13", "variant", "128GB",
                "address", "7 Code St, Chennai", "pincode", "600001", "answers", BOOKED));
        assertThat(placed.status()).isEqualTo(200);
        String id = placed.body().get("id").asText();
        assertThat(call("POST", "/api/staff/orders/" + id + "/rider", admin, Map.of("riderId", "r1")).status()).isEqualTo(200);
        return new Booked(id, placed.body().get("price").asLong());
    }

    /** The price for the booked answers with the body found average (the checked answers). */
    private long checkedPrice() throws Exception {
        Map<String, Object> checked = new HashMap<>(BOOKED);
        checked.put("physical_condition", "average");
        return call("POST", "/api/orders/quote", null, Map.of("device", "iPhone 13", "variant", "128GB", "answers", checked))
                .body().get("price").asLong();
    }

    /** The executive's check: the body found average, two photos, and this price. */
    private Res check(String id, long price) throws Exception {
        return call("POST", "/api/executive/orders/" + id + "/verification", rider, Map.of("offeredPrice", price,
                "riderAnswers", Map.of("answers", Map.of("physical_condition", "average"), "notes", "", "imei", "356789104512345"),
                "verificationImages", List.of("/uploads/front.jpg", "/uploads/back.jpg")));
    }

    private Res enter(String id, String code) throws Exception {
        return call("POST", "/api/executive/orders/" + id + "/price-code", rider, Map.of("code", code));
    }

    private List<RecordingMailTransport.Sent> priceEmails() {
        return mail.sent().stream().filter(s -> s.message().to().equals("cust@example.test")
                && s.message().subject().startsWith("Confirm your price")).toList();
    }

    private static String codeIn(RecordingMailTransport.Sent email) {
        Matcher m = EMAILED_CODE.matcher(email.message().html());
        assertThat(m.find()).as("a code in the email").isTrue();
        return m.group(1);
    }

    private static String wrong(String code) {
        return code.equals("000000") ? "111111" : "000000";
    }

    private String column(String id, String column) {
        return jdbc.queryForObject("SELECT \"" + column + "\"::text FROM \"Order\" WHERE id = ?", String.class, id);
    }

    private String token(String path, Map<String, Object> body) throws Exception {
        HttpResponse<String> res = http.send(HttpRequest.newBuilder(uri(path))
                        .header("Content-Type", "application/json").header("X-Client", "mobile")
                        .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body))).build(),
                HttpResponse.BodyHandlers.ofString());
        return res.headers().firstValue("X-Auth-Token").orElseThrow(() -> new IllegalStateException("no token for " + body));
    }

    private Res call(String method, String path, String bearer, Object body) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(uri(path)).header("X-Client", "mobile");
        if (bearer != null) {
            b.header("Authorization", "Bearer " + bearer);
        }
        if (body != null) {
            b.header("Content-Type", "application/json")
                    .method(method, HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)));
        } else {
            b.method(method, HttpRequest.BodyPublishers.noBody());
        }
        HttpResponse<String> res = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
        return new Res(res.statusCode(), res.body() == null || res.body().isEmpty() ? null : mapper.readTree(res.body()));
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }
}
