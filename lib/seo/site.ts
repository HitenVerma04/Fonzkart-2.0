// The site's public address and the URLs of its SEO pages (buyback and refurbished model landings), in one place so
// the pages, their canonical links, the sitemap and the JSON-LD all agree. Pure: no Next.js or database imports, so
// scripts/seo/generate-jsonld.ts can use it outside the app.

/** The live site. NEXT_PUBLIC_SITE_URL can point a staging copy at its own address; no trailing slash. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://fonzkart.in').replace(/\/+$/, '');

export const SITE_NAME = 'Fonzkart';

/** The company behind the site, as registered (same as lib/company.ts, which the footer prints). */
export const LEGAL_NAME = 'NR Waste Management Private Limited';

/** The square logo search engines show next to the site name. */
export const LOGO_PATH = '/icon.png';

/** The site's own social profiles (the footer's links). */
export const SAME_AS = [
    'https://www.facebook.com/share/17i7TEiHMJ/',
    'https://www.instagram.com/fonzkart',
    'https://www.linkedin.com/company/fonzkart',
];

export const SUPPORT = { email: 'connect@fonzkart.in', phone: '+919060336060' } as const;

/** An absolute URL on the site for a path ("/sell/apple/iphone-15"); absolute URLs are returned as they are. */
export function absoluteUrl(path: string): string {
    if (/^https?:\/\//i.test(path)) return path;
    return `${SITE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

/** "Galaxy S26+ 5G" → "galaxy-s26-plus-5g", "iPhone 15 Pro Max" → "iphone-15-pro-max". */
export function slugify(text: string): string {
    return text
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\+/g, ' plus ')
        .replace(/&/g, ' and ')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

/** The model's part of a URL, without the brand when the name already starts with it ("OnePlus Nord 4" → "nord-4"). */
export function modelSlug(brandName: string, modelName: string): string {
    const brand = slugify(brandName);
    const model = slugify(modelName);
    return brand && model.startsWith(`${brand}-`) ? model.slice(brand.length + 1) : model;
}

/** The buyback landing page of a model: /sell/apple/iphone-15. */
export function sellModelPath(brandName: string, modelName: string): string {
    return `/sell/${slugify(brandName)}/${modelSlug(brandName, modelName)}`;
}

/** A brand's list of models to sell: /sell/apple. */
export function sellBrandPath(brandName: string): string {
    return `/sell/${slugify(brandName)}`;
}

/** The refurbished landing page of a model: /buy/apple-iphone-15 (the brand said once). */
export function buyModelPath(brandName: string, modelName: string): string {
    return `/buy/${slugify(fullDeviceName(brandName, modelName))}`;
}

/** The brand, then the model, with the brand said once (same rule as lib/device-name.ts). */
export function fullDeviceName(brand: string, model: string): string {
    const b = brand.trim();
    const m = model.trim();
    if (!b) return m;
    if (!m) return b;
    const lm = m.toLowerCase();
    const lb = b.toLowerCase();
    return lm === lb || lm.startsWith(`${lb} `) ? m : `${b} ${m}`;
}

/** ₹1,23,456: Indian digit grouping, no paise. */
export function inr(amount: number): string {
    return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}
