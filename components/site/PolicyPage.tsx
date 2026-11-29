// The policy pages (terms, privacy, refund, return, cancellation) in the site's premium look: the ink hero, then the
// policy as numbered sections in a reading card, with an "On this page" index and links to the other policies beside
// it. The wording of each policy lives in its own page; this only lays it out.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { FileText } from 'lucide-react';
import { PageHero } from './Premium';

export const POLICIES = [
    { href: '/terms', label: 'Terms of Service' },
    { href: '/privacy', label: 'Privacy Policy' },
    { href: '/refund-policy', label: 'Refund Policy' },
    { href: '/return-policy', label: 'Return & Exchange' },
    { href: '/cancellation-policy', label: 'Cancellation Policy' },
];

export type PolicySection = { title: string; body: ReactNode };

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function PolicyPage({ href, title, intro, sections }: { href: string; title: string; intro?: ReactNode; sections: PolicySection[] }) {
    return (
        <div className="overflow-x-clip">
            <PageHero kicker="Policies" title={title} note={<>Last updated: {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</>} />
            <div className="container mx-auto grid max-w-6xl gap-10 px-4 py-12 md:py-16 lg:grid-cols-[16rem_minmax(0,1fr)]">
                <aside className="hidden lg:block">
                    <div className="sticky top-24 space-y-8">
                        <nav aria-label="On this page">
                            <p className="text-[11px] font-black uppercase tracking-[0.2em] text-muted-foreground">On this page</p>
                            <ol className="mt-3 space-y-1 border-l border-slate-200 dark:border-white/10">
                                {sections.map((s, i) => (
                                    <li key={s.title}>
                                        <a href={`#${slug(s.title)}`} className="-ml-px block border-l-2 border-transparent py-1.5 pl-4 text-sm font-semibold text-muted-foreground transition hover:border-emerald-500 hover:text-foreground">
                                            {i + 1}. {s.title}
                                        </a>
                                    </li>
                                ))}
                            </ol>
                        </nav>
                        <nav aria-label="Other policies">
                            <p className="text-[11px] font-black uppercase tracking-[0.2em] text-muted-foreground">Policies</p>
                            <ul className="mt-3 space-y-1">
                                {POLICIES.map(p => (
                                    <li key={p.href}>
                                        <Link href={p.href} aria-current={p.href === href ? 'page' : undefined}
                                            className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold transition ${p.href === href ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'text-muted-foreground hover:bg-accent hover:text-foreground'}`}>
                                            <FileText className="h-4 w-4 shrink-0" /> {p.label}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </nav>
                    </div>
                </aside>

                <article className="min-w-0 rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-white/[0.03] md:p-10">
                    {intro && <div className="mb-8 rounded-2xl bg-emerald-50 p-5 text-[15px] leading-relaxed text-emerald-950 dark:bg-emerald-500/10 dark:text-emerald-100">{intro}</div>}
                    <div className="space-y-10">
                        {sections.map((s, i) => (
                            <section key={s.title} id={slug(s.title)} className="scroll-mt-24">
                                <h2 className="flex items-baseline gap-3 text-xl font-black tracking-tight md:text-2xl">
                                    <span className="text-sm font-black tabular-nums text-emerald-600 dark:text-emerald-400">{String(i + 1).padStart(2, '0')}</span>
                                    {s.title}
                                </h2>
                                <div className="mt-3 space-y-3 leading-relaxed text-muted-foreground [&_li]:pl-1 [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6">
                                    {s.body}
                                </div>
                            </section>
                        ))}
                    </div>
                    <div className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 p-5 dark:border-white/10">
                        <p className="text-sm text-muted-foreground">Questions about this policy? Write to <span className="font-bold text-foreground">connect@fonzkart.in</span> or call <span className="font-bold text-foreground">+91 90603 36060</span>.</p>
                        <Link href="/contact" className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-bold text-white transition hover:-translate-y-0.5 dark:bg-white dark:text-slate-900">Contact us</Link>
                    </div>
                    <div className="mt-6 flex flex-wrap gap-2 lg:hidden">
                        {POLICIES.filter(p => p.href !== href).map(p => (
                            <Link key={p.href} href={p.href} className="rounded-full border px-3.5 py-1.5 text-xs font-bold text-muted-foreground hover:text-foreground">{p.label}</Link>
                        ))}
                    </div>
                </article>
            </div>
        </div>
    );
}
