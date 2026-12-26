// Pickup times: a calendar whose marker walks to the booked day, and a clock.
import { badge } from '../bits.js';
import { HALF, TAU, cos, ease, mix, pop, rrect, sin, span } from '../kit.js';

export default k => {
  const L = 4.8, cols = [-0.54, -0.27, 0, 0.27, 0.54], rows = [0.16, -0.12, -0.4];
  k.set({ length: L, rest: 3.3, size: 1.34, yaw: 0.44, pitch: 0.2, look: [0.08, 0.0, 0.05], sway: 0.08, shade: 1.45 });
  const all = k.group();
  k.part(p => {
    p.use('grey').at(0, -0.04, -0.09).slab(rrect(1.66, 1.62, 0.16, 7), 0.08, 0.03); p.use('snow').slab(rrect(1.7, 1.66, 0.17, 7), 0.13, 0.045, 4); p.use('green').at(0, 0.62, 0.014).slab(rrect(1.72, 0.44, 0.15, 7), 0.15, 0.045, 4);
    p.use('snow').at(-0.62, 0.61, 0.09).mark(0.22, 0.016); p.from(0.05, 0.61, 0.09).text('24', 0.2, 0.018).from(); p.use('mint').at(0.48, 0.61, 0.09).slab(rrect(0.4, 0.07, 0.035), 0.012, 0.003);
    for (const x of [-0.44, 0.44]) { p.use('ink').at(x, 0.8, 0.05, HALF).cyl(0.045, 0.1, 0.012, 20); p.use('chrome').at(x, 0.88, 0.02, 0, HALF).ring(0.12, 0.028, TAU, 30, 10); }
    rows.forEach((y, r) => cols.forEach((x, c) => { if (r * 5 + c > 13) return; p.use(r === 1 && c === 4 ? 'rose' : r === 0 && c === 1 ? 'mint' : 'grey').at(x, y, 0.066).slab(rrect(0.2, 0.2, 0.05), 0.02, 0.006); }));
  }, all);
  const mark = k.part(p => { p.use('green').slab(rrect(0.255, 0.255, 0.07), 0.085, 0.028); }, all), done = k.part(p => { p.use('snow').tick(0.17, 0.03); }, all);
  const clock = k.group(all);
  k.part(p => { p.use('gold').at(0, 0, 0, HALF).cyl(0.42, 0.16, 0.05, 48); p.use('snow').at(0, 0, 0.055, HALF).cyl(0.345, 0.07, 0.016, 44); for (let i = 0; i < 12; i++) { const a = TAU * i / 12; p.use(i % 3 ? 'grey' : 'ink').at(0.285 * cos(a), 0.285 * sin(a), 0.092, 0, 0, a).box(i % 3 ? 0.03 : 0.055, 0.018, 0.012, 0.004, 1); } p.use('gold').at(0, 0.45, 0).box(0.09, 0.07, 0.09, 0.025); }, clock);
  const hour = k.part(p => p.use('ink').at(0, 0.075, 0).box(0.036, 0.19, 0.016, 0.008, 2), clock), min = k.part(p => p.use('green').at(0, 0.11, 0).box(0.026, 0.27, 0.016, 0.008, 2), clock); k.part(p => p.use('ink').at(0, 0, 0.115, HALF).cyl(0.03, 0.03, 0.008, 18), clock);
  const tick = k.part(p => badge(p, 0.17, 'gold'), all);
  const stops = [0, 1, 2, 3, 8, 7, 12];

  return t => {
    t %= L; const a = TAU * t / L;
    all.to(0, 0.03 * sin(a * 2), 0, 0, 0.05 * sin(a), 0);
    const u = span(t, 0.3, 2.3) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(u)), f = ease(Math.min(1, (u - i) * 1.5)), P = n => [cols[stops[n] % 5], rows[Math.floor(stops[n] / 5)]], [x0, y0] = P(i), [x1, y1] = P(i + 1), out = 1 - ease(span(t, 4.4, 0.25));
    mark.to(mix(x0, x1, f), mix(y0, y1, f), 0.09 + 0.09 * sin(Math.PI * f) * (t < 2.6 ? 1 : 0), 0, 0, 0, Math.min(1, pop(span(t, 0.02, 0.28))) * out); done.to(x1, y1, 0.145, 0, 0, 0, t > 2.55 ? pop(span(t, 2.6, 0.35)) * out : 0);
    clock.to(0.74, -0.62, 0.3, 0, 0.04 * sin(a * 2), 0); min.to(0, 0, 0.105, 0, 0, -a * 3); hour.to(0, 0, 0.1, 0, 0, -a - 1.0);
    tick.to(-0.86, -0.52 + 0.025 * sin(a * 2 + 1), 0.3, 0, 0.2, 0.08 * sin(a * 3), t > 2.8 ? pop(span(t, 2.8, 0.4)) * out : 0);
  };
};
