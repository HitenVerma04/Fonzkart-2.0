package in.fonzkart.backend.order.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import in.fonzkart.backend.order.rules.OrderRefs;
import in.fonzkart.backend.partnercategory.PartnerCategories;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Gives each order its staff ID (OrderRefs: #NRWMMKA1) once, right after it is created, and stores it in the order's
 * answers. The number is the next one in that device-and-state series. Orders made elsewhere (the website) or before
 * this existed get theirs from {@link #backfill}, oldest first, so the oldest orders keep the lowest numbers.
 * <p>
 * One backend instance: the series' highest numbers are kept in memory, read from the database on first use, and
 * every assignment runs under this object's lock, so two orders never get the same ID.
 */
@Service
public class OrderRefService {

    private static final Logger log = LoggerFactory.getLogger(OrderRefService.class);
    private static final Pattern NUMBERED = Pattern.compile("^(" + OrderRefs.PREFIX + "[A-Z]+?)(\\d+)$");

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private Map<String, Integer> highest;

    public OrderRefService(JdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    /**
     * The ID for a new order (without "#"), taken now so the order is saved with it. A number taken by an order that
     * then fails to save is simply skipped.
     */
    public synchronized String reserve(String category, String pincode) {
        String series = OrderRefs.series(category, pincode);
        int next = highest().getOrDefault(series, 0) + 1;
        highest.put(series, next);
        return series + next;
    }

    /** Gives an order already saved without an ID its ID; null when its answers can't be read. */
    private String assign(String orderId, String answers, String pincode) {
        String existing = OrderRefs.stored(answers);
        if (existing != null) {
            return existing;
        }
        ObjectNode node = parse(answers);
        if (node == null) {
            return null;
        }
        String series = OrderRefs.series(PartnerCategories.ofOrderAnswers(answers), pincode);
        int next = highest().getOrDefault(series, 0) + 1;
        String ref = series + next;
        node.put(OrderRefs.KEY, ref);
        try {
            jdbc.update("UPDATE \"Order\" SET answers = ? WHERE id = ?", json.writeValueAsString(node), orderId);
        } catch (Exception e) {
            throw new IllegalStateException(e.getMessage(), e);
        }
        highest.put(series, next);
        return ref;
    }

    /** Orders still without an ID (made by the website, or before IDs existed), oldest first. */
    @Scheduled(initialDelay = 20_000, fixedDelay = 60_000)
    public void backfill() {
        try {
            List<Map<String, Object>> rows = jdbc.queryForList("SELECT id, answers, pincode FROM \"Order\" "
                    + "WHERE answers IS NULL OR answers NOT LIKE '%\"" + OrderRefs.KEY + "\"%' ORDER BY \"orderNumber\"");
            int given = 0;
            for (Map<String, Object> row : rows) {
                synchronized (this) {
                    if (assign((String) row.get("id"), (String) row.get("answers"), (String) row.get("pincode")) != null) {
                        given++;
                    }
                }
            }
            if (given > 0) {
                log.info("[order-ref] {} orders given their ID", given);
            }
        } catch (RuntimeException e) {
            log.warn("[order-ref] backfill failed: {}", e.getMessage());
        }
    }

    /** The highest number used so far in each series, read once. */
    private Map<String, Integer> highest() {
        if (highest == null) {
            Map<String, Integer> found = new HashMap<>();
            for (String answers : jdbc.queryForList("SELECT answers FROM \"Order\" WHERE answers LIKE '%\""
                    + OrderRefs.KEY + "\"%'", String.class)) {
                String ref = OrderRefs.stored(answers);
                Matcher m = ref == null ? null : NUMBERED.matcher(ref);
                if (m != null && m.matches()) {
                    found.merge(m.group(1), Integer.parseInt(m.group(2)), Math::max);
                }
            }
            highest = found;
        }
        return highest;
    }

    private ObjectNode parse(String answers) {
        try {
            JsonNode node = answers == null || answers.isBlank() ? null : json.readTree(answers);
            return node != null && node.isObject() ? (ObjectNode) node : json.createObjectNode();
        } catch (Exception e) {
            return null; // unreadable answers are left as they are (the order shows its database number)
        }
    }
}
