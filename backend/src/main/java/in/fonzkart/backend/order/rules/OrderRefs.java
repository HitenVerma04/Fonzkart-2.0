package in.fonzkart.backend.order.rules;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;

/**
 * The order ID staff see: {@code #NRWM} + the device letter + the pickup state + that device's running number in that
 * state, e.g. #NRWMMKA1 (the first mobile in Karnataka), #NRWMLKA1 (the first laptop there). It is given once, when the
 * order is created (OrderRefService), and kept in the order's answers under {@link #KEY}, so it never changes when the
 * address does. Customers never see it (nor the database's order number): it would tell them how many orders we get.
 */
public final class OrderRefs {

    public static final String KEY = "orderRef";
    public static final String PREFIX = "NRWM";
    private static final ObjectMapper JSON = new ObjectMapper();

    /** Device category (PartnerCategories ids) → its letter. Orders from before categories were recorded are phones. */
    public static final Map<String, String> LETTERS = Map.of(
            "smartphone", "M", "tablet", "T", "laptop", "L", "camera", "C", "watch", "W",
            "smarttv", "V", "console", "G", "desktop", "D", "earbuds", "E");

    private OrderRefs() {
    }

    public static String letter(String category) {
        return LETTERS.getOrDefault(category == null ? "" : category, "M");
    }

    /** "NRWMMKA" for a mobile picked up in Karnataka: the ID without its number. */
    public static String series(String category, String pincode) {
        return PREFIX + letter(category) + IndianStates.codeForPincode(pincode);
    }

    /** The stored ID in these answers (without "#"), or null. */
    public static String stored(String answers) {
        if (answers == null || !answers.contains(KEY)) {
            return null;
        }
        try {
            JsonNode value = JSON.readTree(answers).path(KEY);
            return value.isTextual() && !value.asText().isBlank() ? value.asText() : null;
        } catch (Exception e) {
            return null;
        }
    }

    /** "#NRWMMKA1"; orders not yet given one show their database number. */
    public static String display(String answers, Integer orderNumber) {
        String ref = stored(answers);
        return ref != null ? "#" + ref : "#" + (orderNumber == null ? "?" : orderNumber);
    }
}
