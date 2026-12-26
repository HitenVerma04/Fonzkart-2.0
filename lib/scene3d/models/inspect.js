// The check at the door: a magnifier goes over the phone and each point is ticked off.
import { badge, phone } from '../bits.js';
import { HALF, TAU, ease, mix, pop, rrect, sin, span } from '../kit.js';

export default k => {
  const L = 5;
  k.set({ length: L, rest: 1.5, size: 1.32, yaw: 0.4, pitch: 0.2, look: [0.06, 0.02, 0.1], sway: 0.08, shade: 1.45 });
  const all = k.group();
  const dev = k.group(all); k.part(p => phone(p, 1.9, { ui: 'tiles', back: 'green' }), dev);
  const scan = k.part(p => { p.noShadow = true; p.use('glow').box(0.86, 0.016, 0.02, 0.006, 1); p.use('beam').at(0, 0.09, 0).slab(rrect(0.82, 0.18, 0.02), 0.004, 0); }, dev);
  const lens = k.part(p => {
    p.use('chrome').ring(0.36, 0.05, TAU, 56, 14); p.use('green').at(0, 0, 0).ring(0.36, 0.057, TAU, 56, 6); p.use('chrome').at(0, 0, 0.03).ring(0.345, 0.028, TAU, 56, 10); p.use('pane').at(0, 0, 0, HALF).cyl(0.335, 0.04, 0.018, 44);
    p.use('chrome').at(0.32, -0.32, 0, 0, 0, Math.PI / 4).cyl(0.05, 0.14, 0.012, 20); p.use('ink').at(0.52, -0.52, 0, 0, 0, Math.PI / 4).cyl(0.068, 0.46, 0.032, 24); p.use('gold').at(0.385, -0.385, 0, 0, 0, Math.PI / 4).cyl(0.074, 0.045, 0.014, 24); p.use('snow').at(-0.17, 0.19, 0.03, 0, 0, 0.78).slab(rrect(0.16, 0.035, 0.017), 0.004, 0);
  }, all);
  const rows = ['blue', 'gold', 'pink'].map((c, i) => ({ i, p: k.part(p => { p.use('snow').slab(rrect(0.66, 0.24, 0.08), 0.06, 0.022); p.use(c).at(-0.2, 0, 0.034, HALF).cyl(0.062, 0.016, 0.005, 22); p.use('ink').at(0.07, 0.028, 0.032).slab(rrect(0.3, 0.036, 0.016), 0.008, 0.002); p.use('grey').at(0.03, -0.038, 0.032).slab(rrect(0.22, 0.028, 0.013), 0.008, 0.002); }, all), ok: k.part(p => badge(p, 0.085), all) }));
  const stops = [[-0.36, 0.52], [-0.12, 0.02], [-0.42, -0.42], [-0.36, 0.52]];

  return t => {
    t %= L; const a = TAU * t / L;
    all.to(0, 0.02 * sin(a * 2), 0); dev.to(-0.24, 0, 0, 0, 0.06 + 0.05 * sin(a), -0.04); scan.to(0, 0.8 * sin(a * 2 - HALF), 0.075);
    const u = t / L * 3, i = Math.min(2, Math.floor(u)), f = ease(Math.min(1, Math.max(0, (u - i - 0.55) / 0.45))), [x0, y0] = stops[i], [x1, y1] = stops[i + 1];
    lens.to(mix(x0, x1, f) + 0.012 * sin(a * 6), mix(y0, y1, f) + 0.012 * sin(a * 6 + 1.5), 0.42 + 0.05 * sin(Math.PI * f), 0, -0.06, 0.05 * sin(a * 2));
    rows.forEach(({ i: r, p, ok }) => { const on = 0.55 + r * 1.55, s = t > on ? pop(span(t, on, 0.4)) * (1 - ease(span(t, 4.62, 0.25))) : 0; p.to(0.78, 0.5 - r * 0.36, 0.22 + 0.02 * sin(a * 2 - r), 0, 0, 0, 1); ok.to(1.08, 0.58 - r * 0.36, 0.29, 0, 0, 0.1 * sin(a * 3 + r), s); });
  };
};
