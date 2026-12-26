package in.fonzkart.backend.wallet;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * The few Razorpay REST calls the wallet makes: Orders and Payments (top-ups, key pair RAZORPAY_KEY_*) and RazorpayX
 * Payouts (customer payouts, key pair RAZORPAYX_KEY_*, defaulting to the same keys). Basic auth, JSON, 10 s timeout.
 */
@Component
public class RazorpayClient {

    /**
     * A failed call. {@code status} is Razorpay's HTTP status, 0 when Razorpay could not be reached or did not
     * answer in time (the outcome is then unknown: a payout may still have been created).
     */
    public static class RazorpayException extends RuntimeException {
        private final int status;

        public RazorpayException(int status, String message) {
            super(message);
            this.status = status;
        }

        public int status() {
            return status;
        }

        /** Razorpay answered that the request itself is wrong (4xx): nothing was created. */
        public boolean refused() {
            return status >= 400 && status < 500;
        }
    }

    private static final Duration TIMEOUT = Duration.ofSeconds(10);

    private final WalletProperties props;
    private final ObjectMapper mapper;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    public RazorpayClient(WalletProperties props, ObjectMapper mapper) {
        this.props = props;
        this.mapper = mapper;
    }

    /** POST /v1/orders: a Razorpay order for a top-up. */
    public JsonNode createOrder(long amountPaise, String receipt, Map<String, String> notes) {
        ObjectNode body = mapper.createObjectNode();
        body.put("amount", amountPaise);
        body.put("currency", "INR");
        body.put("receipt", receipt);
        ObjectNode n = body.putObject("notes");
        notes.forEach(n::put);
        return call("POST", "/v1/orders", body, false, null);
    }

    /** GET /v1/payments/{id} */
    public JsonNode fetchPayment(String paymentId) {
        return call("GET", "/v1/payments/" + paymentId, null, false, null);
    }

    /** POST /v1/payments/{id}/capture (only needed when the account does not capture automatically). */
    public JsonNode capturePayment(String paymentId, long amountPaise) {
        ObjectNode body = mapper.createObjectNode();
        body.put("amount", amountPaise);
        body.put("currency", "INR");
        return call("POST", "/v1/payments/" + paymentId + "/capture", body, false, null);
    }

    /**
     * POST /v1/payouts (composite: contact and fund account in the same call). The idempotency key makes a repeated
     * call return the payout already created instead of paying twice.
     */
    public JsonNode createPayout(ObjectNode body, String idempotencyKey) {
        return call("POST", "/v1/payouts", body, true, idempotencyKey);
    }

    /** GET /v1/payouts/{id} */
    public JsonNode fetchPayout(String payoutId) {
        return call("GET", "/v1/payouts/" + encode(payoutId), null, true, null);
    }

    /**
     * GET /v1/payouts?account_number=…&reference_id=…: the payouts RazorpayX has for one of our references (an empty
     * list when there are none). Asked before a payout whose earlier call had an unknown outcome is sent again.
     */
    public List<JsonNode> findPayouts(String referenceId) {
        JsonNode res = call("GET", "/v1/payouts?account_number=" + encode(props.payoutAccount()) + "&reference_id="
                + encode(referenceId) + "&count=100", null, true, null);
        List<JsonNode> out = new ArrayList<>();
        res.path("items").forEach(out::add);
        return out;
    }

    private static String encode(String s) {
        return URLEncoder.encode(s == null ? "" : s, StandardCharsets.UTF_8);
    }

    private JsonNode call(String method, String path, JsonNode body, boolean payouts, String idempotencyKey) {
        String keyId = payouts ? props.payoutKeyId() : props.razorpayKeyId();
        String secret = payouts ? props.payoutKeySecret() : props.razorpayKeySecret();
        if (keyId.isEmpty() || secret.isEmpty()) {
            throw new RazorpayException(0, "Razorpay keys are not set");
        }
        String auth = Base64.getEncoder().encodeToString((keyId + ":" + secret).getBytes(StandardCharsets.UTF_8));
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(props.razorpayBaseUrl() + path))
                .timeout(TIMEOUT)
                .header("Authorization", "Basic " + auth)
                .header("Accept", "application/json");
        if (idempotencyKey != null) {
            b.header("X-Payout-Idempotency", idempotencyKey);
        }
        try {
            if (body != null) {
                b.header("Content-Type", "application/json")
                        .method(method, HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)));
            } else {
                b.method(method, HttpRequest.BodyPublishers.noBody());
            }
            HttpResponse<String> res = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
            JsonNode json = res.body() == null || res.body().isBlank() ? mapper.createObjectNode() : mapper.readTree(res.body());
            if (res.statusCode() >= 300) {
                String description = json.path("error").path("description").asText("");
                throw new RazorpayException(res.statusCode(),
                        description.isEmpty() ? "Razorpay answered " + res.statusCode() : description);
            }
            return json;
        } catch (IOException e) {
            throw new RazorpayException(0, "Could not reach Razorpay: " + e.getMessage());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RazorpayException(0, "Interrupted while calling Razorpay");
        }
    }
}
