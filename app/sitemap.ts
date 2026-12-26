// /sitemap.xml: the public pages, every priced phone's buyback page and its brand page, and the refurbished model
// pages while they are in stock. Built on request from the live catalog (one read each of brands, models, variants
// and the refurbished store), so a new model is listed as soon as it is priced. (/sitemap is the HTML sitemap page.)
import type { MetadataRoute } from 'next';
import { listSellModels, refurbishedModels } from '@/lib/seo/catalog';
import { absoluteUrl, buyModelPath, sellBrandPath, sellModelPath } from '@/lib/seo/site';

export const dynamic = 'force-dynamic';

const STATIC_PAGES: { path: string; priority: number; changeFrequency: 'daily' | 'weekly' | 'monthly' | 'yearly' }[] = [
    { path: '/', priority: 1, changeFrequency: 'daily' },
    { path: '/sell', priority: 0.9, changeFrequency: 'daily' },
    { path: '/buy', priority: 0.7, changeFrequency: 'daily' },
    { path: '/repair', priority: 0.6, changeFrequency: 'weekly' },
    { path: '/screen-guard', priority: 0.5, changeFrequency: 'weekly' },
    { path: '/bulk', priority: 0.6, changeFrequency: 'monthly' },
    { path: '/how-it-works', priority: 0.6, changeFrequency: 'monthly' },
    { path: '/about', priority: 0.5, changeFrequency: 'monthly' },
    { path: '/contact', priority: 0.5, changeFrequency: 'monthly' },
    { path: '/become-a-partner', priority: 0.5, changeFrequency: 'monthly' },
    { path: '/careers', priority: 0.4, changeFrequency: 'weekly' },
    { path: '/sitemap', priority: 0.3, changeFrequency: 'weekly' },
    { path: '/terms', priority: 0.2, changeFrequency: 'yearly' },
    { path: '/privacy', priority: 0.2, changeFrequency: 'yearly' },
    { path: '/refund-policy', priority: 0.2, changeFrequency: 'yearly' },
    { path: '/return-policy', priority: 0.2, changeFrequency: 'yearly' },
    { path: '/cancellation-policy', priority: 0.2, changeFrequency: 'yearly' },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const [sellModels, refurbished] = await Promise.all([listSellModels(), refurbishedModels()]);
    const now = new Date();

    const brands = new Map<string, string>();
    for (const { brand } of sellModels) brands.set(sellBrandPath(brand.name), brand.name);

    const seen = new Set<string>();
    const entries: MetadataRoute.Sitemap = [];
    const push = (path: string, priority: number, changeFrequency: 'daily' | 'weekly' | 'monthly' | 'yearly') => {
        const url = absoluteUrl(path);
        if (seen.has(url)) return;
        seen.add(url);
        entries.push({ url, lastModified: now, changeFrequency, priority });
    };

    STATIC_PAGES.forEach(p => push(p.path, p.priority, p.changeFrequency));
    for (const path of brands.keys()) push(path, 0.7, 'weekly');
    for (const { brand, model } of sellModels) push(sellModelPath(brand.name, model.name), 0.8, 'weekly');
    for (const m of refurbished) push(buyModelPath(m.brand, m.name), 0.6, 'daily');
    return entries;
}
