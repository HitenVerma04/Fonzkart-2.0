package in.fonzkart.backend.catalog.rules;

import static in.fonzkart.backend.shared.text.JsText.lower;
import static in.fonzkart.backend.shared.text.JsText.trim;

import in.fonzkart.backend.catalog.dto.ModelDto;
import in.fonzkart.backend.catalog.staticdata.CatalogStaticData;
import in.fonzkart.backend.catalog.staticdata.CatalogStaticData.CatalogModel2026;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Port of the model helpers in lib/catalog2026.ts:
 * getCanonicalModelKey(), resolveModelImage(), deduplicateModels().
 * Behaviour is verified against fixtures generated from the original TypeScript (see tests).
 */
@Component
public class CatalogModelRules {

    // JavaScript \b is an ASCII word boundary; explicit lookarounds reproduce it exactly on any JDK.
    private static final String WB_BEFORE = "(?<![A-Za-z0-9_])";
    private static final String WB_AFTER = "(?![A-Za-z0-9_])";

    private static final Pattern FIVE_G = Pattern.compile(WB_BEFORE + "5g" + WB_AFTER, Pattern.CASE_INSENSITIVE);
    private static final Pattern FOUR_G = Pattern.compile(WB_BEFORE + "4g" + WB_AFTER, Pattern.CASE_INSENSITIVE);
    private static final Pattern THREE_G = Pattern.compile(WB_BEFORE + "3g" + WB_AFTER, Pattern.CASE_INSENSITIVE);
    private static final Pattern PLUS = Pattern.compile("\\+");
    private static final Pattern BRAND_WORDS = Pattern.compile(WB_BEFORE
            + "(samsung|galaxy|vivo|xiaomi|redmi|realme|poco|apple|iphone|oppo|oneplus|iqoo|motorola|google|pixel)"
            + WB_AFTER, Pattern.CASE_INSENSITIVE);
    private static final Pattern NON_ALNUM = Pattern.compile("[^a-z0-9]", Pattern.CASE_INSENSITIVE);

    private final CatalogStaticData staticData;

    public CatalogModelRules(CatalogStaticData staticData) {
        this.staticData = staticData;
    }

    /** lib/catalog2026.ts → BRAND_FAMILY: Redmi and POCO are Xiaomi sub-brands. */
    private static final Map<String, String> BRAND_FAMILY = Map.of("redmi", "xiaomi", "poco", "xiaomi", "mi", "xiaomi");

    /** lib/catalog2026.ts → brandFamily(brandId) */
    public static String brandFamily(String brandId) {
        String b = trim(lower(brandId == null ? "" : brandId));
        return BRAND_FAMILY.getOrDefault(b, b);
    }

    /**
     * lib/catalog2026.ts → getModelIdentityKey(brandId, name): brand family + canonical name, so models are only
     * matched or merged within the same brand ("iPhone 14" and "Realme 14" both have the canonical name "14").
     */
    public static String modelIdentityKey(String brandId, String name) {
        String key = canonicalModelKey(name);
        return key.isEmpty() ? "" : brandFamily(brandId) + "|" + key;
    }

    /** lib/catalog2026.ts → getCanonicalModelKey(name) */
    public static String canonicalModelKey(String name) {
        if (name == null || name.isEmpty()) {
            return "";
        }
        String key = lower(name);
        key = FIVE_G.matcher(key).replaceAll("");
        key = FOUR_G.matcher(key).replaceAll("");
        key = THREE_G.matcher(key).replaceAll("");
        key = PLUS.matcher(key).replaceAll("plus");
        key = BRAND_WORDS.matcher(key).replaceAll("");
        key = NON_ALNUM.matcher(key).replaceAll("");
        return trim(key);
    }

    /**
     * lib/catalog2026.ts → NEUTRAL_IMAGES: a neutral drawing for each kind of device, shown when a model has no photo
     * of its own. A model never borrows another model's photo (before, a model without one got its brand's flagship).
     */
    public static final Map<String, String> NEUTRAL_IMAGES = Map.of(
            "smartphone", "/models/generic-device/smartphone.png",
            "tablet", "/models/generic-device/tablet.png",
            "laptop", "/models/generic-device/laptop.png",
            "watch", "/models/generic-device/smartwatch.png",
            "earbuds", "/models/generic-device/earbuds.png",
            "desktop", "/models/generic-device/desktop.png",
            "tv", "/models/generic-device/tv.png",
            "console", "/models/generic-device/console.png",
            "camera", "/models/generic-device/camera.png");

    /** lib/catalog2026.ts → neutralImage(category): smartwatch → watch, smarttv → tv, mobile or none → smartphone. */
    public static String neutralImage(String category) {
        String c = trim(lower(category == null ? "" : category));
        String kind = c.equals("smartwatch") ? "watch" : c.equals("smarttv") ? "tv" : c.equals("mobile") || c.isEmpty() ? "smartphone" : c;
        return NEUTRAL_IMAGES.getOrDefault(kind, NEUTRAL_IMAGES.get("smartphone"));
    }

    /** lib/catalog2026.ts → PHOTO_NOISE: words that say nothing about which model a picture shows (brands, colours…). */
    private static final Set<String> PHOTO_NOISE = Set.of(
            "apple", "samsung", "galaxy", "google", "xiaomi", "mi", "vivo", "oppo", "oneplus", "realme", "poco", "iqoo",
            "motorola", "moto", "nothing", "nokia", "honor", "huawei", "infinix", "tecno", "lava", "asus", "sony", "lg",
            "micromax", "lenovo", "hp", "dell", "acer", "msi", "boat", "noise", "fire", "boltt", "amazfit", "garmin", "fitbit",
            "jbl", "bose", "canon", "nikon", "fujifilm", "panasonic", "philips", "tcl",
            "g", "lte", "wifi", "wi", "fi", "only", "cellular", "gps", "png", "jpg", "jpeg", "webp", "img", "image", "front",
            "back", "official", "new", "and", "with", "the", "edition", "inch", "inches", "in", "mm", "th", "gen", "generation",
            "chip", "x", "phone", "smartphone", "mobile", "dual", "sim", "copy", "final", "v", "version", "tablet", "series",
            "laptop", "watch", "smartwatch", "tab",
            "black", "white", "silver", "gray", "grey", "gold", "blue", "green", "red", "pink", "purple", "violet", "orange",
    "yellow", "burgundy", "lavender", "sage", "mist", "sky", "night", "cobalt", "graphite", "cream", "mint", "moonstone",
    "indigo", "obsidian", "porcelain", "jade", "frost", "lemongrass", "midnight", "starlight", "space", "soft", "cosmic",
    "titanium", "natural", "desert", "teal", "ultramarine", "shadow", "coral", "pistachio");

    private static final Pattern SIZE_JOIN = Pattern.compile("(\\d)[\\s_-]*(mm|gb|tb|mah|hz|w)(?![a-z])");
    private static final Pattern ORDINAL_JOIN = Pattern.compile("(\\d)[\\s_-]+(st|nd|rd|th)(?![a-z])");
    private static final Pattern WORD_SPLIT = Pattern.compile("[^a-z0-9.]+");
    private static final Pattern EDGE_DOTS = Pattern.compile("^\\.+|\\.+$");
    private static final Pattern DECIMAL = Pattern.compile("^\\d+\\.\\d+$");
    private static final Pattern WHOLE_WORD = Pattern.compile("^\\d+(mm|gb|tb|mah|hz|w|g|st|nd|rd|th)$");
    private static final Pattern LETTER_DIGIT = Pattern.compile("(?<=[a-z])(?=\\d)|(?<=\\d)(?=[a-z]{2,})");
    private static final Pattern NUMBER = Pattern.compile("^\\d+$");
    private static final Pattern ORDINAL_END = Pattern.compile("(st|nd|rd|th)$");
    private static final Pattern PICTURE_EXT = Pattern.compile("(\\.(png|jpe?g|webp|avif|gif))+$", Pattern.CASE_INSENSITIVE);
    private static final Pattern ID_UUID = Pattern.compile("[0-9a-f]{8}-[0-9a-f]{4}", Pattern.CASE_INSENSITIVE);
    private static final Pattern ID_HEX = Pattern.compile("^[0-9a-f-]{12,}$", Pattern.CASE_INSENSITIVE);

    /** lib/catalog2026.ts → photoWords(text): lower case, letters and numbers apart; 16e, 5g, 42mm, 10.5, 10th stay whole. */
    public static List<String> photoWords(String text) {
        String t = lower(text);
        t = t.replace("+", " plus ");
        t = SIZE_JOIN.matcher(t).replaceAll("$1$2");
        t = ORDINAL_JOIN.matcher(t).replaceAll("$1$2");
        List<String> out = new ArrayList<>();
        for (String raw : WORD_SPLIT.split(t, -1)) {
            String w = EDGE_DOTS.matcher(raw).replaceAll("");
            if (w.isEmpty()) {
                continue;
            }
            List<String> parts = DECIMAL.matcher(w).matches() ? List.of(w) : List.of(w.split("\\.", -1));
            for (String p : parts) {
                if (p.isEmpty()) {
                    continue;
                }
                if (WHOLE_WORD.matcher(p).matches() || DECIMAL.matcher(p).matches()) {
                    out.add(p);
                } else {
                    out.addAll(List.of(LETTER_DIGIT.split(p, -1)));
                }
            }
        }
        return out;
    }

    /** lib/catalog2026.ts → photoWordKind(w): network (5g), size (42mm), screen (10.5), generation (10th) or null. */
    static String photoWordKind(String w) {
        if (w.matches("^[2-5]g$")) {
            return "network";
        }
        if (w.matches("^\\d+(mm|gb|tb|mah|hz|w)$")) {
            return "size";
        }
        if (DECIMAL.matcher(w).matches()) {
            return "screen";
        }
        if (w.matches("^\\d+(st|nd|rd|th)$")) {
            return "generation";
        }
        return null;
    }

    /**
     * lib/catalog2026.ts → photoNamesAnotherModel(img, modelName): why a picture shows another model, by its file name
     * ("17" in Apple_iPhone_17_Pro.png on the iPhone 18 Pro, "air" in Apple_iPhone_Air.png on the iPhone Duo), or null
     * when it may be this model's. A file named by an id (an upload, a CDN picture) cannot be told and passes, as do the
     * neutral drawings.
     */
    public static String photoNamesAnotherModel(String img, String modelName) {
        String path = trim(img == null ? "" : img).split("[?#]", -1)[0];
        if (path.isEmpty() || path.startsWith("data:") || path.contains("/generic-device/")) {
            return null;
        }
        String base = path.substring(path.lastIndexOf('/') + 1);
        try {
            base = java.net.URLDecoder.decode(base.replace("+", "%2B"), java.nio.charset.StandardCharsets.UTF_8);
        } catch (IllegalArgumentException e) {
            // a stray % in a file name: keep it as it is
        }
        base = PICTURE_EXT.matcher(base).replaceAll("");
        if (base.isEmpty() || ID_UUID.matcher(base).find() || ID_HEX.matcher(base).matches() || NUMBER.matcher(base).matches()) {
            return null;
        }
        List<String> ownWords = new ArrayList<>();
        for (String w : photoWords(modelName == null ? "" : modelName)) {
            if (!PHOTO_NOISE.contains(w)) {
                ownWords.add(w);
            }
        }
        Set<String> own = new LinkedHashSet<>();
        Set<String> ownKinds = new LinkedHashSet<>();
        for (String w : ownWords) {
            own.add(w);
            own.add(ORDINAL_END.matcher(w).replaceAll("").replaceFirst("\\.", ""));
            String kind = photoWordKind(w);
            if (kind != null) {
                ownKinds.add(kind);
            }
        }
        List<String> file = new ArrayList<>();
        for (String w : photoWords(base)) {
            if (PHOTO_NOISE.contains(w)) {
                continue;
            }
            String kind = photoWordKind(w);
            if (kind == null || ((kind.equals("generation") || kind.equals("screen")) && ownKinds.contains(kind))) {
                file.add(w);
            }
        }
        List<String> otherNumbers = new ArrayList<>();
        for (String w : file) {
            if ((NUMBER.matcher(w).matches() || photoWordKind(w) != null) && !own.contains(w)) {
                otherNumbers.add(w);
            }
        }
        if (!otherNumbers.isEmpty()) {
            return "the picture is named " + String.join(" ", otherNumbers);
        }
        List<String> otherWords = new ArrayList<>();
        for (String w : file) {
            if (!NUMBER.matcher(w).matches() && photoWordKind(w) == null && w.length() > 1 && !own.contains(w)) {
                otherWords.add(w);
            }
        }
        if (!otherWords.isEmpty()) {
            return "the picture is named " + String.join(" ", otherWords);
        }
        List<String> fileNumbers = new ArrayList<>();
        for (String w : file) {
            if (NUMBER.matcher(w).matches() || "generation".equals(photoWordKind(w))) {
                fileNumbers.add(ORDINAL_END.matcher(w).replaceAll(""));
            }
        }
        List<String> missing = new ArrayList<>();
        for (String w : own) {
            if (NUMBER.matcher(w).matches() && !fileNumbers.contains(w)) {
                missing.add(w);
            }
        }
        if (!fileNumbers.isEmpty() && !missing.isEmpty()) {
            return "the picture lacks " + String.join(" ", missing);
        }
        return null;
    }

    /** A picture the catalog can show as a photo: not empty, not a drawing (SVG), not a logo. */
    private static boolean isPhoto(String img) {
        return img != null && !trim(img).isEmpty() && !img.contains(".svg") && !img.contains("wikimedia")
                && !img.contains("Wikipedia") && !img.contains("Logo") && !img.contains("logo.png");
    }

    /** lib/catalog2026.ts → resolveModelImage(brandId, modelName, currentImg), with no category (a phone). */
    public String resolveModelImage(String brandId, String modelName, String currentImg) {
        return resolveModelImage(brandId, modelName, currentImg, null);
    }

    /**
     * lib/catalog2026.ts → resolveModelImage(brandId, modelName, currentImg, category): the 2026 catalog's photo of the
     * model, else its own photo, else the neutral drawing of its kind of device. A photo whose file name names another
     * model is never used.
     */
    public String resolveModelImage(String brandId, String modelName, String currentImg, String category) {
        String cleanBrand = trim(lower(brandId == null ? "" : brandId));
        String cleanName = trim(lower(modelName == null ? "" : modelName));
        String cKey = canonicalModelKey(modelName);

        // 1. The 2026 catalog's dedicated product render, of the same brand family (a model without a brand may match
        // any brand). Array.find() returns the first match only.
        String family = brandFamily(cleanBrand);
        CatalogModel2026 match = null;
        for (CatalogModel2026 m : staticData.catalog2026Models()) {
            if ((family.isEmpty() || brandFamily(m.brandId()).equals(family))
                    && (trim(lower(m.name())).equals(cleanName) || canonicalModelKey(m.name()).equals(cKey))) {
                match = m;
                break;
            }
        }
        if (match != null && isPhoto(match.img()) && photoNamesAnotherModel(match.img(), modelName) == null) {
            return match.img();
        }

        // 2. The model's own photo.
        if (isPhoto(currentImg) && photoNamesAnotherModel(currentImg, modelName) == null) {
            return currentImg;
        }

        // 3. The neutral drawing of its kind of device: never another model's photo.
        return neutralImage(category != null ? category : match == null ? null : match.category());
    }

    /** lib/catalog2026.ts → deduplicateModels(models). Insertion order is preserved like a JS Map. */
    public List<ModelDto> deduplicateModels(List<ModelDto> models) {
        Map<String, ModelDto> seen = new LinkedHashMap<>();
        for (ModelDto rawModel : models) {
            // Never empty, an SVG or another model's photo.
            String resolvedImg = resolveModelImage(
                    rawModel.brandId() == null ? "" : rawModel.brandId(), rawModel.name(), rawModel.img(), rawModel.category());
            ModelDto model = rawModel.withImg(resolvedImg);

            String key = modelIdentityKey(model.brandId(), model.name());
            if (key.isEmpty()) {
                seen.put(model.name(), model);
                continue;
            }

            ModelDto existing = seen.get(key);
            if (existing == null) {
                seen.put(key, model);
            } else {
                int pExisting = priorityOrDefault(existing.priority());
                int pModel = priorityOrDefault(model.priority());
                if (pModel < pExisting) {
                    seen.put(key, model);
                } else if (pModel == pExisting) {
                    // Same priority: prefer the name containing '5G'
                    if (lower(model.name()).contains("5g") && !lower(existing.name()).contains("5g")) {
                        seen.put(key, model);
                    }
                }
            }
        }
        return new ArrayList<>(seen.values());
    }

    /** {@code priority ?? 100} */
    public static int priorityOrDefault(Integer priority) {
        return priority == null ? 100 : priority;
    }
}
