package in.fonzkart.backend.partnerapply;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.fonzkart.backend.support.PostgresTestBase;
import in.fonzkart.backend.support.RecordingMailTransport;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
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
 * Partner onboarding over HTTP: a business applies with its certificate of incorporation, confirms its email with a
 * code, a reviewer opens the documents through a signed link and approves it, and the new partner signs in with the
 * password chosen on the form. Admins onboard but cannot approve; Zonal Heads see only their cities; a rejection needs
 * a reason.
 */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(PostgresTestBase.RecordingMailConfig.class)
class PartnerApplicationFlowIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = PostgresTestBase.prismaDatabaseWith("db/03-staff-seed.sql");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) throws Exception {
        PostgresTestBase.register(registry, POSTGRES);
        String dir = Files.createTempDirectory("partner-docs-test").toString();
        registry.add("fonzkart.uploads.dir", () -> dir);
    }

    private static final Pattern CODE = Pattern.compile("letter-spacing: 6px[^>]*>(\\d{6})<");
    private static final byte[] PDF = "%PDF-1.4\n% certificate of incorporation\n%%EOF".getBytes(StandardCharsets.US_ASCII);
    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 13, 10, 26, 10, 0, 0, 0, 13};

    @LocalServerPort
    private int port;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private RecordingMailTransport mail;

    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newHttpClient();

    private String superAdmin;
    private String admin;
    private String accountant;
    private String zonalHeadElsewhere;

    @BeforeEach
    void signIn() throws Exception {
        jdbc.update("INSERT INTO \"User\" (\"id\",\"name\",\"email\",\"passwordHash\",\"createdAt\",\"updatedAt\",\"role\") "
                + "SELECT 'u-acc','Asha Accounts','acc@example.test',\"passwordHash\",now(),now(),'ACCOUNTANT' FROM \"User\" "
                + "WHERE \"id\" = 'u-admin' ON CONFLICT DO NOTHING");
        superAdmin = token(Map.of("email", "admin@fonzkart.in", "password", "pw"));
        admin = token(Map.of("email", "ops@example.test", "password", "pw"));
        accountant = token(Map.of("email", "acc@example.test", "password", "pw"));
        zonalHeadElsewhere = token(Map.of("email", "zh2@example.test", "password", "pw"));
    }

    @Test
    void aBusinessAppliesConfirmsItsEmailAndIsApproved() throws Exception {
        // The cities to choose from: active ones only.
        String cities = call("GET", "/api/partner-applications/cities", null, null).body().toString();
        assertThat(cities).contains("Chennai").doesNotContain("Salem");

        String email = "shop-" + UUID.randomUUID().toString().substring(0, 6) + "@example.test";
        Map<String, String> form = form(email, "9811100001", "secret-pass-1");

        // The certificate of incorporation is required.
        Res missing = multipart("/api/partner-applications", null, form, null, null);
        assertThat(missing.status()).isEqualTo(400);
        assertThat(missing.body().get("error").asText()).contains("certificate of incorporation");

        // Something that is not a PDF or a photo is refused.
        Res notDoc = multipart("/api/partner-applications", null, form, "hello".getBytes(StandardCharsets.US_ASCII), null);
        assertThat(notDoc.status()).isEqualTo(415);

        mail.clear();
        Res applied = multipart("/api/partner-applications", null, form, PDF, PNG);
        assertThat(applied.status()).isEqualTo(200);
        String id = applied.body().get("id").asText();
        assertThat(status(id)).isEqualTo("unverified");
        String code = codeFrom(email);

        // Reviewers see nothing until the email is confirmed.
        assertThat(list(superAdmin, "pending").toString()).doesNotContain(id);

        Res wrong = call("POST", "/api/partner-applications/" + id + "/verify", null, Map.of("code", wrongCode(code)));
        assertThat(wrong.status()).isEqualTo(400);
        Res verified = call("POST", "/api/partner-applications/" + id + "/verify", null, Map.of("code", code));
        assertThat(verified.status()).isEqualTo(200);
        assertThat(status(id)).isEqualTo("pending");
        assertThat(jdbc.queryForList("SELECT DISTINCT \"userId\" FROM \"Notification\" WHERE type = 'partner_application'", String.class))
                .contains("u-super", "u-acc", "u-zh1").doesNotContain("u-admin");
        // The code, "we received it" and one email to each of the three reviewers.
        assertThat(mail.awaitCount(5, 5000).stream().filter(s -> s.message().subject().startsWith("New partner application")).count())
                .isEqualTo(3);

        // Admins see it but cannot approve; a Zonal Head of another city does not see it.
        JsonNode forAdmin = find(list(admin, "pending"), id);
        assertThat(forAdmin.get("canReview").asBoolean()).isFalse();
        assertThat(forAdmin.get("hasGstDocument").asBoolean()).isTrue();
        assertThat(forAdmin.toString()).doesNotContain("passwordHash").doesNotContain("codeHash").doesNotContain(".pdf");
        assertThat(call("POST", "/api/staff/partner-applications/" + id + "/approve", admin, Map.of()).status()).isEqualTo(403);
        assertThat(list(zonalHeadElsewhere, "pending").toString()).doesNotContain(id);
        assertThat(find(list(accountant, "pending"), id).get("canReview").asBoolean()).isTrue();

        // The documents open only through a signed link.
        Res link = call("GET", "/api/staff/partner-applications/" + id + "/documents/incorporation/link", accountant, null);
        assertThat(link.status()).isEqualTo(200);
        String url = link.body().get("url").asText();
        HttpResponse<byte[]> doc = http.send(HttpRequest.newBuilder(uri(url)).GET().build(), HttpResponse.BodyHandlers.ofByteArray());
        assertThat(doc.statusCode()).isEqualTo(200);
        assertThat(doc.headers().firstValue("Content-Type").orElse("")).startsWith("application/pdf");
        assertThat(new String(doc.body(), StandardCharsets.US_ASCII)).startsWith("%PDF-");
        String tampered = url.substring(0, url.length() - 3) + (url.endsWith("AAA") ? "BBB" : "AAA");
        assertThat(http.send(HttpRequest.newBuilder(uri(tampered)).GET().build(), HttpResponse.BodyHandlers.discarding())
                .statusCode()).isEqualTo(404);
        assertThat(call("GET", "/api/staff/partner-applications/" + id + "/documents/incorporation/link", null, null).status())
                .isEqualTo(401);

        // Approved by the accountant: a partner in Chennai, with the pincodes the city has.
        Res approved = call("POST", "/api/staff/partner-applications/" + id + "/approve", accountant, Map.of());
        assertThat(approved.status()).isEqualTo(200);
        assertThat(approved.body().get("pincodesAdded").asInt()).isEqualTo(1);
        assertThat(approved.body().get("pincodesSkipped").asInt()).isEqualTo(1);
        Map<String, Object> user = jdbc.queryForMap("SELECT role, \"cityId\", \"managerId\", array_to_string(pincodes, ',') AS pins "
                + "FROM \"User\" WHERE email = ?", email);
        assertThat(user.get("role")).isEqualTo("PARTNER");
        assertThat(user.get("cityId")).isEqualTo("c-chennai");
        assertThat(user.get("managerId")).isEqualTo("u-zh1");
        assertThat(user.get("pins")).isEqualTo("600001");
        assertThat(jdbc.queryForObject("SELECT \"businessName\" FROM \"PartnerBusiness\" WHERE \"partnerId\" = ?", String.class,
                approved.body().get("partnerId").asText())).isEqualTo("Shop & Co <Chennai>");
        assertThat(status(id)).isEqualTo("approved");
        assertThat(jdbc.queryForObject("SELECT \"passwordHash\" FROM \"PartnerApplication\" WHERE id = ?", String.class, id)).isNull();

        // The new partner signs in with the password from the form.
        assertThat(token(Map.of("email", email, "password", "secret-pass-1"))).isNotBlank();
        assertThat(call("POST", "/api/staff/partner-applications/" + id + "/approve", superAdmin, Map.of()).status()).isEqualTo(400);

        // The welcome email escapes what the applicant typed.
        RecordingMailTransport.Sent welcome = awaitSubject("Your Fonzkart partner account is ready");
        assertThat(welcome.message().html()).contains("Shop &amp; Co &lt;Chennai&gt;").doesNotContain("<Chennai>");

        // Applying again with that email: already a partner.
        Res again = multipart("/api/partner-applications", null, form(email, "9811100001", "secret-pass-1"), PDF, null);
        assertThat(again.status()).isEqualTo(400);
        assertThat(again.body().get("error").asText()).contains("already has a partner account");
    }

    @Test
    void anAdminOnboardsAPartnerAndARejectionNeedsAReason() throws Exception {
        String email = "onboard-" + UUID.randomUUID().toString().substring(0, 6) + "@example.test";
        Map<String, String> form = form(email, "9811100002", "");
        Res onboarded = multipart("/api/staff/partner-applications", admin, form, PDF, null);
        assertThat(onboarded.status()).isEqualTo(200);
        String id = onboarded.body().get("id").asText();
        assertThat(status(id)).isEqualTo("pending");
        JsonNode seen = find(list(superAdmin, "pending"), id);
        assertThat(seen.get("submittedBy").asText()).isEqualTo("Ops Admin");
        assertThat(seen.get("source").asText()).isEqualTo("admin");

        // Nobody can onboard without signing in.
        assertThat(multipart("/api/staff/partner-applications", null, form, PDF, null).status()).isEqualTo(401);

        Res noReason = call("POST", "/api/staff/partner-applications/" + id + "/reject", superAdmin, Map.of("note", "no"));
        assertThat(noReason.status()).isEqualTo(400);
        mail.clear();
        Res rejected = call("POST", "/api/staff/partner-applications/" + id + "/reject", superAdmin,
                Map.of("note", "The certificate of incorporation is not readable."));
        assertThat(rejected.status()).isEqualTo(200);
        assertThat(status(id)).isEqualTo("rejected");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM \"User\" WHERE email = ?", Integer.class, email)).isZero();
        assertThat(find(list(superAdmin, "rejected"), id).get("reviewNote").asText()).contains("not readable");
        RecordingMailTransport.Sent told = awaitSubject("Your Fonzkart partner application");
        assertThat(told.message().html()).contains("not readable");
    }

    // ------------------------------------------------------------------------------------------------ helpers

    private record Res(int status, JsonNode body) {
    }

    private static Map<String, String> form(String email, String phone, String password) {
        Map<String, String> f = new LinkedHashMap<>();
        f.put("name", "Meena Shop");
        f.put("email", email);
        f.put("phone", phone);
        f.put("businessName", "Shop & Co <Chennai>");
        f.put("gstin", "33ABCDE1234F1Z5");
        f.put("address", "12 Mount Road, Chennai");
        f.put("cityId", "c-chennai");
        f.put("pincodes", "600001, 600009");
        f.put("password", password);
        f.put("source", "website");
        return f;
    }

    /** The first email with this subject, waiting up to 5 seconds for emails sent in the background. */
    private RecordingMailTransport.Sent awaitSubject(String subject) throws Exception {
        long until = System.currentTimeMillis() + 5000;
        while (true) {
            for (RecordingMailTransport.Sent s : mail.sent()) {
                if (s.message().subject().equals(subject)) {
                    return s;
                }
            }
            if (System.currentTimeMillis() > until) {
                throw new AssertionError("no email: " + subject);
            }
            Thread.sleep(50);
        }
    }

    private String status(String id) {
        return jdbc.queryForObject("SELECT status FROM \"PartnerApplication\" WHERE id = ?", String.class, id);
    }

    private String codeFrom(String email) throws Exception {
        for (RecordingMailTransport.Sent s : mail.awaitCount(1, 5000)) {
            if (s.message().subject().equals("Your Fonzkart partner application code")) {
                Matcher m = CODE.matcher(s.message().html());
                if (m.find()) {
                    return m.group(1);
                }
            }
        }
        throw new AssertionError("no code emailed to " + email);
    }

    private static String wrongCode(String code) {
        return code.equals("123456") ? "654321" : "123456";
    }

    private JsonNode list(String bearer, String status) throws Exception {
        Res r = call("GET", "/api/staff/partner-applications?status=" + status, bearer, null);
        assertThat(r.status()).isEqualTo(200);
        return r.body().get("applications");
    }

    private static JsonNode find(JsonNode applications, String id) {
        for (JsonNode a : applications) {
            if (a.get("id").asText().equals(id)) {
                return a;
            }
        }
        throw new AssertionError("application " + id + " not listed");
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

    private Res multipart(String path, String bearer, Map<String, String> fields, byte[] incorporation, byte[] gst)
            throws Exception {
        String boundary = "----fz" + UUID.randomUUID().toString().replace("-", "");
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (Map.Entry<String, String> f : fields.entrySet()) {
            out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + f.getKey() + "\"\r\n\r\n"
                    + f.getValue() + "\r\n").getBytes(StandardCharsets.UTF_8));
        }
        if (incorporation != null) {
            filePart(out, boundary, "incorporation", "certificate.pdf", incorporation);
        }
        if (gst != null) {
            filePart(out, boundary, "gstCertificate", "gst.png", gst);
        }
        out.write(("--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        HttpRequest.Builder b = HttpRequest.newBuilder(uri(path)).header("X-Client", "mobile")
                .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                .POST(HttpRequest.BodyPublishers.ofByteArray(out.toByteArray()));
        if (bearer != null) {
            b.header("Authorization", "Bearer " + bearer);
        }
        HttpResponse<String> res = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
        return new Res(res.statusCode(), res.body() == null || res.body().isEmpty() ? null : mapper.readTree(res.body()));
    }

    private static void filePart(ByteArrayOutputStream out, String boundary, String name, String file, byte[] bytes)
            throws Exception {
        out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + name + "\"; filename=\"" + file
                + "\"\r\nContent-Type: application/octet-stream\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(bytes);
        out.write("\r\n".getBytes(StandardCharsets.UTF_8));
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }
}
