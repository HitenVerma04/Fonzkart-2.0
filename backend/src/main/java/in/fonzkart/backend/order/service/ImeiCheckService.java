package in.fonzkart.backend.order.service;

import com.fasterxml.jackson.databind.JsonNode;
import in.fonzkart.backend.order.entity.CustomerOrder;
import in.fonzkart.backend.order.repository.CustomerOrderRepository;
import in.fonzkart.backend.order.rules.ImeiModels;
import in.fonzkart.backend.order.rules.ImeiModels.Verdict;
import in.fonzkart.backend.order.rules.OrderJson;
import in.fonzkart.backend.order.rules.OrderStatus;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.zip.GZIPInputStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

/**
 * Which phone model an IMEI belongs to, and whether that is the phone on the order (the executive's pickup check).
 * The model comes from the IMEI's first 8 digits (TAC), looked up in:
 * <ol>
 *   <li>the TAC list: {@code TAC_LIST_PATH}, or {@code imei/tac.tsv.gz} in the backend's resources. Lines are
 *       {@code tac<TAB>brand<TAB>model name}. Without the list this source is skipped.</li>
 *   <li>our own pickups: IMEIs that executives entered on devices already picked up, with the order's model.</li>
 * </ol>
 * The answer is advice for the executive; it never blocks a pickup.
 */
@Service
public class ImeiCheckService {

    private static final Logger log = LoggerFactory.getLogger(ImeiCheckService.class);
    private static final long LEARNED_TTL_MS = 10 * 60 * 1000L;

    private final CustomerOrderRepository orders;
    private final OrderJson json;

    private volatile Map<Integer, String> tacList;
    private volatile Map<String, String> learned = Map.of();
    private volatile long learnedAt;

    public ImeiCheckService(CustomerOrderRepository orders, OrderJson json) {
        this.orders = orders;
        this.json = json;
    }

    /**
     * {@code {imei, valid, tac, verdict: match|mismatch|check|unknown|invalid, detected, source, expected, message}}.
     */
    public Map<String, Object> check(String rawImei, String orderDevice) {
        String imei = rawImei == null ? "" : rawImei.replaceAll("\\D", "");
        String expected = ImeiModels.modelOf(orderDevice);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("imei", imei);
        out.put("expected", expected);
        if (!ImeiModels.valid(imei)) {
            out.put("valid", false);
            out.put("verdict", "invalid");
            out.put("message", "This is not a valid IMEI. Check each digit (dial *#06# on the phone).");
            return out;
        }
        String tac = ImeiModels.tac(imei);
        out.put("valid", true);
        out.put("tac", tac);

        String brand = null;
        String name = null;
        String source = null;
        String listed = tacList().get(Integer.parseInt(tac));
        if (listed != null) {
            int tab = listed.indexOf('\t');
            brand = tab < 0 ? "" : listed.substring(0, tab);
            name = tab < 0 ? listed : listed.substring(tab + 1);
            source = "tac_list";
        }
        Verdict verdict = ImeiModels.compare(brand, name, expected);
        String seen = learned().get(tac);
        if (seen != null && (name == null || verdict == Verdict.CHECK)) {
            // Our own pickups name the model the way the catalog does; they settle a maker's code too.
            Verdict ours = ImeiModels.compare(null, seen, expected);
            if (name == null || ours == Verdict.MATCH) {
                brand = null;
                name = seen;
                source = "pickups";
                verdict = ours;
            }
        }
        out.put("verdict", verdict.name().toLowerCase());
        out.put("detected", name == null ? null : display(brand, name));
        out.put("source", source);
        out.put("message", message(verdict, name == null ? null : display(brand, name), expected));
        return out;
    }

    private static String display(String brand, String name) {
        if (brand == null || brand.isBlank() || name.toLowerCase().startsWith(brand.toLowerCase())) {
            return name;
        }
        String b = brand.length() <= 3 ? brand : brand.charAt(0) + brand.substring(1).toLowerCase();
        return b + " " + name;
    }

    private static String message(Verdict verdict, String detected, String expected) {
        String wanted = expected.isBlank() ? "the phone on this order" : expected;
        return switch (verdict) {
            case MATCH -> "IMEI matches: " + detected + ".";
            case MISMATCH -> "This IMEI belongs to " + detected + ", not " + wanted
                    + ". Check you have the right phone before you continue.";
            case CHECK -> "This IMEI is registered as " + detected + ". Check in Settings > About phone that it is the "
                    + wanted + ".";
            case UNKNOWN -> "We couldn't find this IMEI's model. Check in Settings > About phone that it is the "
                    + wanted + ".";
            case INVALID -> "This is not a valid IMEI.";
        };
    }

    // ------------------------------------------------------------------------------------------------ sources

    private Map<Integer, String> tacList() {
        Map<Integer, String> list = tacList;
        if (list == null) {
            synchronized (this) {
                if (tacList == null) {
                    tacList = loadTacList();
                }
                list = tacList;
            }
        }
        return list;
    }

    private Map<Integer, String> loadTacList() {
        String path = System.getenv("TAC_LIST_PATH");
        try (InputStream raw = path != null && !path.isBlank() ? Files.newInputStream(Path.of(path))
                : new ClassPathResource("imei/tac.tsv.gz").exists() ? new ClassPathResource("imei/tac.tsv.gz").getInputStream()
                : null) {
            if (raw == null) {
                log.info("IMEI check: no TAC list; models come from past pickups only");
                return Map.of();
            }
            InputStream in = path != null && path.endsWith(".tsv") ? raw : new GZIPInputStream(raw);
            Map<Integer, String> map = new HashMap<>(1 << 18);
            Map<String, String> brands = new HashMap<>();
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    String[] parts = line.split("\t", 3);
                    if (parts.length < 3 || !parts[0].matches("\\d{1,8}")) {
                        continue;
                    }
                    String brand = brands.computeIfAbsent(parts[1].trim(), b -> b);
                    map.put(Integer.parseInt(parts[0]), brand + "\t" + parts[2].trim());
                }
            }
            log.info("IMEI check: {} TACs loaded", map.size());
            return map;
        } catch (IOException | RuntimeException e) {
            log.error("IMEI check: the TAC list could not be read: {}", e.getMessage());
            return Map.of();
        }
    }

    /** TAC → model from devices already picked up, the most recent pickup first. Rebuilt every 10 minutes. */
    private Map<String, String> learned() {
        if (System.currentTimeMillis() - learnedAt < LEARNED_TTL_MS) {
            return learned;
        }
        Map<String, String> map = new HashMap<>();
        try {
            for (CustomerOrder order : orders.findAllByOrderByCreatedAtDesc()) {
                if (!OrderStatus.isPickedUpOrLater(order.getStatus()) || order.getRiderAnswers() == null) {
                    continue;
                }
                JsonNode answers = json.parse(order.getRiderAnswers());
                if (answers == null) {
                    continue;
                }
                String model = ImeiModels.modelOf(order.getDevice());
                for (String field : new String[] {"imei", "imei2"}) {
                    String imei = answers.path(field).asText("").replaceAll("\\D", "");
                    if (ImeiModels.valid(imei) && !model.isBlank()) {
                        map.putIfAbsent(ImeiModels.tac(imei), model);
                    }
                }
            }
        } catch (RuntimeException e) {
            log.error("IMEI check: past pickups could not be read: {}", e.getMessage());
        }
        learned = map;
        learnedAt = System.currentTimeMillis();
        return map;
    }
}
