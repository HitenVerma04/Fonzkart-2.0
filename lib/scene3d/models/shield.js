// Checked and protected: a layered shield, its tick, a light that scans it, and things it looks after in orbit.
import { phone } from '../bits.js';
import { HALF, TAU, cos, ease, hump, poly, pop, rrect, show, sin, span, stroke } from '../kit.js';

const crest = s => { const half = [[0, 1.0, 0.1], [0.3, 0.9, 0.2], [0.78, 0.74, 0.12], [0.8, 0.12, 0.5], [0.58, -0.46, 0.4], [0, -1.0, 0.1]]; const all = [...half, ...half.slice(1, -1).reverse().map(p => [-p[0], p[1], p[2]])]; return poly(all.map(p => [p[0] * s, p[1] * s, p[2] * s]), 0.1, 6).reverse(); };

export default k => {
  const L = 4.8;
  k.set({ length: L, rest: 2.3, size: 1.33, yaw: 0.42, pitch: 0.17, look: [0, 0.02, 0], sway: 0.1, shade: 1.25 });
  const s = k.group();
  k.part(p => {
    p.use('chrome').slab(crest(0.98), 0.2, 0.06, 4);
    p.use('deep').at(0, 0.01, 0.03).slab(crest(0.86), 0.24, 0.04);
    p.use('green').at(0, 0.015, 0.06).slab(crest(0.76), 0.26, 0.05, 4);
    p.use('mint').at(0, 0.015, 0.0).slab([crest(0.915), crest(0.885)], 0.212, 0.004, 1);
    // One lighter half, like folded metal
    p.use('fresh'); const L2 = crest(0.68).filter(q => q[0] <= 0.0001); p.at(-0.002, 0.018, 0.1).slab(L2, 0.21, 0.012, 2);
    p.use('coin'); for (const [x, y] of [[-0.66, 0.6], [0.66, 0.6], [0, -0.82]]) p.at(x, y, 0.1, HALF).cyl(0.045, 0.05, 0.014, 20);
    p.use('grey').at(0, 0.02, -0.11).slab(crest(0.72), 0.04, 0.015);
  }, s);
  const tick = k.part(p => { p.use('snow').slab(stroke([[-0.33, 0.03], [-0.09, -0.24], [0.36, 0.3]], 0.17), 0.13, 0.045); }, s);
  const beam = k.part(p => { p.noShadow = true; p.use('glow').box(1.36, 0.022, 0.03, 0.01, 1); p.use('beam').at(0, 0.1, -0.004).slab(rrect(1.3, 0.2, 0.02), 0.004, 0); }, s);
  const orbit = k.group();
  k.part(p => { p.noShadow = true; p.use('glow').at(0, 0, 0, HALF).ring(1.14, 0.013, TAU, 90, 6); }, orbit);
  const lock = k.part(p => { p.use('gold').box(0.26, 0.21, 0.13, 0.05); p.use('chrome').at().pipe([[-0.075, 0.08, 0], [-0.075, 0.19, 0], [0, 0.255, 0], [0.075, 0.19, 0], [0.075, 0.08, 0]], 0.022); p.use('ink').at(0, 0.01, 0.066, HALF).cyl(0.028, 0.012, 0.003, 14).at(0, -0.035, 0.066).box(0.018, 0.06, 0.01, 0.003, 1); }, orbit);
  const dev = k.part(p => phone(p, 0.42, { ui: 'tiles' }), orbit), gem = k.part(p => { p.use('pink').box(0.16, 0.16, 0.16, 0.04); }, orbit);

  return t => {
    t %= L;
    const a = TAU * t / L;
    s.to(0, 0.035 * sin(a * 2), 0, 0, 0.16 * sin(a), 0);
    const p1 = pop(span(t, 0.55, 0.5)), off = ease(span(t, 4.45, 0.3)), q = t < 0.55 ? 0 : p1 * (1 - off);
    tick.to(-0.01, 0.03, 0.225 + 0.05 * hump(t, 0.7, 0.05, 0.25), 0, 0, -0.5 * (1 - Math.min(1, q)), q);
    const b = span(t, 1.5, 1.7), y = 0.72 - 1.4 * ease(b); beam.to(0, y, 0.21, 0, 0, 0, b > 0 && b < 1 ? Math.max(0.08, Math.min(1, 1.18 - 0.85 * Math.pow(Math.max(0, -y) / 0.9, 1.4))) * Math.min(1, b * 8, (1 - b) * 8) : 0, 1, 1);
    orbit.to(0, -0.05 + 0.035 * sin(a * 2), 0, 0.2, 0, -0.16);
    [lock, dev, gem].forEach((p, i) => { const r = a + i * TAU / 3 + 0.4; p.to(1.14 * sin(r), 0.04 * sin(a * 3 + i), 1.14 * cos(r), 0, i === 1 ? a * 2 : i === 2 ? a * 3 : 0.3 * sin(a * 2), i === 2 ? a * 2 : 0, 1); });
  };
};
