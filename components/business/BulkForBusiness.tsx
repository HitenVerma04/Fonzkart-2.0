'use client';

// Fonzkart for business (/bulk): we buy companies' surplus IT assets and e-waste in bulk, working or scrap. The page is a
// business desk more than a brochure: a dark hero with a live preview of a lot, the asset console (AssetConsole.tsx:
// build the lot from our catalog, see it add up, send it to the business team), what every deal includes, the process
// as steps you can step through, what we buy and for whom, answers to the usual questions, and the team's contacts.
// Every promise on it is one Fonzkart already makes (any quantity, working or scrap, free pickup, data wiped on every
// device, payment to your account, responsible recycling): add a new one only once the business stands behind it.
// The Customer app's Bulk screen (mobile/apps/customer/app/bulk.tsx) keeps the earlier, simpler layout.
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
    ArrowRight, Banknote, Briefcase, Building2, Check, ChevronDown, GraduationCap, Headphones, Laptop, Lock, Mail,
    MessageCircle, Monitor, Package, Phone, Recycle, Rocket, Server, ShieldCheck, Smartphone, Tablet, Truck, Tv, Users, Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { LIVE_CITIES, NEXT_CITIES } from '@/lib/cities';
import { AssetConsole } from './AssetConsole';

const CONTACT = { phoneDisplay: '+91 90603 36060', phone: '+919060336060', whatsapp: '919060336060', email: 'connect@fonzkart.in', hours: 'Mon–Sat, 10am – 7pm' };
const MESSAGE = 'Hi Fonzkart, we have surplus IT assets / e-waste to liquidate. Device types and rough quantity: ____. Location: ____. Please share a quote.';
const whatsapp = `https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(MESSAGE)}`;
const mail = `mailto:${CONTACT.email}?subject=${encodeURIComponent('Bulk IT asset liquidation')}&body=${encodeURIComponent(MESSAGE)}`;

const FOR_WHOM: { icon: LucideIcon; label: string }[] = [
    { icon: Banknote, label: 'Liquidation managers' },
    { icon: Laptop, label: 'IT & admin teams' },
    { icon: Briefcase, label: 'Procurement' },
    { icon: Building2, label: 'Offices moving out' },
    { icon: GraduationCap, label: 'Schools & colleges' },
    { icon: Rocket, label: 'Startups' },
    { icon: Users, label: 'Dealers & resellers' },
];

const WE_BUY: { icon: LucideIcon; label: string }[] = [
    { icon: Laptop, label: 'Laptops' },
    { icon: Monitor, label: 'Desktops' },
    { icon: Smartphone, label: 'Phones' },
    { icon: Tablet, label: 'Tablets' },
    { icon: Tv, label: 'Monitors & TVs' },
    { icon: Server, label: 'Servers & networking' },
    { icon: Headphones, label: 'Accessories' },
    { icon: Recycle, label: 'E-waste & scrap' },
];

const INCLUDED: { icon: LucideIcon; title: string; note: string }[] = [
    { icon: Truck, title: 'Free pickup', note: 'Collected from your premises, at no cost.' },
    { icon: Lock, title: 'Data wiped', note: 'Every single device, before it is resold or recycled.' },
    { icon: Wallet, title: 'Fast payment', note: 'Paid straight to your account.' },
    { icon: Recycle, title: 'Responsible recycling', note: 'Dead and scrap devices are recycled, and still paid.' },
];

const STEPS: { icon: LucideIcon; title: string; detail: string }[] = [
    { icon: Package, title: 'Share your lot', detail: 'Build it in the asset console and send it on WhatsApp or by email, or simply call us. Any quantity, any brand, working or not.' },
    { icon: Banknote, title: 'Get your quote', detail: 'Our business team prices the lot: catalogued models from our live price list, everything else after a look at the devices.' },
    { icon: Truck, title: 'We collect', detail: 'A free pickup from your premises at a time that suits your team.' },
    { icon: ShieldCheck, title: 'Data wiped', detail: 'Every device is wiped before it is resold or recycled.' },
    { icon: Wallet, title: 'You get paid', detail: 'Payment goes straight to your account. Dead and scrap devices are recycled responsibly, and still paid for.' },
];

const where = `We are live in ${LIVE_CITIES.join(', ')}, with ${NEXT_CITIES.join(', ').replace(/, ([^,]*)$/, ' and $1')} coming up next. Pickup is free from your premises.`;
const FAQ: { q: string; a: string }[] = [
    { q: 'Is there a minimum quantity?', a: 'No. We buy any quantity, from a handful of laptops to a whole office or server room.' },
    { q: 'Do you buy devices that don’t work?', a: 'Yes. Dead and scrap devices and e-waste are recycled responsibly, and you are still paid for them.' },
    { q: 'What happens to the data on our devices?', a: 'Every single device is wiped before it is resold or recycled.' },
    { q: 'How is the price worked out?', a: 'For catalogued models, the asset console shows the most we pay for a working unit in top condition, from our live price list. Our team confirms the final price after checking the devices; everything else is priced on inspection.' },
    { q: 'Where do you collect from?', a: where },
    { q: 'How are we paid?', a: 'Fast, and straight to your account.' },
];

const rise = (i = 0) => ({
    initial: { opacity: 0, y: 24 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: '-60px' },
    transition: { delay: i * 0.06, duration: 0.5, ease: [0.22, 1, 0.36, 1] as const },
});

export function BulkForBusiness() {
    return (
        <div className="overflow-x-clip">
            <Hero />

            {/* The asset console */}
            <section id="console" className="relative scroll-mt-20 bg-gradient-to-b from-slate-50 to-white py-16 dark:from-transparent dark:to-transparent md:py-24">
                <div className="container mx-auto max-w-6xl px-4">
                    <SectionTitle kicker="Asset console" title="Build your lot, see it add up"
                        note="Search our catalog for each model you have, or add device types. The dashboard totals it live; send it to our business team when you are ready." />
                    <motion.div {...rise(1)}><AssetConsole /></motion.div>
                </div>
            </section>

            <div className="container mx-auto max-w-6xl space-y-24 px-4 py-16 md:py-24">
                {/* Included */}
                <section>
                    <SectionTitle kicker="No hidden costs" title="Every deal includes" />
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        {INCLUDED.map((x, i) => (
                            <motion.div key={x.title} {...rise(i)}
                                className="group relative overflow-hidden rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-xl dark:border-white/10 dark:bg-white/[0.03]">
                                <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-emerald-400/0 blur-2xl transition group-hover:bg-emerald-400/20" />
                                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-lg dark:bg-white dark:text-slate-900">
                                    <x.icon className="h-6 w-6" />
                                </div>
                                <h3 className="mt-5 text-lg font-black">{x.title}</h3>
                                <p className="mt-1 text-sm text-muted-foreground">{x.note}</p>
                            </motion.div>
                        ))}
                    </div>
                </section>

                <Process />

                {/* What we buy, for whom, working or scrap */}
                <section>
                    <SectionTitle kicker="Any brand, any condition" title="What we buy" />
                    <div className="grid gap-4 lg:grid-cols-3">
                        <motion.div {...rise()} className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-2">
                            {WE_BUY.map(w => (
                                <motion.div key={w.label} whileHover={{ y: -4 }}
                                    className="group flex flex-col items-start gap-4 rounded-[1.5rem] border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-xl dark:border-white/10 dark:bg-white/[0.03]">
                                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 transition group-hover:bg-emerald-600 group-hover:text-white dark:bg-emerald-500/10 dark:text-emerald-300">
                                        <w.icon className="h-5 w-5" />
                                    </span>
                                    <span className="font-bold leading-tight">{w.label}</span>
                                </motion.div>
                            ))}
                        </motion.div>
                        <div className="grid gap-4">
                            <motion.div {...rise(1)} className="relative overflow-hidden rounded-[1.75rem] bg-[linear-gradient(135deg,#065f46,#16a34a)] p-6 text-white">
                                <Check className="h-8 w-8" />
                                <h3 className="mt-3 text-2xl font-black">Working</h3>
                                <p className="font-semibold text-emerald-100">Top resale value</p>
                                <Laptop className="absolute -bottom-6 -right-4 h-32 w-32 opacity-15" />
                            </motion.div>
                            <motion.div {...rise(2)} className="relative overflow-hidden rounded-[1.75rem] bg-[linear-gradient(135deg,#78350f,#b45309)] p-6 text-white">
                                <Recycle className="h-8 w-8" />
                                <h3 className="mt-3 text-2xl font-black">Dead or scrap</h3>
                                <p className="font-semibold text-amber-100">Recycled, still paid</p>
                                <Package className="absolute -bottom-6 -right-4 h-32 w-32 opacity-15" />
                            </motion.div>
                        </div>
                    </div>
                    <motion.div {...rise(2)} className="mt-8 flex flex-wrap justify-center gap-2.5">
                        <span className="mr-1 self-center text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Built for</span>
                        {FOR_WHOM.map(f => (
                            <span key={f.label}
                                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-bold shadow-sm dark:border-white/10 dark:bg-white/[0.03]">
                                <f.icon className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> {f.label}
                            </span>
                        ))}
                    </motion.div>
                </section>

                <Questions />

                {/* Talk to the team */}
                <motion.section {...rise()}
                    className="relative overflow-hidden rounded-[2.5rem] bg-[#070b14] p-8 text-white ring-1 ring-white/10 md:p-14">
                    <GridGlow />
                    <div className="relative grid items-center gap-8 md:grid-cols-[1.2fr_1fr]">
                        <div>
                            <p className="text-xs font-black uppercase tracking-[0.25em] text-emerald-300">Business desk</p>
                            <h2 className="mt-3 text-3xl font-black tracking-tight md:text-5xl">Talk to our business team</h2>
                            <p className="mt-3 max-w-md text-slate-300">Prefer a conversation? Call or message us with what you have and where it is. {CONTACT.hours}.</p>
                        </div>
                        <div className="flex flex-col gap-3">
                            <a href={whatsapp} target="_blank" rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-6 py-4 font-black text-slate-900 transition hover:-translate-y-0.5">
                                <MessageCircle className="h-5 w-5 text-emerald-600" /> WhatsApp us
                            </a>
                            <a href={`tel:${CONTACT.phone}`} className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 px-6 py-4 font-bold transition hover:bg-white/10">
                                <Phone className="h-5 w-5" /> Call {CONTACT.phoneDisplay}
                            </a>
                            <a href={mail} className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 px-6 py-4 font-bold transition hover:bg-white/10">
                                <Mail className="h-5 w-5" /> {CONTACT.email}
                            </a>
                        </div>
                    </div>
                </motion.section>
            </div>
        </div>
    );
}

/** The subtle grid and glows behind the dark panels. */
function GridGlow() {
    return (
        <>
            <div className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(rgba(255,255,255,0.9)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.9)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
            <div className="pointer-events-none absolute -right-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-emerald-500/25 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-sky-500/10 blur-3xl" />
        </>
    );
}

function Hero() {
    return (
        <section className="relative overflow-hidden bg-[#070b14] text-white">
            <GridGlow />
            <div className="container relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 md:py-24 lg:grid-cols-[1.05fr_1fr]">
                <motion.div {...rise()}>
                    <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-black tracking-[0.2em] text-emerald-200">
                        <Building2 className="h-4 w-4" /> FONZKART FOR BUSINESS
                    </span>
                    <h1 className="mt-6 text-4xl font-black leading-[1.04] tracking-tight md:text-6xl">
                        Turn idle IT assets into{' '}
                        <span className="bg-gradient-to-r from-emerald-300 via-lime-200 to-emerald-400 bg-clip-text text-transparent">instant payments</span>
                    </h1>
                    <p className="mt-5 max-w-xl text-lg text-slate-300">
                        List your company’s devices in the asset console, see what our catalog pays for each model, and send the whole lot for a quote.
                        Working or scrap, any quantity.
                    </p>
                    <div className="mt-8 flex flex-wrap gap-3">
                        <a href="#console"
                            className="group inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-4 font-black text-slate-900 shadow-xl shadow-emerald-500/10 transition hover:-translate-y-0.5">
                            Open the asset console <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                        </a>
                        <a href={whatsapp} target="_blank" rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-2xl border border-white/20 px-6 py-4 font-bold transition hover:bg-white/10">
                            <MessageCircle className="h-5 w-5 text-emerald-300" /> Talk to the team
                        </a>
                    </div>
                    <ul className="mt-10 grid max-w-lg grid-cols-2 gap-x-6 gap-y-3 text-sm font-semibold text-slate-300">
                        {['Any quantity', 'Working or scrap', 'Free pickup', 'Data wiped on every device'].map(t => (
                            <li key={t} className="flex items-center gap-2">
                                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300"><Check className="h-3 w-3" /></span>{t}
                            </li>
                        ))}
                    </ul>
                </motion.div>
                <motion.div {...rise(2)}><LotPreview /></motion.div>
            </div>
        </section>
    );
}

const PREVIEW_ROWS: { icon: LucideIcon; label: string; qty: number; state: string; color: string; dot: string }[] = [
    { icon: Laptop, label: 'Laptops', qty: 40, state: 'Working', color: '#3987e5', dot: '#0ca30c' },
    { icon: Tv, label: 'Monitors', qty: 40, state: 'Working', color: '#d55181', dot: '#0ca30c' },
    { icon: Monitor, label: 'Desktops', qty: 12, state: 'Dead / scrap', color: '#d95926', dot: '#d03b3b' },
    { icon: Server, label: 'Servers & networking', qty: 8, state: 'Needs repair', color: '#0ca30c', dot: '#fab219' },
];
const PREVIEW_STAGES = ['Listed', 'Quoted', 'Collected', 'Wiped', 'Paid'];

/** A looping preview of the console: a lot fills in, its mix bar grows, and it moves through the deal's stages. */
function LotPreview() {
    const rows = PREVIEW_ROWS;
    const stages = PREVIEW_STAGES;
    const [shown, setShown] = useState(0);
    const [stage, setStage] = useState(0);
    useEffect(() => {
        if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
            setShown(rows.length);
            setStage(stages.length - 1);
            return;
        }
        let n = 0;
        const t = setInterval(() => {
            n = (n + 1) % (rows.length + stages.length + 2);
            setShown(Math.min(n, rows.length));
            setStage(Math.max(0, Math.min(n - rows.length, stages.length - 1)));
        }, 900);
        return () => clearInterval(t);
    }, [rows.length, stages.length]);
    const visible = rows.slice(0, shown);
    const units = visible.reduce((s, r) => s + r.qty, 0);
    return (
        <div className="relative mx-auto w-full max-w-lg">
            <div className="absolute -inset-4 rounded-[2.5rem] bg-gradient-to-br from-emerald-400/20 via-transparent to-sky-400/10 blur-2xl" />
            <div className="relative rounded-[2rem] border border-white/15 bg-white/[0.06] p-5 shadow-2xl backdrop-blur-xl">
                <div className="flex items-center justify-between">
                    <span className="flex gap-1.5" aria-hidden><span className="h-2.5 w-2.5 rounded-full bg-white/25" /><span className="h-2.5 w-2.5 rounded-full bg-white/25" /><span className="h-2.5 w-2.5 rounded-full bg-white/25" /></span>
                    <span className="text-xs font-bold text-slate-300">Lot · Office refresh</span>
                </div>
                <div className="mt-4 flex items-end justify-between">
                    <div>
                        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Units</p>
                        <motion.p key={units} initial={{ opacity: 0.4, y: 4 }} animate={{ opacity: 1, y: 0 }} className="text-4xl font-black tabular-nums">{units}</motion.p>
                    </div>
                    <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">{stages[stage]}</span>
                </div>
                <div className="mt-3 flex h-2.5 gap-[2px] overflow-hidden rounded-[4px] bg-white/5">
                    {visible.map(r => (
                        <motion.span key={r.label} initial={{ width: 0 }} animate={{ width: `${(r.qty / 100) * 100}%` }} transition={{ duration: 0.5 }}
                            className="h-full first:rounded-l-[4px]" style={{ background: r.color }} />
                    ))}
                </div>
                <ul className="mt-4 space-y-2">
                    {rows.map((r, i) => (
                        <motion.li key={r.label} animate={{ opacity: i < shown ? 1 : 0.15, x: i < shown ? 0 : 8 }} transition={{ duration: 0.35 }}
                            className="flex items-center gap-3 rounded-2xl bg-white/[0.05] px-3 py-2.5 ring-1 ring-white/10">
                            <span className="flex h-9 w-9 items-center justify-center rounded-xl text-white" style={{ background: r.color }}><r.icon className="h-4 w-4" /></span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-bold">{r.label}</span>
                                <span className="flex items-center gap-1.5 text-[11px] text-slate-400"><span className="h-1.5 w-1.5 rounded-full" style={{ background: r.dot }} />{r.state}</span>
                            </span>
                            <span className="text-sm font-black tabular-nums text-slate-200">× {r.qty}</span>
                        </motion.li>
                    ))}
                </ul>
                <div className="mt-5 flex items-center gap-1.5">
                    {stages.map((s, i) => (
                        <div key={s} className="flex-1">
                            <div className="h-1 overflow-hidden rounded-full bg-white/10">
                                <motion.div className="h-full rounded-full bg-emerald-400" animate={{ width: shown >= rows.length && i <= stage ? '100%' : '0%' }} transition={{ duration: 0.4 }} />
                            </div>
                            <p className={`mt-1.5 text-center text-[10px] font-bold ${shown >= rows.length && i <= stage ? 'text-emerald-300' : 'text-slate-500'}`}>{s}</p>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

function SectionTitle({ kicker, title, note }: { kicker: string; title: string; note?: string }) {
    return (
        <motion.div {...rise()} className="mx-auto mb-10 max-w-2xl text-center">
            <p className="text-xs font-black uppercase tracking-[0.25em] text-emerald-600 dark:text-emerald-400">{kicker}</p>
            <h2 className="mt-3 text-3xl font-black tracking-tight md:text-5xl">{title}</h2>
            {note && <p className="mt-4 text-muted-foreground">{note}</p>}
        </motion.div>
    );
}

/** The deal's stages, stepped through by tap or on their own every few seconds until someone picks one. */
function Process() {
    const [at, setAt] = useState(0);
    const [held, setHeld] = useState(false);
    useEffect(() => {
        if (held) return;
        if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const t = setInterval(() => setAt(a => (a + 1) % STEPS.length), 3800);
        return () => clearInterval(t);
    }, [held]);
    const step = STEPS[at]!;
    return (
        <section>
            <SectionTitle kicker="Simple from start to finish" title="How a bulk deal runs" />
            <motion.div {...rise(1)} className="grid gap-6 rounded-[2rem] border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-white/[0.03] md:grid-cols-[1fr_1.2fr] md:p-6">
                <ol className="space-y-1.5" role="tablist" aria-label="Steps">
                    {STEPS.map((s, i) => (
                        <li key={s.title}>
                            <button type="button" role="tab" aria-selected={at === i} onClick={() => { setAt(i); setHeld(true); }}
                                className={`relative flex w-full items-center gap-4 overflow-hidden rounded-2xl px-4 py-3.5 text-left transition ${at === i ? 'bg-slate-900 text-white shadow-lg dark:bg-white dark:text-slate-900' : 'hover:bg-accent'}`}>
                                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${at === i ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-600 dark:bg-white/[0.06] dark:text-slate-300'}`}>
                                    <s.icon className="h-5 w-5" />
                                </span>
                                <span>
                                    <span className={`block text-[10px] font-black tracking-[0.2em] ${at === i ? 'text-emerald-300 dark:text-emerald-600' : 'text-muted-foreground'}`}>STEP {i + 1}</span>
                                    <span className="block font-black">{s.title}</span>
                                </span>
                                {at === i && !held && (
                                    <motion.span key={`bar-${at}`} className="absolute bottom-0 left-0 h-0.5 bg-emerald-400" initial={{ width: 0 }} animate={{ width: '100%' }} transition={{ duration: 3.8, ease: 'linear' }} />
                                )}
                            </button>
                        </li>
                    ))}
                </ol>
                <div className="relative flex min-h-[260px] items-center overflow-hidden rounded-[1.5rem] bg-[#070b14] p-8 text-white">
                    <GridGlow />
                    <AnimatePresence mode="wait">
                        <motion.div key={at} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.3 }} className="relative" role="tabpanel">
                            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-xl shadow-emerald-500/30">
                                <step.icon className="h-8 w-8" />
                            </span>
                            <p className="mt-6 text-xs font-black tracking-[0.25em] text-emerald-300">STEP {at + 1} OF {STEPS.length}</p>
                            <h3 className="mt-2 text-3xl font-black tracking-tight">{step.title}</h3>
                            <p className="mt-3 max-w-md text-slate-300">{step.detail}</p>
                        </motion.div>
                    </AnimatePresence>
                </div>
            </motion.div>
        </section>
    );
}

function Questions() {
    const [open, setOpen] = useState<number | null>(0);
    return (
        <section>
            <SectionTitle kicker="Good to know" title="Questions businesses ask" />
            <div className="mx-auto max-w-3xl divide-y divide-slate-200 overflow-hidden rounded-[1.75rem] border border-slate-200 bg-white shadow-sm dark:divide-white/10 dark:border-white/10 dark:bg-white/[0.03]">
                {FAQ.map((f, i) => (
                    <div key={f.q}>
                        <button type="button" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}
                            className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left font-black transition hover:bg-accent/50">
                            {f.q}
                            <ChevronDown className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform ${open === i ? 'rotate-180' : ''}`} />
                        </button>
                        <AnimatePresence initial={false}>
                            {open === i && (
                                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden">
                                    <p className="px-6 pb-5 text-muted-foreground">{f.a}</p>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                ))}
            </div>
        </section>
    );
}
