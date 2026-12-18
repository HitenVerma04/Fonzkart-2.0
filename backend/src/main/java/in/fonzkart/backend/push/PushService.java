package in.fonzkart.backend.push;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.fonzkart.backend.shared.text.JsText;
import in.fonzkart.backend.shared.time.JsDates;
import jakarta.annotation.PreDestroy;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Push notifications to the phone apps through Expo's push service (https://docs.expo.dev/push-notifications/sending-notifications/),
 * which passes them on to Firebase (Android) and Apple (iPhone). The apps register their Expo push token with
 * {@link #register}; every inbox notification a person gets ({@code OrderNotifications}) is also pushed to their phones.
 * <p>
 * Sending happens on a background thread, so it never slows down or fails the change that caused it. Tokens Expo
 * reports as no longer registered (the app was removed) are deleted.
 * <p>
 * A loud push (a new order for a partner or admin, a new pickup for an executive) goes to the apps' "orders" Android
 * channel, which plays the honk ({@link #HONK}, bundled in the Partner and Admin apps); everything else plays the
 * phone's default sound on the "default" channel.
 * <p>
 * One person can be signed in to several apps (a Super Admin testing the Customer app): staff pushes go only to the
 * Partner and Admin apps ({@link #toStaff}) and a customer's order updates only to the Customer app
 * ({@link #toCustomer}), so nobody gets staff alerts in the Customer app or their own order updates in the Admin app.
 */
@Service
public class PushService {

    private static final Logger log = LoggerFactory.getLogger(PushService.class);
    private static final URI EXPO_SEND = URI.create("https://exp.host/--/api/v2/push/send");
    private static final int BATCH = 100; // Expo's limit per request
    private static final Set<String> PLATFORMS = Set.of("ios", "android");
    private static final Set<String> APPS = Set.of("customer", "partner", "admin");
    public static final List<String> STAFF_APPS = List.of("partner", "admin");
    public static final List<String> CUSTOMER_APPS = List.of("customer");
    /** The loud channel the Partner and Admin apps create (mobile/packages/ui phonePush.ts) and its sound file. */
    public static final String LOUD_CHANNEL = "orders";
    public static final String HONK = "honk.wav";
    /** Alert sounds the Partner app offers; each but the honk plays on its own channel, "orders-<sound>". */
    public static final Set<String> SOUNDS = Set.of("honk", "chime", "bell", "siren", "beeps", "pulse");

    /** True for a known alert sound other than the honk (null-safe: Set.of rejects contains(null)). */
    static boolean otherSound(String sound) {
        return sound != null && !"honk".equals(sound) && SOUNDS.contains(sound);
    }

    private final PushTokenRepository tokens;
    private final ObjectMapper json;
    private final org.springframework.jdbc.core.JdbcTemplate jdbc;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final ExecutorService sender = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "expo-push");
        t.setDaemon(true);
        return t;
    });

    public PushService(PushTokenRepository tokens, ObjectMapper json, org.springframework.jdbc.core.JdbcTemplate jdbc) {
        this.jdbc = jdbc;
        this.tokens = tokens;
        this.json = json;
    }

    @PreDestroy
    void stop() {
        sender.shutdown();
    }

    /** An Expo push token: ExponentPushToken[...] or ExpoPushToken[...]. */
    public static boolean isExpoToken(String token) {
        return token != null && token.length() < 200 && token.matches("Expo(nent)?PushToken\\[[A-Za-z0-9_\\-]+]");
    }

    /** Saves this phone's token for the signed-in user or executive (exactly one of the two). False when invalid. */
    public boolean register(String token, String platform, String app, String userId, String riderId) {
        return register(token, platform, app, userId, riderId, null);
    }

    /** The same with the phone's alert sound ({@code SOUNDS}; anything else: the honk). */
    public boolean register(String token, String platform, String app, String userId, String riderId, String sound) {
        if (!isExpoToken(token) || !PLATFORMS.contains(platform) || !APPS.contains(app)
                || (JsText.truthy(userId) == JsText.truthy(riderId))) {
            return false;
        }
        PushToken row = tokens.findById(token).orElseGet(() -> new PushToken(token, JsDates.nowUtc()));
        row.assign(JsText.truthy(userId) ? userId : null, JsText.truthy(riderId) ? riderId : null, platform, app,
                JsDates.nowUtc());
        tokens.saveAndFlush(row);
        try {
            jdbc.update("UPDATE \"PushToken\" SET sound = ? WHERE token = ?",
                    otherSound(sound) ? sound : null, token);
        } catch (RuntimeException e) {
            log.warn("Push sound not saved: {}", e.getMessage()); // the column is missing: the honk plays
        }
        return true;
    }

    /** Forgets this phone (sign-out). */
    public void unregister(String token) {
        if (isExpoToken(token)) {
            tokens.deleteTokens(List.of(token));
        }
    }

    /** Pushes to these staff members' Partner and Admin apps; {@code loud}: with the honk, on the "orders" channel. */
    public void toStaff(Collection<String> userIds, String title, String body, Map<String, Object> data, boolean loud) {
        toApps(userIds, STAFF_APPS, title, body, data, loud, null);
    }

    /** The same, with action buttons ({@code category}: a notification category the app sets up, e.g. Accept / Pause). */
    public void toStaff(Collection<String> userIds, String title, String body, Map<String, Object> data, boolean loud,
                        String category) {
        toApps(userIds, STAFF_APPS, title, body, data, loud, category);
    }

    /** Pushes a customer's own update to their Customer app. */
    public void toCustomer(String userId, String title, String body, Map<String, Object> data) {
        toApps(List.of(userId), CUSTOMER_APPS, title, body, data, false, null);
    }

    private void toApps(Collection<String> userIds, List<String> apps, String title, String body, Map<String, Object> data,
                        boolean loud, String category) {
        List<String> ids = userIds.stream().filter(JsText::truthy).distinct().toList();
        if (ids.isEmpty()) {
            return;
        }
        send(() -> tokens.findByUserIdInAndAppIn(ids, apps), title, body, data, loud, category);
    }

    /** Pushes to every phone of this field executive. */
    public void toRider(String riderId, String title, String body, Map<String, Object> data) {
        toRider(riderId, title, body, data, false);
    }

    /** Pushes to every phone of this field executive; {@code loud}: with the honk. */
    public void toRider(String riderId, String title, String body, Map<String, Object> data, boolean loud) {
        if (JsText.truthy(riderId)) {
            send(() -> tokens.findByRiderId(riderId), title, body, data, loud, null);
        }
    }

    /** Fills in each phone's alert sound from the "sound" column (none, or no column: the honk). */
    private void withSounds(List<PushToken> to) {
        try {
            Map<String, String> chosen = new java.util.HashMap<>();
            jdbc.query("SELECT token, sound FROM \"PushToken\" WHERE sound IS NOT NULL",
                    rs -> { chosen.put(rs.getString(1), rs.getString(2)); });
            to.forEach(t -> t.setSound(chosen.get(t.getToken())));
        } catch (RuntimeException e) {
            log.debug("Push sounds not read: {}", e.getMessage());
        }
    }

    private interface Lookup {
        List<PushToken> find();
    }

    private void send(Lookup lookup, String title, String body, Map<String, Object> data, boolean loud, String category) {
        try {
            sender.execute(() -> {
                try {
                    List<PushToken> to = lookup.find();
                    withSounds(to);
                    for (int i = 0; i < to.size(); i += BATCH) {
                        post(to.subList(i, Math.min(to.size(), i + BATCH)), title, body, data, loud, category);
                    }
                } catch (RuntimeException e) {
                    log.warn("Push failed: {}", e.getMessage());
                }
            });
        } catch (RuntimeException e) {
            log.warn("Push not queued: {}", e.getMessage());
        }
    }

    /** One Expo push message. Loud: the honk on the "orders" channel (an app without it plays its default sound). */
    public static Map<String, Object> message(String token, String title, String body, Map<String, Object> data, boolean loud) {
        return message(token, title, body, data, loud, null);
    }

    /** The same with a notification category: the app shows that category's buttons (apps without it show none). */
    public static Map<String, Object> message(String token, String title, String body, Map<String, Object> data, boolean loud,
                                              String category) {
        return message(token, title, body, data, loud, category, null);
    }

    /** The same with the phone's alert sound: a loud push plays it on its channel (null or unknown: the honk). */
    public static Map<String, Object> message(String token, String title, String body, Map<String, Object> data, boolean loud,
                                              String category, String sound) {
        boolean other = otherSound(sound);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("to", token);
        m.put("title", title);
        m.put("body", body);
        m.put("sound", loud ? (other ? sound + ".wav" : HONK) : "default");
        m.put("priority", "high");
        m.put("channelId", loud ? (other ? LOUD_CHANNEL + "-" + sound : LOUD_CHANNEL) : "default");
        if (JsText.truthy(category)) {
            m.put("categoryId", category);
        }
        if (data != null && !data.isEmpty()) {
            m.put("data", data);
        }
        return m;
    }

    private void post(List<PushToken> to, String title, String body, Map<String, Object> data, boolean loud, String category) {
        List<Map<String, Object>> messages = new ArrayList<>();
        for (PushToken token : to) {
            messages.add(message(token.getToken(), title, body, data, loud, category, token.getSound()));
        }
        try {
            HttpRequest request = HttpRequest.newBuilder(EXPO_SEND)
                    .timeout(Duration.ofSeconds(20))
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(messages)))
                    .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() / 100 != 2) {
                log.warn("Expo push returned {}: {}", response.statusCode(), response.body());
                return;
            }
            // One ticket per message, in order; drop the phones that no longer have the app.
            JsonNode tickets = json.readTree(response.body()).path("data");
            List<String> gone = new ArrayList<>();
            for (int i = 0; i < tickets.size() && i < to.size(); i++) {
                JsonNode ticket = tickets.get(i);
                if ("error".equals(ticket.path("status").asText())) {
                    if ("DeviceNotRegistered".equals(ticket.path("details").path("error").asText())) {
                        gone.add(to.get(i).getToken());
                    } else {
                        log.warn("Expo push error: {}", ticket.path("message").asText());
                    }
                }
            }
            if (!gone.isEmpty()) {
                tokens.deleteTokens(gone);
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            log.warn("Expo push failed: {}", e.getMessage());
        }
    }
}
