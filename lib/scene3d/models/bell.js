// Alerts: a brass bell swings, rings spread, a new order pops up.
import { HALF, TAU, curve, hump, pop, ease, rrect, show, sin, span, arc } from '../kit.js';

export default k => {
  const L = 4;
  k.set({ length: L, rest: 1.95, size: 1.2, yaw: 0.4, pitch: 0.14, look: [0, 0.06, 0], sway: 0.1, shade: 1.3 });
  const all = k.group(), swing = k.group(all);
  k.part(p => {
    p.use('gold').at(0, -1.2, 0).lathe([[0, 0.2], [0.44, 0.12], [0.55, 0.02], [0.66, -0.02], ...curve([[0.7, -0.01], [0.725, 0.05], [0.68, 0.11], [0.55, 0.22], [0.47, 0.4], [0.43, 0.6], [0.37, 0.79], [0.25, 0.92], [0.11, 0.985], [0, 0.99]], 40)], 56);
    p.use('coin').at(0, -1.1, 0, HALF).ring(0.695, 0.034, TAU, 54, 10); p.use('snow').at(0, -0.79, 0, HALF).ring(0.468, 0.018, TAU, 48, 8);
    p.use('coin').at(0, -0.1, 0).ring(0.105, 0.036, TAU, 32, 12); p.use('green').at(0, -0.215, 0).cyl(0.115, 0.05, 0.018, 28); p.use('snow').at(0, -0.63, 0.432, -0.27).mark(0.3, 0.05);
  }, swing);
  const clap = k.part(p => { p.use('ink').at(0, -0.12, 0).cyl(0.026, 0.28, 0.006, 12).at(0, -0.3, 0).ball(0.125, 26, 18); }, swing);
  const waves = [1, -1].flatMap(s => [0, 1].map(i => ({ s, i, p: k.part(p => { p.noShadow = true; p.use(i ? 'mint' : 'glow').at().pipe(arc(0, 0, 0.98 + i * 0.2, s > 0 ? -0.42 : Math.PI - 0.42, s > 0 ? 0.42 : Math.PI + 0.42, 9), 0.024); }, all) })));
  const alert = k.part(p => { p.use('pink').at(0, 0, 0, HALF).cyl(0.235, 0.13, 0.045, 40); p.use('snow').from(-0.015, 0, 0.066).text('1', 0.26, 0.024).from(); }, all);
  const note = k.part(p => { p.use('snow').slab(rrect(0.92, 0.32, 0.1), 0.08, 0.03); p.use('green').at(-0.3, 0, 0.044).slab(rrect(0.2, 0.2, 0.055), 0.02, 0.006); p.use('snow').at(-0.3, 0, 0.058).mark(0.13, 0.01); p.use('ink').at(0.1, 0.05, 0.043).slab(rrect(0.44, 0.05, 0.022), 0.01, 0.002); p.use('grey').at(0.05, -0.05, 0.043).slab(rrect(0.34, 0.04, 0.018), 0.01, 0.002); }, all);

  return t => {
    t %= L; const a = TAU * t / L, d = Math.exp(-Math.max(0, t - 0.3) * 0.85), ring = t < 0.3 ? ease(span(t, 0, 0.3)) : 1, s = ring * d * (1 - span(t, 3.6, 0.4)) * sin((t - 0.12) * TAU * 1.5);
    all.to(0, 0.03 * sin(a * 2), 0); swing.to(0, 0.98, 0, 0, 0.12 * sin(a), 0.36 * s); clap.to(0, -0.95, 0, 0, 0, -0.42 * ring * d * sin((t - 0.32) * TAU * 1.5));
    waves.forEach(({ s: q, i, p }) => { const v = Math.max(hump(t, 0.3 + i * 0.14, 0.12, 0.2), hump(t, 0.98 + i * 0.14, 0.12, 0.2), 0.8 * hump(t, 1.66 + i * 0.14, 0.1, 0.2)); p.to(0.0, -0.1, 0.1, 0, 0, 0, v > 0.02 ? 0.82 + 0.18 * v : 0, undefined, 1); void q; });
    const out = 1 - ease(span(t, 3.55, 0.25)); alert.to(0.5, 0.62, 0.42, 0, 0, 0.1 * sin(a * 4), t > 0.45 ? pop(span(t, 0.45, 0.4)) * out : 0);
    note.to(-0.42, -0.62 + 0.02 * sin(a * 2 + 1), 0.62, 0, 0.05, -0.02, show(t, 1.1, 3.4, 0.45));
  };
};
