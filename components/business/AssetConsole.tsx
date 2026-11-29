'use client';

// The asset console on /bulk: a company builds its lot (exact catalog models or just device types, with quantity and
// condition) and a live dashboard shows what it adds up to: units, the catalog "up to" value of the working catalogued
// units, the device and condition mix, the most valuable lines. The lot then goes to the business team by WhatsApp or
// email, or downloads as a CSV. The draft stays in this browser (localStorage) until it is sent or cleared; nothing is
// sent anywhere until the company presses a send button. The figures and wording follow components/business/bulk-lot.ts.
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
    Check, ClipboardCopy, Download, Headphones, Laptop, Loader2, Mail, MessageCircle, Minus, Monitor, Plus, Recycle,
    RotateCcw, Search, Server, Smartphone, Sparkles, Tablet, Trash2, Tv, X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { fetchBrands, fetchVariants, searchGlobalModels } from '@/actions/catalog';
import {
    clampQty, CONDITIONS, EMPTY_COMPANY, inr, KINDS, kindForCategory, kindOf, lineDetail, lineTitle, lineValue, lotCsv,
    lotText, SAMPLES, summarise, unitValue, variantOf,
    type Company, type Condition, type KindId, type LotLine, type LotSummary,
} from './bulk-lot';

const BUSINESS = { whatsapp: '919060336060', email: 'connect@fonzkart.in' };
const STORE = 'fz-bulk-lot-v1';

const ICONS: Record<KindId, LucideIcon> = {
    laptop: Laptop, desktop: Monitor, phone: Smartphone, tablet: Tablet, display: Tv, server: Server, accessory: Headphones, ewaste: Recycle,
};

type Found = { id: string; name: string; brandId: string; brand: string; img?: string; category?: string };

let seq = 0;
const newId = () => `l${Date.now().toString(36)}${(seq++).toString(36)}`;

function readDraft(): { lines: LotLine[]; company: Company } | null {
    try {
        const raw = localStorage.getItem(STORE);
        if (!raw) return null;
        const d = JSON.parse(raw);
        if (!Array.isArray(d?.lines)) return null;
        const lines = (d.lines as LotLine[]).filter(l => l && KINDS.some(k => k.id === l.kind)).map(l => ({ ...l, qty: clampQty(l.qty) }));
        return { lines, company: { ...EMPTY_COMPANY, ...(d.company ?? {}) } };
    } catch {
        return null;
    }
}

function saveDraft(lines: LotLine[], company: Company) {
    try {
        localStorage.setItem(STORE, JSON.stringify({ lines, company }));
    } catch { /* private window: the draft just isn't kept */ }
}

/** A number that glides to its new value (instantly with reduced motion). */
function useCountUp(value: number) {
    const [shown, setShown] = useState(value);
    const from = useRef(value);
    useEffect(() => {
        const start = from.current;
        if (start === value) return;
        if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
            from.current = value;
            setShown(value);
            return;
        }
        let raf = 0;
        const t0 = performance.now();
        const tick = (t: number) => {
            const p = Math.max(0, Math.min(1, (t - t0) / 650)); // a frame can be stamped before t0
            const v = start + (value - start) * (1 - Math.pow(1 - p, 3));
            from.current = v;
            setShown(v);
            if (p < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [value]);
    return shown;
}

export function AssetConsole() {
    const [lines, setLines] = useState<LotLine[]>([]);
    const [company, setCompany] = useState<Company>(EMPTY_COMPANY);
    const [loaded, setLoaded] = useState(false);
    const [undo, setUndo] = useState<LotLine[] | null>(null);
    const [flash, setFlash] = useState<string | null>(null);
    const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        const d = readDraft();
        if (d) {
            setLines(d.lines);
            setCompany(d.company);
        }
        setLoaded(true);
    }, []);
    useEffect(() => {
        if (loaded) saveDraft(lines, company);
    }, [lines, company, loaded]);

    const say = useCallback((text: string) => {
        setFlash(text);
        if (flashTimer.current) clearTimeout(flashTimer.current);
        flashTimer.current = setTimeout(() => setFlash(null), 2600);
    }, []);

    const add = useCallback((line: Omit<LotLine, 'id'>) => {
        setLines(ls => [{ ...line, id: newId() }, ...ls]);
        setUndo(null);
    }, []);
    const update = useCallback((id: string, patch: Partial<LotLine>) => {
        setLines(ls => ls.map(l => (l.id === id ? { ...l, ...patch } : l)));
    }, []);
    const remove = useCallback((id: string) => setLines(ls => ls.filter(l => l.id !== id)), []);
    const clear = () => {
        setUndo(lines);
        setLines([]);
    };
    const loadSample = (id: string) => {
        const s = SAMPLES.find(x => x.id === id);
        if (!s) return;
        setLines(s.lines.map(l => ({ ...l, id: newId(), model: '', brand: '' })));
        setUndo(null);
        say(`${s.title} loaded. Swap in your exact models for catalog prices.`);
    };

    const summary = useMemo(() => summarise(lines), [lines]);

    return (
        <div className="relative overflow-clip rounded-[2rem] border border-slate-200/80 bg-white/80 shadow-[0_40px_120px_-40px_rgba(15,23,42,0.35)] backdrop-blur dark:border-white/10 dark:bg-white/[0.03]">
            {/* Window bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-slate-50/80 px-5 py-3 dark:border-white/10 dark:bg-white/[0.03]">
                <div className="flex items-center gap-3">
                    <span className="flex gap-1.5" aria-hidden>
                        <span className="h-3 w-3 rounded-full bg-[#ff5f57]" /><span className="h-3 w-3 rounded-full bg-[#febc2e]" /><span className="h-3 w-3 rounded-full bg-[#28c840]" />
                    </span>
                    <span className="text-sm font-black tracking-tight">Asset console</span>
                    <span className="hidden rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300 sm:inline">
                        {summary.units ? `${summary.units.toLocaleString('en-IN')} units · ${summary.lines} line${summary.lines === 1 ? '' : 's'}` : 'New lot'}
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    {undo ? (
                        <button type="button" onClick={() => { setLines(undo); setUndo(null); }}
                            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold hover:bg-accent">
                            <RotateCcw className="h-3.5 w-3.5" /> Undo clear
                        </button>
                    ) : lines.length > 0 && (
                        <button type="button" onClick={clear}
                            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold text-muted-foreground hover:bg-accent hover:text-foreground">
                            <Trash2 className="h-3.5 w-3.5" /> Clear lot
                        </button>
                    )}
                </div>
            </div>

            <div className="grid gap-6 p-4 md:p-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                {/* 1 · Add devices and the lines */}
                <div className="min-w-0 space-y-4 lg:col-start-1 lg:row-start-1">
                    <StepLabel n={1} title="Add your devices" note="Exact models get our catalog price; device types are priced on inspection." />
                    <AddDevices onAdd={add} onAdded={say} />
                    <AnimatePresence initial={false}>
                        {flash && (
                            <motion.p key={flash} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                                className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300" role="status">
                                <Check className="h-4 w-4 shrink-0" /> {flash}
                            </motion.p>
                        )}
                    </AnimatePresence>
                    {lines.length === 0 ? (
                        <EmptyLot onSample={loadSample} />
                    ) : (
                        <ul className="space-y-3">
                            <AnimatePresence initial={false}>
                                {lines.map(l => (
                                    <motion.li key={l.id} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 24 }}
                                        transition={{ duration: 0.22 }}>
                                        <LineCard line={l} onChange={p => update(l.id, p)} onRemove={() => remove(l.id)} />
                                    </motion.li>
                                ))}
                            </AnimatePresence>
                        </ul>
                    )}
                </div>

                {/* 2 · The dashboard (beside the lines on large screens, below them on phones) */}
                <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
                    <div className="space-y-4 lg:sticky lg:top-24">
                        <StepLabel n={2} title="Review your lot" note="Updates as you go." />
                        <Dashboard summary={summary} />
                    </div>
                </div>

                {/* 3 · Send */}
                <div className="min-w-0 space-y-4 lg:col-start-1 lg:row-start-2">
                    <StepLabel n={3} title="Send for a quote" note="Goes straight to our business team. Nothing is sent until you press send." />
                    <SendLot lines={lines} company={company} onCompany={setCompany} onDone={say} />
                </div>
            </div>
        </div>
    );
}

function StepLabel({ n, title, note }: { n: number; title: string; note: string }) {
    return (
        <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-black text-white dark:bg-white dark:text-slate-900">{n}</span>
            <div>
                <p className="font-black leading-tight">{title}</p>
                <p className="text-xs text-muted-foreground">{note}</p>
            </div>
        </div>
    );
}

// ------------------------------------------------------------------------------------------------- adding devices

function AddDevices({ onAdd, onAdded }: { onAdd: (l: Omit<LotLine, 'id'>) => void; onAdded: (text: string) => void }) {
    const [query, setQuery] = useState('');
    const [found, setFound] = useState<Found[]>([]);
    const [searching, setSearching] = useState(false);
    const [picking, setPicking] = useState<string | null>(null);
    const [open, setOpen] = useState(false);
    const brandNames = useRef<Map<string, string> | null>(null);
    const box = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const q = query.trim();
        if (q.length < 2) {
            setFound([]);
            setSearching(false);
            return;
        }
        setSearching(true);
        let live = true;
        const t = setTimeout(async () => {
            try {
                if (!brandNames.current) {
                    const brands = await fetchBrands();
                    brandNames.current = new Map(brands.map(b => [b.id, b.name]));
                }
                const models = await searchGlobalModels(q);
                if (!live) return;
                setFound(models.slice(0, 8).map(m => ({
                    id: m.id, name: m.name, brandId: m.brandId, img: m.img ?? undefined, category: m.category ?? undefined,
                    brand: brandNames.current?.get(m.brandId) ?? m.brandId.charAt(0).toUpperCase() + m.brandId.slice(1),
                })));
                setOpen(true);
            } catch {
                if (live) setFound([]);
            } finally {
                if (live) setSearching(false);
            }
        }, 250);
        return () => { live = false; clearTimeout(t); };
    }, [query]);

    useEffect(() => {
        const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, []);

    const pick = async (m: Found) => {
        setPicking(m.id);
        try {
            const variants = (await fetchVariants(m.id))
                .map(v => ({ id: v.id, name: v.name, price: v.basePrice ?? 0 }))
                .sort((a, b) => a.price - b.price);
            onAdd({
                kind: kindForCategory(m.category), model: m.name, brand: m.brand, modelId: m.id, img: m.img,
                variants, variantId: variants[0]?.id, qty: 1, condition: 'working',
            });
            onAdded(`${lineTitle({ id: '', kind: 'phone', model: m.name, brand: m.brand, qty: 1, condition: 'working' })} added. Set the quantity and condition.`);
            setQuery('');
            setFound([]);
            setOpen(false);
        } finally {
            setPicking(null);
        }
    };

    const showList = open && query.trim().length >= 2;
    return (
        <div className="space-y-3">
            <div ref={box} className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                <input
                    value={query}
                    onChange={e => { setQuery(e.target.value); setOpen(true); }}
                    onFocus={() => setOpen(true)}
                    onKeyDown={e => { if (e.key === 'Escape') setOpen(false); if (e.key === 'Enter' && found[0]) { e.preventDefault(); void pick(found[0]); } }}
                    placeholder="Search a model: ThinkPad E14, MacBook Air, iPhone 13…"
                    aria-label="Search a device model"
                    className="h-14 w-full rounded-2xl border border-slate-200 bg-white pl-12 pr-12 text-[15px] font-semibold shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 dark:border-white/10 dark:bg-white/[0.04]"
                />
                {searching && <Loader2 className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 animate-spin text-muted-foreground" />}
                <AnimatePresence>
                    {showList && !searching && (
                        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                            className="absolute left-0 right-0 top-[calc(100%+8px)] z-30 overflow-hidden rounded-2xl border bg-popover shadow-2xl">
                            {found.length === 0 ? (
                                <p className="px-4 py-4 text-sm text-muted-foreground">No catalog model matches “{query.trim()}”. Add it by device type below: we price it on inspection.</p>
                            ) : (
                                <ul className="max-h-80 overflow-y-auto py-1">
                                    {found.map(m => {
                                        const kind = kindForCategory(m.category);
                                        return (
                                            <li key={m.id}>
                                                <button type="button" onClick={() => void pick(m)} disabled={!!picking}
                                                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-accent disabled:opacity-60">
                                                    <Thumb img={m.img} kind={kind} size={40} />
                                                    <span className="min-w-0 flex-1">
                                                        <span className="block truncate font-bold">{lineTitle({ id: '', kind, model: m.name, brand: m.brand, qty: 1, condition: 'working' })}</span>
                                                        <span className="block text-xs text-muted-foreground">{kindOf(kind).short}</span>
                                                    </span>
                                                    {picking === m.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4 text-emerald-600" />}
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
            <div>
                <p className="mb-2 text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">Or add by device type</p>
                <div className="flex flex-wrap gap-2">
                    {KINDS.map(k => {
                        const Icon = ICONS[k.id];
                        return (
                            <button key={k.id} type="button"
                                onClick={() => { onAdd({ kind: k.id, model: '', brand: '', qty: 10, condition: k.id === 'ewaste' ? 'scrap' : 'working' }); onAdded(`${k.label} added. Set how many you have.`); }}
                                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-sm font-bold shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md dark:border-white/10 dark:bg-white/[0.04]">
                                <Icon className="h-4 w-4 text-muted-foreground" /> {k.label}
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}

function Thumb({ img, kind, size }: { img?: string; kind: KindId; size: number }) {
    const [broken, setBroken] = useState(false);
    const Icon = ICONS[kind];
    return (
        <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 dark:bg-white/[0.06]" style={{ width: size, height: size }}>
            {img && !broken ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={img} alt="" className="h-full w-full object-contain p-1" onError={() => setBroken(true)} loading="lazy" />
            ) : (
                <Icon className="text-slate-500 dark:text-slate-300" style={{ width: size * 0.48, height: size * 0.48 }} />
            )}
        </span>
    );
}

function EmptyLot({ onSample }: { onSample: (id: string) => void }) {
    return (
        <div className="rounded-2xl border border-dashed border-slate-300 p-5 dark:border-white/15">
            <div className="flex items-center gap-2 font-black"><Sparkles className="h-4 w-4 text-emerald-600" /> Start from a sample lot</div>
            <p className="mt-1 text-sm text-muted-foreground">Load one and change it to match your stock, or add your own devices above.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {SAMPLES.map(s => (
                    <button key={s.id} type="button" onClick={() => onSample(s.id)}
                        className="group rounded-2xl border bg-background p-4 text-left transition hover:-translate-y-0.5 hover:border-emerald-500/50 hover:shadow-lg">
                        <div className="flex -space-x-2">
                            {[...new Set(s.lines.map(l => l.kind))].map(k => {
                                const Icon = ICONS[k];
                                return (
                                    <span key={k} className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-background bg-slate-900 text-white dark:bg-white dark:text-slate-900">
                                        <Icon className="h-4 w-4" />
                                    </span>
                                );
                            })}
                        </div>
                        <p className="mt-3 font-black">{s.title}</p>
                        <p className="text-xs text-muted-foreground">{s.note}</p>
                        <p className="mt-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                            {s.lines.reduce((n, l) => n + l.qty, 0).toLocaleString('en-IN')} units →
                        </p>
                    </button>
                ))}
            </div>
        </div>
    );
}

// ------------------------------------------------------------------------------------------------- one line

function LineCard({ line, onChange, onRemove }: { line: LotLine; onChange: (p: Partial<LotLine>) => void; onRemove: () => void }) {
    const value = lineValue(line);
    const unit = unitValue(line);
    const variant = variantOf(line);
    const many = (line.variants?.length ?? 0) > 1;
    const priceless = !!line.model && !(variant && variant.price > 0);
    return (
        <div className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300 hover:shadow-md dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex items-start gap-3">
                <Thumb img={line.img} kind={line.kind} size={52} />
                <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <p className="truncate font-black leading-tight">{lineTitle(line)}</p>
                            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: kindOf(line.kind).color }} />
                                {kindOf(line.kind).short}
                                {!many && <> · {lineDetail(line)}</>}
                            </p>
                        </div>
                        <div className="shrink-0 text-right">
                            {value !== null ? (
                                <>
                                    <p className="font-black tabular-nums">up to {inr(value)}</p>
                                    <p className="text-[11px] text-muted-foreground tabular-nums">{inr(unit!)} each</p>
                                </>
                            ) : (
                                <>
                                    <p className="text-sm font-bold text-muted-foreground">On inspection</p>
                                    <p className="text-[11px] text-muted-foreground">
                                        {line.model ? (priceless ? 'Not in our price list yet' : 'Priced after a look') : 'Add the model for a price'}
                                    </p>
                                </>
                            )}
                        </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                        <div role="radiogroup" aria-label="Condition" className="inline-flex rounded-full bg-slate-100 p-1 dark:bg-white/[0.06]">
                            {CONDITIONS.map(c => (
                                <button key={c.id} type="button" role="radio" aria-checked={line.condition === c.id}
                                    onClick={() => onChange({ condition: c.id as Condition })}
                                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold transition ${line.condition === c.id
                                        ? 'bg-white text-foreground shadow-sm dark:bg-slate-900'
                                        : 'text-muted-foreground hover:text-foreground'}`}>
                                    <span className="h-2 w-2 rounded-full" style={{ background: c.color }} /> {c.label}
                                </button>
                            ))}
                        </div>
                        <Qty value={line.qty} onChange={qty => onChange({ qty })} />
                        {many && (
                            <select value={line.variantId} onChange={e => onChange({ variantId: e.target.value })} aria-label="Variant"
                                className="h-8 max-w-[11rem] rounded-full border bg-background px-3 text-xs font-bold">
                                {line.variants!.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                            </select>
                        )}
                        <button type="button" onClick={onRemove} aria-label={`Remove ${lineTitle(line)}`}
                            className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10">
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

function Qty({ value, onChange }: { value: number; onChange: (n: number) => void }) {
    const [text, setText] = useState(String(value));
    useEffect(() => setText(String(value)), [value]);
    return (
        <div className="inline-flex h-8 items-center rounded-full border bg-background">
            <button type="button" onClick={() => onChange(clampQty(value - (value > 20 ? 5 : 1)))} aria-label="Fewer"
                className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:text-foreground disabled:opacity-40" disabled={value <= 1}>
                <Minus className="h-3.5 w-3.5" />
            </button>
            <input value={text} inputMode="numeric" aria-label="Quantity"
                onChange={e => { const t = e.target.value.replace(/\D/g, '').slice(0, 4); setText(t); if (t) onChange(clampQty(Number(t))); }}
                onBlur={() => setText(String(value))}
                className="w-12 bg-transparent text-center text-sm font-black tabular-nums outline-none" />
            <button type="button" onClick={() => onChange(clampQty(value + (value >= 20 ? 5 : 1)))} aria-label="More"
                className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:text-foreground">
                <Plus className="h-3.5 w-3.5" />
            </button>
        </div>
    );
}

// ------------------------------------------------------------------------------------------------- the dashboard

function Dashboard({ summary }: { summary: LotSummary }) {
    const upTo = useCountUp(summary.upTo);
    const units = useCountUp(summary.units);
    const working = summary.byCondition.find(c => c.id === 'working')?.units ?? 0;
    const workingShare = summary.units ? Math.round((working / summary.units) * 100) : 0;
    return (
        <div className="relative overflow-hidden rounded-[1.75rem] bg-[#0b1220] p-5 text-white shadow-2xl ring-1 ring-white/10 md:p-6">
            <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-emerald-500/20 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-sky-500/10 blur-3xl" />
            <div className="relative">
                <p className="text-[11px] font-black uppercase tracking-[0.2em] text-emerald-300/90">Catalog value</p>
                <p className="mt-1 text-4xl font-black tracking-tight tabular-nums md:text-5xl" aria-live="polite">
                    {summary.upTo > 0 ? <>up to {inr(upTo)}</> : <span className="text-white/40">₹ —</span>}
                </p>
                <p className="mt-1 text-sm text-slate-300">
                    {summary.units === 0
                        ? 'Add devices to see your lot take shape.'
                        : summary.pricedUnits
                            ? `${summary.pricedUnits.toLocaleString('en-IN')} working unit${summary.pricedUnits === 1 ? '' : 's'} at catalog prices${summary.inspectionUnits ? `, ${summary.inspectionUnits.toLocaleString('en-IN')} more priced on inspection` : ''}.`
                            : 'Everything here is priced on inspection. Add exact models for catalog prices.'}
                </p>

                <div className="mt-5 grid grid-cols-3 gap-2">
                    <Kpi label="Units" value={Math.round(units).toLocaleString('en-IN')} />
                    <Kpi label="Device types" value={String(summary.byKind.length)} />
                    <Kpi label="Working" value={summary.units ? `${workingShare}%` : '—'} />
                </div>

                <div className="mt-6">
                    <p className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-400">Device mix</p>
                    <MixBar items={summary.byKind} total={summary.units} />
                </div>

                <div className="mt-6 grid items-center gap-4 sm:grid-cols-[auto_1fr]">
                    <ConditionRing items={summary.byCondition} total={summary.units} />
                    <div>
                        <p className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-400">Condition</p>
                        <ul className="mt-2 space-y-1.5">
                            {CONDITIONS.map(c => {
                                const n = summary.byCondition.find(x => x.id === c.id)?.units ?? 0;
                                return (
                                    <li key={c.id} className="flex items-center justify-between gap-3 text-sm">
                                        <span className="flex items-center gap-2 text-slate-200"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />{c.label}</span>
                                        <span className="tabular-nums text-slate-300">{n.toLocaleString('en-IN')}{summary.units ? ` · ${Math.round((n / summary.units) * 100)}%` : ''}</span>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                </div>

                {summary.top.length > 0 && (
                    <div className="mt-6">
                        <p className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-400">Most valuable lines</p>
                        <ul className="mt-2 divide-y divide-white/10">
                            {summary.top.map(t => (
                                <li key={t.line.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                                    <span className="min-w-0 truncate text-slate-200">{lineTitle(t.line)} <span className="text-slate-400">× {t.line.qty}</span></span>
                                    <span className="shrink-0 font-bold tabular-nums">{inr(t.value)}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                <p className="mt-6 rounded-xl bg-white/5 px-3 py-2.5 text-[11px] leading-relaxed text-slate-400">
                    “Up to” is the most we pay for a working unit of that exact model in top condition, from our live price list. Our team confirms
                    the final price after checking the devices; anything without a catalog price, or not working, is priced on inspection.
                </p>
            </div>
        </div>
    );
}

function Kpi({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-2xl bg-white/[0.06] px-3 py-3 ring-1 ring-white/10">
            <p className="text-xl font-black tabular-nums">{value}</p>
            <p className="text-[11px] font-semibold text-slate-400">{label}</p>
        </div>
    );
}

/** Units by device type: one stacked bar (2px gaps, rounded ends), a caption that follows the hovered segment, a legend. */
function MixBar({ items, total }: { items: LotSummary['byKind']; total: number }) {
    const [hover, setHover] = useState<KindId | null>(null);
    const h = items.find(i => i.id === hover);
    const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
    return (
        <div className="mt-2">
            <p className="h-5 text-xs text-slate-300" aria-live="polite">
                {h ? <><span className="font-bold text-white">{h.label}</span> · {h.units.toLocaleString('en-IN')} units · {pct(h.units)}%</> : total ? 'Hover a segment for its share' : ''}
            </p>
            <div className="mt-1 flex h-3 w-full gap-[2px] overflow-hidden rounded-[4px] bg-white/5">
                {items.map(i => (
                    <motion.button key={i.id} type="button" layout aria-label={`${i.label}: ${i.units} units, ${pct(i.units)}%`}
                        onMouseEnter={() => setHover(i.id)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i.id)} onBlur={() => setHover(null)}
                        className="h-full first:rounded-l-[4px] last:rounded-r-[4px] focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                        style={{ width: `${(i.units / Math.max(total, 1)) * 100}%`, background: i.color, opacity: hover && hover !== i.id ? 0.45 : 1 }} />
                ))}
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">
                {items.map(i => (
                    <li key={i.id} className="flex items-center justify-between gap-2 text-xs"
                        onMouseEnter={() => setHover(i.id)} onMouseLeave={() => setHover(null)}>
                        <span className="flex min-w-0 items-center gap-2 text-slate-200"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: i.color }} /><span className="truncate">{i.label}</span></span>
                        <span className="tabular-nums text-slate-400">{i.units.toLocaleString('en-IN')}</span>
                    </li>
                ))}
                {items.length === 0 && <li className="col-span-2 text-xs text-slate-500">No devices yet.</li>}
            </ul>
        </div>
    );
}

/** Units by condition as a ring (2px gaps between arcs); the centre shows the hovered state, else the working share. */
function ConditionRing({ items, total }: { items: LotSummary['byCondition']; total: number }) {
    const [hover, setHover] = useState<Condition | null>(null);
    const R = 42;
    const C = 2 * Math.PI * R;
    const gap = items.length > 1 ? 2.5 : 0;
    let offset = 0;
    const h = items.find(i => i.id === hover);
    const working = items.find(i => i.id === 'working');
    const centre = h ?? working;
    return (
        <svg viewBox="0 0 120 120" className="h-32 w-32" role="img"
            aria-label={items.map(i => `${i.label} ${i.units}`).join(', ') || 'No devices yet'}>
            <circle cx="60" cy="60" r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="12" />
            <g transform="rotate(-90 60 60)">
                {total > 0 && items.map(i => {
                    const len = (i.units / total) * C;
                    const dash = Math.max(len - gap, 0.5);
                    const el = (
                        <circle key={i.id} cx="60" cy="60" r={R} fill="none" stroke={i.color} strokeWidth={hover === i.id ? 15 : 12}
                            strokeDasharray={`${dash} ${C}`} strokeDashoffset={-offset} strokeLinecap="butt"
                            style={{ transition: 'stroke-dasharray 0.5s ease, stroke-dashoffset 0.5s ease, stroke-width 0.15s', opacity: hover && hover !== i.id ? 0.45 : 1, cursor: 'pointer' }}
                            onMouseEnter={() => setHover(i.id)} onMouseLeave={() => setHover(null)} />
                    );
                    offset += len;
                    return el;
                })}
            </g>
            <text x="60" y="58" textAnchor="middle" className="fill-white" style={{ fontSize: 20, fontWeight: 900 }}>
                {total && centre ? `${Math.round((centre.units / total) * 100)}%` : '—'}
            </text>
            <text x="60" y="76" textAnchor="middle" className="fill-slate-400" style={{ fontSize: 9, fontWeight: 700 }}>
                {total && centre ? centre.label.toUpperCase() : 'NO DEVICES'}
            </text>
        </svg>
    );
}

// ------------------------------------------------------------------------------------------------- sending

function SendLot({ lines, company, onCompany, onDone }: {
    lines: LotLine[]; company: Company; onCompany: (c: Company) => void; onDone: (text: string) => void;
}) {
    const empty = lines.length === 0;
    const set = (k: keyof Company) => (e: ChangeEvent<HTMLInputElement>) => onCompany({ ...company, [k]: e.target.value });
    const text = () => lotText(lines, company);
    const whatsapp = () => window.open(`https://wa.me/${BUSINESS.whatsapp}?text=${encodeURIComponent(text())}`, '_blank', 'noopener,noreferrer');
    const email = () => {
        const subject = `IT asset lot${company.company ? ` – ${company.company}` : ''}`;
        window.location.href = `mailto:${BUSINESS.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text())}`;
    };
    const csv = () => {
        const blob = new Blob([lotCsv(lines)], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `fonzkart-asset-lot${company.company ? `-${company.company.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}` : ''}.csv`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        onDone('Your lot is downloaded as a CSV sheet.');
    };
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(text());
            onDone('Lot copied. Paste it into an email or chat.');
        } catch {
            onDone('Copying is blocked in this browser. Use WhatsApp or email instead.');
        }
    };
    const field = 'h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 dark:border-white/10 dark:bg-white/[0.04]';
    return (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-white/[0.03] md:p-5">
            <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Company"><input className={field} value={company.company} onChange={set('company')} placeholder="Company name" autoComplete="organization" /></Field>
                <Field label="Your name"><input className={field} value={company.contact} onChange={set('contact')} placeholder="Contact person" autoComplete="name" /></Field>
                <Field label="Phone"><input className={field} value={company.phone} onChange={set('phone')} placeholder="Mobile number" inputMode="tel" autoComplete="tel" /></Field>
                <Field label="Work email"><input className={field} value={company.email} onChange={set('email')} placeholder="name@company.com" type="email" autoComplete="email" /></Field>
                <Field label="Pickup location"><input className={field} value={company.city} onChange={set('city')} placeholder="Area, city" autoComplete="address-level2" /></Field>
                <Field label="Pickup from"><input className={field} value={company.pickupFrom} onChange={set('pickupFrom')} type="date" /></Field>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <button type="button" onClick={whatsapp} disabled={empty}
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 font-black text-white shadow-lg shadow-emerald-600/25 transition hover:-translate-y-0.5 hover:bg-emerald-700 disabled:pointer-events-none disabled:opacity-40">
                    <MessageCircle className="h-5 w-5" /> Send on WhatsApp
                </button>
                <button type="button" onClick={email} disabled={empty}
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 font-black text-white transition hover:-translate-y-0.5 hover:bg-slate-800 disabled:pointer-events-none disabled:opacity-40 dark:bg-white dark:text-slate-900">
                    <Mail className="h-5 w-5" /> Email the lot
                </button>
                <button type="button" onClick={csv} disabled={empty}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-bold transition hover:bg-accent disabled:pointer-events-none disabled:opacity-40">
                    <Download className="h-4 w-4" /> Download CSV
                </button>
                <button type="button" onClick={() => void copy()} disabled={empty}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-bold transition hover:bg-accent disabled:pointer-events-none disabled:opacity-40">
                    <ClipboardCopy className="h-4 w-4" /> Copy as text
                </button>
            </div>
            <p className="mt-3 text-[11px] text-muted-foreground">
                {empty ? 'Add at least one device to send your lot.' : 'Your lot and details stay in this browser until you send them.'}
            </p>
        </div>
    );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
    return (
        <label className="block space-y-1.5">
            <span className="text-[11px] font-black uppercase tracking-[0.14em] text-muted-foreground">{label}</span>
            {children}
        </label>
    );
}

export default AssetConsole;
