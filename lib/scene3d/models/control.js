// The dashboard: a screen whose bars, ring and cards stand out of the glass and keep moving.
import { badge } from '../bits.js';
import { HALF, TAU, cos, pop, rrect, show, sin, span } from '../kit.js';

export default k => {
  const L = 5;
  k.set({ length: L, rest: 2.9, size: 1.42, yaw: 0.44, pitch: 0.2, look: [0.06, 0.06, 0.1], sway: 0.08, shade: 1.5 });
  const all = k.group();
  k.part(p => {
    p.use('snow').at(0, -0.965, -0.08).box(1.0, 0.07, 0.58, 0.034); p.use('steel').at(0, -0.74, -0.13, 0.08).box(0.36, 0.5, 0.06, 0.026);
    p.use('ink').at(0, 0.1, 0).slab(rrect(2.2, 1.5, 0.15, 7), 0.12, 0.045, 4); p.use('steel').at(0, 0.1, -0.03).slab(rrect(2.215, 1.515, 0.155, 7), 0.03, 0.008); p.use('screen').at(0, 0.1, 0.061).slab(rrect(2.08, 1.38, 0.1, 6), 0.006, 0);
    p.use('green').at(-0.0, -0.72, 0.055).box(0.05, 0.012, 0.02, 0.005, 1);
    // Side bar with the F
    p.use('deep').at(-0.89, 0.1, 0.068).slab(rrect(0.22, 1.28, 0.07), 0.014, 0.004); p.use('snow').at(-0.89, 0.6, 0.078).mark(0.15, 0.01);
    ['mint', 'leaf', 'leaf', 'leaf', 'leaf'].forEach((c, i) => p.use(c).at(-0.89, 0.36 - i * 0.17, 0.078).slab(rrect(0.11, 0.06, 0.022), 0.01, 0.003));
    p.use('ink').at(-0.5, 0.67, 0.068).slab(rrect(0.4, 0.06, 0.03), 0.01, 0.002); p.use('grey').at(0.42, 0.67, 0.068).slab(rrect(0.5, 0.07, 0.035), 0.01, 0.002); p.use('gold').at(0.89, 0.67, 0.07, HALF).cyl(0.05, 0.014, 0.004, 22);
    p.use('snow').at(-0.23, -0.27, 0.068).slab(rrect(0.98, 0.56, 0.05), 0.014, 0.004).at(0.64, -0.27, 0.068).slab(rrect(0.64, 0.56, 0.05), 0.014, 0.004);
    p.use('grey'); [0, 1, 2].forEach(i => p.at(-0.23, -0.14 - i * 0.13, 0.077).box(0.86, 0.006, 0.004, 0.001, 1));
  }, all);
  const kpi = [['blue', '42'], ['gold', '18'], ['pink', '7']].map(([c, n], i) => k.part(p => { p.use('snow').slab(rrect(0.5, 0.34, 0.06), 0.045, 0.016); p.use(c).at(-0.14, 0, 0.028, HALF).cyl(0.075, 0.02, 0.007, 24); p.use('ink').from(0.08, 0.035, 0.026).text(n, 0.13, 0.012).from(); p.use('grey').at(0.09, -0.085, 0.026).slab(rrect(0.2, 0.03, 0.014), 0.008, 0.002); }, all));
  const bars = ['green', 'blue', 'green', 'gold', 'green', 'pink'].map(c => k.part(p => p.use(c).at(0, 0.5, 0).box(0.095, 1, 0.13, 0.026, 3), all));
  const ring = k.part(p => { [['green', 0, 0.5], ['gold', 0.52, 0.24], ['pink', 0.78, 0.2]].forEach(([c, a, l]) => { const from = TAU * a + 0.1, len = TAU * l - 0.14; p.use(c).at(0, 0, 0, 0, 0, from).ring(0.175, 0.052, len, 30, 12); for (const q of [from, from + len]) p.at(0.175 * cos(q), 0.175 * sin(q), 0).ball(0.052, 14, 10); }); }, all);
  const trend = k.part(p => { p.use('snow').slab(rrect(0.8, 0.5, 0.09), 0.06, 0.022); p.use('mint').at(0, -0.02, 0.036).slab([[-0.32, -0.16], [0.32, -0.16], [0.32, 0.13], [0.14, 0.02], [0.0, 0.05], [-0.16, -0.07], [-0.32, -0.1]], 0.008, 0); p.use('green').at(0, -0.02, 0.05).pipe([[-0.32, -0.1, 0], [-0.16, -0.07, 0], [0, 0.05, 0], [0.14, 0.02, 0], [0.32, 0.13, 0]], 0.017); p.use('ink').at(-0.2, 0.17, 0.034).slab(rrect(0.26, 0.04, 0.02), 0.01, 0.002); }, all);
  const dot = k.part(p => { p.use('snow').ball(0.05); p.use('gold').at(0, 0, 0.018).ball(0.04); }, trend), note = k.part(p => { p.use('snow').slab(rrect(0.78, 0.27, 0.09), 0.06, 0.022); p.use('ink').at(0.1, 0.04, 0.034).slab(rrect(0.34, 0.045, 0.02), 0.01, 0.002); p.use('grey').at(0.06, -0.045, 0.034).slab(rrect(0.26, 0.035, 0.016), 0.01, 0.002); }, all), ok = k.part(p => badge(p, 0.09), note);
  const path = [[-0.32, -0.12], [-0.16, -0.09], [0, 0.03], [0.14, 0], [0.32, 0.11]];

  return t => {
    t %= L; const a = TAU * t / L;
    all.to(0, 0.018 * sin(a * 2), 0, -0.05);
    kpi.forEach((p, i) => p.to(-0.44 + i * 0.585, 0.4, 0.1 + 0.055 * (0.5 + 0.5 * sin(a * 2 - i * 1.2))));
    const h = [0.3, 0.2, 0.42, 0.28, 0.5, 0.36]; bars.forEach((p, i) => p.to(-0.59 + i * 0.145, -0.5, 0.11, 0, 0, 0, 1, h[i] * (0.78 + 0.22 * sin(a * 2 - i * 0.85)) * (0.94 + 0.06 * sin(a * 3 + i)), 1));
    ring.to(0.64, -0.27, 0.13, 0, 0, -a);
    const q = 0.5 - 0.5 * cos(a * 2), u = q * 4, j = Math.min(3, Math.floor(u)), f = u - j;
    trend.to(1.0, 0.86 + 0.03 * sin(a * 2 + 1), 0.42, 0, 0.0, 0.03, 1); dot.to(path[j][0] + (path[j + 1][0] - path[j][0]) * f, path[j][1] + (path[j + 1][1] - path[j][1]) * f, 0.055);
    note.to(-0.84, -0.52 + 0.025 * sin(a * 2 + 3), 0.4, 0, 0, -0.02, show(t, 0.7, 4.4, 0.5)); ok.to(-0.25, 0, 0.05, 0, 0, 0, t > 1.05 ? pop(span(t, 1.05, 0.4)) : 0);
  };
};
