package in.fonzkart.backend.partnercategory;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.fonzkart.backend.order.repository.OrderPeopleRepository;
import in.fonzkart.backend.order.service.OrderAccess;
import in.fonzkart.backend.order.service.OrderAccess.OrderScope;
import in.fonzkart.backend.support.PostgresTestBase;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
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
 * A partner's device categories: the free first choice, dropping one, asking for more, the reviewers' approval or
 * rejection, and orders going only to partners who take their category.
 */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(PostgresTestBase.RecordingMailConfig.class)
class PartnerCategoryIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = PostgresTestBase.emptyPrismaDatabase();

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        PostgresTestBase.register(registry, POSTGRES);
    }

    @LocalServerPort
    private int port;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private OrderPeopleRepository people;
    @Autowired
    private PartnerCategorySchema schema;

    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newHttpClient();

    @BeforeEach
    void cleanDatabase() {
        jdbc.update("DELETE FROM \"CategoryRequest\"");
        jdbc.update("DELETE FROM \"Notification\"");
        jdbc.update("DELETE FROM \"User\"");
    }

    @Test
    void theSchemaStepCanRunAgain() {
        assertThat(schema.ensure()).isTrue();
    }

    @Test
    void onlyPartnersChooseAndOnlyReviewersDecide() throws Exception {
        assertThat(get("/api/partner-categories/mine", null).statusCode()).isEqualTo(401);
        String customer = quickRegister("Cara", "cara@example.test");
        assertThat(get("/api/partner-categories/mine", customer).statusCode()).isEqualTo(403);
        assertThat(put("/api/partner-categories/mine", customer, Map.of("categories", List.of("laptop"))).statusCode()).isEqualTo(403);
        assertThat(get("/api/partner-categories/requests", customer).statusCode()).isEqualTo(403);

        String partner = partner("Pat", "pat@example.test");
        assertThat(get("/api/partner-categories/requests", partner).statusCode()).isEqualTo(403);
        put("/api/partner-categories/mine", partner, Map.of("categories", List.of("smartphone")));
        String id = json(post("/api/partner-categories/requests", partner, Map.of("categories", List.of("tablet")))).get("id").asText();
        assertThat(post("/api/partner-categories/requests/" + id + "/approve", customer, Map.of()).statusCode()).isEqualTo(403);
        assertThat(post("/api/partner-categories/requests/" + id + "/approve", partner, Map.of()).statusCode()).isEqualTo(403);
        assertThat(categoriesOf("pat@example.test")).containsExactly("smartphone");
    }

    @Test
    void theFirstChoiceIsFreeDroppingIsFreeAddingNeedsApproval() throws Exception {
        String partner = partner("Pat", "pat@example.test");
        JsonNode mine = json(get("/api/partner-categories/mine", partner));
        assertThat(mine.get("chosen").asBoolean()).isFalse();
        assertThat(mine.get("categories")).isEmpty();
        assertThat(mine.get("options")).hasSize(9);
        assertThat(mine.get("approvalTime").asText()).contains("1 day");

        assertThat(json(put("/api/partner-categories/mine", partner, Map.of("categories", List.of("laptop", "bogus")))).get("error").asText())
                .isEqualTo("Unknown category.");
        assertThat(json(put("/api/partner-categories/mine", partner, Map.of("categories", List.of()))).get("error").asText())
                .contains("at least one");
        assertThat(json(post("/api/partner-categories/requests", partner, Map.of("categories", List.of("laptop")))).get("error").asText())
                .contains("Choose your categories first");

        // First choice: anything, saved in the list's order.
        JsonNode first = json(put("/api/partner-categories/mine", partner, Map.of("categories", List.of("Laptop", "smartphone"))));
        assertThat(first.get("success").asBoolean()).isTrue();
        assertThat(categoriesOf("pat@example.test")).containsExactly("smartphone", "laptop");

        // Adding through the tick list is refused; dropping is fine.
        assertThat(json(put("/api/partner-categories/mine", partner, Map.of("categories", List.of("smartphone", "laptop", "tablet")))).get("error").asText())
                .contains("Tablets needs approval");
        assertThat(json(put("/api/partner-categories/mine", partner, Map.of("categories", List.of("smartphone")))).get("success").asBoolean()).isTrue();
        assertThat(categoriesOf("pat@example.test")).containsExactly("smartphone");
    }

    @Test
    void requestsAreApprovedInPartRejectedOrCancelled() throws Exception {
        String admin = admin();
        String partner = partner("Pat", "pat@example.test");
        put("/api/partner-categories/mine", partner, Map.of("categories", List.of("smartphone")));

        assertThat(json(post("/api/partner-categories/requests", partner, Map.of("categories", List.of("smartphone")))).get("error").asText())
                .contains("already take orders");
        String first = json(post("/api/partner-categories/requests", partner,
                Map.of("categories", List.of("tablet", "watch"), "note", "We have a tablet repair desk"))).get("id").asText();
        assertThat(json(post("/api/partner-categories/requests", partner, Map.of("categories", List.of("tablet")))).get("error").asText())
                .contains("already in a request");
        assertThat(notificationsFor("ada@example.test")).anyMatch(m -> m.contains("Pat asks to take orders for Tablets and Smartwatches"));

        JsonNode pending = json(get("/api/partner-categories/requests", admin));
        assertThat(pending).hasSize(1);
        assertThat(pending.get(0).get("partner").get("name").asText()).isEqualTo("Pat");
        assertThat(pending.get(0).get("note").asText()).isEqualTo("We have a tablet repair desk");

        // Approve only tablets.
        JsonNode approved = json(post("/api/partner-categories/requests/" + first + "/approve", admin, Map.of("categories", List.of("tablet"))));
        assertThat(approved.get("approved").asInt()).isEqualTo(1);
        assertThat(categoriesOf("pat@example.test")).containsExactly("smartphone", "tablet");
        assertThat(notificationsFor("pat@example.test")).anyMatch(m -> m.contains("You can now take orders for Tablets. 1 not approved."));
        assertThat(json(post("/api/partner-categories/requests/" + first + "/approve", admin, Map.of())).get("error").asText())
                .contains("already approved");
        assertThat(json(get("/api/partner-categories/requests", admin))).isEmpty();
        assertThat(json(get("/api/partner-categories/requests?status=decided", admin)).get(0).get("approved").get(0).asText()).isEqualTo("tablet");

        // Reject.
        String second = json(post("/api/partner-categories/requests", partner, Map.of("categories", List.of("watch")))).get("id").asText();
        json(post("/api/partner-categories/requests/" + second + "/reject", admin, Map.of("note", "Not in your city yet")));
        assertThat(categoriesOf("pat@example.test")).containsExactly("smartphone", "tablet");
        assertThat(notificationsFor("pat@example.test")).anyMatch(m -> m.contains("Smartwatches was not approved. Reason: Not in your city yet"));

        // Cancel.
        String third = json(post("/api/partner-categories/requests", partner, Map.of("categories", List.of("laptop")))).get("id").asText();
        assertThat(json(delete("/api/partner-categories/requests/" + third, partner)).get("success").asBoolean()).isTrue();
        assertThat(json(post("/api/partner-categories/requests/" + third + "/approve", admin, Map.of())).get("error").asText())
                .contains("already cancelled");
        JsonNode mine = json(get("/api/partner-categories/mine", partner));
        assertThat(mine.get("requests")).hasSize(3);
        assertThat(mine.get("requests").get(0).get("status").asText()).isEqualTo("CANCELLED");
    }

    @Test
    void ordersGoOnlyToPartnersWhoTakeTheirCategory() {
        insertPartner("p-phones", "2026-01-01", "560001", "{smartphone}");
        insertPartner("p-all", "2026-02-01", "560001", "{}");
        assertThat(people.findPartnerForPincodeAndCategory("560001", "smartphone").orElseThrow().getId()).isEqualTo("p-phones");
        assertThat(people.findPartnerForPincodeAndCategory("560001", "laptop").orElseThrow().getId()).isEqualTo("p-all");
        assertThat(people.findPartnerForPincodeAndCategory("560002", "smartphone")).isEmpty();

        // A partner sees an unrouted order in their pincodes only for their categories (orders from before: always).
        OrderScope scope = new OrderScope(null, false, List.of("p-phones"), false, List.of("560001"), List.of("smartphone"),
                List.of(), List.of());
        assertThat(OrderAccess.inScope(scope, null, "560001", "", "smartphone")).isTrue();
        assertThat(OrderAccess.inScope(scope, null, "560001", "", "laptop")).isFalse();
        assertThat(OrderAccess.inScope(scope, null, "560001", "", null)).isTrue();
        assertThat(OrderAccess.inScope(scope, "p-phones", "560001", "", "laptop")).isTrue();
        assertThat(PartnerCategories.ofOrderAnswers("{\"deviceCategory\":\"laptop\",\"screen\":\"ok\"}")).isEqualTo("laptop");
        assertThat(PartnerCategories.ofOrderAnswers("{\"screen\":\"ok\"}")).isNull();
        assertThat(PartnerCategories.ofOrderAnswers("not json")).isNull();
    }

    // ------------------------------------------------------------------ helpers

    private void insertPartner(String id, String created, String pincode, String categories) {
        jdbc.update("INSERT INTO \"User\" (id, name, email, \"passwordHash\", role, pincodes, categories, \"createdAt\", \"updatedAt\") "
                + "VALUES (?, ?, ?, 'x', 'PARTNER', ARRAY[?]::text[], ?::text[], ?::timestamp, now())",
                id, id, id + "@example.test", pincode, categories, created);
    }

    private List<String> categoriesOf(String email) {
        return jdbc.queryForObject("SELECT categories FROM \"User\" WHERE email = ?",
                (rs, i) -> List.of((String[]) rs.getArray(1).getArray()), email);
    }

    private List<String> notificationsFor(String email) {
        return jdbc.queryForList("SELECT n.message FROM \"Notification\" n JOIN \"User\" u ON u.id = n.\"userId\" WHERE u.email = ?",
                String.class, email);
    }

    private String admin() throws Exception {
        String admin = quickRegister("Ada", "ada@example.test");
        jdbc.update("UPDATE \"User\" SET role = 'ADMIN' WHERE email = 'ada@example.test'");
        return admin;
    }

    private String partner(String name, String email) throws Exception {
        String partner = quickRegister(name, email);
        jdbc.update("UPDATE \"User\" SET role = 'PARTNER', pincodes = ARRAY['560001'] WHERE email = ?", email);
        return partner;
    }

    private String quickRegister(String name, String email) throws Exception {
        return post("/api/auth/quick-register", null, Map.of("name", name, "email", email, "password", "pw"))
                .headers().firstValue("Set-Cookie").orElseThrow().split(";", 2)[0];
    }

    private JsonNode json(HttpResponse<String> r) throws Exception {
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return mapper.readTree(r.body());
    }

    private HttpResponse<String> get(String path, String cookie) throws Exception {
        return send(HttpRequest.newBuilder(uri(path)).GET(), cookie);
    }

    private HttpResponse<String> delete(String path, String cookie) throws Exception {
        return send(HttpRequest.newBuilder(uri(path)).DELETE(), cookie);
    }

    private HttpResponse<String> post(String path, String cookie, Object body) throws Exception {
        return send(HttpRequest.newBuilder(uri(path)).header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body))), cookie);
    }

    private HttpResponse<String> put(String path, String cookie, Object body) throws Exception {
        return send(HttpRequest.newBuilder(uri(path)).header("Content-Type", "application/json")
                .PUT(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body))), cookie);
    }

    private HttpResponse<String> send(HttpRequest.Builder b, String cookie) throws Exception {
        if (cookie != null) {
            b.header("Cookie", cookie);
        }
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }
}
