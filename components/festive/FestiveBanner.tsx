'use client';

// The greeting at the top of the home page while a festive theme is on, with the same decorations as the Customer app:
// the Ashoka Chakra and tricolour ribbon for the national days (kites on Independence Day), lights and a diya for
// Diwali, the crescent and a lantern for Eid, snow and a tree for Christmas, and for Winter a night scene: a faint
// aurora over the stars and the moon, quiet snow falling in depth, hills and pines with a cabin
// whose window glows and chimney smokes, and icicles hanging under the banner. New Year's night is in ./NewYear.tsx.
// The tricolour is a ribbon, never the flag.
import dynamic from 'next/dynamic';
import type { CSSProperties, ReactNode } from 'react';
import { festiveGreeting } from '@/lib/festive';
import { useFestive } from './festive-client';

const NewYearNight = dynamic(() => import('./NewYear').then(m => m.NewYearNight), { ssr: false });

const SAFFRON = '#ff9933';
const INDIA_GREEN = '#138808';
const GOLD = '#fbbf24';

const timed = (t: number, extra: Record<string, string | number> = {}) => ({ '--t': `${t}s`, ...extra }) as CSSProperties;

function Twinkle({ t, delay = 0, children }: { t: number; delay?: number; children: ReactNode }) {
    return <span className="fz-twinkle inline-block" style={{ ...timed(t), animationDelay: `${delay}s` }}>{children}</span>;
}

function Sway({ t, degrees, children }: { t: number; degrees: number; children: ReactNode }) {
    return <span className="fz-sway inline-block" style={timed(t, { '--sway': `${degrees}deg` })}>{children}</span>;
}

function Star({ size, color }: { size: number; color: string }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24">
            <path d="M12 1.5c.9 6.3 3.2 9 10.5 10.5-7.3 1.5-9.6 4.2-10.5 10.5-.9-6.3-3.2-9-10.5-10.5C8.8 10.500 11.100 7.800 12 1.500z" fill={color} />
        </svg>
    );
}

function Chakra() {
    return (
        <svg className="fz-turn absolute -bottom-14 -right-10" width={150} height={150} viewBox="0 0 100 100" stroke="rgba(255,255,255,0.2)" fill="none">
            <circle cx={50} cy={50} r={46} strokeWidth={5} />
            <circle cx={50} cy={50} r={8} fill="rgba(255,255,255,0.2)" />
            {Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 12).map(a => (
                <line key={a} x1={50} y1={50} x2={(50 + Math.cos(a) * 46).toFixed(2)} y2={(50 + Math.sin(a) * 46).toFixed(2)} strokeWidth={2} />
            ))}
        </svg>
    );
}

function Kite({ color, edge }: { color: string; edge: string }) {
    return (
        <svg width={24} height={41} viewBox="0 0 34 58">
            <path d="M17 1 33 19 17 39 1 19z" fill={color} stroke={edge} strokeWidth={1.2} />
            <path d="M17 1v38M1 19h32" stroke={edge} strokeWidth={0.8} />
            <path d="M17 39c-5 4 5 7 0 11s4 5 2 7" stroke={edge} strokeWidth={1.2} fill="none" />
        </svg>
    );
}

function NationalDay({ kites }: { kites?: boolean }) {
    return (
        <>
            <Chakra />
            <div className="absolute right-6 top-4 flex items-start gap-4 md:right-28">
                {kites ? (
                    <>
                        <Sway t={1.8} degrees={9}><Kite color="#ffffff" edge={INDIA_GREEN} /></Sway>
                        <Sway t={2.2} degrees={11}><Kite color={INDIA_GREEN} edge="#ffffff" /></Sway>
                    </>
                ) : (
                    <>
                        <Twinkle t={1.1}><Star size={16} color={SAFFRON} /></Twinkle>
                        <Twinkle t={1.4} delay={0.5}><Star size={12} color="#ffffff" /></Twinkle>
                        <Twinkle t={1.25} delay={0.9}><Star size={15} color="#7ee07a" /></Twinkle>
                    </>
                )}
            </div>
            <div className="absolute inset-x-0 bottom-0">
                <div className="h-[3px]" style={{ background: SAFFRON }} />
                <div className="h-[3px] bg-white" />
                <div className="h-[3px]" style={{ background: INDIA_GREEN }} />
            </div>
        </>
    );
}

const LIGHTS = [GOLD, '#fb7185', '#fde68a', '#f97316', GOLD, '#fb7185', '#fde68a', '#f97316', GOLD, '#fb7185'];

function Diwali() {
    return (
        <>
            {LIGHTS.map((color, i) => (
                <span key={i} className="absolute" style={{ left: `${6 + i * 9.6}%`, top: 4 + (i % 2) * 5 }}>
                    <Twinkle t={0.8 + (i % 3) * 0.2} delay={(i % 4) * 0.3}>
                        <span className="block h-[7px] w-[7px] rounded-full" style={{ background: color, boxShadow: `0 0 8px ${color}` }} />
                    </Twinkle>
                </span>
            ))}
            <div className="absolute bottom-3 right-6 flex w-11 flex-col items-center md:right-28">
                <svg className="fz-flame -mb-1" width={18} height={24} viewBox="0 0 20 28">
                    <path d="M10 0c5 8 9 12 9 18a9 9 0 0 1-18 0c0-6 4-10 9-18z" fill={GOLD} />
                    <path d="M10 11c2.5 4 4 6 4 9a4 4 0 0 1-8 0c0-3 1.5-5 4-9z" fill="#fff7d6" />
                </svg>
                <svg width={44} height={18} viewBox="0 0 60 25">
                    <path d="M1 3c10 4 48 4 58 0-3 13-15 21-29 21S4 16 1 3z" fill="#c2570c" stroke="#fde68a" strokeWidth={1.4} />
                </svg>
            </div>
            <span className="absolute right-20 top-6 md:right-44"><Twinkle t={1}><Star size={15} color={GOLD} /></Twinkle></span>
        </>
    );
}

function Eid() {
    return (
        <div className="absolute right-6 top-4 flex items-start gap-5 md:right-28">
            <Sway t={1.9} degrees={6}>
                <svg width={30} height={46} viewBox="0 0 30 46">
                    <line x1={15} y1={0} x2={15} y2={4} stroke="#f2d98c" strokeWidth={1.2} />
                    <path d="M9 4h12l4 8v18l-4 8H9l-4-8V12z" fill="#0b6b5a" stroke="#f2d98c" strokeWidth={1.4} />
                    <rect x={12} y={14} width={6} height={14} rx={3} fill="#f2d98c" />
                    <path d="M15 38v8" stroke="#f2d98c" strokeWidth={1.4} />
                </svg>
            </Sway>
            <svg className="fz-bob" width={48} height={48} viewBox="0 0 48 48" fill="#f2d98c">
                <path d="M31 3a21 21 0 1 0 14 34A18 18 0 1 1 31 3z" />
                <path d="m37 13 1.8 4.2 4.6.4-3.500 3 1 4.500-3.900-2.400-3.900 2.400 1-4.500-3.500-3 4.600-.4z" />
            </svg>
        </div>
    );
}

const FLAKES: [number, number, number][] = [[4, 3, 0], [13, 5, 0.42], [22, 2.5, 0.7], [31, 4, 0.2], [40, 3, 0.86], [49, 5, 0.55], [58, 2.5, 0.1], [67, 4, 0.66], [76, 3, 0.33], [85, 5, 0.92], [94, 3, 0.48]];

function Christmas() {
    return (
        <>
            {FLAKES.map(([left, size, phase]) => (
                <span key={left} className="fz-fall absolute top-0 rounded-full bg-white/85" style={{ left: `${left}%`, width: size, height: size, animationDelay: `${-phase * 8}s` }} />
            ))}
            <svg className="absolute bottom-2 right-6 md:right-28" width={46} height={50} viewBox="0 0 48 52">
                <path d="M24 6 36 22h-6l9 12h-7l10 12H6l10-12H9l9-12h-6z" fill="#15803d" stroke="#bbf7d0" strokeWidth={1} />
                <rect x={21} y={46} width={6} height={6} fill="#7c2d12" />
                <circle cx={20} cy={24} r={1.8} fill={GOLD} />
                <circle cx={29} cy={33} r={1.8} fill="#fca5a5" />
                <circle cx={18} cy={40} r={1.8} fill={GOLD} />
                <circle cx={32} cy={42} r={1.8} fill="#ffffff" />
            </svg>
        </>
    );
}

// ---- Winter: a winter night, as in the Customer app (mobile/apps/customer/src/festive/Winter.tsx) ----

const TAU = Math.PI * 2;
const f1 = (n: number) => n.toFixed(1);

function random(seed: number) {
    let s = seed;
    return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

// The aurora: rays rising from a wavy lower edge over a soft haze, brightest at the edge, with brighter folds along it.
type Ray = { x: number; y: number; length: number; width: number; opacity: number };
type Edge = { seed: number; base: number; wave: [number, number, number, number]; reach: [number, number] };

function curtain({ seed, base, wave, reach }: Edge, fold: [number, number], haze = false): Ray[] {
    const next = random(seed);
    const rays: Ray[] = [];
    for (let x = -8; x < 408; x += haze ? 5 : 2.6 + next() * 2.2) {
        const u = x / 400;
        const y = base + wave[0] * Math.sin(TAU * u * wave[1] + seed) + wave[2] * Math.sin(TAU * u * wave[3] + seed * 2);
        const swell = 0.5 + 0.5 * Math.sin(TAU * u * 1.7 + seed * 3);
        const bright = 0.5 + 0.5 * Math.sin(TAU * u * fold[0] + fold[1]);
        if (haze) rays.push({ x, y: y + 2, length: (reach[0] + reach[1] * swell) * 1.1, width: 7, opacity: 0.08 + 0.14 * bright });
        else rays.push({ x, y, length: reach[0] + reach[1] * swell + next() * 10, width: 0.6 + next() * 1.4, opacity: (0.15 + 0.6 * bright) * (0.6 + 0.4 * next()) });
    }
    return rays;
}

const GREEN: Edge = { seed: 3, base: 80, wave: [9, 1.3, 4, 3.2], reach: [26, 30] };
const VIOLET: Edge = { seed: 7, base: 56, wave: [8, 1.1, 3, 2.6], reach: [18, 22] };
const ART = {
    green: curtain(GREEN, [4.3, 0]),
    greenShimmer: curtain(GREEN, [3.1, 2.2]),
    greenHaze: curtain(GREEN, [4.3, 0], true),
    violet: curtain(VIOLET, [3.6, 1]),
    violetHaze: curtain(VIOLET, [3.6, 1], true),
};
const GRADIENTS = {
    green: [[0, '#5eead4', 0.85], [0.1, '#34d399', 0.55], [0.45, '#22d3ee', 0.22], [0.8, '#a78bfa', 0.08], [1, '#a78bfa', 0]],
    violet: [[0, '#c4b5fd', 0.75], [0.15, '#a78bfa', 0.4], [0.6, '#f0abfc', 0.14], [1, '#f0abfc', 0]],
} as const;

function Curtain({ rays, tint, className = '', style }: { rays: Ray[]; tint: 'green' | 'violet'; className?: string; style?: CSSProperties }) {
    const id = `fz-aurora-${tint}`;
    return (
        <svg className={`absolute inset-0 h-full w-full ${className}`} style={style} viewBox="0 0 400 110" preserveAspectRatio="none" aria-hidden>
            <defs>
                <linearGradient id={id} x1="0" y1="1" x2="0" y2="0">
                    {GRADIENTS[tint].map(([at, color, alpha]) => <stop key={at} offset={at} stopColor={color} stopOpacity={alpha} />)}
                </linearGradient>
            </defs>
            {rays.map(r => <rect key={r.x} x={f1(r.x)} y={f1(r.y - r.length)} width={f1(r.width)} height={f1(r.length)} fill={`url(#${id})`} opacity={r.opacity.toFixed(2)} />)}
        </svg>
    );
}

function Aurora() {
    return (
        // only a faint glow (as in the Customer app), so the moon and the snow lead
        <div className="pointer-events-none absolute inset-x-0 -top-4 h-[116px] overflow-hidden opacity-30" aria-hidden>
            <div className="fz-curtain-b absolute inset-y-0 -left-[8%] w-[116%]">
                <Curtain rays={ART.violetHaze} tint="violet" />
                <Curtain rays={ART.violet} tint="violet" />
            </div>
            <div className="fz-curtain-a absolute inset-y-0 -left-[8%] w-[116%]">
                <Curtain rays={ART.greenHaze} tint="green" />
                <Curtain rays={ART.green} tint="green" />
                <Curtain rays={ART.greenShimmer} tint="green" className="fz-shimmer" />
            </div>
        </div>
    );
}

function Sparkle({ size, color }: { size: number; color: string }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24">
            <path d="M12 0c.8 7.2 4.8 11.2 12 12-7.2.8-11.2 4.8-12 12-.8-7.2-4.8-11.2-12-12C7.2 11.2 11.2 7.2 12 0z" fill={color} />
        </svg>
    );
}

function Pine({ size, ink }: { size: number; ink: string }) {
    return (
        <svg width={size * 0.66} height={size} viewBox="0 0 26 40" aria-hidden>
            <rect x={11.5} y={33} width={3} height={7} style={{ fill: ink }} />
            <path d="M13 0 21 12h-3.5l6 10h-4l6 11.5H.5L6.5 22h-4l6-10H5z" style={{ fill: ink }} />
            <path d="M13 0l4.2 6.3c-1.4-.8-2.4.4-4.2-.6-1.8 1-2.8-.2-4.2.6z" fill="#ffffff" />
            <path d="M8.8 12h8.4l2.8 4.6c-2-1-3.4.6-5.2-.4-1.8 1.1-3.6-.4-5.4.5-1.3-.6-2.4.3-3.7-.4z" fill="rgba(255,255,255,0.92)" />
            <path d="M6.5 22h13l3.7 6.2c-2.4-1.1-4.2.7-6.6-.4-2.2 1.2-4.4-.5-6.8.5-1.8-.8-3.2.4-5.1-.3z" fill="rgba(255,255,255,0.88)" />
        </svg>
    );
}

// The landscape's colours come from globals.css (light and dark); a CSS variable only works in style, not in an SVG attribute.
const PINE_INK = 'var(--fz-pine)';
const HILL_INK = 'var(--fz-hill)';

function Cabin() {
    return (
        <div className="relative h-[34px] w-11">
            {[0, 1, 2].map(i => (
                <span key={i} className="fz-smoke absolute left-7 -top-1 h-2 w-2 rounded-full bg-slate-200/70" style={{ animationDelay: `${-i * (5 / 3)}s` }} />
            ))}
            <svg width={44} height={34} viewBox="0 0 44 34" aria-hidden>
                <rect x={29} y={3} width={5} height={10} style={{ fill: PINE_INK }} />
                <rect x={28.2} y={1.6} width={6.6} height={2.6} rx={1.3} fill="#ffffff" />
                <path d="M4 16 22 3l18 13v18H4z" style={{ fill: PINE_INK }} />
                <path d="M1 17.5 22 2l21 15.5-1.6 2L22 5.8 2.6 19.5z" fill="#ffffff" />
                <path d="M2.6 19.5 22 5.8l19.4 13.7c-2.8-.6-4.8 1.4-7.4.4C31 21 28.8 18.6 26 19.6 23.4 20.7 21 18.3 18 19.5c-3 1.2-5-.8-8 .2-2.6.9-4.6-.8-7.4-.2z" fill="rgba(255,255,255,0.85)" />
            </svg>
            <span className="fz-glow absolute left-[9px] top-[21px] h-1.5 w-[7px] rounded-[1px] bg-amber-300" style={{ boxShadow: '0 0 8px rgba(251,191,36,0.95)' }} />
            <span className="fz-glow absolute left-[25px] top-[22px] h-3 w-1.5 rounded-t-[3px] bg-amber-400/55" />
        </div>
    );
}

function Landscape() {
    return (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16" aria-hidden>
            <svg className="absolute inset-0 h-full w-full" viewBox="0 0 400 64" preserveAspectRatio="none">
                <defs>
                    <linearGradient id="fz-winter-ground" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#ffffff" />
                        <stop offset="1" style={{ stopColor: 'var(--fz-snow-shade)' }} />
                    </linearGradient>
                </defs>
                <path d="M0 64V30C26 22 44 26 66 18S108 8 132 20 170 34 196 24 238 6 268 14 312 30 338 20 380 12 400 18V64Z" style={{ fill: HILL_INK }} />
                <path d="M0 30C26 22 44 26 66 18S108 8 132 20 170 34 196 24 238 6 268 14 312 30 338 20 380 12 400 18" stroke="rgba(186,230,253,0.35)" strokeWidth={1} fill="none" vectorEffect="non-scaling-stroke" />
                <path d="M0 64V46C24 40 52 44 84 41S140 36 176 42 236 48 270 42 330 36 362 40 392 43 400 42V64Z" fill="url(#fz-winter-ground)" />
                <path d="M0 64V54C40 51 74 55 120 53S196 50 240 54 330 57 372 53 396 52 400 53V64Z" fill="rgba(125,211,252,0.18)" />
            </svg>
            {([[38, 13], [41.5, 10], [56, 12], [60, 9]] as const).map(([left, size]) => (
                <span key={left} className="absolute bottom-[21px] opacity-75" style={{ left: `${left}%` }}><Pine size={size} ink={HILL_INK} /></span>
            ))}
            {([[1, 36, 13], [5, 28, 15], [9, 22, 16], [12.5, 16, 18]] as const).map(([left, size, bottom]) => (
                <span key={left} className="absolute" style={{ left: `${left}%`, bottom }}><Pine size={size} ink={PINE_INK} /></span>
            ))}
            <span className="absolute bottom-[15px] right-[11%]"><Cabin /></span>
            {([[22, 26, 15], [5, 38, 12], [1, 24, 14]] as const).map(([right, size, bottom]) => (
                <span key={right} className="absolute" style={{ right: `${right}%`, bottom }}><Pine size={size} ink={PINE_INK} /></span>
            ))}
        </div>
    );
}

// Icicles under the banner, a repeating row so they keep their shape at any width; two of them drip.
function Icicles() {
    const next = random(11);
    const tile: { x: number; length: number; width: number }[] = [];
    for (let x = 4; x < 116; x += 7 + next() * 9) {
        const long = next() < 0.22;
        tile.push({ x, length: long ? 13 + next() * 6 : 4 + next() * 7, width: long ? 5 + next() * 2 : 3 + next() * 2.5 });
    }
    const longest = tile.reduce((a, b) => (b.length > a.length ? b : a));
    return (
        <div className="pointer-events-none absolute inset-x-0 top-full z-10 h-5" aria-hidden>
            <svg className="h-full w-full" preserveAspectRatio="none">
                <defs>
                    <linearGradient id="fz-ice" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#ffffff" stopOpacity={0.98} />
                        <stop offset="0.55" stopColor="#bae6fd" stopOpacity={0.9} />
                        <stop offset="1" stopColor="#7dd3fc" stopOpacity={0.55} />
                    </linearGradient>
                    <pattern id="fz-icicles" width={120} height={20} patternUnits="userSpaceOnUse">
                        {tile.map(i => (
                            <g key={i.x}>
                                <path d={`M${f1(i.x - i.width / 2)} 0Q${f1(i.x - i.width / 4)} ${f1(i.length * 0.55)} ${f1(i.x)} ${f1(i.length)}Q${f1(i.x + i.width / 4)} ${f1(i.length * 0.55)} ${f1(i.x + i.width / 2)} 0Z`} fill="url(#fz-ice)" />
                                <line x1={f1(i.x - i.width * 0.18)} y1={1} x2={f1(i.x - 0.2)} y2={f1(i.length * 0.7)} stroke="rgba(255,255,255,0.9)" strokeWidth={0.7} strokeLinecap="round" />
                            </g>
                        ))}
                    </pattern>
                </defs>
                <rect width="100%" height="20" fill="url(#fz-icicles)" />
            </svg>
            {[1, 2].map(k => (
                <span key={k} className="fz-drip absolute h-[4.2px] w-[3.2px] rounded-full bg-sky-200"
                    style={{ left: longest.x + 120 * k - 1.6, top: longest.length - 2, boxShadow: '0 0 3px rgba(125,211,252,0.9)', animationDuration: k === 1 ? '3.8s' : '5.3s' }} />
            ))}
        </div>
    );
}

// left (%), top (px), size
const STARS: [number, number, number][] = [[4, 10, 1.4], [9, 34, 1], [15, 18, 1.6], [21, 46, 1], [27, 8, 1.2], [33, 28, 1], [39, 14, 1.5], [45, 40, 1], [51, 6, 1.2], [56, 24, 1], [63, 44, 1.3], [69, 12, 1], [74, 30, 1.5], [80, 6, 1], [86, 22, 1.2], [91, 38, 1], [96, 14, 1.4]];

// Quiet snow, as in the Customer app: plain soft dots falling unhurried on a light breeze, each swaying gently. The depth
// is in the motion: far flakes (depth near 0) tiny, faint and slow, barely swaying; near ones (towards 1) larger, brighter
// and quicker, swaying wider and softly out of focus. The far ones fall behind the hills.
const FAR_SNOW = 0.33;
const SNOW: { left: number; depth: number; phase: number }[] = (() => {
    let s = 33;
    const next = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const depths = [...Array.from({ length: 14 }, () => next() * 0.33), ...Array.from({ length: 8 }, () => 0.33 + next() * 0.37), ...Array.from({ length: 4 }, () => 0.7 + next() * 0.3)];
    const lefts = depths.map((_, i) => -8 + ((i + 0.15 + next() * 0.7) / depths.length) * 106);
    for (let i = lefts.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [lefts[i], lefts[j]] = [lefts[j], lefts[i]];
    }
    return depths.map((depth, i) => ({ left: lefts[i], depth, phase: next() }));
})();

function Snowflake({ left, depth, phase }: { left: number; depth: number; phase: number }) {
    const soft = depth >= 0.7;
    const size = (1.2 + depth ** 1.5 * 3.4) * (soft ? 1.7 : 1);
    const fall = 16 - depth * 10; // seconds
    const swayEvery = 3.2 + phase * 2.4;
    return (
        <span className="fz-drop absolute top-0" style={{
            left: `${left}%`, animationDuration: `${fall}s`, animationDelay: `${-phase * fall}s`,
            ['--breeze' as string]: `${Math.round((0.04 + depth * 0.05) * 130)}px`,
        } as CSSProperties}>
            <span className="fz-drift block rounded-full" style={{
                // the brightness goes here, as the outer span's opacity is animated (the fade at each end)
                width: size, height: size, opacity: 0.3 + depth * 0.55, animationDuration: `${swayEvery / 2}s`, animationDelay: `${-phase * swayEvery}s`,
                ['--sway' as string]: `${(1.5 + depth * 7).toFixed(1)}px`,
                background: soft ? 'radial-gradient(circle, #ffffff 0%, rgba(255,255,255,0.85) 32%, rgba(255,255,255,0) 70%)' : '#ffffff',
            } as CSSProperties} />
        </span>
    );
}

function Winter() {
    return (
        <>
            {STARS.map(([left, top, size]) => (
                <span key={left} className="absolute rounded-full bg-white" style={{ left: `${left}%`, top, width: size, height: size, opacity: 0.35 + (size - 1) * 0.9 }} />
            ))}
            <Aurora />
            <span className="fz-shoot absolute left-[8%] top-2 h-[1.6px] w-[70px] rounded-full"
                style={{ background: 'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(224,242,254,0.6) 70%, #ffffff 100%)' }} />
            <span className="absolute left-[58%] top-3 h-[30px] w-[30px]" aria-hidden>
                <span className="fz-halo-soft absolute -left-[25px] -top-[25px] h-20 w-20 rounded-full"
                    style={{ background: 'radial-gradient(circle, rgba(224,242,254,0.45) 0%, rgba(186,230,253,0.16) 40%, rgba(186,230,253,0) 70%)' }} />
                <svg className="relative" width={30} height={30} viewBox="0 0 30 30">
                    <defs>
                        <linearGradient id="fz-moon" x1="0.2" y1="0" x2="0.8" y2="1">
                            <stop offset="0" stopColor="#ffffff" />
                            <stop offset="1" stopColor="#dbeafe" />
                        </linearGradient>
                    </defs>
                    <circle cx={15} cy={15} r={13} fill="url(#fz-moon)" />
                    <circle cx={10.5} cy={11} r={2.6} fill="rgba(148,163,184,0.28)" />
                    <circle cx={18.5} cy={17.5} r={3.6} fill="rgba(148,163,184,0.22)" />
                    <circle cx={12} cy={20} r={1.6} fill="rgba(148,163,184,0.26)" />
                    <circle cx={20} cy={9.5} r={1.2} fill="rgba(148,163,184,0.24)" />
                </svg>
            </span>
            <span className="absolute left-1/2 top-9"><Twinkle t={1.1}><Sparkle size={9} color="#e0f2fe" /></Twinkle></span>
            <span className="absolute left-[73%] top-1"><Twinkle t={1.45} delay={0.7}><Sparkle size={7} color="#ffffff" /></Twinkle></span>
            {SNOW.filter(f => f.depth < FAR_SNOW).map(f => <Snowflake key={f.left} {...f} />)}
            <Landscape />
            {SNOW.filter(f => f.depth >= FAR_SNOW).map(f => <Snowflake key={f.left} {...f} />)}
        </>
    );
}

export function FestiveBanner() {
    const theme = useFestive();
    const greeting = festiveGreeting(theme);
    if (!greeting) return null;
    const winter = theme === 'winter';
    const newYear = theme === 'newyear';
    const height = newYear ? 'h-40 md:h-48' : winter ? 'h-36' : 'h-24';
    return (
        <div className="relative">
        <div className={`relative w-full overflow-hidden text-white ${height}`} style={{ background: 'var(--hero)' }}>
            {theme === 'republic' ? <NationalDay /> : null}
            {theme === 'independence' ? <NationalDay kites /> : null}
            {theme === 'diwali' ? <Diwali /> : null}
            {theme === 'eid' ? <Eid /> : null}
            {theme === 'christmas' ? <Christmas /> : null}
            {newYear ? <NewYearNight /> : null}
            {winter ? <Winter /> : null}
            <div className={`page-x relative flex h-full items-center ${newYear ? 'pb-16 md:pb-14' : winter ? 'pb-10' : ''}`}>
                <p className="text-2xl font-black tracking-tight md:text-3xl" style={winter || newYear ? { textShadow: '0 2px 12px rgba(2,8,19,0.6)' } : undefined}>{greeting}</p>
            </div>
        </div>
        {winter ? <Icicles /> : null}
        </div>
    );
}
