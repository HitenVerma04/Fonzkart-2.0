// Catalog reads for the SEO landing pages and the sitemap (server only). Smartphones from the same catalog the sell
// flow uses (db: Prisma, or the Spring Boot backend with USE_API_CATALOG=1), refurbished listings from the backend's
// public /api/buy/devices. Each read is cached for the request, so generateMetadata and the page share it.
import { cache } from 'react';
import { db, type Brand, type Model, type Variant } from '@/lib/store';
import { backendGet, usesApi } from '@/lib/backend';
import { CATALOG_2026_MODELS, resolveModelImage } from '@/lib/catalog2026';
import type { RefurbishedDevice, RefurbishedStore } from '@/lib/buyRepair';
import { fullDeviceName, modelSlug, slugify } from './site';

const CATEGORY = 'smartphone';

export type SellModel = {
    brand: Brand;
    model: Model;
    deviceName: string;
    /** The model's own photo, or the neutral smartphone drawing: never another model's photo. */
    image: string;
    /** Priced variants, dearest first. */
    variants: Variant[];
    /** The best variant's max value (flawless, with box and bill), or null when no variant is priced. */
    maxValue: number | null;
    bestVariant: Variant | null;
};

export const sellBrands = cache(async (): Promise<Brand[]> => {
    try {
        return await db.getBrands(CATEGORY);
    } catch (e) {
        console.error('SEO: brands failed', e);
        return [];
    }
});

export const findSellBrand = cache(async (brandParam: string): Promise<Brand | null> => {
    const slug = slugify(decodeURIComponent(brandParam));
    return (await sellBrands()).find(b => slugify(b.name) === slug) ?? null;
});

export const sellModelsOfBrand = cache(async (brandId: string): Promise<Model[]> => {
    try {
        return await db.getModels(brandId, CATEGORY);
    } catch (e) {
        console.error('SEO: models failed', e);
        return [];
    }
});

function toSellModel(brand: Brand, model: Model, variants: Variant[]): SellModel {
    const priced = variants.filter(v => typeof v.basePrice === 'number' && v.basePrice > 0).sort((a, b) => b.basePrice - a.basePrice);
    const best = priced[0] ?? null;
    return {
        brand,
        model,
        deviceName: fullDeviceName(brand.name, model.name),
        image: resolveModelImage(brand.id, model.name, model.img, model.category || CATEGORY),
        variants: priced,
        maxValue: best?.basePrice ?? null,
        bestVariant: best,
    };
}

export const findSellModel = cache(async (brandParam: string, modelParam: string): Promise<SellModel | null> => {
    const brand = await findSellBrand(brandParam);
    if (!brand) return null;
    const slug = slugify(decodeURIComponent(modelParam));
    const model = (await sellModelsOfBrand(brand.id)).find(m => modelSlug(brand.name, m.name) === slug);
    if (!model) return null;
    let variants: Variant[] = [];
    try {
        variants = await db.getVariants(model.id);
    } catch (e) {
        console.error('SEO: variants failed', e);
    }
    return toSellModel(brand, model, variants);
});

/**
 * The best max value of every priced model, by model id: one read of all variants. Without the backend, models only
 * in the built-in 2026 catalog get its prices, as db.getVariants(modelId) does for them.
 */
export const bestPriceByModel = cache(async (): Promise<Map<string, number>> => {
    const best = new Map<string, number>();
    try {
        for (const v of await db.getVariants()) if (v.basePrice > (best.get(v.modelId) ?? 0)) best.set(v.modelId, v.basePrice);
    } catch (e) {
        console.error('SEO: variant prices failed', e);
    }
    if (!usesApi('CATALOG')) {
        for (const m of CATALOG_2026_MODELS) {
            if (best.has(m.id)) continue;
            const top = Math.max(0, ...m.variants.map(v => v.basePrice));
            if (top > 0) best.set(m.id, top);
        }
    }
    return best;
});

/** Every smartphone with at least one priced variant, for the sitemap: one read each of brands, models, variants. */
export async function listSellModels(): Promise<{ brand: Brand; model: Model; maxValue: number }[]> {
    try {
        const [brands, models, best] = await Promise.all([sellBrands(), db.getModels(undefined, CATEGORY), bestPriceByModel()]);
        const brandById = new Map(brands.map(b => [b.id, b]));
        const seen = new Set<string>();
        const out: { brand: Brand; model: Model; maxValue: number }[] = [];
        for (const model of models) {
            const brand = brandById.get(model.brandId);
            const maxValue = best.get(model.id) ?? 0;
            if (!brand || maxValue <= 0) continue;
            const key = `${slugify(brand.name)}/${modelSlug(brand.name, model.name)}`;
            if (seen.has(key)) continue; // the first (highest priority) model owns a URL
            seen.add(key);
            out.push({ brand, model, maxValue });
        }
        return out;
    } catch (e) {
        console.error('SEO: model list failed', e);
        return [];
    }
}

// ---- Refurbished ----

export type RefurbishedModel = {
    slug: string;
    brand: string;
    name: string;
    deviceName: string;
    image: string;
    /** Active listings in stock, cheapest first. */
    listings: RefurbishedDevice[];
};

/** The public refurbished store, or null when the backend is not configured, unreachable or the Buy switch is off. */
export const refurbishedStore = cache(async (): Promise<RefurbishedStore | null> => {
    if (!process.env.BACKEND_URL) return null;
    try {
        const store = await backendGet<RefurbishedStore>('/api/buy/devices');
        return store?.enabled ? store : null;
    } catch (e) {
        console.error('SEO: refurbished store failed', e);
        return null;
    }
});

/** In-stock refurbished listings grouped by model (brand + name), each group one landing page. */
export const refurbishedModels = cache(async (): Promise<RefurbishedModel[]> => {
    const store = await refurbishedStore();
    const groups = new Map<string, RefurbishedModel>();
    for (const item of store?.items ?? []) {
        if (!item.isActive || item.stock <= 0 || !(item.price > 0)) continue;
        const deviceName = fullDeviceName(item.brand, item.name);
        const slug = slugify(deviceName);
        const group = groups.get(slug) ?? {
            slug, brand: item.brand, name: item.name, deviceName,
            image: resolveModelImage(slugify(item.brand), item.name, item.imageUrl ?? undefined, CATEGORY),
            listings: [],
        };
        group.listings.push(item);
        groups.set(slug, group);
    }
    for (const g of groups.values()) g.listings.sort((a, b) => a.price - b.price);
    return [...groups.values()];
});

export const findRefurbishedModel = cache(async (param: string): Promise<RefurbishedModel | null> => {
    const slug = slugify(decodeURIComponent(param));
    return (await refurbishedModels()).find(m => m.slug === slug) ?? null;
});
