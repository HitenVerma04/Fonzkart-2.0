// Online payout: cards rise from a stitched wallet, rupee coins drop in, and the payment is ticked off.
import { badge, coin } from '../bits.js';
import { HALF, TAU, arc, clamp, ease, hump, pop, rrect, show, sin, span, stroke } from '../kit.js';

export default k => {
  const L = 5;
  k.set({ length: L, rest: 2.75, size: 1.38, yaw: 0.48, pitch: 0.27, look: [0.0, 0.14, 0], sway: 0.07, shade: 1.6 });
  const w = k.group();
  const stitch = (p, a, b, n) => { for (let i = 0; i < n; i++) { const q = (i + 0.5) / n; p.at(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2], 0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])).box(Math.hypot(b[0] - a[0], b[1] - a[1]) / n * 0.58, 0.016, 0.014, 0.006, 1); } };
  k.part(p => {
    p.use('deep').at(0, -0.28, -0.22).slab(rrect(1.86, 1.26, 0.13, 6), 0.1, 0.035);
    p.use('mint').at(0, -0.27, -0.164).slab(rrect(1.74, 1.14, 0.1, 6), 0.012, 0);
    p.use('green').at(0, -0.39, 0.2).slab(rrect(1.86, 1.04, 0.13, 6), 0.13, 0.045);
    p.use('deep').at(0, -0.88, -0.01).box(1.8, 0.08, 0.42, 0.035); for (const s of [1, -1]) p.at(s * 0.885, -0.4, -0.01).box(0.07, 0.98, 0.4, 0.03);
    p.use('mint'); stitch(p, [-0.8, 0.07, 0.268], [0.8, 0.07, 0.268], 21); stitch(p, [-0.8, -0.845, 0.268], [0.8, -0.845, 0.268], 21); stitch(p, [-0.87, -0.0, 0.268], [-0.87, -0.77, 0.268], 10);
    p.use('snow').at(-0.42, -0.39, 0.272).mark(0.44, 0.022);
    // Clasp
    p.use('deep').at(0.7, -0.36, 0.29).slab(rrect(0.62, 0.36, 0.17), 0.09, 0.035); p.use('mint'); stitch(p, [0.52, -0.225, 0.338], [0.9, -0.225, 0.338], 5); stitch(p, [0.52, -0.495, 0.338], [0.9, -0.495, 0.338], 5);
    p.use('coin').at(0.57, -0.36, 0.345, HALF).cyl(0.09, 0.05, 0.016, 28); p.use('coinDark').at(0.57, -0.36, 0.372).ring(0.055, 0.01, TAU, 26, 6);
  }, w);
  const card = (c, dots, logo) => k.part(p => {
    p.use(c).slab(rrect(1.5, 0.96, 0.1, 6), 0.045, 0.014);
    p.use('coin').at(-0.5, 0.25, 0.024).slab(rrect(0.24, 0.17, 0.035), 0.012, 0.003); p.use('coinDark').at(-0.5, 0.25, 0.031).box(0.24, 0.01, 0.004, 0.001, 1).at(-0.5, 0.25, 0.031).box(0.01, 0.17, 0.004, 0.001, 1);
    p.use(dots); [0, 1, 2].forEach(i => p.at(-0.31, 0.25, 0.024).slab(stroke(arc(0, 0, 0.04 + i * 0.034, -0.7, 0.7, 6), 0.014, 2), 0.006, 0));
    [0, 1, 2, 3].forEach(g => [0, 1, 2, 3].forEach(i => p.at(-0.6 + g * 0.27 + i * 0.05, 0.02, 0.025, HALF).cyl(0.014, 0.008, 0.002, 10)));
    if (logo) p.at(0.56, 0.24, 0.024).mark(0.24, 0.012); else p.at(0.45, 0.26, 0.024, HALF).cyl(0.08, 0.01, 0.003, 24).at(0.56, 0.26, 0.026, HALF).cyl(0.08, 0.01, 0.003, 24);
  }, w);
  const c1 = card('gold', 'snow'), c2 = card('blue', 'snow'), c3 = card('ink', 'mint', true);
  const coins = [0, 1, 2].map(() => k.part(p => coin(p, 0.255, 0.09), w));
  const tick = k.part(p => badge(p, 0.25), w), ring = k.part(p => { p.noShadow = true; p.use('glow').ring(0.36, 0.014, TAU, 44, 6); }, w);

  return t => {
    t %= L;
    const back = ease(span(t, 4.3, 0.55)), rise = (from, h) => h * (pop(span(t, from, 0.55)) - back);
    const land = [1.62, 2.02, 2.42].reduce((s, a) => s + hump(t, a, 0, 0.13), 0);
    w.to(0, 0.02 * sin(TAU * t / L * 2) - 0.012 * land, 0, 0, 0, 0, 1 + 0.012 * land, 1 - 0.022 * land);
    c1.to(0.02, -0.33 + rise(0.25, 0.84), -0.12, 0, 0, 0.05); c2.to(-0.03, -0.36 + rise(0.42, 0.58), -0.05, 0, 0, -0.035); c3.to(0.03, -0.39 + rise(0.59, 0.32), 0.02, 0, 0, 0.02);
    coins.forEach((p, i) => { const u = span(t, 0.95 + i * 0.4, 0.75), y = 1.0 - 1.23 * u * u + 0.12 * sin(Math.PI * Math.min(1, u * 2.2)); p.to(-0.45 + i * 0.42, y, 0.095, 0.1, 0.4 + 5.2 * u + i, 0.15, Math.min(1, u * 7) * (1 - span(u, 0.93, 0.07))); });
    const on = show(t, 2.55, 4.25, 0.5), q = clamp((t - 2.6) / 0.9);
    tick.to(0.76, 0.3 + 0.03 * sin(TAU * t / L * 2), 0.46, 0, 0.12, 0.08 * sin(TAU * t / L * 3), on);
    ring.to(0.76, 0.3, 0.44, 0, 0.12, 0, t > 2.6 && q < 1 ? 0.6 + 0.75 * ease(q) : 0, undefined, 1);
    if (q > 0.6 && q < 1) { const s = 1 - (q - 0.6) / 0.4; ring.g.scale.multiplyScalar(0.55 + 0.45 * s); }
  };
};
