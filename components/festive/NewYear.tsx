'use client';

// The New Year theme on the website: the night over the home page's greeting (slow fireworks near and far, the city
// along the horizon and the year standing in it), and the string of little lights under the site's header. The drawings
// are worked out in lib/new-year.ts, the motion is in globals.css (fz-fw, fz-bulbs) and the colours in its
// html[data-festive='newyear']. The apps have the same scene (mobile/packages/ui/src/NewYear.tsx).
import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { CITY_HEIGHT, NUMERAL, burst, city, lightString, newYear, yearSign, type Burst } from '@/lib/new-year';

/** The element's width in whole pixels, kept up to date (0 until it is known). */
function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
    const ref = useRef<T>(null);
    const [width, setWidth] = useState(0);
    useEffect(() => {
        const element = ref.current;
        if (!element) return;
        const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
        observer.observe(element);
        return () => observer.disconnect();
    }, []);
    return [ref, width];
}

// ---- Fireworks ----

// A spark's bright core and the colour of its trail.
const GOLD = ['#ffe9b8', '#f3c766'] as const;
const ROSE = ['#ffd9cf', '#f59a8b'] as const;
const ICE = ['#e3edff', '#8fb4ff'] as const;
const VIOLET = ['#ece0ff', '#b79bff'] as const;

// When each opens (seconds into the 20 s round), where (% across, px down) and how big against the largest. The far
// ones are small and faint, the near ones large and bright.
type Firework = { at: number; x: number; y: number; size: number; strength: number; ink: readonly [string, string]; art: Burst; still?: boolean };
const SHOW: Firework[] = [
    { at: 1, x: 47, y: 42, size: 0.55, strength: 0.6, ink: ROSE, art: burst(3) },
    { at: 3.6, x: 67, y: 58, size: 1, strength: 1, ink: GOLD, art: burst(5), still: true },
    { at: 6.4, x: 94, y: 50, size: 0.58, strength: 0.55, ink: ICE, art: burst(11) },
    { at: 9.2, x: 56, y: 54, size: 0.85, strength: 0.85, ink: VIOLET, art: burst(23) },
    { at: 12.2, x: 36, y: 60, size: 0.45, strength: 0.5, ink: GOLD, art: burst(17) },
    { at: 14.4, x: 82, y: 50, size: 1.05, strength: 1, ink: GOLD, art: burst(31, 'willow'), still: true },
    { at: 17.2, x: 73, y: 40, size: 0.5, strength: 0.5, ink: ICE, art: burst(41) },
];

function FireworkInSky({ firework: f, radius, climb }: { firework: Firework; radius: number; climb: number }) {
    const id = `fz-fw-${f.at}`;
    const r = radius * f.size;
    return (
        <div className="fz-fw absolute" data-still={f.still ? '' : undefined}
            style={{ left: `calc(${f.x}% - ${r}px)`, top: f.y - r, width: r * 2, height: r * 2, opacity: f.strength, '--at': `${f.at}s`, '--climb': `${climb}px` } as CSSProperties}>
            <span className="fz-fw-rise absolute left-1/2 top-1/2 -ml-px h-4 w-[1.6px] rounded-full" style={{ background: `linear-gradient(180deg, ${f.ink[0]}, transparent)` }} />
            <div className="fz-fw-open absolute inset-0">
                <svg className="fz-fw-trails absolute inset-0 h-full w-full" viewBox="-50 -50 100 100">
                    <defs>
                        <radialGradient id={id} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={46}>
                            <stop offset={0.12} stopColor={f.ink[1]} stopOpacity={0} />
                            <stop offset={0.62} stopColor={f.ink[1]} stopOpacity={0.6} />
                            <stop offset={1} stopColor={f.ink[0]} />
                        </radialGradient>
                    </defs>
                    <path d={f.art.trails} fill={`url(#${id})`} />
                </svg>
                <svg className="absolute inset-0 h-full w-full" viewBox="-50 -50 100 100"><path d={f.art.sparks} fill={f.ink[0]} /></svg>
                <svg className="fz-fw-glitter absolute inset-0 h-full w-full" viewBox="-50 -50 100 100"><path d={f.art.glitter} fill="#ffffff" /></svg>
            </div>
        </div>
    );
}

// ---- The city and the year ----

function City({ width, clear }: { width: number; clear: { from: number; to: number } }) {
    const { from, to } = clear;
    const art = useMemo(() => city(width, { from, to }), [width, from, to]);
    const frame = { width, height: CITY_HEIGHT, viewBox: `0 0 ${width} ${CITY_HEIGHT}` };
    return (
        <>
            <svg className="absolute bottom-0 left-0" {...frame}>
                <path d={art.far} className="fill-(--fz-far)" />
                <path d={art.lines} className="stroke-(--fz-near)" strokeWidth={0.7} />
                <path d={art.near} className="fill-(--fz-near)" />
                <path d={art.windows[0]} fill="#ffd88a" opacity={0.75} />
            </svg>
            <svg className="fz-bulbs absolute bottom-0 left-0" style={{ animationDuration: '4.5s' }} {...frame}>
                <path d={art.windows[1]} fill="#ffe9bd" opacity={0.75} />
            </svg>
        </>
    );
}

const MARGIN = 4; // round the numerals, for the tube's thickness

function Year({ year, height }: { year: number; height: number }) {
    const sign = yearSign(year);
    const w = sign.width + MARGIN * 2;
    const h = NUMERAL.height + MARGIN * 2;
    const tube = (thickness: number, stroke?: string) => (
        <g stroke={stroke} className={stroke ? undefined : 'stroke-(--fz-near)'} strokeWidth={thickness}>
            {sign.digits.map(d => <path key={d.x} d={d.path} transform={`translate(${d.x + MARGIN} ${MARGIN})`} />)}
        </g>
    );
    return (
        <svg className="block" width={(w * height) / NUMERAL.height} height={(h * height) / NUMERAL.height} viewBox={`0 0 ${w} ${h}`} fill="none" strokeLinecap="round" strokeLinejoin="round">
            {tube(7.5)}
            {tube(5, '#e9b85a')}
            {tube(1.7, '#fff4d6')}
        </svg>
    );
}

const STARS = Array.from({ length: 64 }, (_, i) => {
    const spread = (step: number) => (i * step + 0.13) % 1; // an even, irregular scatter
    return { left: spread(0.754877) * 100, top: spread(0.569841) * 62, size: 0.9 + spread(0.381966) * 0.9, strength: 0.25 + spread(0.236068) * 0.5 };
});

/** The night behind the home page's greeting. */
export function NewYearNight() {
    const [ref, width] = useWidth<HTMLDivElement>();
    const wide = width >= 700;
    const year = newYear();
    const height = wide ? 46 : 32;
    const signWidth = ((yearSign(year).width + MARGIN * 2) * height) / NUMERAL.height;
    const right = wide ? Math.round(width * 0.11) : 22;
    const from = Math.round(width - right - signWidth);
    return (
        <div ref={ref} className="pointer-events-none absolute inset-0" aria-hidden>
            {STARS.slice(0, wide ? 64 : 26).map(s => (
                <span key={s.left} className="absolute rounded-full bg-white" style={{ left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size, opacity: s.strength }} />
            ))}
            {width ? (
                <>
                    {SHOW.map(f => <FireworkInSky key={f.at} firework={f} radius={wide ? 60 : 42} climb={wide ? 78 : 52} />)}
                    <div className="absolute inset-x-0 bottom-0 h-28" style={{ background: 'radial-gradient(70% 100% at 50% 100%, var(--fz-haze), transparent 72%)' }} />
                    <City width={width} clear={{ from: from - 6, to: from + Math.round(signWidth) + 6 }} />
                    <div className="absolute bottom-[3px]" style={{ right }}><Year year={year} height={height} /></div>
                </>
            ) : null}
        </div>
    );
}

// ---- The lights under the site's header ----

const BULBS = ['#ffd98a', '#fff0c9', '#ffb9a3'] as const;
const LIGHTS_HEIGHT = 30;

/** A string of little lights under the header's edge; two sets of them glow in turn. */
export function HeaderLights() {
    const [ref, width] = useWidth<HTMLDivElement>();
    const string = useMemo(() => lightString(width, 26, width >= 700 ? { loop: 132, sag: 9, every: 26 } : { loop: 92, sag: 7, every: 23 }), [width]);
    const bulb = (x: number, y: number) => `M${x} ${y + 1.6}c2.4 0 2.9 2 2.6 3.7c-0.3 1.7 -1.4 3.3 -2.6 4c-1.2 -0.7 -2.3 -2.3 -2.6 -4c-0.3 -1.7 0.2 -3.7 2.6 -3.7z`;
    const frame = { width, height: LIGHTS_HEIGHT, viewBox: `0 0 ${width} ${LIGHTS_HEIGHT}` };
    return (
        <div ref={ref} className="pointer-events-none absolute inset-x-0 top-full -mt-px" style={{ height: LIGHTS_HEIGHT }} aria-hidden>
            {width ? (
                <>
                    <svg className="absolute left-0 top-0" {...frame}>
                        <path d={string.wire} fill="none" className="stroke-slate-700/60 dark:stroke-white/35" strokeWidth={1} />
                        {string.bulbs.map((b, i) => (
                            <g key={b.x}>
                                <rect x={b.x - 1.1} y={b.y - 0.4} width={2.2} height={2.4} rx={0.6} className="fill-slate-700 dark:fill-slate-400" />
                                <path d={bulb(b.x, b.y)} fill={BULBS[i % 3]} opacity={0.55} stroke="rgba(120,72,10,0.45)" strokeWidth={0.4} />
                            </g>
                        ))}
                    </svg>
                    {[0, 1].map(set => (
                        <svg key={set} className={`fz-bulbs absolute left-0 top-0 ${set ? 'fz-bulbs-b' : ''}`} {...frame}>
                            <defs>
                                {BULBS.map((color, c) => (
                                    <radialGradient key={color} id={`fz-bulb-${set}-${c}`}>
                                        <stop offset={0} stopColor={color} stopOpacity={0.55} />
                                        <stop offset={1} stopColor={color} stopOpacity={0} />
                                    </radialGradient>
                                ))}
                            </defs>
                            {string.bulbs.map((b, i) => (i % 2 === set ? (
                                <g key={b.x}>
                                    <circle cx={b.x} cy={b.y + 5.5} r={9.5} fill={`url(#fz-bulb-${set}-${i % 3})`} />
                                    <path d={bulb(b.x, b.y)} fill={BULBS[i % 3]} />
                                    <circle cx={b.x - 0.8} cy={b.y + 4.4} r={0.7} fill="#ffffff" />
                                </g>
                            ) : null))}
                        </svg>
                    ))}
                </>
            ) : null}
        </div>
    );
}
