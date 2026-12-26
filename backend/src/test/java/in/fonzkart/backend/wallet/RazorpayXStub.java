package in.fonzkart.backend.wallet;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * RazorpayX payouts as far as the wallet uses them, on localhost (never the real Razorpay). One payout per
 * X-Payout-Idempotency key, as RazorpayX does. {@link #mode} makes the next create calls go wrong the way a network
 * does: the payout is made but the answer is lost, nothing is made and the answer is lost, or a 500.
 */
final class RazorpayXStub {

    enum Mode { NORMAL, DROP_AFTER_CREATE, DROP_BEFORE_CREATE, FAIL_500 }

    volatile Mode mode = Mode.NORMAL;
    /** Every POST /v1/payouts (also the dropped ones). */
    final List<String> createKeys = new CopyOnWriteArrayList<>();
    final AtomicInteger fetches = new AtomicInteger();
    final AtomicInteger lookups = new AtomicInteger();
    /** The payouts made, by RazorpayX id; tests change their status to play what RazorpayX would report. */
    final Map<String, ObjectNode> byId = new ConcurrentHashMap<>();
    private final Map<String, String> idByKey = new ConcurrentHashMap<>();
    private final AtomicInteger counter = new AtomicInteger();
    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpServer server;

    RazorpayXStub() {
        try {
            server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
        server.setExecutor(java.util.concurrent.Executors.newFixedThreadPool(8));
        server.createContext("/v1/", this::handle);
        server.start();
    }

    String url() {
        return "http://localhost:" + server.getAddress().getPort();
    }

    void stop() {
        server.stop(0);
    }

    void reset() {
        mode = Mode.NORMAL;
        createKeys.clear();
        fetches.set(0);
        lookups.set(0);
    }

    /** The distinct payouts made for this reference_id. */
    long madeFor(String reference) {
        return byId.values().stream().filter(p -> reference.equals(p.path("reference_id").asText())).count();
    }

    ObjectNode madeOnlyFor(String reference) {
        return byId.values().stream().filter(p -> reference.equals(p.path("reference_id").asText())).findFirst()
                .orElseThrow();
    }

    private void handle(HttpExchange ex) throws IOException {
        String path = ex.getRequestURI().getPath();
        String method = ex.getRequestMethod();
        byte[] in = ex.getRequestBody().readAllBytes();
        if (ex.getRequestHeaders().getFirst("Authorization") == null) {
            send(ex, 401, "{\"error\":{\"description\":\"no auth\"}}");
            return;
        }
        if ("POST".equals(method) && path.equals("/v1/payouts")) {
            JsonNode body = mapper.readTree(in);
            String key = ex.getRequestHeaders().getFirst("X-Payout-Idempotency");
            createKeys.add(key);
            Mode now = mode;
            if (now == Mode.FAIL_500) {
                send(ex, 500, "{\"error\":{\"description\":\"server error\"}}");
                return;
            }
            if (now == Mode.DROP_BEFORE_CREATE) {
                drop(ex);
                return;
            }
            String id = idByKey.computeIfAbsent(key, k -> {
                String made = "pout_x" + counter.incrementAndGet();
                ObjectNode p = mapper.createObjectNode().put("id", made).put("entity", "payout").put("status", "processing")
                        .put("reference_id", body.path("reference_id").asText()).put("amount", body.path("amount").asLong())
                        .put("currency", "INR");
                p.set("notes", body.path("notes").deepCopy());
                byId.put(made, p);
                return made;
            });
            if (now == Mode.DROP_AFTER_CREATE) {
                drop(ex);
                return;
            }
            send(ex, 200, byId.get(id).toString());
        } else if ("GET".equals(method) && path.equals("/v1/payouts")) {
            lookups.incrementAndGet();
            String reference = query(ex).getOrDefault("reference_id", "");
            ObjectNode res = mapper.createObjectNode().put("entity", "collection");
            ArrayNode items = res.putArray("items");
            byId.values().stream().filter(p -> reference.equals(p.path("reference_id").asText())).forEach(items::add);
            res.put("count", items.size());
            send(ex, 200, res.toString());
        } else if ("GET".equals(method) && path.startsWith("/v1/payouts/")) {
            fetches.incrementAndGet();
            ObjectNode p = byId.get(path.substring("/v1/payouts/".length()));
            send(ex, p == null ? 404 : 200, p == null ? "{\"error\":{\"description\":\"not found\"}}" : p.toString());
        } else {
            send(ex, 404, "{\"error\":{\"description\":\"unknown\"}}");
        }
    }

    private static Map<String, String> query(HttpExchange ex) {
        Map<String, String> out = new HashMap<>();
        String q = ex.getRequestURI().getRawQuery();
        if (q != null) {
            for (String pair : q.split("&")) {
                int eq = pair.indexOf('=');
                if (eq > 0) {
                    out.put(pair.substring(0, eq), URLDecoder.decode(pair.substring(eq + 1), StandardCharsets.UTF_8));
                }
            }
        }
        return out;
    }

    /** The answer is lost on the way: a promised body that never fully arrives. */
    private static void drop(HttpExchange ex) throws IOException {
        ex.sendResponseHeaders(200, 1000);
        ex.getResponseBody().write("{\"".getBytes(StandardCharsets.UTF_8));
        ex.getResponseBody().flush();
        ex.close();
    }

    private static void send(HttpExchange ex, int status, String json) throws IOException {
        byte[] out = json.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().add("Content-Type", "application/json");
        ex.sendResponseHeaders(status, out.length);
        ex.getResponseBody().write(out);
        ex.close();
    }
}
