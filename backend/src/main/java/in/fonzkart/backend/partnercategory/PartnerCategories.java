package in.fonzkart.backend.partnercategory;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * The device categories a partner takes orders for: the sell categories of the website and the customer app
 * (components/sell/CategorySelector.tsx; repair, screen guards and bulk orders are not partner categories). The same
 * list as the website's lib/partner-categories.ts.
 * <p>
 * A partner with no categories has not chosen yet and gets every category (partners from before categories existed).
 * The first choice is free; adding a category later needs approval (CategoryRequest), and dropping one does not.
 */
public final class PartnerCategories {

    /** Id → label, in the order the website and apps show them. */
    public static final Map<String, String> LABELS;

    static {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("smartphone", "Smartphones");
        m.put("tablet", "Tablets");
        m.put("laptop", "Laptops");
        m.put("watch", "Smartwatches");
        m.put("earbuds", "Earbuds");
        m.put("camera", "Cameras");
        m.put("smarttv", "Smart TVs");
        m.put("console", "Consoles");
        m.put("desktop", "Desktops");
        LABELS = java.util.Collections.unmodifiableMap(m);
    }

    /** The key under which an order's answers record its device category (set when the order is placed). */
    public static final String ORDER_KEY = "deviceCategory";

    private static final ObjectMapper JSON = new ObjectMapper();

    private PartnerCategories() {
    }

    public static boolean isKnown(String id) {
        return id != null && LABELS.containsKey(id);
    }

    public static String label(String id) {
        return LABELS.getOrDefault(id, id);
    }

    /** The options for a picker: [{ id, label }]. */
    public static List<Map<String, Object>> options() {
        List<Map<String, Object>> out = new ArrayList<>();
        LABELS.forEach((id, label) -> out.add(Map.of("id", id, "label", label)));
        return out;
    }

    /** Known ids from a request, trimmed and lower case, without repeats, in the list's order; null for an unknown one. */
    public static List<String> clean(Collection<String> ids) {
        Set<String> wanted = new LinkedHashSet<>();
        for (String raw : ids == null ? List.<String>of() : ids) {
            String id = raw == null ? "" : raw.trim().toLowerCase();
            if (!isKnown(id)) {
                return null;
            }
            wanted.add(id);
        }
        return LABELS.keySet().stream().filter(wanted::contains).toList();
    }

    /** "Smartphones, Tablets and Laptops". */
    public static String names(Collection<String> ids) {
        List<String> labels = ids.stream().map(PartnerCategories::label).toList();
        if (labels.size() <= 1) {
            return String.join("", labels);
        }
        return String.join(", ", labels.subList(0, labels.size() - 1)) + " and " + labels.get(labels.size() - 1);
    }

    /** Whether a partner with these categories takes this order's category (none chosen, or the order's unknown: yes). */
    public static boolean takes(String[] partnerCategories, String orderCategory) {
        return partnerCategories == null || partnerCategories.length == 0 || orderCategory == null
                || Arrays.asList(partnerCategories).contains(orderCategory);
    }

    /** The device category an order's answers record ({@link #ORDER_KEY}), or null for orders from before. */
    public static String ofOrderAnswers(String answers) {
        if (answers == null || answers.isBlank()) {
            return null;
        }
        try {
            JsonNode value = JSON.readTree(answers).path(ORDER_KEY);
            return value.isTextual() && isKnown(value.asText()) ? value.asText() : null;
        } catch (Exception e) {
            return null;
        }
    }
}
