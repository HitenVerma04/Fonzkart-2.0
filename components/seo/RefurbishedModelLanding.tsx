// The landing page of one refurbished phone model on sale (/buy/[model]): the lowest price, the price for each
// condition grade from the real listings, how buying works, why it is safe, the FAQ and a call to action that stays on
// screen. Every price and warranty shown comes from the store's listings.
import Link from 'next/link';
import { BadgeCheck, PackageCheck, ShieldCheck, Truck } from 'lucide-react';
import { GridGlow, Glow } from '@/components/site/Premium';
import { DEVICE_GRADES } from '@/lib/buyRepair';
import type { FaqItem } from '@/lib/seo/faq';
import { inr } from '@/lib/seo/site';
import type { RefurbishedModel } from '@/lib/seo/catalog';
import { Breadcrumbs, Faq, ModelPhoto, Section, Steps, StickyCta, TrustPoints } from './LandingParts';

export type RefurbishedLandingProps = {
    data: RefurbishedModel;
    faq: FaqItem[];
    breadcrumbs: { name: string; path: string }[];
    storeHref: string;
};

/** For each grade, best first: the cheapest listing, its storage options and warranties; null when none is in stock. */
export function gradeRows(data: RefurbishedModel) {
    return DEVICE_GRADES.map(grade => {
        const listings = data.listings.filter(l => l.grade === grade.id);
        if (!listings.length) return { grade, from: null as number | null, storages: [] as string[], warranty: [] as number[] };
        return {
            grade,
            from: Math.min(...listings.map(l => l.price)),
            storages: [...new Set(listings.map(l => l.storage).filter(Boolean))],
            warranty: [...new Set(listings.map(l => l.warrantyMonths).filter(m => m > 0))].sort((a, b) => a - b),
        };
    });
}

export function RefurbishedModelLanding({ data, faq, breadcrumbs, storeHref }: RefurbishedLandingProps) {
    const { deviceName, image, listings } = data;
    const cheapest = listings[0];
    const rows = gradeRows(data);
    const months = [...new Set(listings.map(l => l.warrantyMonths).filter(m => m > 0))].sort((a, b) => a - b);
    const warrantyText = months.length ? (months.length === 1 ? `${months[0]}-month warranty` : `${months[0]} to ${months[months.length - 1]}-month warranty`) : null;

    return (
        <div className="pb-32">
            <section className="relative overflow-hidden bg-[#070b14] text-white">
                <GridGlow tone="sky" />
                <div className="page-x relative grid items-center gap-10 py-12 md:grid-cols-[1.2fr_1fr] md:py-20">
                    <div>
                        <Breadcrumbs items={breadcrumbs} />
                        <h1 className="mt-6 text-4xl font-black leading-[1.05] tracking-tight md:text-6xl">
                            Refurbished <Glow>{deviceName}</Glow>
                        </h1>
                        <p className="mt-5 text-xl text-slate-200 md:text-2xl">
                            From <span className="font-black text-emerald-300">{inr(cheapest.price)}</span>
                            {cheapest.mrp > cheapest.price && <span className="ml-2 text-base text-slate-400 line-through">{inr(cheapest.mrp)}</span>}
                        </p>
                        <p className="mt-3 max-w-xl text-slate-300">
                            Checked and graded{warrantyText ? `, with a ${warrantyText}` : ''}. Delivered to your door, and you pay on delivery.
                        </p>
                        <div className="mt-8 flex flex-wrap gap-3">
                            <Link href={storeHref} className="rounded-2xl bg-emerald-500 px-6 py-3.5 font-black text-[#04120b] shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400">
                                See it in the store
                            </Link>
                            <a href="#grades" className="rounded-2xl border border-white/15 bg-white/5 px-6 py-3.5 font-bold text-white transition hover:bg-white/10">
                                Prices by grade
                            </a>
                        </div>
                    </div>
                    <ModelPhoto src={image} alt={`Refurbished ${deviceName}`} />
                </div>
            </section>

            <Section id="grades" kicker="Prices by grade" title={`Pick the ${deviceName} that suits you`}
                note="Every grade works fully. The grade only tells you how the phone looks.">
                <div className="overflow-hidden rounded-3xl border bg-card">
                    <table className="w-full text-left">
                        <caption className="sr-only">Refurbished {deviceName} prices by condition grade</caption>
                        <thead className="bg-muted/60 text-xs font-black uppercase tracking-wider text-muted-foreground">
                            <tr>
                                <th scope="col" className="px-5 py-3">Grade</th>
                                <th scope="col" className="hidden px-5 py-3 sm:table-cell">What it looks like</th>
                                <th scope="col" className="px-5 py-3 text-right">Price</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {rows.map(({ grade, from, storages, warranty }) => (
                                <tr key={grade.id} className={from === null ? 'text-muted-foreground' : ''}>
                                    <th scope="row" className="px-5 py-4 align-top">
                                        <span className="font-bold">{grade.label}</span>
                                        <span className="mt-1 block text-sm font-normal text-muted-foreground sm:hidden">{grade.detail}</span>
                                    </th>
                                    <td className="hidden px-5 py-4 align-top sm:table-cell">
                                        <p>{grade.detail}</p>
                                        {from !== null && (
                                            <p className="mt-1 text-sm text-muted-foreground">
                                                {storages.join(' · ')}{warranty.length ? ` · ${warranty.join(' or ')}-month warranty` : ''}
                                            </p>
                                        )}
                                    </td>
                                    <td className="px-5 py-4 text-right align-top">
                                        {from === null
                                            ? <span className="text-sm">Not in stock now</span>
                                            : <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">from {inr(from)}</span>}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Section>

            <div className="bg-muted/30">
                <Section kicker="How it works" title="Ordered in three steps">
                    <Steps steps={[
                        { title: 'Pick your phone', text: 'Choose the grade and storage that suit you. Every listing shows its price and warranty.' },
                        { title: 'Order with your address', text: 'We call you before delivery to confirm the order.' },
                        { title: 'Pay on delivery', text: 'The phone comes to your door, and you pay when it is delivered.' },
                    ]} />
                </Section>
            </div>

            <Section kicker="Why buy from Fonzkart" title="Checked before it is listed">
                <TrustPoints points={[
                    { icon: <BadgeCheck className="h-6 w-6" />, title: 'Checked and graded', text: 'Each phone is checked and given an honest grade before it goes on sale.' },
                    { icon: <ShieldCheck className="h-6 w-6" />, title: warrantyText ? `${warrantyText[0].toUpperCase()}${warrantyText.slice(1)}` : 'Warranty shown upfront', text: 'Each listing shows its warranty before you order.' },
                    { icon: <Truck className="h-6 w-6" />, title: 'Delivered to your door', text: 'No shop visits.' },
                    { icon: <PackageCheck className="h-6 w-6" />, title: 'Pay on delivery', text: 'Nothing to pay upfront.' },
                ]} />
            </Section>

            <div className="bg-muted/30">
                <Section kicker="Questions" title={`Buying a refurbished ${deviceName}`}>
                    <Faq items={faq} />
                </Section>
            </div>

            <StickyCta href={storeHref} label="See it in the store"
                note={<>Refurbished {deviceName} from <b className="text-emerald-300">{inr(cheapest.price)}</b></>} />
        </div>
    );
}
