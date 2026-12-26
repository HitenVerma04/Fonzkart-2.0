// Condition tiers for the buyback landing pages: what each tier means, and an estimate of what each pays, worked out
// from the model's real max value with the same screen and body cuts the pricing engine uses for smartphones
// (backend/src/main/java/in/fonzkart/backend/pricing/rules/MarketCuts.java, "physical_condition" and
// "body_condition"). The catalog has no stored per-tier prices, so these are estimates by name and on the page; the
// customer's quote (answers, age, accessories, repairs) is the real price. Pure, so the batch script can use it.

export type SellTierId = 'like_new' | 'good' | 'fair' | 'heavy_wear';

export type SellTier = {
    id: SellTierId;
    label: string;
    /** One line: what the phone looks like. */
    summary: string;
    /** What we check for this tier, in plain words. */
    details: string[];
    /** The engine's cuts (percent of the max value) for the answers this tier stands for. */
    cuts: { screen: number; body: number };
};

/**
 * Screen ("physical_condition") and body ("body_condition") cuts, percent, as MarketCuts.java sets them for
 * smartphones (screen figures are Fonzkart's own, set 2026-11-28). Keep in step with that file.
 */
export const ENGINE_COSMETIC_CUTS = {
    screen: { flawless: 0, good: 15, average: 30, below_average: 50 },
    body: { flawless: 0, good: 5.4, average: 12.6, below_average: 22.7 },
} as const;

/** The engine never offers less than this share of the max value (the admin's lowest offer, 15% to start). */
export const ENGINE_LOWEST_OFFER_SHARE = 0.15;

export const SELL_CONDITION_TIERS: SellTier[] = [
    {
        id: 'like_new',
        label: 'Like new',
        summary: 'No scratches on the screen or body.',
        details: ['Screen without a mark', 'Body without dents or scratches', 'Everything works'],
        cuts: { screen: ENGINE_COSMETIC_CUTS.screen.flawless, body: ENGINE_COSMETIC_CUTS.body.flawless },
    },
    {
        id: 'good',
        label: 'Good',
        summary: 'Light scratches you notice only up close.',
        details: ['A few light screen scratches', 'Minor marks on the body', 'Everything works'],
        cuts: { screen: ENGINE_COSMETIC_CUTS.screen.good, body: ENGINE_COSMETIC_CUTS.body.good },
    },
    {
        id: 'fair',
        label: 'Fair',
        summary: 'Clear signs of use, still works fully.',
        details: ['Visible screen scratches', 'Scuffs or small dents on the body', 'Everything works'],
        cuts: { screen: ENGINE_COSMETIC_CUTS.screen.average, body: ENGINE_COSMETIC_CUTS.body.average },
    },
    {
        id: 'heavy_wear',
        label: 'Heavy wear',
        summary: 'Deep scratches, dents or a bent frame.',
        details: ['Deep screen scratches', 'Heavy dents, cracks on the back or a bent frame', 'Screen still works'],
        cuts: { screen: ENGINE_COSMETIC_CUTS.screen.below_average, body: ENGINE_COSMETIC_CUTS.body.below_average },
    },
];

export type SellTierPrice = { tier: SellTier; price: number };

/**
 * Estimated price for each condition tier, from the model's max value (a flawless phone with its box and bill):
 * max × (1 − screen cut) × (1 − body cut), never below the engine's lowest offer, never above the max value, rounded
 * down to ₹10, as the engine does. Repairs, age and missing accessories are not included: the quote adds them.
 * Returns [] for a missing or non-positive max value, so a page never shows a made-up price.
 */
export function estimateTierPricesFromMaxValue(maxValue: number | null | undefined): SellTierPrice[] {
    if (typeof maxValue !== 'number' || !Number.isFinite(maxValue) || maxValue <= 0) return [];
    const floor = maxValue * ENGINE_LOWEST_OFFER_SHARE;
    return SELL_CONDITION_TIERS.map(tier => {
        const raw = maxValue * (1 - tier.cuts.screen / 100) * (1 - tier.cuts.body / 100);
        const bounded = Math.min(maxValue, Math.max(floor, raw));
        const price = tier.cuts.screen === 0 && tier.cuts.body === 0 ? maxValue : Math.floor(bounded / 10) * 10;
        return { tier, price };
    });
}

/** The lowest and highest tier estimate, for AggregateOffer; null when there is no price. */
export function tierPriceRange(prices: SellTierPrice[]): { low: number; high: number } | null {
    if (!prices.length) return null;
    const values = prices.map(p => p.price);
    return { low: Math.min(...values), high: Math.max(...values) };
}
