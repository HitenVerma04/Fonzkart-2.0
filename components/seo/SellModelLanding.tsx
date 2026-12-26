// The buyback landing page of one phone model (/sell/[brand]/[model]): the best price, estimated prices by condition,
// how selling works, why it is safe, the FAQ and a call to action that stays on screen. Prices come from the catalog's
// max values; the condition prices are estimates from lib/seo/condition-tiers.ts and say so.
import Link from 'next/link';
import { BadgeCheck, Building2, IndianRupee, Truck } from 'lucide-react';
import { GridGlow, Glow } from '@/components/site/Premium';
import { COMPANY } from '@/lib/company';
import type { SellTierPrice } from '@/lib/seo/condition-tiers';
import type { FaqItem } from '@/lib/seo/faq';
import { inr } from '@/lib/seo/site';
import type { SellModel } from '@/lib/seo/catalog';
import { Breadcrumbs, Faq, ModelPhoto, Section, Steps, StickyCta, TrustPoints } from './LandingParts';

export type SellLandingProps = {
    data: SellModel;
    tiers: SellTierPrice[];
    faq: FaqItem[];
    breadcrumbs: { name: string; path: string }[];
    quoteHref: string;
    related: { name: string; path: string; maxValue: number }[];
};

export function SellModelLanding({ data, tiers, faq, breadcrumbs, quoteHref, related }: SellLandingProps) {
    const { deviceName, maxValue, bestVariant, variants, image } = data;
    const otherVariants = variants.length > 1 ? variants : [];

    return (
        <div className="pb-32">
            {/* Hero */}
            <section className="relative overflow-hidden bg-[#070b14] text-white">
                <GridGlow />
                <div className="page-x relative grid items-center gap-10 py-12 md:grid-cols-[1.2fr_1fr] md:py-20">
                    <div>
                        <Breadcrumbs items={breadcrumbs} />
                        <h1 className="mt-6 text-4xl font-black leading-[1.05] tracking-tight md:text-6xl">
                            Sell your used <Glow>{deviceName}</Glow>
                        </h1>
                        {maxValue ? (
                            <p className="mt-5 text-xl text-slate-200 md:text-2xl">
                                Get up to <span className="font-black text-emerald-300">{inr(maxValue)}</span>
                                {bestVariant && <span className="text-slate-400"> for the {bestVariant.name}</span>}
                            </p>
                        ) : (
                            <p className="mt-5 text-xl text-slate-200">Answer a few questions to see what your phone is worth.</p>
                        )}
                        <p className="mt-3 max-w-xl text-slate-300">
                            Instant quote online, free pickup from your door, and paid by UPI or bank transfer once the phone is checked.
                        </p>
                        <div className="mt-8 flex flex-wrap gap-3">
                            <Link href={quoteHref} className="rounded-2xl bg-emerald-500 px-6 py-3.5 font-black text-[#04120b] shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400">
                                Get my exact quote
                            </Link>
                            {tiers.length > 0 && (
                                <a href="#prices" className="rounded-2xl border border-white/15 bg-white/5 px-6 py-3.5 font-bold text-white transition hover:bg-white/10">
                                    Prices by condition
                                </a>
                            )}
                        </div>
                    </div>
                    <ModelPhoto src={image} alt={deviceName} />
                </div>
            </section>

            {/* Condition tiers */}
            {tiers.length > 0 && (
                <Section id="prices" kicker="Prices by condition" title={`What your ${deviceName} could fetch`}
                    note={bestVariant ? `Estimates for the ${bestVariant.name} variant, working fully and with its box and bill.` : undefined}>
                    <div className="overflow-hidden rounded-3xl border bg-card">
                        <table className="w-full text-left">
                            <caption className="sr-only">Estimated price for a used {deviceName} by condition</caption>
                            <thead className="bg-muted/60 text-xs font-black uppercase tracking-wider text-muted-foreground">
                                <tr>
                                    <th scope="col" className="px-5 py-3">Condition</th>
                                    <th scope="col" className="hidden px-5 py-3 sm:table-cell">What it looks like</th>
                                    <th scope="col" className="px-5 py-3 text-right">Up to</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {tiers.map(({ tier, price }) => (
                                    <tr key={tier.id}>
                                        <th scope="row" className="px-5 py-4 align-top">
                                            <span className="font-bold">{tier.label}</span>
                                            <span className="mt-1 block text-sm font-normal text-muted-foreground sm:hidden">{tier.summary}</span>
                                        </th>
                                        <td className="hidden px-5 py-4 align-top sm:table-cell">
                                            <p>{tier.summary}</p>
                                            <p className="mt-1 text-sm text-muted-foreground">{tier.details.join(' · ')}</p>
                                        </td>
                                        <td className="px-5 py-4 text-right align-top text-lg font-black text-emerald-600 dark:text-emerald-400">{inr(price)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <p className="mt-4 max-w-3xl text-sm text-muted-foreground">
                        These are estimates. Your quote also counts the phone&apos;s age, anything that needs repair (a cracked screen, a weak
                        battery) and a missing box, bill or charger, and shows you each change. Something not working? You can still sell it:
                        the quote takes off the repair cost.
                    </p>

                    {otherVariants.length > 0 && (
                        <div className="mt-8">
                            <h3 className="font-bold">Best price by variant</h3>
                            <ul className="mt-3 flex flex-wrap gap-2">
                                {otherVariants.map(v => (
                                    <li key={v.id} className="rounded-xl border bg-card px-4 py-2 text-sm">
                                        {v.name} <span className="font-bold text-emerald-600 dark:text-emerald-400">up to {inr(v.basePrice)}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </Section>
            )}

            {/* How it works */}
            <div className="bg-muted/30">
                <Section kicker="How it works" title="Sold in three steps">
                    <Steps steps={[
                        { title: 'Get an instant quote', text: `Pick your ${deviceName} variant and answer a few questions about its condition. Your price shows straight away.` },
                        { title: 'Free pickup at your door', text: 'Choose a time. Our executive comes to you and checks the phone in front of you.' },
                        { title: 'Get paid online', text: 'Once the phone is checked, you are paid by UPI or bank transfer before the executive leaves.' },
                    ]} />
                </Section>
            </div>

            {/* Trust */}
            <Section kicker="Why sell to Fonzkart" title="Clear, and on your terms">
                <TrustPoints points={[
                    { icon: <IndianRupee className="h-6 w-6" />, title: 'Paid online, on the spot', text: 'UPI or bank transfer, before your phone leaves your hands.' },
                    { icon: <BadgeCheck className="h-6 w-6" />, title: 'No surprises at the door', text: 'If the check finds something different, you see the revised price and can say no at no charge.' },
                    { icon: <Truck className="h-6 w-6" />, title: 'Free doorstep pickup', text: 'No shop visits and no pickup fee in the areas we serve.' },
                    { icon: <Building2 className="h-6 w-6" />, title: 'A registered company', text: `Fonzkart is run by ${COMPANY.legalName}, GSTIN ${COMPANY.gstin}.` },
                ]} />
            </Section>

            {/* FAQ */}
            <div className="bg-muted/30">
                <Section kicker="Questions" title={`Selling your ${deviceName}`}>
                    <Faq items={faq} />
                </Section>
            </div>

            {related.length > 0 && (
                <Section kicker="More phones" title={`Sell another ${data.brand.name} phone`}>
                    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {related.map(r => (
                            <li key={r.path}>
                                <Link href={r.path} className="flex items-center justify-between rounded-2xl border bg-card px-4 py-3 transition hover:border-emerald-500/50">
                                    <span className="font-semibold">{r.name}</span>
                                    <span className="text-sm text-muted-foreground">up to {inr(r.maxValue)}</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </Section>
            )}

            <StickyCta href={quoteHref} label="Get my quote"
                note={maxValue ? <>Sell your {deviceName} for up to <b className="text-emerald-300">{inr(maxValue)}</b></> : <>Sell your {deviceName}</>} />
        </div>
    );
}
