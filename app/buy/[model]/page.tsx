// Landing page of one refurbished phone model on sale, e.g. /buy/apple-iphone-15: rendered on the server from the
// store's in-stock listings, with metadata, canonical link and JSON-LD (Product + AggregateOffer, BreadcrumbList,
// FAQPage). A model with nothing in stock, or the Buy switch off, is a 404, so no empty page is ever indexed.
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { JsonLd } from '@/components/seo/JsonLd';
import { RefurbishedModelLanding } from '@/components/seo/RefurbishedModelLanding';
import { gradeLabel } from '@/lib/buyRepair';
import { findRefurbishedModel } from '@/lib/seo/catalog';
import { buildRefurbishedModelSeo } from '@/lib/seo/model-seo';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ model: string }> };

async function load(props: Props) {
    const { model } = await props.params;
    const data = await findRefurbishedModel(model);
    if (!data) return null;
    const seo = buildRefurbishedModelSeo({
        brandName: data.brand,
        modelName: data.name,
        imagePath: data.image,
        listings: data.listings.map(l => ({
            storage: l.storage, grade: l.grade, gradeLabel: gradeLabel(l.grade), price: l.price, mrp: l.mrp,
            warrantyMonths: l.warrantyMonths, inStock: l.stock > 0,
        })),
    });
    return { data, seo, requested: `/buy/${model}` };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
    const page = await load(props);
    if (!page) return { title: 'Phone not found | Fonzkart', robots: { index: false } };
    const { seo, data } = page;
    return {
        title: seo.title,
        description: seo.description,
        alternates: { canonical: seo.path },
        openGraph: { type: 'website', url: seo.path, title: seo.title, description: seo.description, siteName: 'Fonzkart', locale: 'en_IN', images: [{ url: data.image, alt: seo.deviceName }] },
        twitter: { card: 'summary', title: seo.title, description: seo.description },
    };
}

export default async function RefurbishedModelPage(props: Props) {
    const page = await load(props);
    if (!page) notFound();
    const { data, seo, requested } = page;
    if (decodeURIComponent(requested) !== seo.path) permanentRedirect(seo.path);
    return (
        <>
            <JsonLd data={seo.jsonLd} />
            <RefurbishedModelLanding data={data} faq={seo.faq} breadcrumbs={seo.breadcrumbs} storeHref="/buy" />
        </>
    );
}
