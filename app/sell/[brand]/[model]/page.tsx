// Buyback landing page of one phone model, e.g. /sell/apple/iphone-15: rendered on the server with its real prices,
// metadata, canonical link and JSON-LD (Service + AggregateOffer, BreadcrumbList, FAQPage). "Get my quote" opens the
// sell flow at this model's variants.
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { JsonLd } from '@/components/seo/JsonLd';
import { SellModelLanding } from '@/components/seo/SellModelLanding';
import { bestPriceByModel, findSellModel, sellModelsOfBrand } from '@/lib/seo/catalog';
import { buildSellModelSeo } from '@/lib/seo/model-seo';
import { sellModelPath } from '@/lib/seo/site';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ brand: string; model: string }> };

async function load(props: Props) {
    const { brand, model } = await props.params;
    const data = await findSellModel(brand, model);
    if (!data) return null;
    const seo = buildSellModelSeo({
        brandName: data.brand.name,
        modelName: data.model.name,
        imagePath: data.image,
        variants: data.variants.map(v => ({ name: v.name, basePrice: v.basePrice })),
    });
    return { data, seo, requested: `/sell/${brand}/${model}` };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
    const page = await load(props);
    if (!page) return { title: 'Phone not found | Fonzkart', robots: { index: false } };
    const { seo, data } = page;
    return {
        title: seo.title,
        description: seo.description,
        alternates: { canonical: seo.path },
        // A model with no priced variant has little to show yet: kept out of the index until it is priced.
        robots: seo.maxValue ? undefined : { index: false, follow: true },
        openGraph: { type: 'website', url: seo.path, title: seo.title, description: seo.description, siteName: 'Fonzkart', locale: 'en_IN', images: [{ url: data.image, alt: seo.deviceName }] },
        twitter: { card: 'summary', title: seo.title, description: seo.description },
    };
}

export default async function SellModelPage(props: Props) {
    const page = await load(props);
    if (!page) notFound();
    const { data, seo, requested } = page;
    // One URL per model: a differently written address (capitals, the brand twice) moves to the canonical one.
    if (decodeURIComponent(requested) !== seo.path) permanentRedirect(seo.path);

    // Other priced models of the brand, for links between the pages.
    const [siblings, prices] = await Promise.all([sellModelsOfBrand(data.brand.id), bestPriceByModel()]);
    const related = siblings
        .filter(m => m.id !== data.model.id && (prices.get(m.id) ?? 0) > 0)
        .slice(0, 12)
        .map(m => ({ name: m.name, path: sellModelPath(data.brand.name, m.name), maxValue: prices.get(m.id) as number }));
    const quoteHref = `/sell?category=smartphone&brandId=${encodeURIComponent(data.brand.id)}&modelId=${encodeURIComponent(data.model.id)}`;

    return (
        <>
            <JsonLd data={seo.jsonLd} />
            <SellModelLanding
                data={data}
                tiers={seo.tiers}
                faq={seo.faq}
                breadcrumbs={seo.breadcrumbs}
                quoteHref={quoteHref}
                related={related}
            />
        </>
    );
}
