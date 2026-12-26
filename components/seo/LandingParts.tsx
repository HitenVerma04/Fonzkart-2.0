// Pieces shared by the model landing pages (SellModelLanding, RefurbishedModelLanding). Server components, no client
// JavaScript: the FAQ opens with <details>, the sticky call to action is plain CSS.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { FaqItem } from '@/lib/seo/faq';

export function Breadcrumbs({ items }: { items: { name: string; path: string }[] }) {
    return (
        <nav aria-label="Breadcrumb" className="text-sm text-slate-300">
            <ol className="flex flex-wrap items-center gap-1">
                {items.map((item, i) => (
                    <li key={item.path} className="flex items-center gap-1">
                        {i > 0 && <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden />}
                        {i < items.length - 1
                            ? <Link href={item.path} className="hover:text-white">{item.name}</Link>
                            : <span aria-current="page" className="text-white">{item.name}</span>}
                    </li>
                ))}
            </ol>
        </nav>
    );
}

/** The model's photo, or the neutral drawing the catalog gives a model without one. */
export function ModelPhoto({ src, alt }: { src: string; alt: string }) {
    return (
        <div className="relative mx-auto flex aspect-square w-full max-w-[22rem] items-center justify-center rounded-[2rem] border border-white/10 bg-white/[0.06] p-8 backdrop-blur">
            {/* A plain img: model photos come from local files and several brand hosts. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={alt} width={320} height={320} fetchPriority="high" className="h-full w-full object-contain drop-shadow-[0_20px_40px_rgba(16,185,129,0.25)]" />
        </div>
    );
}

export function Section({ id, kicker, title, note, children }: { id?: string; kicker: string; title: ReactNode; note?: ReactNode; children: ReactNode }) {
    return (
        <section id={id} className="page-x scroll-mt-28 py-14 md:py-20">
            <div className="mb-8 max-w-2xl">
                <p className="text-xs font-black uppercase tracking-[0.25em] text-emerald-600 dark:text-emerald-400">{kicker}</p>
                <h2 className="mt-3 text-3xl font-black tracking-tight text-slate-900 md:text-4xl dark:text-white">{title}</h2>
                {note && <p className="mt-3 text-base text-muted-foreground md:text-lg">{note}</p>}
            </div>
            {children}
        </section>
    );
}

export function Steps({ steps }: { steps: { title: string; text: string }[] }) {
    return (
        <ol className="grid gap-4 md:grid-cols-3">
            {steps.map((step, i) => (
                <li key={step.title} className="rounded-3xl border bg-card p-6 shadow-sm">
                    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/10 text-lg font-black text-emerald-600 dark:text-emerald-400">{i + 1}</span>
                    <h3 className="mt-4 text-lg font-bold">{step.title}</h3>
                    <p className="mt-1 text-muted-foreground">{step.text}</p>
                </li>
            ))}
        </ol>
    );
}

export function TrustPoints({ points }: { points: { icon: ReactNode; title: string; text: string }[] }) {
    return (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {points.map(p => (
                <li key={p.title} className="rounded-3xl border bg-card p-6">
                    <span className="text-emerald-600 dark:text-emerald-400">{p.icon}</span>
                    <h3 className="mt-3 font-bold">{p.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{p.text}</p>
                </li>
            ))}
        </ul>
    );
}

/** The questions and answers; the same list feeds the page's FAQPage JSON-LD. */
export function Faq({ items }: { items: FaqItem[] }) {
    return (
        <div className="max-w-3xl divide-y rounded-3xl border bg-card">
            {items.map(item => (
                <details key={item.question} className="group p-5 md:p-6">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold [&::-webkit-details-marker]:hidden">
                        <h3>{item.question}</h3>
                        <ChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
                    </summary>
                    <p className="mt-3 text-muted-foreground">{item.answer}</p>
                </details>
            ))}
        </div>
    );
}

/** A call to action that stays on screen: above the mobile tab bar on phones, at the bottom on larger screens. */
export function StickyCta({ label, note, href }: { label: string; note: ReactNode; href: string }) {
    return (
        <div className="pointer-events-none fixed inset-x-0 bottom-[4.75rem] z-40 md:bottom-5">
            <div className="page-x flex justify-center">
                <div className="pointer-events-auto flex w-full max-w-2xl items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#070b14]/95 py-2.5 pl-4 pr-2.5 text-white shadow-2xl backdrop-blur">
                    <p className="min-w-0 truncate text-sm text-slate-200">{note}</p>
                    <Link href={href} className="shrink-0 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-black text-[#04120b] transition hover:bg-emerald-400">
                        {label}
                    </Link>
                </div>
            </div>
        </div>
    );
}
