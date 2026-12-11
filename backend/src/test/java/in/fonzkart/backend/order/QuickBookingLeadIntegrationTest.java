package in.fonzkart.backend.order;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.fonzkart.backend.support.PostgresTestBase;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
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
 * The app's booking: the order is saved as a lead (pending_details) once the customer has given email and mobile,
 * one lead per customer and device, without a message to the customer; the details screen then books it.
 */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(PostgresTestBase.RecordingMailConfig.class)
class QuickBookingLeadIntegrationTest {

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

    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newHttpClient();

    @Test
    void aLeadIsKeptOncePerDeviceAndBookedByItsDetails() throws Exception {
        String cust = token(Map.of("email", "cust@example.test", "password", "pw"));
        String superAdmin = token(Map.of("email", "admin@fonzkart.in", "password", "pw"));

        Res first = call("POST", "/api/orders", cust, lead("128GB", "good"));
        assertThat(first.status()).isEqualTo(200);
        String id = first.body().get("id").asText();
        assertThat(status(id)).isEqualTo("pending_details");
        String ref = answers(id).path("orderRef").asText();
        assertThat(ref).isNotBlank();

        // Back to the offer and booking the same device again: the same lead, with the new answers and price.
        Res again = call("POST", "/api/orders", cust, lead("128GB", "flawless"));
        assertThat(again.body().get("id").asText()).isEqualTo(id);
        assertThat(again.body().get("price").asInt()).isGreaterThanOrEqualTo(first.body().get("price").asInt());
        assertThat(answers(id).path("physical_condition").asText()).isEqualTo("flawless");
        assertThat(answers(id).path("orderRef").asText()).isEqualTo(ref);

        // Another device is another lead.
        String other = call("POST", "/api/orders", cust, lead("256GB", "good")).body().get("id").asText();
        assertThat(other).isNotEqualTo(id);
        assertThat(leadIds(superAdmin)).contains(id, other);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM \"Order\" WHERE \"userId\" = 'u-cust' AND status = 'pending_details'",
                Integer.class)).isEqualTo(2);

        // The customer is on the details screen: no "Order saved" message in the middle of it.
        assertThat(jdbc.queryForObject("SELECT count(*) FROM \"Notification\" WHERE \"userId\" = 'u-cust'", Integer.class))
                .isZero();

        Map<String, Object> details = new HashMap<>();
        details.put("firstName", "Asha");
        details.put("lastName", "K");
        details.put("address", "12 Test Rd, Adyar");
        details.put("pincode", "600001");
        details.put("location", null);
        details.put("answers", Map.of("phone", "9876543210", "scheduledSlot", "10 AM - 12 PM", "isExpress", false,
                "paymentMethod", "upi", "upiId", "asha@okbank"));
        Res booked = call("POST", "/api/orders/" + id + "/details", cust, details);
        assertThat(booked.status()).isEqualTo(200);
        assertThat(status(id)).isEqualTo("Pending Pickup");
        assertThat(jdbc.queryForObject("SELECT address FROM \"Order\" WHERE id = ?", String.class, id)).isEqualTo("12 Test Rd, Adyar");
        assertThat(jdbc.queryForObject("SELECT name FROM \"User\" WHERE id = 'u-cust'", String.class)).isEqualTo("Asha K");
        assertThat(answers(id).path("draft").isMissingNode()).isTrue();
        assertThat(answers(id).path("orderRef").asText()).isEqualTo(ref);
        assertThat(leadIds(superAdmin)).doesNotContain(id).contains(other);

        // The booked order is not reused: booking the same device again starts a new lead.
        String next = call("POST", "/api/orders", cust, lead("128GB", "good")).body().get("id").asText();
        assertThat(next).isNotEqualTo(id);
    }

    private static Map<String, Object> lead(String variant, String condition) {
        Map<String, Object> body = new HashMap<>();
        body.put("device", "iPhone 13");
        body.put("variant", variant);
        body.put("address", "");
        body.put("pincode", "600001");
        body.put("location", null);
        body.put("answers", Map.of("physical_condition", condition, "phone", "9876543210", "draft", true));
        return body;
    }

    private String status(String id) {
        return jdbc.queryForObject("SELECT status FROM \"Order\" WHERE id = ?", String.class, id);
    }

    private JsonNode answers(String id) throws Exception {
        return mapper.readTree(jdbc.queryForObject("SELECT answers::text FROM \"Order\" WHERE id = ?", String.class, id));
    }

    private List<String> leadIds(String bearer) throws Exception {
        Res res = call("GET", "/api/staff/leads", bearer, null);
        assertThat(res.status()).isEqualTo(200);
        List<String> ids = new java.util.ArrayList<>();
        res.body().forEach(row -> ids.add(row.get("id").asText()));
        return ids;
    }

    // ------------------------------------------------------------------------------------------------ http

    private record Res(int status, JsonNode body) {
    }

    private String token(Map<String, Object> body) throws Exception {
        HttpResponse<String> res = http.send(HttpRequest.newBuilder(uri("/api/auth/signin"))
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
