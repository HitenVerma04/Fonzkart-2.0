'use client';

// The website's launch animation (the apps have their own): the empty Fonzkart cart rolls in with the name under it,
// the five services pop up around it and hop into the basket one after another (the cart dips as each lands), then
// the cart winds back and launches off to the right while the sky fades and the page shows through. About two seconds
// in all, so it fits in the time the first page takes to load. It plays once per tab (the script in the page's head
// adds fz-booted afterwards, and for staff pages and reduced motion), a tap sends the cart off at once, and the page is
// already there underneath. Only transforms and opacity change, written once per frame.
import { useEffect, useRef, useState } from 'react';
import { Headphones, Laptop, Smartphone, Tablet, Watch } from 'lucide-react';
import { festiveGreeting } from '@/lib/festive';
import { useFestive } from '@/components/festive/festive-client';
import { ServiceGlyph, type ServiceGlyphName } from './ServiceGlyph';

const SERVICES: ServiceGlyphName[] = ['sell', 'buy', 'repair', 'guard', 'refurbish'];
const DEVICES = [
    { Icon: Smartphone, x: 10, y: 10, size: 34, delay: 0 }, { Icon: Laptop, x: 82, y: 8, size: 38, delay: -1.3 }, { Icon: Watch, x: 8, y: 86, size: 30, delay: -2.4 },
    { Icon: Tablet, x: 84, y: 88, size: 36, delay: -3.6 }, { Icon: Headphones, x: 50, y: 92, size: 30, delay: -4.8 },
];

// The cart picture (public/brand/fonzkart_cart_empty.svg): its box in the drawing's units, and where the services
// come to rest in the basket (centres, same units), a little uneven like a real load.
const VIEW = { x: 351, y: 8, w: 706, h: 570 };
const SLOTS = [[585, 345], [671, 320], [757, 342], [843, 318], [925, 340]];
const DISC = 0.17; // a service's disc, as a share of the cart's width

// Timings, in milliseconds.
const ROLL_IN = 380; // the cart rolls in
const FIRST_HOP = 280; // the first service appears
const STAGGER = 150; // the next one, this much later
const POP = 120; // a service growing in before its hop
const HOP = 400; // the hop into the basket
const WIND = 170; // the cart pulls back before launching
const LAUNCH = 430; // the cart shoots off to the right
const FADE = 420; // the sky fades as the cart leaves
const LAUNCH_AT = FIRST_HOP + STAGGER * (SERVICES.length - 1) + POP + HOP + 60;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const outCubic = (t: number) => 1 - (1 - t) ** 3;
const inCubic = (t: number) => t * t * t;
const inOutQuad = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const backOut = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

/** Same numbers on every load, so the sky is designed rather than random (and the server and browser agree). */
function scatter(seed: number) {
    const x = Math.sin(seed * 127.1) * 43758.5453;
    return x - Math.floor(x);
}

const STARS = [0, 1, 2].map(layer => Array.from({ length: 10 }, (_, i) => {
    const seed = layer * 17 + i + 1;
    return { left: `${(scatter(seed) * 100).toFixed(2)}%`, top: `${(scatter(seed + 41) * 100).toFixed(2)}%`, size: Number((1.5 + scatter(seed + 83) * 2.5).toFixed(2)) };
}));

export default function InitialLoader() {
    const root = useRef<HTMLDivElement>(null);
    const [done, setDone] = useState(false);
    const greeting = festiveGreeting(useFestive());

    useEffect(() => {
        const el = root.current;
        if (!el || document.documentElement.classList.contains('fz-booted')) {
            setDone(true);
            return undefined;
        }
        try {
            sessionStorage.setItem('fz-boot', '1');
        } catch { /* it plays again on the next load */ }

        const all = (selector: string) => [...el.querySelectorAll<HTMLElement>(selector)];
        const one = (selector: string) => el.querySelector<HTMLElement>(selector)!;
        const backdrop = one('.fz-boot-backdrop');
        const rig = one('.fz-launch-rig');
        const name = one('.fz-launch-name');
        const streaks = all('.fz-launch-streak');
        const discs = all('.fz-launch-disc');
        const waves = all('.fz-launch-wave');

        // Sizes follow the screen: the cart is at most 300 px wide and never wider than 64% of the screen.
        const W = Math.min(300, innerWidth * 0.64);
        const s = W / VIEW.w;
        const H = VIEW.h * s;
        const D = Math.round(W * DISC);
        el.style.setProperty('--fz-cart-w', `${W}px`);
        el.style.setProperty('--fz-cart-h', `${H}px`);
        el.style.setProperty('--fz-disc', `${D}px`);
        // Rest spots in the basket and starting spots on an arc above the cart, relative to the cart's middle.
        const rest = SLOTS.map(([x, y]) => ({ x: (x - VIEW.x - VIEW.w / 2) * s, y: (y - VIEW.y - VIEW.h / 2) * s }));
        const reach = Math.min(W * 0.92, innerWidth / 2 - D * 0.7);
        const from = SERVICES.map((_, i) => {
            const a = (-165 + i * 37.5) * (Math.PI / 180);
            return { x: Math.cos(a) * reach, y: Math.sin(a) * reach * 0.72 - H * 0.12 };
        });
        const landAt = SERVICES.map((_, i) => FIRST_HOP + i * STAGGER + POP + HOP);

        let launchAt = LAUNCH_AT;
        let frame = 0;
        let start = 0;
        let now = 0;
        const skip = () => {
            launchAt = Math.min(launchAt, now);
            el.style.pointerEvents = 'none';
        };
        el.addEventListener('click', skip);

        const draw = (time: number) => {
            start ||= time;
            now = time - start;
            const t = now;

            // The cart: rolls in, dips as each service lands, winds back, launches.
            const roll = outCubic(clamp(t / ROLL_IN));
            let dip = 0;
            for (const at of landAt) {
                const k = (t - at) / 220;
                if (k > 0 && k < 1) dip += Math.sin(k * Math.PI) * (1 - k) * 0.06;
            }
            const wind = outCubic(clamp((t - launchAt) / WIND));
            const go = inCubic(clamp((t - launchAt - WIND) / LAUNCH));
            const x = -(1 - roll) * W * 0.5 - wind * (1 - go) * W * 0.07 + go * (innerWidth / 2 + W * 1.2);
            const tilt = -wind * (1 - go) * 4 + go * 3;
            rig.style.opacity = String(roll);
            rig.style.transform = `translate(${x}px, ${dip * H}px) rotate(${tilt}deg) scale(${0.88 + roll * 0.12})`;
            streaks.forEach((streak, n) => {
                const k = clamp((t - launchAt - WIND - n * 40) / (LAUNCH * 0.9));
                streak.style.opacity = String(k > 0 && k < 1 ? Math.sin(k * Math.PI) * 0.8 : 0);
                streak.style.transform = `translateX(${x - W * 0.55 - k * W * 0.4}px) scaleX(${0.4 + k * 1.2})`;
            });

            // The name under the cart, and the sky, fade as the cart leaves.
            const fade = inOutQuad(clamp((t - launchAt - WIND - LAUNCH * 0.25) / FADE));
            name.style.opacity = String(outCubic(clamp((t - 200) / 380)) * (1 - fade));
            name.style.transform = `translate(-50%, ${(1 - outCubic(clamp((t - 200) / 380))) * 10}px)`;
            backdrop.style.opacity = String(1 - fade);

            // The services: pop up on the arc, hop into the basket (once a skip launches the cart, the ones still
            // waiting jump straight in), then ride along.
            SERVICES.forEach((_, i) => {
                const appear = Math.min(FIRST_HOP + i * STAGGER, launchAt);
                const pop = backOut(clamp((t - appear) / POP));
                const hopStart = Math.min(appear + POP, launchAt);
                const hopLength = hopStart === launchAt ? Math.min(HOP, WIND + 60) : HOP;
                const h = clamp((t - hopStart) / hopLength);
                const e = inOutQuad(h);
                const a = from[i];
                const b = rest[i];
                const lift = Math.sin(h * Math.PI) * W * 0.38;
                const px = a.x + (b.x - a.x) * e;
                const py = a.y + (b.y - a.y) * e - lift;
                const squash = h >= 1 ? 1 - Math.sin(clamp((t - hopStart - hopLength) / 200) * Math.PI) * 0.12 : 1;
                discs[i].style.opacity = String(clamp(pop * 1.4));
                discs[i].style.transform = `translate(${px}px, ${py}px) rotate(${(1 - e) * (i % 2 ? 24 : -24)}deg) scale(${Math.max(0, pop) * (1 - h * 0.12)}, ${Math.max(0, pop) * (1 - h * 0.12) * squash})`;
                const r = clamp((t - hopStart - hopLength) / 320);
                waves[i].style.opacity = String(r > 0 && r < 1 ? (1 - r) * 0.7 : 0);
                waves[i].style.transform = `translate(${b.x}px, ${b.y}px) scale(${0.4 + outCubic(r) * 1.1})`;
            });

            if (t > launchAt + WIND + LAUNCH + FADE * 0.6) setDone(true);
            else frame = requestAnimationFrame(draw);
        };
        frame = requestAnimationFrame(draw);
        return () => {
            cancelAnimationFrame(frame);
            el.removeEventListener('click', skip);
        };
    }, []);

    if (done) return null;
    return (
        <div ref={root} className="fz-boot" aria-hidden="true">
            <div className="fz-boot-backdrop absolute inset-0">
                <div className="absolute inset-0 bg-background" />
                <div className="fz-boot-sky" />
                <div className="fz-boot-aurora a" />
                <div className="fz-boot-aurora b" />
                {DEVICES.map(({ Icon, x, y, size, delay }) => (
                    <span key={x} className="fz-boot-device" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${delay}s` }}><Icon size={size} strokeWidth={1.3} /></span>
                ))}
                {STARS.map((stars, layer) => (
                    <div key={layer} className="fz-boot-stars" style={{ animationDelay: `${layer * -0.9}s` }}>
                        {stars.map(s => <i key={s.left} style={{ left: s.left, top: s.top, width: s.size, height: s.size }} />)}
                    </div>
                ))}
            </div>
            <div className="fz-boot-center">
                <div className="fz-boot-halo" />
                {[0, 1, 2].map(n => <div key={n} className="fz-launch-streak" style={{ top: `calc(var(--fz-cart-h) * ${-0.28 + n * 0.22})` }} />)}
                <div className="fz-launch-rig">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/brand/fonzkart_cart_empty.svg" alt="" className="fz-launch-cart" draggable={false} />
                    {SERVICES.map(id => (
                        <div key={id}>
                            <div className="fz-launch-wave" />
                            <div className="fz-launch-disc fz-boot-disc"><ServiceGlyph name={id} color="currentColor" size={24} /></div>
                        </div>
                    ))}
                </div>
                <div className="fz-launch-name">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/brand/fonzkart_wordmark.png" alt="" className="dark:hidden" />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/brand/fonzkart_wordmark_dark.png" alt="" className="hidden dark:block" />
                    {greeting ? <div className="fz-boot-greeting">{greeting}</div> : null}
                </div>
            </div>
        </div>
    );
}
