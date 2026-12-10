package in.fonzkart.backend.order.rules;

import in.fonzkart.backend.catalog.rules.CatalogModelRules;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Does a scanned IMEI belong to the phone on the order? The first 8 digits of an IMEI (the TAC) name the phone model.
 * These rules compare the model a TAC names with the order's device:
 * <ul>
 *   <li>{@code MATCH}: same brand and the same model name.</li>
 *   <li>{@code MISMATCH}: another brand, or the same brand with another model name (Galaxy S24 Ultra is not a
 *       Galaxy S24).</li>
 *   <li>{@code CHECK}: same brand, but the TAC gives only a maker's code (CPH2581, SM-S921B) that cannot be compared
 *       with a model name, so the executive checks the model on the phone.</li>
 * </ul>
 */
public final class ImeiModels {

    private ImeiModels() {
    }

    public enum Verdict { MATCH, MISMATCH, CHECK, UNKNOWN, INVALID }

    /** Sub-brands and product lines that belong to a brand: Redmi phones are Xiaomi, a Galaxy is a Samsung. */
    private static final Map<String, String> FAMILY = Map.ofEntries(
            Map.entry("redmi", "xiaomi"), Map.entry("poco", "xiaomi"), Map.entry("mi", "xiaomi"),
            Map.entry("iqoo", "vivo"), Map.entry("iphone", "apple"), Map.entry("ipad", "apple"),
            Map.entry("galaxy", "samsung"), Map.entry("pixel", "google"), Map.entry("moto", "motorola"),
            Map.entry("nord", "oneplus"), Map.entry("cmf", "nothing"), Map.entry("hmd", "nokia"));

    private static final Pattern PARENS = Pattern.compile("\\(([^)]*)\\)|\\[([^]]*)]");
    /** Brackets that name the model and are kept: Nothing Phone (3a), iPad (10th Gen). Others are codes and noise. */
    private static final Pattern MODEL_IN_PARENS = Pattern.compile("\\s*(\\d{1,2}[a-z]?|\\d{1,2}(st|nd|rd|th)\\s*gen(eration)?)\\s*",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern YEAR = Pattern.compile("\\b(19|20)\\d\\d\\b");
    private static final Pattern STORAGE = Pattern.compile("\\b\\d+\\s?(gb|tb)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern NOISE = Pattern.compile("\\b(dual\\s?sim|single\\s?sim|ds|global|india|lte|nfc)\\b",
            Pattern.CASE_INSENSITIVE);
    /** A maker's model code rather than a name: CPH2581, SM-S921B, A3108, V2303, 2312DRA50I. */
    private static final Pattern MAKER_CODE = Pattern.compile("^[a-z]{0,4}-?[a-z]?\\d{3,}[a-z0-9]*(/[a-z0-9]+)?$",
            Pattern.CASE_INSENSITIVE);

    /** 15 digits with a valid check digit (Luhn). */
    public static boolean valid(String imei) {
        if (imei == null || !imei.matches("\\d{15}")) {
            return false;
        }
        int sum = 0;
        for (int i = 0; i < 15; i++) {
            int n = imei.charAt(i) - '0';
            if (i % 2 == 1) {
                n *= 2;
                if (n > 9) {
                    n -= 9;
                }
            }
            sum += n;
        }
        return sum % 10 == 0;
    }

    /** The model part of an IMEI (Type Allocation Code): its first 8 digits. */
    public static String tac(String imei) {
        return imei == null || imei.length() < 8 ? "" : imei.substring(0, 8);
    }

    /** "Redmi" → "xiaomi"; a brand's own name in lower case. */
    public static String family(String brand) {
        String b = brand == null ? "" : brand.trim().toLowerCase(Locale.ROOT);
        return FAMILY.getOrDefault(b, b);
    }

    /** The brand family of a device name from our catalog ("Oppo Find X9 Pro" → oppo, "iPhone 15" → apple). */
    public static String brandOfName(String name) {
        if (name == null || name.isBlank()) {
            return "";
        }
        String first = name.trim().split("\\s+")[0];
        return family(first);
    }

    /** The order's model without its variant: "Oppo Find X9 Pro (12 GB/256 GB)" → "Oppo Find X9 Pro". */
    public static String modelOf(String device) {
        if (device == null) {
            return "";
        }
        int open = device.lastIndexOf(" (");
        boolean variant = open > 0 && device.endsWith(")")
                && !MODEL_IN_PARENS.matcher(device.substring(open + 2, device.length() - 1)).matches(); // not "Phone (3a)"
        return (variant ? device.substring(0, open) : device).trim();
    }

    /** A model name made comparable: no maker's code, year, storage, "5G" or brand words ("find x9 pro" → "findx9pro"). */
    public static String key(String name) {
        if (name == null) {
            return "";
        }
        String n = withoutBrackets(name).replaceAll("(?i)\\bgeneration\\b", "gen");
        n = YEAR.matcher(n).replaceAll(" ");
        n = STORAGE.matcher(n).replaceAll(" ");
        n = NOISE.matcher(n).replaceAll(" ");
        // Brand names the catalog rules do not strip (theirs cover the big Indian brands). Nord and CMF stay: the
        // OnePlus Nord 3 is not the OnePlus 3, the CMF Phone 1 is not the Nothing Phone 1.
        n = n.replaceAll("(?i)\\b(nothing|nokia|honor|huawei|tecno|infinix|lava|micromax|asus|sony|lenovo|lg|htc|itel|hmd)\\b", " ");
        // "Redmi 13" is not the "Xiaomi 13" (the catalog rules drop "Redmi"), but the Mi 11T Pro is the Xiaomi 11T Pro
        // and the Moto Edge 20 the Motorola Edge 20.
        n = n.replaceAll("(?i)\\bredmi\\s+(?=\\d)", " rdm").replaceAll("(?i)\\b(mi|moto)\\s+(?=\\S)", " ");
        return CatalogModelRules.canonicalModelKey(n);
    }

    /** Brackets dropped, except the ones that name the model: "Find X9 Pro (CPH2791)" → "Find X9 Pro ", "Phone (3a)" → "Phone 3a". */
    static String withoutBrackets(String name) {
        Matcher m = PARENS.matcher(name);
        StringBuilder out = new StringBuilder();
        while (m.find()) {
            String inner = m.group(1) != null ? m.group(1) : m.group(2);
            m.appendReplacement(out, Matcher.quoteReplacement(MODEL_IN_PARENS.matcher(inner).matches() ? " " + inner + " " : " "));
        }
        m.appendTail(out);
        return out.toString();
    }

    /** True when the name is only a maker's model code ("OPPO CPH2581"), which cannot be compared with a model name. */
    public static boolean isMakerCode(String name) {
        String n = YEAR.matcher(withoutBrackets(name == null ? "" : name)).replaceAll(" ").trim();
        n = n.replaceAll("(?i)^(" + String.join("|", FAMILY.keySet()) + "|samsung|oppo|vivo|xiaomi|apple|oneplus|realme|google|motorola|nothing|nokia)\\s+", "");
        return MAKER_CODE.matcher(n.replace(" ", "")).matches();
    }

    /**
     * Compares the model a TAC names ({@code brand} may be blank when the name carries it) with the order's model.
     */
    public static Verdict compare(String detectedBrand, String detectedName, String orderModel) {
        if (detectedName == null || detectedName.isBlank()) {
            return Verdict.UNKNOWN;
        }
        String orderBrand = brandOfName(orderModel);
        String foundBrand = detectedBrand == null || detectedBrand.isBlank()
                ? brandOfName(detectedName) : family(detectedBrand);
        if (!orderBrand.isEmpty() && !foundBrand.isEmpty() && !orderBrand.equals(foundBrand)
                // a name such as "Galaxy S24" under brand SAMSUNG, or "Redmi Note 13" under XIAOMI
                && !orderBrand.equals(brandOfName(detectedName))) {
            return Verdict.MISMATCH;
        }
        String found = key(detectedName);
        String wanted = key(orderModel);
        if (!found.isEmpty() && found.equals(wanted)) {
            return Verdict.MATCH; // also names that look like a code, such as Vivo Y200
        }
        if (found.isEmpty() || wanted.isEmpty() || isMakerCode(detectedName)) {
            return Verdict.CHECK;
        }
        return Verdict.MISMATCH;
    }
}
