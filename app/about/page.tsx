import Link from 'next/link';
import { ArrowRight, Recycle, ShieldCheck, Truck, Zap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { FCartLogo } from '@/components/FCartLogo';
import { Glow, GridGlow, PageHero, SectionHeading } from '@/components/site/Premium';

export const metadata = {
    title: 'About Fonzkart',
    description: 'Reinventing the way you sell your old gadgets. Simple, fast and secure, with instant online payment.',
};

const VALUES: { icon: LucideIcon; title: string; text: string }[] = [
    { icon: Zap, title: 'Instant quotes', text: 'Get the best price for your device in seconds with our AI-driven pricing engine.' },
    { icon: Truck, title: 'Free doorstep pickup', text: 'Our evaluation expert comes to your location to check the device and pick it up.' },
    { icon: Zap, title: 'Instant payment', text: 'Receive payment immediately via UPI or bank transfer before we leave with your device.' },
    { icon: ShieldCheck, title: 'Safe & secure', text: 'We ensure your data is wiped and your device is handled responsibly.' },
];

export default function AboutPage() {
    return (
        <div className="overflow-x-clip">
            <PageHero kicker="About us" title={<>Reinventing the way you <Glow>sell your gadgets</Glow></>}
                note="Simple, fast and secure. From a price in seconds to an instant online payment at your door.">
                <div className="flex flex-wrap gap-3">
                    <Link href="/sell" className="inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-3.5 font-black text-slate-900 transition hover:-translate-y-0.5">
                        Sell a device <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link href="/bulk" className="inline-flex items-center gap-2 rounded-2xl border border-white/20 px-6 py-3.5 font-bold transition hover:bg-white/10">For businesses</Link>
                </div>
            </PageHero>

            <div className="container mx-auto max-w-6xl space-y-24 px-4 py-16 md:py-24">
                <section className="grid items-center gap-10 md:grid-cols-[1.1fr_1fr]">
                    <div>
                        <p className="text-xs font-black uppercase tracking-[0.25em] text-emerald-600 dark:text-emerald-400">Our mission</p>
                        <h2 className="mt-3 text-3xl font-black tracking-tight md:text-5xl">Selling should be as easy as buying</h2>
                        <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
                            At Fonzkart, we believe that selling your used electronics should be as easy as buying new ones. We are dedicated to
                            providing a seamless, transparent, and rewarding experience for our customers. Our mission is to reduce e-waste by
                            extending the lifecycle of gadgets while paying you instantly, online.
                        </p>
                    </div>
                    <div className="relative overflow-hidden rounded-[2rem] bg-[#070b14] p-10 text-white">
                        <GridGlow />
                        <div className="relative flex flex-col items-center text-center">
                            <span className="rounded-[1.75rem] bg-white p-4 shadow-2xl"><FCartLogo size={96} animate={false} /></span>
                            <div className="mt-8 grid w-full grid-cols-2 gap-3">
                                <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-4">
                                    <Recycle className="mx-auto h-6 w-6 text-emerald-300" />
                                    <p className="mt-2 text-sm font-bold">Less e-waste</p>
                                </div>
                                <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-4">
                                    <Zap className="mx-auto h-6 w-6 text-emerald-300" />
                                    <p className="mt-2 text-sm font-bold">Paid instantly</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                <section>
                    <SectionHeading kicker="What we stand for" title="Why choose us?" />
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        {VALUES.map(v => (
                            <div key={v.title} className="group rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-xl dark:border-white/10 dark:bg-white/[0.03]">
                                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-lg transition group-hover:bg-emerald-600 dark:bg-white dark:text-slate-900">
                                    <v.icon className="h-6 w-6" />
                                </span>
                                <h3 className="mt-5 text-lg font-black">{v.title}</h3>
                                <p className="mt-1 text-sm text-muted-foreground">{v.text}</p>
                            </div>
                        ))}
                    </div>
                </section>

                <section className="relative overflow-hidden rounded-[2.5rem] bg-[#070b14] p-8 text-white md:p-14">
                    <GridGlow />
                    <div className="relative flex flex-wrap items-center justify-between gap-6">
                        <div>
                            <h2 className="text-3xl font-black tracking-tight md:text-4xl">Ready to sell?</h2>
                            <p className="mt-2 text-slate-300">See your price in seconds. Free pickup, instant online payment.</p>
                        </div>
                        <div className="flex flex-wrap gap-3">
                            <Link href="/sell" className="inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-3.5 font-black text-slate-900 transition hover:-translate-y-0.5">
                                Check your price <ArrowRight className="h-4 w-4" />
                            </Link>
                            <Link href="/contact" className="inline-flex items-center gap-2 rounded-2xl border border-white/20 px-6 py-3.5 font-bold transition hover:bg-white/10">Contact us</Link>
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
}
