// A brand's phones to sell, e.g. /sell/apple: links to every priced model's landing page with its best price, so each
// model page is reachable by a crawler from the site itself, not only from the sitemap.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { GridGlow, Glow } from '@/components/site/Premium';
import { JsonLd } from '@/components/seo/JsonLd';
import { Breadcrumbs } from '@/components/seo/LandingParts';
import { bestPriceByModel, findSellBrand, sellModelsOfBrand } from '@/lib/seo/catalog';
import { breadcrumbJsonLd } from '@/lib/seo/jsonld';
import { inr, sellBrandPath, sellModelPath } from '@/lib/seo/site';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ brand: string }> };

async function load(props: Props) {
    const { brand: param } = await props.params;
    const brand = await findSellBrand(param);
    if (!brand) return null;
    const [models, prices] = await Promise.all([sellModelsOfBrand(brand.id), bestPriceByModel()]);
    const seen = new Set<string>();
    const priced = models
        .map(m => ({ name: m.name, path: sellModelPath(brand.name, m.name), maxValue: prices.get(m.id) ?? 0 }))
        .filter(m => m.maxValue > 0 && !seen.has(m.path) && !!seen.add(m.path));
    return { brand, priced, path: sellBrandPath(brand.name), requested: `/sell/${param}` };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
    const page = await load(props);
    if (!page || !page.priced.length) return { title: 'Brand not found | Fonzkart', robots: { index: false } };
    const top = Math.max(...page.priced.map(m => m.maxValue));
    const title = `Sell Used ${page.brand.name} Phones Online | Fonzkart`;
    const description = `Sell your used ${page.brand.name} phone for up to ${inr(top)}. Instant quote, free doorstep pickup, and paid by UPI or bank transfer once the phone is checked.`;
    return { title, description, alternates: { canonical: page.path }, openGraph: { type: 'website', url: page.path, title, description, siteName: 'Fonzkart', locale: 'en_IN' } };
}

export default async function SellBrandPage(props: Props) {
    const page = await load(props);
    if (!page || !page.priced.length) notFound();
    if (decodeURIComponent(page.requested) !== page.path) permanentRedirect(page.path);
    const { brand, priced, path } = page;
    const breadcrumbs = [{ name: 'Home', path: '/' }, { name: 'Sell phone', path: '/sell' }, { name: brand.name, path }];

    return (
        <>
            <JsonLd data={breadcrumbJsonLd(breadcrumbs)} />
            <section className="relative overflow-hidden bg-[#070b14] text-white">
                <GridGlow />
                <div className="page-x relative py-12 md:py-16">
                    <Breadcrumbs items={breadcrumbs} />
                    <h1 className="mt-6 text-4xl font-black tracking-tight md:text-5xl">Sell your used <Glow>{brand.name}</Glow> phone</h1>
                    <p className="mt-4 max-w-2xl text-slate-300">Pick your model to see its prices by condition. Free doorstep pickup, paid by UPI or bank transfer once the phone is checked.</p>
                </div>
            </section>
            <section className="page-x py-10 md:py-14">
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {priced.map(m => (
                        <li key={m.path}>
                            <Link href={m.path} className="flex items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3 transition hover:border-emerald-500/50">
                                <span className="font-semibold">{m.name}</span>
                                <span className="shrink-0 text-sm text-muted-foreground">up to <b className="text-emerald-600 dark:text-emerald-400">{inr(m.maxValue)}</b></span>
                            </Link>
                        </li>
                    ))}
                </ul>
            </section>
        </>
    );
}
