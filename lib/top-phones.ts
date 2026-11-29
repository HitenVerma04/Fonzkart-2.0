// Each brand's dearest phone in the catalog, for the "Get Device Valuation" step of How It Works: the Apple, Samsung
// and Google model whose best variant has the highest max value, with that value ("iPhone 18 Pro Max, up to ₹1,82,000").
// It follows the catalog by itself (a new flagship shows once it is priced) and is asked at most once an hour.
import { db } from '@/lib/store';

export type TopPhone = { brandId: string; brand: string; name: string; price: number; img?: string };

const BRANDS = [
    { id: 'apple', name: 'Apple' },
    { id: 'samsung', name: 'Samsung' },
    { id: 'google', name: 'Google' },
];
const HOUR = 60 * 60 * 1000;
let cache: { at: number; phones: TopPhone[] } | null = null;

/** "Google Pixel 10 Pro Fold" → "Pixel 10 Pro Fold": the brand is shown by the phone's look, the name stays short. */
function withoutBrand(brand: string, model: string): string {
    const m = model.trim();
    return m.toLowerCase().startsWith(`${brand.toLowerCase()} `) ? m.slice(brand.length + 1).trim() : m;
}

export async function topPhones(): Promise<TopPhone[]> {
    if (cache && Date.now() - cache.at < HOUR) return cache.phones;
    try {
        const [variants, ...models] = await Promise.all([db.getVariants(), ...BRANDS.map(b => db.getModels(b.id, 'smartphone'))]);
        const best = new Map<string, number>();
        for (const v of variants) {
            const price = v.basePrice ?? 0;
            if (price > (best.get(v.modelId) ?? 0)) best.set(v.modelId, price);
        }
        const phones = BRANDS.flatMap((b, i) => {
            let top: { name: string; price: number; img?: string } | null = null;
            for (const m of models[i] ?? []) {
                const price = best.get(m.id) ?? 0;
                if (price > 0 && (!top || price > top.price)) top = { name: withoutBrand(b.name, m.name), price, ...(m.img ? { img: m.img } : {}) };
            }
            return top ? [{ brandId: b.id, brand: b.name, ...top }] : [];
        });
        if (phones.length) cache = { at: Date.now(), phones };
        return phones;
    } catch (error) {
        console.error('Top phones failed:', error);
        return cache?.phones ?? [];
    }
}
