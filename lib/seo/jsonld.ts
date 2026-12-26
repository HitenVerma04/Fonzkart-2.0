// schema.org JSON-LD for the website: typed builders and a validator. Pure (no Next.js, no database), so the pages,
// <JsonLd> (components/seo/JsonLd.tsx) and the batch script (scripts/seo/generate-jsonld.ts) share one source.
//
//   Site-wide (app/layout.tsx)     Organization, WebSite
//   Buyback model (/sell/b/m)      Service (Fonzkart buys this phone) with an AggregateOffer whose businessFunction is
//                                  gr:Buy and whose itemOffered is the Product (UsedCondition); BreadcrumbList; FAQPage
//   Refurbished model (/buy/m)     Product with an AggregateOffer (RefurbishedCondition, Fonzkart sells); BreadcrumbList;
//                                  FAQPage
//
// The buyback prices sit inside a Service rather than on a top-level Product on purpose: a top-level Product's offer
// is read by search engines as a price to buy the phone at, which a buyback price is not.
// Never add AggregateRating or Review without real, collected review data.
import type { FaqItem } from './faq';
import { LEGAL_NAME, LOGO_PATH, SAME_AS, SITE_NAME, SITE_URL, SUPPORT, absoluteUrl } from './site';

const CONTEXT = 'https://schema.org';

/** GoodRelations business functions: the seller sells (default) or the business buys the item. */
const BUSINESS_FUNCTION_BUY = 'http://purl.org/goodrelations/v1#Buy';

export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

type Thing = { '@context'?: typeof CONTEXT; '@type': string; '@id'?: string };
type Ref = { '@id': string };

export type ItemCondition = 'https://schema.org/UsedCondition' | 'https://schema.org/RefurbishedCondition' | 'https://schema.org/NewCondition';
export type Availability = 'https://schema.org/InStock' | 'https://schema.org/OutOfStock';

export interface OrganizationLd extends Thing {
    '@type': 'Organization';
    name: string;
    legalName: string;
    url: string;
    logo: string;
    sameAs: string[];
    contactPoint: { '@type': 'ContactPoint'; contactType: string; email: string; telephone: string; areaServed: string; availableLanguage: string[] }[];
}

export interface WebSiteLd extends Thing {
    '@type': 'WebSite';
    name: string;
    url: string;
    inLanguage: string;
    publisher: Ref;
}

export interface BrandLd { '@type': 'Brand'; name: string }

export interface ProductLd extends Thing {
    '@type': 'Product';
    name: string;
    brand: BrandLd;
    image: string[];
    description?: string;
    category?: string;
    url?: string;
    itemCondition?: ItemCondition;
    offers?: AggregateOfferLd;
}

export interface OfferLd {
    '@type': 'Offer';
    price: number;
    priceCurrency: 'INR';
    itemCondition: ItemCondition;
    availability?: Availability;
    name?: string;
    url?: string;
}

export interface AggregateOfferLd {
    '@type': 'AggregateOffer';
    priceCurrency: 'INR';
    lowPrice: number;
    highPrice: number;
    offerCount: number;
    itemCondition: ItemCondition;
    availability?: Availability;
    businessFunction?: string;
    url?: string;
    seller?: Ref;
    description?: string;
    itemOffered?: ProductLd;
    offers?: OfferLd[];
}

export interface ServiceLd extends Thing {
    '@type': 'Service';
    name: string;
    serviceType: string;
    description: string;
    url: string;
    provider: Ref;
    areaServed: { '@type': 'Country'; name: string };
    offers?: AggregateOfferLd;
}

export interface BreadcrumbListLd extends Thing {
    '@type': 'BreadcrumbList';
    itemListElement: { '@type': 'ListItem'; position: number; name: string; item: string }[];
}

export interface FaqPageLd extends Thing {
    '@type': 'FAQPage';
    mainEntity: { '@type': 'Question'; name: string; acceptedAnswer: { '@type': 'Answer'; text: string } }[];
}

export type JsonLdNode = OrganizationLd | WebSiteLd | ProductLd | ServiceLd | BreadcrumbListLd | FaqPageLd;

const withContext = <T extends Thing>(node: T): T => ({ '@context': CONTEXT, ...node });

// ---- Site-wide ----

export function organizationJsonLd(): OrganizationLd {
    return withContext({
        '@type': 'Organization',
        '@id': ORGANIZATION_ID,
        name: SITE_NAME,
        legalName: LEGAL_NAME,
        url: SITE_URL,
        logo: absoluteUrl(LOGO_PATH),
        sameAs: SAME_AS,
        contactPoint: [{
            '@type': 'ContactPoint',
            contactType: 'customer support',
            email: SUPPORT.email,
            telephone: SUPPORT.phone,
            areaServed: 'IN',
            availableLanguage: ['en', 'hi'],
        }],
    });
}

export function websiteJsonLd(): WebSiteLd {
    return withContext({
        '@type': 'WebSite',
        '@id': WEBSITE_ID,
        name: SITE_NAME,
        url: SITE_URL,
        inLanguage: 'en-IN',
        publisher: { '@id': ORGANIZATION_ID },
    });
}

// ---- Per page ----

export function breadcrumbJsonLd(items: { name: string; path: string }[]): BreadcrumbListLd {
    return withContext({
        '@type': 'BreadcrumbList',
        itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.name, item: absoluteUrl(item.path) })),
    });
}

export function faqPageJsonLd(faq: FaqItem[]): FaqPageLd {
    return withContext({
        '@type': 'FAQPage',
        mainEntity: faq.map(f => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })),
    });
}

export type ModelInfo = { brand: string; deviceName: string; imagePath: string; path: string; category?: string };

/** The phone itself, as the item a buyback or refurbished offer is about. */
export function productJsonLd(model: ModelInfo, condition: ItemCondition, description?: string): ProductLd {
    return {
        '@type': 'Product',
        name: model.deviceName,
        brand: { '@type': 'Brand', name: model.brand },
        image: [absoluteUrl(model.imagePath)],
        ...(description ? { description } : {}),
        category: model.category ?? 'Mobile phones',
        url: absoluteUrl(model.path),
        itemCondition: condition,
    };
}

/**
 * The buyback offer for a model: Fonzkart (provider) buys this used phone for between lowPrice and highPrice (the
 * condition-tier estimates). Returns the Service without offers when there is no price.
 */
export function buybackServiceJsonLd(model: ModelInfo, range: { low: number; high: number; tiers: number } | null): ServiceLd {
    const url = absoluteUrl(model.path);
    return withContext({
        '@type': 'Service',
        '@id': `${url}#buyback`,
        name: `Sell your used ${model.deviceName}`,
        serviceType: 'Used phone buyback',
        description: `Fonzkart buys used ${model.deviceName} phones with free doorstep pickup and pays online by UPI or bank transfer once the phone is checked.`,
        url,
        provider: { '@id': ORGANIZATION_ID },
        areaServed: { '@type': 'Country', name: 'India' },
        ...(range ? {
            offers: {
                '@type': 'AggregateOffer',
                priceCurrency: 'INR',
                lowPrice: range.low,
                highPrice: range.high,
                offerCount: range.tiers,
                itemCondition: 'https://schema.org/UsedCondition',
                businessFunction: BUSINESS_FUNCTION_BUY,
                url,
                description: `Estimated price Fonzkart pays for a used ${model.deviceName}, by condition. The exact price is in your quote.`,
                itemOffered: productJsonLd(model, 'https://schema.org/UsedCondition'),
            } satisfies AggregateOfferLd,
        } : {}),
    });
}

export type RefurbishedListing = { name: string; price: number; inStock: boolean };

/** A refurbished model on sale: one Offer per listing (storage and grade), summed up in an AggregateOffer. */
export function refurbishedProductJsonLd(model: ModelInfo, listings: RefurbishedListing[], description?: string): ProductLd {
    const product = withContext({ ...productJsonLd(model, 'https://schema.org/RefurbishedCondition', description), '@id': `${absoluteUrl(model.path)}#product` });
    const priced = listings.filter(l => Number.isFinite(l.price) && l.price > 0);
    if (!priced.length) return product;
    const prices = priced.map(l => l.price);
    const url = absoluteUrl(model.path);
    return {
        ...product,
        offers: {
            '@type': 'AggregateOffer',
            priceCurrency: 'INR',
            lowPrice: Math.min(...prices),
            highPrice: Math.max(...prices),
            offerCount: priced.length,
            itemCondition: 'https://schema.org/RefurbishedCondition',
            availability: priced.some(l => l.inStock) ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            url,
            seller: { '@id': ORGANIZATION_ID },
            offers: priced.map(l => ({
                '@type': 'Offer',
                name: l.name,
                price: l.price,
                priceCurrency: 'INR',
                itemCondition: 'https://schema.org/RefurbishedCondition',
                availability: l.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
                url,
            })),
        },
    };
}

// ---- Output ----

/** JSON for a <script type="application/ld+json">: "<" escaped so text can never close the script tag. */
export function serializeJsonLd(data: JsonLdNode | JsonLdNode[]): string {
    return JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

// ---- Validation ----

export type JsonLdIssue = { path: string; message: string };

const URL_KEYS = new Set(['url', 'item', 'image', 'logo', '@id', 'sameAs']);
const isAbsoluteHttps = (v: unknown) => typeof v === 'string' && /^https:\/\/[^\s/]+\.[^\s]+/i.test(v);
const isPrice = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0;
const nonEmpty = (v: unknown) => typeof v === 'string' && v.trim().length > 0;

/**
 * Checks a JSON-LD node (or list) for what search engines need and what our copy rules forbid: required fields per
 * type, prices as positive numbers in INR with low ≤ high, every URL absolute https, no AggregateRating/Review, and
 * never the word "cash". Returns the problems found; an empty list means valid.
 */
export function validateJsonLd(data: unknown): JsonLdIssue[] {
    const issues: JsonLdIssue[] = [];
    const add = (path: string, message: string) => issues.push({ path, message });

    const need = (node: Record<string, unknown>, path: string, keys: string[]) => {
        for (const key of keys) {
            const v = node[key];
            if (v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length)) add(`${path}.${key}`, 'required field missing');
        }
    };

    const checkOffer = (o: Record<string, unknown>, path: string, aggregate: boolean) => {
        if (o.priceCurrency !== 'INR') add(`${path}.priceCurrency`, 'must be INR');
        if (!nonEmpty(o.itemCondition)) add(`${path}.itemCondition`, 'required field missing');
        if (aggregate) {
            if (!isPrice(o.lowPrice)) add(`${path}.lowPrice`, 'must be a positive number');
            if (!isPrice(o.highPrice)) add(`${path}.highPrice`, 'must be a positive number');
            if (isPrice(o.lowPrice) && isPrice(o.highPrice) && (o.lowPrice as number) > (o.highPrice as number)) add(path, 'lowPrice is above highPrice');
            if (!(typeof o.offerCount === 'number' && o.offerCount >= 1)) add(`${path}.offerCount`, 'must be a number ≥ 1');
        } else if (!isPrice(o.price)) add(`${path}.price`, 'must be a positive number');
    };

    const walk = (value: unknown, path: string) => {
        if (Array.isArray(value)) { value.forEach((v, i) => walk(v, `${path}[${i}]`)); return; }
        if (!value || typeof value !== 'object') return;
        const node = value as Record<string, unknown>;
        const type = node['@type'];
        switch (type) {
            case 'Organization': need(node, path, ['name', 'url', 'logo']); break;
            case 'WebSite': need(node, path, ['name', 'url']); break;
            case 'Product': need(node, path, ['name', 'brand', 'image']); break;
            case 'Service': need(node, path, ['name', 'serviceType', 'provider', 'areaServed', 'url']); break;
            case 'BreadcrumbList': {
                need(node, path, ['itemListElement']);
                const items = Array.isArray(node.itemListElement) ? node.itemListElement as Record<string, unknown>[] : [];
                items.forEach((it, i) => {
                    if (it.position !== i + 1) add(`${path}.itemListElement[${i}].position`, `must be ${i + 1}`);
                    if (!nonEmpty(it.name)) add(`${path}.itemListElement[${i}].name`, 'required field missing');
                });
                break;
            }
            case 'FAQPage': {
                need(node, path, ['mainEntity']);
                const qs = Array.isArray(node.mainEntity) ? node.mainEntity as { name?: unknown; acceptedAnswer?: { text?: unknown } }[] : [];
                qs.forEach((q, i) => {
                    if (!nonEmpty(q.name)) add(`${path}.mainEntity[${i}].name`, 'question text missing');
                    if (!nonEmpty(q.acceptedAnswer?.text)) add(`${path}.mainEntity[${i}].acceptedAnswer.text`, 'answer text missing');
                });
                break;
            }
            case 'AggregateOffer': checkOffer(node, path, true); break;
            case 'Offer': checkOffer(node, path, false); break;
            case 'AggregateRating':
            case 'Review': add(path, `${type} is not allowed without real review data`); break;
        }
        if ('aggregateRating' in node || 'review' in node) add(path, 'ratings and reviews are not allowed without real review data');
        for (const [key, v] of Object.entries(node)) {
            const childPath = `${path}.${key}`;
            if (URL_KEYS.has(key)) {
                const urls = Array.isArray(v) ? v : [v];
                urls.forEach((u, i) => {
                    if (typeof u === 'string' && !isAbsoluteHttps(u)) add(Array.isArray(v) ? `${childPath}[${i}]` : childPath, `not an absolute https URL: ${u}`);
                });
            }
            if (typeof v === 'string' && /\bcash\b/i.test(v)) add(childPath, 'copy must not say "cash" (payouts are online only)');
            if (v && typeof v === 'object') walk(v, childPath);
        }
    };

    walk(data, '$');
    return issues;
}
