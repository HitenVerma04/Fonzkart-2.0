// Orders: the Fonzkart box opens, a phone rises out and turns, goes back in, and the box is taped shut again.
import { badge, phone } from '../bits.js';
import { HALF, TAU, clamp, ease, hump, mix, pop, rrect, show, sin, span } from '../kit.js';

export default k => {
  const L = 5.4, W = 1.42, H = 0.92, D = 1.12, T = 0.045;
  k.set({ length: L, rest: 2.55, size: 1.5, yaw: 0.56, pitch: 0.34, look: [0, 0.2, 0], sway: 0.06, shade: 1.7 });
  const box = k.group();
  k.part(p => {
    p.use('kraft').at(0, -H / 2 + T / 2, 0).box(W, T, D, 0.012, 1);
    p.at(0, 0, D / 2 - T / 2).box(W, H, T, 0.014, 2).at(0, 0, -D / 2 + T / 2).box(W, H, T, 0.014, 2).at(W / 2 - T / 2, 0, 0).box(T, H, D, 0.014, 2).at(-W / 2 + T / 2, 0, 0).box(T, H, D, 0.014, 2);
    p.use('kraftIn').at(0, -H / 2 + T + 0.004, 0).box(W - T * 2, 0.008, D - T * 2, 0.001, 1);
    // Tape down the front, the F, the label, handling marks
    p.use('green').at(0, 0.0, D / 2 + 0.003).box(0.25, H * 0.985, 0.006, 0.002, 1);
    p.use('mint'); [0.3, 0.1, -0.1, -0.3].forEach(y => p.at(0, y, D / 2 + 0.007).box(0.25, 0.014, 0.002, 0.0005, 1));
    p.use('deep').at(-0.42, 0.02, D / 2 + 0.004).mark(0.42, 0.01);
    p.use('snow').at(0.42, 0.06, D / 2 + 0.004).slab(rrect(0.4, 0.5, 0.025), 0.01, 0.003);
    p.use('ink'); [0.018, 0.01, 0.024, 0.01, 0.016, 0.01, 0.022, 0.012, 0.016].reduce((x, w, i) => { p.at(x + w / 2, -0.07, D / 2 + 0.011).box(w, 0.13, 0.004, 0.001, 1); return x + w + 0.018; }, 0.28);
    p.at(0.36, 0.24, D / 2 + 0.011).box(0.2, 0.03, 0.004, 0.001, 1); p.use('grey').at(0.4, 0.18, D / 2 + 0.011).box(0.28, 0.02, 0.004, 0.001, 1).at(0.37, 0.13, D / 2 + 0.011).box(0.22, 0.02, 0.004, 0.001, 1);
    p.use('kraftIn').at(W / 2 + 0.003, 0.02, 0.24).box(0.004, 0.02, 0.2, 0.001, 1); for (const z of [0.18, 0.3]) p.at(W / 2 + 0.003, -0.14, z).box(0.004, 0.2, 0.028, 0.001, 1).at(W / 2 + 0.003, -0.055, z, 0.75).box(0.004, 0.075, 0.024, 0.001, 1).at(W / 2 + 0.003, -0.055, z, -0.75).box(0.004, 0.075, 0.024, 0.001, 1);
    p.use('kraftIn').at(W / 2 + 0.003, 0.1, -0.22, 0, HALF).slab(rrect(0.3, 0.12, 0.06), 0.004, 0);
  }, box);
  // Lids: two short ones left and right, two long ones front and back (these carry the tape)
  const lid = (w, d, tape) => k.part(p => { p.use('kraft').at(0, 0, d / 2).box(w, 0.03, d, 0.012, 2); if (tape) { p.use('green').at(0, 0.017, d / 2).box(0.25, 0.006, d - 0.002, 0.002, 1); p.use('mint'); [0.12, 0.32, 0.5].forEach(z => p.at(0, 0.0205, z).box(0.25, 0.002, 0.014, 0.0005, 1)); } }, box);
  const front = lid(W, D / 2, true), back = lid(W, D / 2, true), left = lid(D - 0.06, W * 0.34), right = lid(D - 0.06, W * 0.34);
  const mover = k.group(), device = k.part(p => phone(p, 1.16, { ui: 'logo', back: 'mint' }), mover);
  const tick = k.part(p => badge(p, 0.2, 'gold'), mover);
  const halo = k.part(p => { p.noShadow = true; p.use('glow').at(0, 0, 0, HALF).ring(0.52, 0.016, TAU, 60, 8); }, mover);
  const bits = [['gold', 0.13], ['blue', 0.1], ['pink', 0.12], ['mint', 0.1], ['violet', 0.09], ['lime', 0.1]].map(([c, s], i) => ({ i, p: k.part(p => { p.noShadow = true; p.use(c).box(s, s, s, s * 0.24); }) }));

  return t => {
    t %= L;
    const open = t < 3 ? pop(span(t, 0.5, 0.5)) : 1 - ease(span(t, 4.25, 0.42)), open2 = t < 3 ? pop(span(t, 0.36, 0.5)) : 1 - ease(span(t, 4.42, 0.42));
    const squash = hump(t, 0.12, 0.02, 0.14) - 0.7 * hump(t, 0.42, 0.02, 0.18) + 0.75 * hump(t, 4.86, 0.0, 0.13);
    const y0 = -1 + H / 2;
    box.to(0, y0 - squash * 0.045 + 0.09 * hump(t, 4.98, 0, 0.16), 0, 0, 0, 0.012 * sin(TAU * t / L), 1 + squash * 0.035, 1 - squash * 0.1, 1 + squash * 0.035);
    const top = H / 2 - 0.004;
    left.to(-W / 2 + 0.01, top - 0.016, 0, -2.05 * open, HALF, 0); right.to(W / 2 - 0.01, top - 0.016, 0, -2.15 * open, -HALF, 0);
    front.to(0, top + 0.012, D / 2 - 0.004, -2.25 * open2, Math.PI, 0); back.to(0, top + 0.012, -D / 2 + 0.004, -2.1 * open2, 0, 0);
    const up = t < 3 ? pop(span(t, 0.95, 0.95)) : 1 - ease(span(t, 3.45, 0.75)), s = clamp(span(t, 0.85, 0.2) * 1) * (1 - span(t, 4.15, 0.1));
    mover.to(0, mix(-0.75, 0.62, up) + 0.03 * sin(TAU * t / L * 2) * up, 0, 0, 0, 0, s > 0 ? 1 : 0);
    device.to(0, 0, 0, 0.04, 0.25 + TAU * ease(span(t, 1.15, 1.35)), 0.06, 0.94);
    halo.to(0, -0.42 + 0.3 * ((t * 0.5) % 1), 0, 0.05, 0, 0.05, 0.9 * up * (t < 3.4 ? show(t, 1.4, 3.1) : 0));
    tick.to(0.42, 0.42, 0.18, 0, 0.2, 0.1 * sin(TAU * t / L * 3), show(t, 2.05, 3.35, 0.4));
    bits.forEach(({ i, p }) => { const u = span(t, 1.05 + i * 0.05, 2.3), a = i * 1.047 + 0.3, r = 0.55 + 0.42 * pop(clamp(u * 2.4)); p.to((i % 2 ? 1 : -1) * (0.46 + 0.16 * (i % 3)) * (r + 0.1), -0.35 + 1.05 * pop(clamp(u * 1.9)) + 0.09 * (i % 3) - 0.5 * u * u, r * 0.4 * Math.cos(a) - 0.25, 3 * u + i, 4 * u + i, 0, Math.min(1, u * 9) * (1 - ease(span(u, 0.78, 0.22)))); });
  };
};
