package in.fonzkart.backend.order;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.fonzkart.backend.order.service.OrderWaitingAlerts;
import in.fonzkart.backend.push.PushService;
import in.fonzkart.backend.shared.time.JsDates;
import in.fonzkart.backend.support.PostgresTestBase;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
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
 * A new order in a pincode two partners cover is offered to both (a loud "New pickup near you"); the first to accept
 * gets it, the other is told it is taken; the executive the partner assigns is notified loudly; an order nobody takes
 * raises one alert after the waiting time. With one partner covering the pincode the order is theirs at once.
 */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(PostgresTestBase.RecordingMailConfig.class)
class OrderOfferIntegrationTest {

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
    private OrderWaitingAlerts waiting;
    @Autowired
    private in.fonzkart.backend.order.service.CustomerOrderService orderService;

    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newHttpClient();

    private String p1;
    private String p2;
    private String customer;

    @BeforeEach
    void signIn() throws Exception {
        // Partner Two also covers Chennai's 600001 (Partner One's pincode): orders there are offered to both.
        jdbc.update("UPDATE \"User\" SET pincodes = '{625001,600001}' WHERE id = 'u-p2'");
        p1 = token("/api/auth/signin", Map.of("email", "p1@example.test", "password", "pw"));
        p2 = token("/api/auth/signin", Map.of("email", "p2@example.test", "password", "pw"));
        customer = token("/api/auth/signin", Map.of("email", "cust@example.test", "password", "pw"));
    }

    @AfterEach
    void restore() {
        jdbc.update("UPDATE \"User\" SET pincodes = '{625001}' WHERE id = 'u-p2'");
    }

    @Test
    void aNewOrderStaysWithTheAdminsForFiveMinutes() throws Exception {
        String o = placeHeld("600001");
        // Only the admins hear about it; the partners neither see it nor can accept it yet.
        assertThat(partnerOf(o)).isNull();
        assertThat(titles("u-admin", o)).contains("New Order: Action Required");
        assertThat(titles("u-p1", o)).doesNotContain("New pickup near you");
        assertThat(inList(p1, o)).isFalse();
        assertThat(call("POST", "/api/staff/orders/" + o + "/accept", p1, null).status()).isIn(403, 404);
        long at = mapper.readTree(jdbc.queryForObject("SELECT answers FROM \"Order\" WHERE id = ?", String.class, o))
                .path("partnersAtMs").asLong();
        assertThat(at - System.currentTimeMillis()).isBetween(4 * 60_000L, 5 * 60_000L);

        // Once released, both partners get the offer.
        assertThat(orderService.releaseToPartners(o)).isTrue();
        assertThat(titles("u-p1", o)).contains("New pickup near you");
        assertThat(inList(p1, o)).isTrue();
        assertThat(orderService.releaseToPartners(o)).isFalse(); // only once
    }

    @Test
    void anOrderTheAdminsRoutedDuringTheHoldIsNotOffered() throws Exception {
        String o = placeHeld("600001");
        jdbc.update("UPDATE \"Order\" SET \"partnerId\" = 'u-p1' WHERE id = ?", o);
        assertThat(orderService.releaseToPartners(o)).isFalse();
        assertThat(titles("u-p2", o)).doesNotContain("New pickup near you");
    }

    @Test
    void theFirstPartnerToAcceptGetsTheOrder() throws Exception {
        String o = place("600001");
        assertThat(partnerOf(o)).isNull();
        assertThat(titles("u-p1", o)).contains("New pickup near you");
        assertThat(titles("u-p2", o)).contains("New pickup near you");
        assertThat(jdbc.queryForObject("SELECT type FROM \"Notification\" WHERE \"userId\" = 'u-p1' AND \"orderId\" = ? "
                + "AND title = 'New pickup near you'", String.class, o)).isEqualTo("order_open");
        // Admins still hear about every new order.
        assertThat(titles("u-admin", o)).contains("New Order: Action Required");

        // Both partners see it in their list until one accepts.
        assertThat(inList(p1, o)).isTrue();
        assertThat(inList(p2, o)).isTrue();

        Res won = call("POST", "/api/staff/orders/" + o + "/accept", p2, null);
        assertThat(won.status()).isEqualTo(200);
        assertThat(won.body().get("changed").asBoolean()).isTrue();
        assertThat(partnerOf(o)).isEqualTo("u-p2");
        assertThat(titles("u-cust", o)).contains("Pickup partner found");
        String log = jdbc.queryForObject("SELECT answers FROM \"Order\" WHERE id = ?", String.class, o);
        assertThat(mapper.readTree(log).at("/routingLog/0/accepted").asBoolean()).isTrue();

        // Accepting again is harmless; the other partner is told it is taken and no longer sees it.
        assertThat(call("POST", "/api/staff/orders/" + o + "/accept", p2, null).body().get("changed").asBoolean()).isFalse();
        Res lost = call("POST", "/api/staff/orders/" + o + "/accept", p1, null);
        assertThat(lost.status()).isEqualTo(409);
        assertThat(lost.body().get("error").asText()).isEqualTo("Another partner accepted this order first.");
        assertThat(inList(p1, o)).isFalse();

        // Partner Two gives it to their executive, whose phone gets the new task.
        assertThat(call("POST", "/api/staff/orders/" + o + "/rider", p2, Map.of("riderId", "r2")).status()).isEqualTo(200);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM \"Notification\" WHERE \"riderId\" = 'r2' AND \"orderId\" = ? "
                + "AND title = 'New Task Assigned'", Integer.class, o)).isEqualTo(1);
    }

    @Test
    void assigningAnExecutiveAlsoClaimsAnOpenOrderButNeverOneAlreadyTaken() throws Exception {
        String o = place("600001");
        // Partner One skips "Accept" and assigns their executive straight away: the order is theirs.
        assertThat(call("POST", "/api/staff/orders/" + o + "/rider", p1, Map.of("riderId", "r1")).status()).isEqualTo(200);
        assertThat(partnerOf(o)).isEqualTo("u-p1");
        Res late = call("POST", "/api/staff/orders/" + o + "/accept", p2, null);
        assertThat(late.status()).isEqualTo(409);
    }

    @Test
    void anOrderOnlyOnePartnerCoversIsTheirsAtOnce() throws Exception {
        String o = place("600002"); // only Partner One
        assertThat(partnerOf(o)).isEqualTo("u-p1");
        assertThat(titles("u-p1", o)).contains("New pickup for you").doesNotContain("New pickup near you");
        assertThat(titles("u-p2", o)).isEmpty();
        // Customers cannot accept, and neither can the partner it was never offered to.
        assertThat(call("POST", "/api/staff/orders/" + o + "/accept", customer, null).status()).isIn(401, 403);
    }

    @Test
    void anOrderNobodyTakesRaisesOneAlert() throws Exception {
        String o = place("600001");
        // Placed 11 minutes ago.
        jdbc.update("UPDATE \"Order\" SET \"createdAt\" = ? WHERE id = ?", JsDates.nowUtc().minusMinutes(11), o);

        assertThat(waiting.run(JsDates.nowUtc())).isGreaterThanOrEqualTo(1);
        assertThat(titles("u-admin", o)).contains("No partner has accepted");
        assertThat(titles("u-p1", o)).contains("Pickup still open");
        assertThat(titles("u-p2", o)).contains("Pickup still open");

        // Once only.
        int before = jdbc.queryForObject("SELECT COUNT(*) FROM \"Notification\" WHERE \"orderId\" = ?", Integer.class, o);
        waiting.run(JsDates.nowUtc());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM \"Notification\" WHERE \"orderId\" = ?", Integer.class, o))
                .isEqualTo(before);

        // Accepted, then still without an executive: no new alert (it was raised already).
        assertThat(call("POST", "/api/staff/orders/" + o + "/accept", p1, null).status()).isEqualTo(200);
        waiting.run(JsDates.nowUtc());
        assertThat(titles("u-p1", o)).doesNotContain("Order waiting for an executive");
    }

    @Test
    void loudPushesHonkOnTheOrdersChannel() {
        Map<String, Object> loud = PushService.message("ExponentPushToken[x]", "New pickup near you", "b", Map.of(), true);
        assertThat(loud.get("channelId")).isEqualTo("orders");
        assertThat(loud.get("sound")).isEqualTo("honk.wav");
        Map<String, Object> quiet = PushService.message("ExponentPushToken[x]", "Device picked up", "b", Map.of(), false);
        assertThat(quiet.get("channelId")).isEqualTo("default");
        assertThat(quiet.get("sound")).isEqualTo("default");
    }

    @Test
    void aPartnersChosenAlertSoundPlaysOnItsOwnChannel() throws Exception {
        Map<String, Object> chime = PushService.message("ExponentPushToken[x]", "t", "b", Map.of(), true, null, "chime");
        assertThat(chime.get("channelId")).isEqualTo("orders-chime");
        assertThat(chime.get("sound")).isEqualTo("chime.wav");
        // Unknown sounds and quiet pushes are unchanged.
        assertThat(PushService.message("ExponentPushToken[x]", "t", "b", Map.of(), true, null, "nope").get("channelId")).isEqualTo("orders");
        assertThat(PushService.message("ExponentPushToken[x]", "t", "b", Map.of(), false, null, "chime").get("channelId")).isEqualTo("default");

        // The choice is saved with the phone's token.
        Res saved = call("POST", "/api/push-tokens", p1, Map.of("token", "ExponentPushToken[sound1]", "platform", "android",
                "app", "partner", "sound", "siren"));
        assertThat(saved.status()).isEqualTo(200);
        assertThat(jdbc.queryForObject("SELECT sound FROM \"PushToken\" WHERE token = 'ExponentPushToken[sound1]'", String.class))
                .isEqualTo("siren");
        call("POST", "/api/push-tokens", p1, Map.of("token", "ExponentPushToken[sound1]", "platform", "android", "app", "partner"));
        assertThat(jdbc.queryForObject("SELECT sound FROM \"PushToken\" WHERE token = 'ExponentPushToken[sound1]'", String.class))
                .isNull();
    }

    // ------------------------------------------------------------------ helpers

    /** Places an order and ends its admin hold at once (the job does that after five minutes). */
    private String place(String pincode) throws Exception {
        String id = placeHeld(pincode);
        orderService.releaseToPartners(id);
        return id;
    }

    private String placeHeld(String pincode) throws Exception {
        Res res = call("POST", "/api/orders", customer, Map.of("device", "iPhone 13", "variant", "128GB",
                "address", "9 Beach Rd, Chennai", "pincode", pincode,
                "answers", Map.of("physical_condition", "good", "body_condition", "flawless", "functional_issues", List.of(),
                        "accessories", List.of("charger"), "phone", "9000000001", "paymentMethod", "upi", "upiId", "cust@upi")));
        assertThat(res.status()).isEqualTo(200);
        return res.body().get("id").asText();
    }

    private String partnerOf(String orderId) {
        return jdbc.queryForObject("SELECT \"partnerId\" FROM \"Order\" WHERE id = ?", String.class, orderId);
    }

    private List<String> titles(String userId, String orderId) {
        return jdbc.queryForList("SELECT title FROM \"Notification\" WHERE \"userId\" = ? AND \"orderId\" = ?",
                String.class, userId, orderId);
    }

    private boolean inList(String bearer, String orderId) throws Exception {
        for (JsonNode o : call("GET", "/api/staff/orders", bearer, null).body().get("orders")) {
            if (orderId.equals(o.get("id").asText())) {
                return true;
            }
        }
        return false;
    }

    private record Res(int status, JsonNode body) {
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
