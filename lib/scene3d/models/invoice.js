// Bills and reports: a Fonzkart invoice adds itself up and gets its stamp.
import { badge, coin } from '../bits.js';
import { HALF, TAU, disc, ease, hump, mix, pop, rrect, sin, span } from '../kit.js';

export default k => {
  const L = 4.8;
  k.set({ length: L, rest: 3.0, size: 1.34, yaw: 0.42, pitch: 0.2, look: [0.02, 0.04, 0.05], sway: 0.08, shade: 1.4 });
  const all = k.group(), W = 1.42, H = 1.94;
  const zig = (w, h) => { const o = [[-w / 2, h / 2], [-w / 2, -h / 2]]; const n = 11; for (let i = 0; i < n; i++) { o.push([-w / 2 + (i + 0.5) * w / n, -h / 2 + 0.065], [-w / 2 + (i + 1) * w / n, -h / 2]); } o.push([w / 2, h / 2]); return o; };
  k.part(p => { p.use('mint').at(0.1, 0.03, -0.09, 0, 0, -0.07).slab(zig(W, H), 0.035, 0.008, 2); p.use('grey').at(0.05, 0.02, -0.045, 0, 0, -0.035).slab(zig(W, H), 0.03, 0.008, 2); }, all);
  k.part(p => {
    p.use('snow').slab(zig(W, H), 0.045, 0.01, 2); p.use('green').at(0, 0.75, 0.024).slab(rrect(1.24, 0.3, 0.07), 0.026, 0.009); p.use('snow').at(-0.47, 0.75, 0.044).mark(0.2, 0.014); p.use('mint').at(0.02, 0.79, 0.04).slab(rrect(0.6, 0.055, 0.026), 0.012, 0.003).at(-0.06, 0.7, 0.04).slab(rrect(0.44, 0.04, 0.018), 0.012, 0.003);
    p.use('grey').at(0, -0.26, 0.026).box(1.2, 0.01, 0.006, 0.002, 1); p.use('ink'); [0.03, 0.01, 0.02, 0.01, 0.03, 0.01, 0.015, 0.025, 0.01, 0.02].reduce((x, w) => { p.at(x + w / 2, -0.72, 0.026).box(w, 0.16, 0.006, 0.001, 1); return x + w + 0.02; }, -0.55);
  }, all);
  const items = [['blue', '18,200'], ['gold', '4,500'], ['pink', '1,800']].map(([c, n], i) => k.part(p => { p.use(c).at(-0.5, 0, 0.012).slab(rrect(0.16, 0.16, 0.045), 0.026, 0.008); p.use('ink').at(-0.19, 0.03, 0.006).slab(rrect(0.34, 0.045, 0.02), 0.012, 0.003); p.use('grey').at(-0.23, -0.045, 0.006).slab(rrect(0.26, 0.032, 0.015), 0.01, 0.002); p.use('ink').from(0.4, 0, 0.008).text(n, 0.11, 0.012).from(); void i; }, all));
  const total = k.part(p => { p.use('green').from(0.1, 0, 0.014).text('₹24,500', 0.205, 0.026).from(); }, all);
  const stamp = k.part(p => { p.use('wood').at(0, 0, 0.42, HALF).lathe([[0, -0.2], [0.1, -0.2], [0.07, -0.06], [0.055, 0.04], [0.1, 0.14], [0.115, 0.2], [0.09, 0.27], [0, 0.3]], 28); p.use('coin').at(0, 0, 0.215, HALF).cyl(0.115, 0.03, 0.01, 26); p.use('ink').at(0, 0, 0.12, HALF).cyl(0.22, 0.16, 0.035, 36); p.use('green').at(0, 0, 0.032, HALF).cyl(0.205, 0.03, 0.006, 36); }, all);
  const mark = k.part(p => { p.use('green').slab([disc(0.185, 40), disc(0.157, 36)], 0.012, 0.003, 1).tick(0.2, 0.012); }, all), money = k.part(p => coin(p, 0.2, 0.07), all), ok = k.part(p => badge(p, 0.15, 'gold'), all);

  return t => {
    t %= L; const a = TAU * t / L, out = 1 - ease(span(t, 4.42, 0.25)), hit = hump(t, 2.02, 0, 0.1);
    all.to(0, 0.02 + 0.028 * sin(a * 2), 0, -0.05 - 0.02 * hit, 0.05 * sin(a), 0.01 * sin(a * 2));
    items.forEach((p, i) => { const u = pop(span(t, 0.2 + i * 0.26, 0.45)); p.to(-0.0 + 0.25 * (1 - u), 0.42 - i * 0.235, 0.024 + 0.05 * hump(t, 0.35 + i * 0.26, 0.02, 0.2), 0, 0, 0, Math.min(1, u) * out); });
    total.to(-0.02, -0.38, 0.024, 0, 0, 0, t > 1.05 ? pop(span(t, 1.05, 0.45)) * out : 0);
    const down = ease(span(t, 1.6, 0.45)), up = ease(span(t, 2.2, 0.45)), z = mix(0.75, 0.0, down) + 0.6 * up; stamp.to(0.45 + 0.25 * up, -0.74 + 0.22 * up, 0.03 + z, 0, 0, -0.25, Math.min(1, span(t, 1.45, 0.25) * 1.0) * (1 - ease(span(t, 2.42, 0.25))));
    mark.to(0.45, -0.74, 0.028, 0, 0, -0.25, t > 2.05 ? out : 0); money.to(-0.86, -0.42 + 0.03 * sin(a * 2 + 1), 0.24, 0, a * 2, 0, 1); ok.to(0.8, 0.86 + 0.02 * sin(a * 3), 0.18, 0, 0.1, 0.1 * sin(a * 2), t > 2.5 ? pop(span(t, 2.5, 0.4)) * out : 0);
  };
};
