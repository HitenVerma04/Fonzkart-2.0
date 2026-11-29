package in.fonzkart.backend.pricing.rules;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * A model's variants in order: more memory or more storage never pays less. Within one model, a variant with at least
 * the RAM and at least the storage of another, and more of one of them, must be priced above it ("8 GB/256 GB" above
 * "8 GB/128 GB", "12 GB/256 GB" above both, "1 TB" above "512 GB"). One that is not is raised to {@link #STEP} above
 * the dearest variant it outranks, to the next ₹10. Prices are only ever raised, so no offer goes down.
 *
 * <p>Two variants are compared only when their names differ in nothing but the sizes: "WiFi - 128 GB" with
 * "WiFi - 256 GB", never with "WiFi + Cellular - 128 GB"; "128 GB" (storage only) never with "8 GB/256 GB". A name
 * with no size ("Base", "No Variant", "55 inch") and an unpriced variant are left alone.
 *
 * <p>Why it is needed: the market prices average two platforms, and a variant only one of them lists (Cashify pays
 * less than Cashkr for most phones) could land below its smaller sibling, e.g. OnePlus Nord 4 8 GB/256 GB at ₹19,080
 * under the 8 GB/128 GB at ₹19,370.
 */
public final class VariantOrder {

    /** How far above the variant it outranks a raised variant is priced. */
    public static final double STEP = 0.03;

    /** A variant of one model and its max value. */
    public record Priced(String id, String name, long price) {
    }

    /** A variant to raise: from its price to {@code to}, because it outranks {@code above} at {@code abovePrice}. */
    public record Raise(String id, String name, long from, long to, String above, long abovePrice) {
    }

    /** What a variant name says: RAM (null when it names only storage) and storage in GB, and its other words. */
    record Size(String group, Double ramGb, double storageGb) {
    }

    private static final Pattern SIZE = Pattern.compile("(\\d+(?:\\.\\d+)?)\\s*(gb|tb)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern FILLER = Pattern.compile("\\b(ram|rom|storage|memory|and|with)\\b");

    private VariantOrder() {
    }

    /** The sizes in a variant name, or null when it names none. Two or more sizes: the first is RAM, the last storage. */
    static Size size(String name) {
        if (name == null) {
            return null;
        }
        Matcher m = SIZE.matcher(name);
        List<Double> sizes = new ArrayList<>();
        while (m.find()) {
            sizes.add(Double.parseDouble(m.group(1)) * (m.group(2).equalsIgnoreCase("tb") ? 1024 : 1));
        }
        if (sizes.isEmpty()) {
            return null;
        }
        String words = FILLER.matcher(SIZE.matcher(name).replaceAll(" ").toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", " "))
                .replaceAll(" ").replaceAll("\\s+", " ").trim();
        Double ram = sizes.size() >= 2 ? sizes.get(0) : null;
        return new Size((ram == null ? "storage|" : "ram+storage|") + words, ram, sizes.get(sizes.size() - 1));
    }

    /** True when {@code a} is a smaller variant than {@code b}: no size bigger, one size smaller. */
    static boolean smaller(Size a, Size b) {
        if (!a.group().equals(b.group())) {
            return false;
        }
        if (a.ramGb() == null) {
            return a.storageGb() < b.storageGb();
        }
        return a.ramGb() <= b.ramGb() && a.storageGb() <= b.storageGb()
                && (a.ramGb() < b.ramGb() || a.storageGb() < b.storageGb());
    }

    /** The raises that put one model's variants in order (none when they already are). */
    public static List<Raise> fix(List<Priced> variants) {
        record Entry(Priced v, Size size) {
        }
        List<Entry> entries = new ArrayList<>();
        for (Priced v : variants) {
            Size s = v.price() > 0 ? size(v.name()) : null;
            if (s != null) {
                entries.add(new Entry(v, s));
            }
        }
        // Smaller sizes first, so every variant a variant outranks already has its final price when it is reached.
        entries.sort(Comparator.comparingDouble((Entry e) -> e.size().ramGb() == null ? 0 : e.size().ramGb())
                .thenComparingDouble(e -> e.size().storageGb()));
        Map<String, Long> price = new LinkedHashMap<>();
        List<Raise> raises = new ArrayList<>();
        for (int i = 0; i < entries.size(); i++) {
            Entry b = entries.get(i);
            long own = b.v().price();
            Entry top = null;
            for (int j = 0; j < i; j++) {
                Entry a = entries.get(j);
                if (smaller(a.size(), b.size()) && (top == null || price.get(a.v().id()) > price.get(top.v().id()))) {
                    top = a;
                }
            }
            long next = own;
            if (top != null && own <= price.get(top.v().id())) {
                next = roundUp10(price.get(top.v().id()) * (1 + STEP));
                raises.add(new Raise(b.v().id(), b.v().name(), own, next, top.v().name(), price.get(top.v().id())));
            }
            price.put(b.v().id(), next);
        }
        return raises;
    }

    private static long roundUp10(double v) {
        return (long) (Math.ceil(v / 10 - 1e-9) * 10);
    }
}
