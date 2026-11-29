// The asset console's lot (components/business/AssetConsole.tsx): what a company lists, and what the dashboard works
// out from it. A line is either an exact catalog model (its "up to" value is the catalog's max value for a working,
// flawless unit, the same "up to" the sell pages show) or just a device type ("40 monitors"), priced on inspection.
// Nothing here invents a price: a line without a catalog value, or not in working condition, is "on inspection".

export type KindId = 'laptop' | 'desktop' | 'phone' | 'tablet' | 'display' | 'server' | 'accessory' | 'ewaste';
export type Condition = 'working' | 'repair' | 'scrap';

/** Device types in a fixed order: each keeps its colour (categorical slots 1–8, dark steps: the dashboard is dark). */
export const KINDS: { id: KindId; label: string; short: string; color: string }[] = [
    { id: 'laptop', label: 'Laptops', short: 'Laptop', color: '#3987e5' },
    { id: 'desktop', label: 'Desktops', short: 'Desktop', color: '#d95926' },
    { id: 'phone', label: 'Phones', short: 'Phone', color: '#199e70' },
    { id: 'tablet', label: 'Tablets', short: 'Tablet', color: '#c98500' },
    { id: 'display', label: 'Monitors & TVs', short: 'Monitor / TV', color: '#d55181' },
    { id: 'server', label: 'Servers & networking', short: 'Server / network', color: '#0ca30c' },
    { id: 'accessory', label: 'Accessories & other', short: 'Accessory', color: '#9085e9' },
    { id: 'ewaste', label: 'E-waste & scrap', short: 'E-waste', color: '#e66767' },
];
export const kindOf = (id: KindId) => KINDS.find(k => k.id === id)!;

/** Condition is a state, so it wears the status colours, always with its label. */
export const CONDITIONS: { id: Condition; label: string; color: string }[] = [
    { id: 'working', label: 'Working', color: '#0ca30c' },
    { id: 'repair', label: 'Needs repair', color: '#fab219' },
    { id: 'scrap', label: 'Dead / scrap', color: '#d03b3b' },
];
export const conditionOf = (id: Condition) => CONDITIONS.find(c => c.id === id)!;

/** The catalog category a model is stored under → the console's device type. */
export function kindForCategory(category: string | null | undefined): KindId {
    switch ((category ?? '').toLowerCase()) {
        case 'laptop': return 'laptop';
        case 'desktop': return 'desktop';
        case 'smartphone': case 'mobile': return 'phone';
        case 'tablet': case 'ipad': return 'tablet';
        case 'tv': case 'smarttv': case 'monitor': return 'display';
        default: return 'accessory'; // watches, earbuds, cameras, consoles
    }
}

export interface LotLine {
    id: string;
    kind: KindId;
    /** "ThinkPad E14" for a catalog model; empty for a device type line. */
    model: string;
    brand: string;
    modelId?: string;
    img?: string;
    variants?: { id: string; name: string; price: number }[];
    variantId?: string;
    qty: number;
    condition: Condition;
}

export interface Company {
    company: string;
    contact: string;
    phone: string;
    email: string;
    city: string;
    pickupFrom: string;
}

export const EMPTY_COMPANY: Company = { company: '', contact: '', phone: '', email: '', city: '', pickupFrom: '' };

export const MAX_QTY = 9999;
export const clampQty = (n: number) => Math.max(1, Math.min(MAX_QTY, Math.round(Number.isFinite(n) ? n : 1)));

export function variantOf(line: LotLine) {
    return line.variants?.find(v => v.id === line.variantId) ?? line.variants?.[0];
}

/** The catalog "up to" value of one unit, when the line has one and is in working condition. */
export function unitValue(line: LotLine): number | null {
    const v = variantOf(line);
    return line.condition === 'working' && v && v.price > 0 ? v.price : null;
}

export function lineValue(line: LotLine): number | null {
    const u = unitValue(line);
    return u === null ? null : u * line.qty;
}

export function lineTitle(line: LotLine): string {
    if (!line.model) return kindOf(line.kind).label;
    const b = line.brand.trim();
    const m = line.model.trim();
    return !b || m.toLowerCase().startsWith(`${b.toLowerCase()} `) ? m : `${b} ${m}`;
}

export function lineDetail(line: LotLine): string {
    const v = variantOf(line);
    return line.model ? (v && v.name.toLowerCase() !== 'no variant' ? v.name : 'Standard') : 'Any brand or model';
}

export interface LotSummary {
    units: number;
    lines: number;
    upTo: number;
    pricedUnits: number;
    inspectionUnits: number;
    byKind: { id: KindId; label: string; color: string; units: number }[];
    byCondition: { id: Condition; label: string; color: string; units: number }[];
    top: { line: LotLine; value: number }[];
}

export function summarise(lines: LotLine[]): LotSummary {
    let units = 0, upTo = 0, pricedUnits = 0;
    const kinds = new Map<KindId, number>();
    const conds = new Map<Condition, number>();
    const top: { line: LotLine; value: number }[] = [];
    for (const l of lines) {
        units += l.qty;
        kinds.set(l.kind, (kinds.get(l.kind) ?? 0) + l.qty);
        conds.set(l.condition, (conds.get(l.condition) ?? 0) + l.qty);
        const v = lineValue(l);
        if (v !== null) {
            upTo += v;
            pricedUnits += l.qty;
            top.push({ line: l, value: v });
        }
    }
    top.sort((a, b) => b.value - a.value);
    return {
        units, lines: lines.length, upTo, pricedUnits, inspectionUnits: units - pricedUnits,
        byKind: KINDS.filter(k => kinds.has(k.id)).map(k => ({ id: k.id, label: k.label, color: k.color, units: kinds.get(k.id)! })),
        byCondition: CONDITIONS.filter(c => conds.has(c.id)).map(c => ({ id: c.id, label: c.label, color: c.color, units: conds.get(c.id)! })),
        top: top.slice(0, 3),
    };
}

export const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** The lot as plain text, for WhatsApp, email and the clipboard. */
export function lotText(lines: LotLine[], company: Company): string {
    const s = summarise(lines);
    const who = [
        company.company && `Company: ${company.company}`,
        company.contact && `Contact: ${company.contact}`,
        company.phone && `Phone: ${company.phone}`,
        company.email && `Email: ${company.email}`,
        company.city && `Location: ${company.city}`,
        company.pickupFrom && `Pickup from: ${company.pickupFrom}`,
    ].filter(Boolean);
    const items = lines.map((l, i) => {
        const v = lineValue(l);
        return `${i + 1}. ${lineTitle(l)} (${lineDetail(l)}) × ${l.qty}, ${conditionOf(l.condition).label}${v !== null ? `, up to ${inr(v)}` : ', on inspection'}`;
    });
    return [
        'Hi Fonzkart, we would like a quote for this IT asset lot.',
        ...(who.length ? ['', ...who] : []),
        '',
        `Assets (${s.units} units):`,
        ...items,
        '',
        s.pricedUnits ? `Catalog value: up to ${inr(s.upTo)} for ${s.pricedUnits} working units` : '',
        s.inspectionUnits ? `${s.inspectionUnits} units to be priced on inspection` : '',
    ].join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** The lot as a CSV sheet (one row a line), for the company's own records or procurement system. */
export function lotCsv(lines: LotLine[]): string {
    const cell = (v: string | number) => {
        const s = String(v);
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = [['Device type', 'Device', 'Variant', 'Condition', 'Quantity', 'Up to per unit (INR)', 'Up to total (INR)']];
    for (const l of lines) {
        const u = unitValue(l);
        rows.push([kindOf(l.kind).label, lineTitle(l), lineDetail(l), conditionOf(l.condition).label, String(l.qty),
            u === null ? 'On inspection' : String(u), u === null ? 'On inspection' : String(u * l.qty)]);
    }
    return rows.map(r => r.map(cell).join(',')).join('\r\n');
}

/** Sample lots to start from: device types only, so every figure stays honest (they are priced on inspection). */
export const SAMPLES: { id: string; title: string; note: string; lines: { kind: KindId; qty: number; condition: Condition }[] }[] = [
    {
        id: 'office', title: 'Office refresh', note: 'Laptops, monitors and a few dead desktops',
        lines: [{ kind: 'laptop', qty: 40, condition: 'working' }, { kind: 'display', qty: 40, condition: 'working' },
            { kind: 'desktop', qty: 12, condition: 'scrap' }, { kind: 'accessory', qty: 60, condition: 'working' }],
    },
    {
        id: 'phones', title: 'Phone fleet', note: 'Company phones and tablets',
        lines: [{ kind: 'phone', qty: 120, condition: 'working' }, { kind: 'phone', qty: 18, condition: 'repair' },
            { kind: 'tablet', qty: 25, condition: 'working' }],
    },
    {
        id: 'clearout', title: 'Server room clear-out', note: 'Racks, switches and e-waste',
        lines: [{ kind: 'server', qty: 14, condition: 'working' }, { kind: 'server', qty: 22, condition: 'scrap' },
            { kind: 'ewaste', qty: 300, condition: 'scrap' }],
    },
];
