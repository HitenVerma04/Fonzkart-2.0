package in.fonzkart.backend.invoice;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.fonzkart.backend.support.PostgresTestBase;
import in.fonzkart.backend.support.RecordingMailTransport;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
import java.util.UUID;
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
 * Pickup invoices end to end over HTTP: the pickup issues one invoice and emails both sides once; the customer, the
 * partner, the executive and admins open it (nobody else); the public page and the PDF work by token; older orders get
 * theirs on demand with the next number; admins and partners edit what the invoice prints.
 */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(PostgresTestBase.RecordingMailConfig.class)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class InvoiceFlowIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = PostgresTestBase.prismaDatabaseWith(
            "db/02-catalog-data.sql", "db/03-staff-seed.sql", "db/04-pricing-rules-seed.sql");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        PostgresTestBase.register(registry, POSTGRES);
    }

    @LocalServerPort
    private int port;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private RecordingMailTransport mail;
    @Autowired
    private InvoiceService invoices;

    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newHttpClient();

    private String p1;
    private String p2;
    private String admin;
    private String rider;
    private String customer;

    @BeforeEach
    void signIn() throws Exception {
        p1 = token("/api/auth/signin", Map.of("email", "p1@example.test", "password", "pw"));
        p2 = token("/api/auth/signin", Map.of("email", "p2@example.test", "password", "pw"));
        admin = token("/api/auth/signin", Map.of("email", "ops@example.test", "password", "pw"));
        customer = token("/api/auth/signin", Map.of("email", "cust@example.test", "password", "pw"));
        rider = token("/api/executive/login", Map.of("phone", "+917000000001", "password", "riderpw"));
    }

    @Test
    @Order(1)
    void aPickupIssuesOneInvoiceAndEmailsBothSidesOnce() throws Exception {
        String o = order("Pending Pickup", "u-p1",
                "{\"paymentMethod\":\"upi\",\"upiId\":\"cust.one@okaxis\",\"phone\":\"6000000001\",\"deviceCategory\":\"smartphone\"}");
        assertThat(call("POST", "/api/staff/orders/" + o + "/rider", p1, Map.of("riderId", "r1")).status()).isEqualTo(200);

        // Not yet: the invoice exists once the device is picked up.
        Res early = call("GET", "/api/orders/" + o + "/invoice", customer, null);
        assertThat(early.status()).isEqualTo(400);
        assertThat(count(o)).isZero();

        mail.clear();
        Res picked = call("POST", "/api/executive/orders/" + o + "/verification", rider, Map.of("offeredPrice", 20000,
                "riderAnswers", Map.of("answers", Map.of(), "notes", "", "imei", "356789104512345", "imei2", ""),
                "verificationImages", List.of()));
        assertThat(picked.status()).isEqualTo(200);
        assertThat(picked.body().get("status").asText()).isEqualTo("picked_up");

        Map<String, Object> row = jdbc.queryForMap("SELECT number, token, data, \"emailedAt\" FROM \"Invoice\" WHERE \"orderId\" = ?", o);
        String number = (String) row.get("number");
        String token = (String) row.get("token");
        assertThat(number).matches("FZ\\d{4}000001");
        assertThat(token).matches("[A-Za-z0-9_-]{32}");
        assertThat(row.get("emailedAt")).isNotNull();
        JsonNode data = mapper.readTree((String) row.get("data"));
        assertThat(data.at("/seller/name").asText()).isEqualTo("Customer");
        assertThat(data.at("/seller/phone").asText()).isEqualTo("6000000001");
        assertThat(data.at("/buyer/name").asText()).isEqualTo("Partner One");
        assertThat(data.at("/buyer/platform").asBoolean()).isFalse();
        assertThat(data.at("/item/description").asText()).isEqualTo("iPhone 13 (128GB)");
        assertThat(data.at("/item/hsn").asText()).isEqualTo("8517 13");
        assertThat(data.at("/item/imei").asText()).isEqualTo("356789104512345");
        assertThat(data.at("/item/serial").asText()).isEmpty();
        assertThat(data.at("/amount").asLong()).isEqualTo(20000);
        assertThat(data.at("/payment/methodLabel").asText()).isEqualTo("UPI");
        assertThat(data.at("/payment/destination").asText()).isEqualTo("UPI cu***@okaxis");

        // One email each: the customer's sale invoice and the partner's purchase invoice.
        List<RecordingMailTransport.Sent> sent = mail.awaitCount(2, 5000);
        assertThat(sent).extracting(s -> s.message().to()).containsExactlyInAnyOrder("cust@example.test", "p1@example.test");
        RecordingMailTransport.Sent toCustomer = sent.stream().filter(s -> s.message().to().equals("cust@example.test")).findFirst().orElseThrow();
        assertThat(toCustomer.message().subject()).isEqualTo("Your sale invoice " + number + " · iPhone 13 (128GB)");
        assertThat(toCustomer.message().html()).contains("/invoice/" + token + "/pdf?copy=customer");
        RecordingMailTransport.Sent toPartner = sent.stream().filter(s -> s.message().to().equals("p1@example.test")).findFirst().orElseThrow();
        assertThat(toPartner.message().html()).contains("/invoice/" + token + "/pdf?copy=partner");

        // Running the pickup hook again issues nothing new and sends nothing.
        invoices.afterPickup(o);
        Thread.sleep(300);
        assertThat(mail.sent()).hasSize(2);
        assertThat(count(o)).isEqualTo(1);

        // Who may open it: the customer (sale copy), the order's partner and executive (purchase copy), admins.
        Res mine = call("GET", "/api/orders/" + o + "/invoice", customer, null);
        assertThat(mine.status()).isEqualTo(200);
        assertThat(mine.body().get("number").asText()).isEqualTo(number);
        assertThat(mine.body().get("copy").asText()).isEqualTo("customer");
        assertThat(mine.body().get("pdfUrl").asText()).isEqualTo("https://www.fonzkart.in/invoice/" + token + "/pdf?copy=customer");
        Res partner = call("GET", "/api/staff/orders/" + o + "/invoice", p1, null);
        assertThat(partner.status()).isEqualTo(200);
        assertThat(partner.body().get("copy").asText()).isEqualTo("partner");
        assertThat(partner.body().get("customerPdfUrl").asText()).endsWith("/pdf?copy=customer");
        assertThat(call("GET", "/api/executive/orders/" + o + "/invoice", rider, null).body().get("number").asText()).isEqualTo(number);
        assertThat(call("GET", "/api/staff/orders/" + o + "/invoice", admin, null).status()).isEqualTo(200);
        assertThat(call("GET", "/api/staff/orders/" + o + "/invoice", p2, null).status()).isEqualTo(403);
        assertThat(call("GET", "/api/orders/" + o + "/invoice", null, null).status()).isEqualTo(401);

        // The page and the PDF, by token, without signing in.
        Res page = call("GET", "/api/invoices/" + token, null, null);
        assertThat(page.status()).isEqualTo(200);
        assertThat(page.body().get("number").asText()).isEqualTo(number);
        assertThat(page.body().get("amount").asLong()).isEqualTo(20000);
        assertThat(page.body().get("amountWords").asText()).isEqualTo("Rupees Twenty Thousand Only");
        assertThat(page.body().get("buyer").asText()).isEqualTo("Partner One");
        assertThat(page.body().at("/payment/method").asText()).isEqualTo("UPI");
        HttpResponse<byte[]> pdf = http.send(HttpRequest.newBuilder(uri("/api/invoices/" + token + "/pdf?copy=partner")).GET().build(),
                HttpResponse.BodyHandlers.ofByteArray());
        assertThat(pdf.statusCode()).isEqualTo(200);
        assertThat(pdf.headers().firstValue("Content-Type").orElse("")).startsWith("application/pdf");
        assertThat(pdf.headers().firstValue("Content-Disposition").orElse("")).contains("Fonzkart-Purchase-Invoice-" + number + ".pdf");
        assertThat(new String(pdf.body(), 0, 5)).isEqualTo("%PDF-");
        assertThat(call("GET", "/api/invoices/" + "x".repeat(32), null, null).status()).isEqualTo(404);
        assertThat(call("GET", "/api/invoices/short", null, null).status()).isEqualTo(404);
    }

    @Test
    @Order(2)
    void anOlderOrderGetsItsInvoiceOnDemandWithTheNextNumber() throws Exception {
        // Picked up before invoices existed, and bought by Fonzkart itself (no partner).
        String o = order("completed", null, "{\"paymentMethod\":\"cash\"}");
        mail.clear();
        Res issued = call("GET", "/api/staff/orders/" + o + "/invoice", admin, null);
        assertThat(issued.status()).isEqualTo(200);
        assertThat(issued.body().get("number").asText()).matches("FZ\\d{4}000002");
        JsonNode data = mapper.readTree(jdbc.queryForObject("SELECT data FROM \"Invoice\" WHERE \"orderId\" = ?", String.class, o));
        assertThat(data.at("/buyer/platform").asBoolean()).isTrue();
        assertThat(data.at("/buyer/name").asText()).isEqualTo("NR Waste Management Private Limited");
        assertThat(data.at("/payment/methodLabel").asText()).isEqualTo("Paid in person");
        // Asking again gives the same invoice; issuing on demand sends no email.
        assertThat(call("GET", "/api/orders/" + o + "/invoice", customer, null).body().get("number").asText())
                .isEqualTo(issued.body().get("number").asText());
        Thread.sleep(300);
        assertThat(mail.sent()).isEmpty();
    }

    @Test
    @Order(3)
    void adminsSetTheCompanyDetailsAndPartnersTheirBusinessDetails() throws Exception {
        assertThat(call("PUT", "/api/staff/invoice-settings", admin, Map.of("gstin", "BAD")).status()).isEqualTo(400);
        assertThat(call("PUT", "/api/staff/invoice-settings", p1, Map.of("cin", "")).status()).isEqualTo(403);
        Res saved = call("PUT", "/api/staff/invoice-settings", admin,
                Map.of("cin", "u38110ka2023ptc123456", "gstin", "29AAICN1234F1Z5", "registeredAddress", " 1 Main Rd,\n Bangalore "));
        assertThat(saved.status()).isEqualTo(200);
        assertThat(saved.body().at("/issuer/cin").asText()).isEqualTo("U38110KA2023PTC123456");
        assertThat(saved.body().at("/issuer/registeredAddress").asText()).isEqualTo("1 Main Rd, Bangalore");
        assertThat(saved.body().at("/issuer/legalName").asText()).isEqualTo("NR Waste Management Private Limited");

        assertThat(call("PUT", "/api/partner/business", p1, Map.of("gstin", "123")).status()).isEqualTo(400);
        Res mine = call("PUT", "/api/partner/business", p1,
                Map.of("businessName", "Shree Mobiles", "gstin", "29abcde1234f1z5", "address", "12 SP Road", "state", "Karnataka"));
        assertThat(mine.status()).isEqualTo(200);
        assertThat(mine.body().get("gstin").asText()).isEqualTo("29ABCDE1234F1Z5");
        assertThat(call("GET", "/api/staff/partners/u-p1/business", admin, null).body().get("businessName").asText())
                .isEqualTo("Shree Mobiles");
        assertThat(call("GET", "/api/staff/partners/u-cust/business", admin, null).status()).isEqualTo(404);
        assertThat(call("GET", "/api/staff/partners/u-p1/business", p2, null).status()).isEqualTo(403);

        // A new invoice prints them; the invoices already issued keep what they said.
        String o = order("picked_up", "u-p1", "{\"paymentMethod\":\"upi\",\"upiId\":\"z@okaxis\"}");
        call("GET", "/api/orders/" + o + "/invoice", customer, null);
        JsonNode data = mapper.readTree(jdbc.queryForObject("SELECT data FROM \"Invoice\" WHERE \"orderId\" = ?", String.class, o));
        assertThat(data.at("/buyer/name").asText()).isEqualTo("Shree Mobiles");
        assertThat(data.at("/buyer/contactName").asText()).isEqualTo("Partner One");
        assertThat(data.at("/buyer/gstin").asText()).isEqualTo("29ABCDE1234F1Z5");
        assertThat(data.at("/issuer/gstin").asText()).isEqualTo("29AAICN1234F1Z5");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM \"Invoice\" WHERE data LIKE '%Shree Mobiles%'", Integer.class)).isEqualTo(1);
    }

    // ------------------------------------------------------------------------------------------------ helpers

    private record Res(int status, JsonNode body) {
    }

    private String order(String status, String partnerId, String answers) {
        String id = "i-" + UUID.randomUUID();
        jdbc.update("INSERT INTO \"Order\" (id, \"userId\", device, price, status, address, answers, \"createdAt\", "
                + "\"updatedAt\", pincode, \"partnerId\") VALUES (?, 'u-cust', 'iPhone 13 (128GB)', 20000, ?, "
                + "'1 Invoice St, Chennai', ?, now(), now(), '600001', ?)", id, status, answers, partnerId);
        return id;
    }

    private int count(String orderId) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM \"Invoice\" WHERE \"orderId\" = ?", Integer.class, orderId);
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
