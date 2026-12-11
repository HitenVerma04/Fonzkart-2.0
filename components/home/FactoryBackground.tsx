'use client';

// The home page's background: a faint, minimal line drawing of a production line, the full width of the window.
// Three rows: a belt carrying phones under an arm that reaches down as each passes; two small groups of gears that
// really mesh (each pair's centres are their pitch radii apart, they turn at speeds in the ratio of their teeth, and
// their teeth start interleaved, so no two ever cross); a belt carrying boxes under a press that closes each one.
// Items fade in and out at the belt's ends. Nothing in the drawing crosses anything else.
//
// The drawing is laid out in pixels for the window's width (so nothing is stretched), scrolling travels through it more
// slowly than the content, and a row's parts move only while it is on screen. Every moving part is a CSS animation of
// a transform (globals.css, .fac-*); items, arms and presses share one period, set so each arm or press is down
// exactly when an item is under it.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

const TOP = 150; // the first row starts just under the header
const GAP = 56; // between rows
const BOTTOM = 120;

// Conveyor rows (heights in px)
const BELT_ROW = 250;
const RAIL_Y = 28; // the ceiling rail
const BELT_TOP = 186;
const BELT_H = 22;
const FLOOR_Y = 238;
const BELT_PAD = 28; // the belt's ends, in from the window's edges
const SPEED = 55; // px a second
const SPACING = 230; // between items on a belt
const PERIOD = SPACING / SPEED; // an item passes any point once a period

// Gear rows
const GEAR_ROW = 190;
const MODULE = 3; // tooth size: pitch radius = MODULE × teeth / 2
const BACKLASH = 2; // px between pitch circles: meshing outlines stay about 1.8px apart, and gears are drawn with 1.2px lines
const DRIVER_SECONDS = 16; // one turn of a gear with DRIVER_TEETH teeth
const DRIVER_TEETH = 30;

const vars = (values: Record<string, string>) => values as CSSProperties;
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** A gear's outline, centred on (0, 0), with a tooth centred at angle 0. Straight-sided teeth, slim enough (checked by
 *  turning every meshing pair through a full cycle) that two meshing gears' outlines never touch. */
function gearPath(teeth: number) {
    const rp = (MODULE * teeth) / 2;
    const tip = rp + MODULE;
    const root = rp - 1.3 * MODULE;
    const pitch = (Math.PI * 2) / teeth;
    const at = (r: number, a: number) => `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
    const points: string[] = [];
    for (let i = 0; i < teeth; i += 1) {
        const a = i * pitch;
        points.push(at(root, a - 0.22 * pitch), at(tip, a - 0.09 * pitch), at(tip, a + 0.09 * pitch), at(root, a + 0.22 * pitch));
    }
    return `M${points.join('L')}Z`;
}

type GearSpec = { x: number; y: number; teeth: number; phase: number; seconds: number; reverse: boolean };

/** A small group of meshing gears, one after another to the right of x, zigzagging up and down. */
function gearChain(x0: number, sizes: number[], height: number): GearSpec[] {
    const gears: GearSpec[] = [];
    const angle = (26 * Math.PI) / 180;
    let teeth = sizes[0];
    let x = x0;
    let y = height / 2;
    let phase = 0;
    let i = 0;
    for (;;) {
        gears.push({ x, y, teeth, phase, seconds: (DRIVER_SECONDS * teeth) / DRIVER_TEETH, reverse: i % 2 === 1 });
        if (i + 1 >= sizes.length) break;
        const next = sizes[i + 1];
        const distance = (MODULE * (teeth + next)) / 2 + BACKLASH;
        const direction = i % 2 === 0 ? -angle : angle; // up, then down
        // Interleave the teeth where they meet: the fraction of a tooth this gear is past the contact line, and the
        // next gear placed half a tooth on from that (the sum stays the same as they turn).
        const pitch = (Math.PI * 2) / teeth;
        const nextPitch = (Math.PI * 2) / next;
        const past = mod((direction - phase) / pitch, 1);
        const nextPhase = direction + Math.PI - nextPitch * (0.5 - past);
        x += Math.cos(direction) * distance;
        y += Math.sin(direction) * distance;
        teeth = next;
        phase = nextPhase;
        i += 1;
    }
    // Centre the group in the row.
    const top = Math.min(...gears.map(g => g.y - (MODULE * g.teeth) / 2 - MODULE));
    const bottom = Math.max(...gears.map(g => g.y + (MODULE * g.teeth) / 2 + MODULE));
    const shift = height / 2 - (top + bottom) / 2;
    return gears.map(g => ({ ...g, y: g.y + shift }));
}

function Gear({ x, y, teeth, phase, seconds, reverse }: GearSpec) {
    const rp = (MODULE * teeth) / 2;
    return (
        <g transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${((phase * 180) / Math.PI).toFixed(3)})`}>
            <g className="fac-spin" strokeWidth={1.2} style={{ ...vars({ '--t': `${seconds.toFixed(3)}s`, '--d': reverse ? 'reverse' : 'normal' }), transformOrigin: '0 0' }}>
                <path d={gearPath(teeth)} />
                <circle r={Math.max(4, rp * 0.18)} />
            </g>
        </g>
    );
}

/** The delay that puts a period-long animation's midpoint at the moment an item's centre is at x. */
function syncDelay(x: number, beltStart: number, itemWidth: number) {
    const arrives = (x - beltStart - itemWidth / 2) / SPEED; // seconds after the start, for the first item
    return -mod(PERIOD / 2 - arrives, PERIOD);
}

type Item = 'phone' | 'box';
const ITEM = { phone: { w: 14, h: 26 }, box: { w: 26, h: 22 } } as const;

/** One conveyor row: the rail and floor, the belt on two legs, the items riding it, and the tool above it. */
function ConveyorRow({ width, item, tool, mirror, id }: { width: number; item: Item; tool: 'arm' | 'press'; mirror?: boolean; id: string }) {
    const left = BELT_PAD;
    const right = width - BELT_PAD;
    const r = BELT_H / 2;
    const cy = BELT_TOP + r;
    const { w, h } = ITEM[item];
    const start = left + r - w; // items come out from under the left pulley
    const count = Math.ceil((right - start) / SPACING) + 1;
    const travel = count * SPACING;
    const seconds = travel / SPEED;
    // One tool (two on very wide screens), and a leg near each end of the belt.
    const tools = Math.max(1, Math.round((right - left) / 1400));
    const toolX = (k: number) => Math.round(left + ((k + 0.5) * (right - left)) / tools);
    const legX = [left + 48, right - 48];
    // Items fade in over the first stretch of the belt and fade out over the last.
    const inner = right - left - 2 * r;
    const fade = Math.min(0.3, 150 / inner);
    const spin = (radius: number) => vars({ '--t': `${((Math.PI * 2 * radius) / SPEED).toFixed(3)}s` });

    return (
        <g transform={mirror ? `translate(${width} 0) scale(-1 1)` : undefined}>
            <defs>
                <linearGradient id={`${id}-fade`} gradientUnits="userSpaceOnUse" x1={left + r} x2={right - r} y1={0} y2={0}>
                    <stop offset={0} stopColor="#000" />
                    <stop offset={fade} stopColor="#fff" />
                    <stop offset={1 - fade} stopColor="#fff" />
                    <stop offset={1} stopColor="#000" />
                </linearGradient>
                <mask id={id}><rect x={left + r} y={0} width={inner} height={BELT_TOP} fill={`url(#${id}-fade)`} stroke="none" /></mask>
            </defs>
            {/* ceiling rail and floor, edge to edge */}
            <path d={`M0 ${RAIL_Y}H${width} M0 ${FLOOR_Y}H${width}`} />
            {/* the belt and its end pulleys */}
            <path d={`M${left + r} ${BELT_TOP}H${right - r}A${r} ${r} 0 0 1 ${right - r} ${BELT_TOP + BELT_H}H${left + r}A${r} ${r} 0 0 1 ${left + r} ${BELT_TOP}Z`} />
            {[left + r, right - r].map(x => (
                <g key={x} transform={`translate(${x} ${cy})`}>
                    <g className="fac-spin" style={{ ...spin(r - 3), transformOrigin: '0 0' }}>
                        <circle r={r - 3} />
                        <path d={`M${-(r - 3)} 0H${r - 3}`} />
                    </g>
                </g>
            ))}
            {/* legs from the belt to the floor */}
            {legX.map(x => <path key={x} d={`M${x} ${BELT_TOP + BELT_H}V${FLOOR_Y}`} />)}
            {/* the items riding the belt */}
            <g mask={`url(#${id})`}>
                {Array.from({ length: count }, (_, k) => (
                    <g key={k} className="fac-move" style={{ ...vars({ '--t': `${seconds.toFixed(3)}s`, '--to': `${travel}px` }), animationDelay: `${(-(k * PERIOD)).toFixed(3)}s` }}>
                        <rect x={start} y={BELT_TOP - h} width={w} height={h} rx={item === 'phone' ? 3 : 1.5} />
                    </g>
                ))}
            </g>
            {/* the tools above the belt */}
            {Array.from({ length: tools }, (_, k) => {
                const x = toolX(k);
                const delay = `${syncDelay(x, start, w).toFixed(3)}s`;
                return tool === 'arm'
                    ? <Arm key={k} x={x} reach={BELT_TOP - h - 6} delay={delay} />
                    : <Press key={k} x={x} reach={BELT_TOP - h} delay={delay} />;
            })}
        </g>
    );
}

/** An arm hanging from the rail at x: shoulder, upper arm, elbow, forearm and a sensor head. Raised and folded aside
 *  at rest; straight down, the head just above the item (at `reach`), while an item passes under it. */
function Arm({ x, reach, delay }: { x: number; reach: number; delay: string }) {
    const shoulder = RAIL_Y + 16;
    const head = 12;
    const length = reach - head - shoulder;
    const elbow = shoulder + length * 0.52;
    const wrist = shoulder + length;
    const timing = { '--t': `${PERIOD.toFixed(3)}s` };
    return (
        <g>
            {/* hung from the rail */}
            <path d={`M${x} ${RAIL_Y}V${shoulder - 4}`} />
            <g className="fac-shoulder" style={{ ...vars(timing), animationDelay: delay, transformOrigin: `${x}px ${shoulder}px` }}>
                <circle cx={x} cy={shoulder} r={4} />
                <path d={`M${x} ${shoulder + 4}V${elbow - 3.5}`} />
                <g className="fac-elbow" style={{ ...vars(timing), animationDelay: delay, transformOrigin: `${x}px ${elbow}px` }}>
                    <circle cx={x} cy={elbow} r={3.5} />
                    <path d={`M${x} ${elbow + 3.5}V${wrist}`} />
                    {/* the sensor head */}
                    <path d={`M${x - 7} ${wrist}h14l-3 ${head}h-8z`} />
                </g>
            </g>
        </g>
    );
}

/** A press on the rail at x: a cylinder, its rod and a plate that comes down onto the box (at `reach`) as it passes. */
function Press({ x, reach, delay }: { x: number; reach: number; delay: string }) {
    const body = 46;
    const stroke = 44;
    const plateY = reach - stroke - 5; // the plate's top at rest
    return (
        <g>
            <rect x={x - 11} y={RAIL_Y} width={22} height={body} rx={3} />
            <defs>
                <clipPath id={`fac-rod-${x}`}><rect x={x - 12} y={RAIL_Y + body} width={24} height={FLOOR_Y} /></clipPath>
            </defs>
            {/* the rod slides out of the cylinder (the part still inside it is hidden) */}
            <g clipPath={`url(#fac-rod-${x})`}>
                <g className="fac-press" style={{ ...vars({ '--t': `${PERIOD.toFixed(3)}s`, '--s': `${stroke}px` }), animationDelay: delay }}>
                    <path d={`M${x} ${RAIL_Y + body - stroke}V${plateY}`} />
                    <rect x={x - 10} y={plateY} width={20} height={5} rx={1.5} />
                </g>
            </g>
        </g>
    );
}


type Row = { height: number; draw: (width: number) => ReactNode };

/** Two small groups of meshing gears, at a quarter and three quarters of the way across. */
function GearRow({ width }: { width: number }) {
    const left = gearChain(width * 0.22 - 60, [28, 14, 20], GEAR_ROW);
    const right = gearChain(width * 0.74 - 40, [18, 30], GEAR_ROW);
    return <>{[...left, ...right].map((g, k) => <Gear key={k} {...g} />)}</>;
}

const ROWS: Row[] = [
    { height: BELT_ROW, draw: w => <ConveyorRow width={w} item="phone" tool="arm" id="fac-belt-1" /> },
    { height: GEAR_ROW, draw: w => <GearRow width={w} /> },
    { height: BELT_ROW, draw: w => <ConveyorRow width={w} item="box" tool="press" mirror id="fac-belt-2" /> },
];

export function FactoryBackground() {
    const scene = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(0);

    // The drawing is laid out for the window's width (after mounting, so the server's page and the first render match).
    useEffect(() => {
        let last = 0;
        const measure = () => {
            const w = document.documentElement.clientWidth;
            if (Math.abs(w - last) > 1) setWidth((last = w));
        };
        measure();
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, []);

    // Scrolling travels through the drawing more slowly than the page.
    useEffect(() => {
        const el = scene.current;
        if (!el || !width) return undefined;
        const scroller = () => (document.body.scrollHeight > document.body.clientHeight + 1 ? document.body : document.documentElement);
        let frame = 0;
        const move = () => {
            frame = 0;
            const page = scroller();
            const range = Math.max(1, page.scrollHeight - page.clientHeight);
            const y = Math.min(Math.max(page.scrollTop, 0), range);
            el.style.transform = `translate3d(0, ${(-y / range) * Math.max(0, el.offsetHeight - innerHeight)}px, 0)`;
        };
        const onScroll = () => {
            frame ||= requestAnimationFrame(move);
        };
        window.addEventListener('scroll', onScroll, { passive: true, capture: true });
        window.addEventListener('resize', onScroll);
        move();

        // A row's parts run only while it is on screen (they pause and resume together, so they stay in step).
        const seen = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (entry.isIntersecting) entry.target.setAttribute('data-on', '');
                else entry.target.removeAttribute('data-on');
            });
        });
        el.querySelectorAll('.fac-station').forEach(row => seen.observe(row));
        return () => {
            window.removeEventListener('scroll', onScroll, { capture: true });
            window.removeEventListener('resize', onScroll);
            cancelAnimationFrame(frame);
            seen.disconnect();
        };
    }, [width]);

    let top = TOP;
    const placed = ROWS.map(row => {
        const at = top;
        top += row.height + GAP;
        return { ...row, at };
    });

    return (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
            <div ref={scene} className="absolute inset-x-0 top-0 will-change-transform" style={{ height: top - GAP + BOTTOM }}>
                {width ? placed.map(({ height, draw, at }, i) => (
                    <svg key={i} className="fac fac-station absolute left-0" width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ top: at }}>
                        {draw(width)}
                    </svg>
                )) : null}
            </div>
        </div>
    );
}
