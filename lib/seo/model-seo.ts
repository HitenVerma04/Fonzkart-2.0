// Everything a model landing page needs for search, from plain catalog data: the title and description (formulas in
// marketing/seo/landing-copy.md), the canonical path, breadcrumbs, FAQ, condition prices and the JSON-LD. Pure, so
// the pages and scripts/seo/generate-jsonld.ts produce exactly the same output.
import { estimateTierPricesFromMaxValue, tierPriceRange, type SellTierPrice } from './condition-tiers';
import { refurbishedModelFaq, sellModelFaq, type FaqItem } from './faq';
import {
    breadcrumbJsonLd, buybackServiceJsonLd, faqPageJsonLd, refurbishedProductJsonLd, type JsonLdNode,
} from './jsonld';
import { buyModelPath, fullDeviceName, inr, sellBrandPath, sellModelPath } from './site';

export type SellModelInput = {
    brandName: string;
    modelName: string;
    /** The model's photo or neutral drawing (site path or absolute URL). */
    imagePath: string;
    variants: { name: string; basePrice: number }[];
};

export type ModelSeo = {
    deviceName: string;
    path: string;
    title: string;
    description: string;
    breadcrumbs: { name: string; path: string }[];
    faq: FaqItem[];
    jsonLd: JsonLdNode[];
};

export type SellModelSeo = ModelSeo & { maxValue: number | null; bestVariantName: string | null; tiers: SellTierPrice[] };

/** Title: "Sell {Device} for up to ₹{max} | Fonzkart"; without a price "Sell Your Used {Device} Online | Fonzkart". */
export function sellModelTitle(deviceName: string, maxValue: number | null): string {
    return maxValue ? `Sell ${deviceName} for up to ${inr(maxValue)} | Fonzkart` : `Sell Your Used ${deviceName} Online | Fonzkart`;
}

export function sellModelDescription(deviceName: string, maxValue: number | null): string {
    const lead = maxValue ? `Sell your used ${deviceName} for up to ${inr(maxValue)}.` : `Sell your used ${deviceName} online.`;
    return `${lead} Instant quote, free doorstep pickup, paid by UPI or bank transfer once it is checked.`;
}

export function buildSellModelSeo(input: SellModelInput): SellModelSeo {
    const deviceName = fullDeviceName(input.brandName, input.modelName);
    const path = sellModelPath(input.brandName, input.modelName);
    const priced = input.variants.filter(v => Number.isFinite(v.basePrice) && v.basePrice > 0).sort((a, b) => b.basePrice - a.basePrice);
    const best = priced[0] ?? null;
    const maxValue = best?.basePrice ?? null;
    const tiers = estimateTierPricesFromMaxValue(maxValue);
    const range = tierPriceRange(tiers);
    const breadcrumbs = [
        { name: 'Home', path: '/' },
        { name: 'Sell phone', path: '/sell' },
        { name: input.brandName, path: sellBrandPath(input.brandName) },
        { name: deviceName, path },
    ];
    const faq = sellModelFaq({ deviceName, maxValue, bestVariant: best?.name ?? null });
    const model = { brand: input.brandName, deviceName, imagePath: input.imagePath, path, category: 'Mobile phones' };
    return {
        deviceName, path, breadcrumbs, faq, tiers, maxValue, bestVariantName: best?.name ?? null,
        title: sellModelTitle(deviceName, maxValue),
        description: sellModelDescription(deviceName, maxValue),
        jsonLd: [
            buybackServiceJsonLd(model, range ? { ...range, tiers: tiers.length } : null),
            breadcrumbJsonLd(breadcrumbs),
            faqPageJsonLd(faq),
        ],
    };
}

export type RefurbishedModelInput = {
    brandName: string;
    modelName: string;
    imagePath: string;
    listings: { storage: string; grade: string; gradeLabel: string; price: number; mrp: number; warrantyMonths: number; inStock: boolean }[];
};

export type RefurbishedModelSeo = ModelSeo & { lowPrice: number | null };

/** Title: "Refurbished {Device} from ₹{low} | Fonzkart". */
export function refurbishedModelTitle(deviceName: string, lowPrice: number | null): string {
    return lowPrice ? `Refurbished ${deviceName} from ${inr(lowPrice)} | Fonzkart` : `Refurbished ${deviceName} | Fonzkart`;
}

export function refurbishedModelDescription(deviceName: string, lowPrice: number | null, months: number[]): string {
    const warranty = months.length ? ` with a ${months[0]}${months.length > 1 ? `–${months[months.length - 1]}` : ''}-month warranty` : '';
    return `Buy a checked, refurbished ${deviceName}${lowPrice ? ` from ${inr(lowPrice)}` : ''}${warranty}. Graded by condition, delivered to your door, pay on delivery.`;
}

export function buildRefurbishedModelSeo(input: RefurbishedModelInput): RefurbishedModelSeo {
    const deviceName = fullDeviceName(input.brandName, input.modelName);
    const path = buyModelPath(input.brandName, input.modelName);
    const priced = input.listings.filter(l => Number.isFinite(l.price) && l.price > 0);
    const lowPrice = priced.length ? Math.min(...priced.map(l => l.price)) : null;
    const months = [...new Set(priced.map(l => l.warrantyMonths).filter(m => m > 0))].sort((a, b) => a - b);
    const grades = [...new Set(priced.map(l => l.gradeLabel))];
    const breadcrumbs = [
        { name: 'Home', path: '/' },
        { name: 'Buy refurbished', path: '/buy' },
        { name: deviceName, path },
    ];
    const faq = refurbishedModelFaq({ deviceName, warrantyMonths: months, grades });
    const model = { brand: input.brandName, deviceName, imagePath: input.imagePath, path, category: 'Mobile phones' };
    const description = refurbishedModelDescription(deviceName, lowPrice, months);
    return {
        deviceName, path, breadcrumbs, faq, lowPrice,
        title: refurbishedModelTitle(deviceName, lowPrice),
        description,
        jsonLd: [
            refurbishedProductJsonLd(model, priced.map(l => ({ name: `${deviceName} ${l.storage}, ${l.gradeLabel}`, price: l.price, inStock: l.inStock })), description),
            breadcrumbJsonLd(breadcrumbs),
            faqPageJsonLd(faq),
        ],
    };
}
