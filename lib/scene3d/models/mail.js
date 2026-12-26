// Messages: an envelope sealed with the F opens, a letter rises, a paper plane circles.
import { HALF, TAU, cos, ease, poly, pop, rrect, show, sin, span } from '../kit.js';

export default k => {
  const L = 5.2, W = 1.72, H = 1.14;
  k.set({ length: L, rest: 2.7, size: 1.36, yaw: 0.44, pitch: 0.2, look: [0.02, 0.1, 0], sway: 0.07, shade: 1.45 });
  const all = k.group();
  k.part(p => {
    p.use('white').slab(rrect(W, H, 0.1, 6), 0.05, 0.018); p.use('green').at(0, 0, 0.026).slab(rrect(W * 0.95, H * 0.93, 0.08, 6), 0.006, 0);
    p.use('snow').at(0, 0, 0.185).slab(poly([[-W / 2, H / 2 - 0.03, 0.06], [-W / 2, -H / 2, 0.1], [W / 2, -H / 2, 0.1], [W / 2, H / 2 - 0.03, 0.06], [0.08, -0.05, 0.08], [-0.08, -0.05, 0.08]], 0.08, 5), 0.045, 0.018);
    p.use('white'); for (const s of [1, -1]) p.at(s * (W / 2 - 0.02), -0.02, 0.09).box(0.04, H * 0.93, 0.21, 0.018); p.at(0, -H / 2 + 0.02, 0.09).box(W * 0.95, 0.04, 0.21, 0.018);
    p.use('grey'); for (const s of [1, -1]) p.at(0, 0, 0.21).pipe([[s * (W / 2 - 0.1), -H / 2 + 0.07, 0], [s * 0.12, -0.1, 0]], 0.0065, { seg: 4, sides: 6 });
    // Air-mail edge
    for (let i = 0; i < 9; i++) p.use(i % 2 ? 'pink' : 'blue').at(-0.68 + i * 0.17, -H / 2 + 0.07, 0.211).slab([[-0.045, -0.022], [0.02, -0.022], [0.045, 0.022], [-0.02, 0.022]], 0.006, 0);
  }, all);
  const flap = k.part(p => { p.use('snow').slab(poly([[-W / 2 + 0.01, 0, 0.03], [0, -0.7, 0.14], [W / 2 - 0.01, 0, 0.03]], 0.08, 6), 0.04, 0.014); p.use('mint').at(0, -0.02, -0.022).slab(poly([[-W / 2 + 0.12, 0, 0.03], [0, -0.58, 0.1], [W / 2 - 0.12, 0, 0.03]], 0.08, 6), 0.006, 0); p.use('green').at(0, -0.52, 0.03, HALF).cyl(0.145, 0.06, 0.024, 26); p.use('snow').at(0, -0.52, 0.062).mark(0.17, 0.014); }, all);
  const letter = k.part(p => {
    p.use('snow').slab(rrect(1.46, 1.02, 0.05), 0.022, 0.006); p.use('green').at(-0.5, 0.34, 0.014).mark(0.2, 0.01); p.use('ink').at(0.05, 0.36, 0.013).slab(rrect(0.62, 0.05, 0.02), 0.006, 0); p.use('grey').at(-0.02, 0.27, 0.013).slab(rrect(0.48, 0.036, 0.016), 0.006, 0);
    p.use('blue').at(-0.42, 0.02, 0.013).slab(rrect(0.42, 0.28, 0.04), 0.014, 0.004); p.use('grey'); [0.12, 0.04, -0.04].forEach((y, i) => p.at(0.24 - i * 0.03, y, 0.013).slab(rrect(0.68 - i * 0.06, 0.034, 0.016), 0.006, 0));
  }, all);
  const alert = k.part(p => { p.use('pink').at(0, 0, 0, HALF).cyl(0.19, 0.1, 0.035, 36); p.use('snow').from(-0.012, 0, 0.052).text('1', 0.2, 0.02).from(); }, all);
  const plane = k.part(p => { // nose towards +x
    p.use('snow'); const wing = s => [[0.26, 0], [-0.24, s * 0.2], [-0.16, s * 0.03]]; p.at(0, 0.03, 0, HALF - 0.22).slab(wing(1), 0.012, 0.002, 1).at(0, 0.03, 0, HALF + 0.22).slab(wing(-1), 0.012, 0.002, 1); p.use('sky').at(0, 0, 0).slab([[0.26, 0.03], [-0.17, 0.035], [-0.2, -0.09]], 0.014, 0.002, 1);
  });
  const trail = Array.from({ length: 9 }, () => k.part(p => { p.noShadow = true; p.use('glow').ball(0.02, 10, 8); }));
  const where = q => { const b = TAU * q; return [1.2 * cos(b), 0.52 + 0.24 * sin(b * 2 + 0.5), 0.62 * sin(b) + 0.02]; };

  return t => {
    t %= L; const a = TAU * t / L;
    all.to(0, -0.22 + 0.03 * sin(a * 2), 0, -0.06, 0.05 * sin(a), 0.012 * sin(a * 2));
    const open = t < 3 ? ease(span(t, 0.35, 0.55)) : 1 - ease(span(t, 4.35, 0.5)), up = t < 3 ? pop(span(t, 0.95, 0.75)) : 1 - ease(span(t, 3.75, 0.6));
    flap.to(0, H / 2 - 0.012, 0.21 - 0.17 * open, 3.0 * open, 0, 0); letter.to(0.01, -0.04 + 0.66 * up, 0.1, 0, 0, 0.02 * up);
    alert.to(W / 2 - 0.04, H / 2 - 0.02, 0.27, 0, 0, 0.12 * sin(a * 4) * (t > 1.6 && t < 2.6 ? 1 : 0.2), show(t, 1.45, 4.2, 0.45));
    const q = t / L, p0 = where(q), p1 = where(q + 0.006), dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
    plane.g.rotation.order = 'YZX'; plane.to(...p0, 0.35 * sin(a), Math.atan2(-dz, dx), Math.atan2(dy, Math.hypot(dx, dz)), 1);
    trail.forEach((p, i) => { const w = where(q - 0.035 - i * 0.017); p.to(w[0], w[1], w[2], 0, 0, 0, 1 - i * 0.09); });
  };
};
