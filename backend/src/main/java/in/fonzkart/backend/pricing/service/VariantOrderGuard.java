package in.fonzkart.backend.pricing.service;

import in.fonzkart.backend.pricing.data.PricingData;
import in.fonzkart.backend.pricing.rules.MaxValueRule;
import in.fonzkart.backend.pricing.rules.VariantOrder;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Keeps every model's variants in order ({@link VariantOrder}): a variant with more memory or storage is never priced
 * at or below a smaller one. Run on every start after the catalog imports and every night after the revaluation and
 * the learning run, so whatever set the prices (the market file, the monthly rule, an admin), the order holds. Each
 * raise is kept in the variant's price history. An auto variant also gets the market factor that keeps the monthly
 * revaluation at its new price (or becomes manual when that is beyond the factor's range), so the next revaluation
 * does not undo the raise.
 */
@Service
public class VariantOrderGuard {

    private static final Logger LOG = LoggerFactory.getLogger(VariantOrderGuard.class);

    /** What one run did. */
    public record Result(int raised, List<String> examples) {
    }

    private final PricingData data;

    public VariantOrderGuard(PricingData data) {
        this.data = data;
    }

    public Result apply(YearMonth now) {
        Map<String, List<PricingData.CatalogVariant>> byModel = new LinkedHashMap<>();
        for (PricingData.CatalogVariant v : data.catalogVariants()) {
            byModel.computeIfAbsent(v.modelId(), k -> new ArrayList<>()).add(v);
        }
        Map<String, PricingData.VariantPricing> pricing = data.allVariantPricing();
        int raised = 0;
        List<String> examples = new ArrayList<>();
        for (List<PricingData.CatalogVariant> variants : byModel.values()) {
            if (variants.size() < 2) {
                continue;
            }
            Map<String, PricingData.CatalogVariant> byId = new LinkedHashMap<>();
            List<VariantOrder.Priced> priced = new ArrayList<>();
            for (PricingData.CatalogVariant v : variants) {
                byId.put(v.variantId(), v);
                if (v.basePrice() != null && v.basePrice() > 0) {
                    priced.add(new VariantOrder.Priced(v.variantId(), v.variantName(), v.basePrice()));
                }
            }
            for (VariantOrder.Raise r : VariantOrder.fix(priced)) {
                PricingData.CatalogVariant v = byId.get(r.id());
                data.setBasePrice(r.id(), v.basePrice(), (int) r.to(), "Kept above " + r.above().trim() + " (₹" + r.abovePrice()
                        + "): more memory or storage is never priced lower", "engine");
                follow(v, pricing.get(r.id()), r.to(), now);
                raised++;
                if (examples.size() < 10) {
                    examples.add(v.modelName() + " " + r.name().trim() + ": ₹" + r.from() + " → ₹" + r.to());
                }
            }
        }
        if (raised > 0) {
            LOG.info("[pricing] variant order: {} variants raised above a smaller variant of their model, e.g. {}", raised, examples);
        }
        return new Result(raised, examples);
    }

    /** An auto variant's market factor set so the monthly revaluation keeps it at {@code price}. */
    private void follow(PricingData.CatalogVariant v, PricingData.VariantPricing vp, long price, YearMonth now) {
        if (vp == null || !vp.auto() || !vp.hasLaunch()) {
            return;
        }
        long rule = MaxValueRule.suggest(vp.launchPrice(), YearMonth.parse(vp.launchMonth()), v.category(), v.brandId(), now).maxValue();
        double factor = rule <= 0 ? 0 : price / (double) rule;
        if (factor >= MaxValueService.MIN_FACTOR && factor <= MaxValueService.MAX_FACTOR) {
            data.setMarketFactor(v.variantId(), Math.round(factor * 1000) / 1000.0);
        } else {
            data.setMode(v.variantId(), "manual");
        }
    }
}
