// Repairs: a phone comes apart in layers, a screwdriver turns a screw, and it goes back together.
import { badge } from '../bits.js';
import { HALF, TAU, ease, hump, pop, rrect, sin, span } from '../kit.js';

export default k => {
  const L = 5.2, W = 0.98, H = 1.94;
  k.set({ length: L, rest: 2.3, size: 1.56, yaw: 0.3, pitch: 0.34, look: [-0.06, 0.16, 0], sway: 0.05, shade: 1.6 });
  const all = k.group(), layer = make => k.part(make, all);
  const shell = layer(p => { p.use('green').slab(rrect(W, H, 0.19, 8), 0.06, 0.024); p.use('ink').at(0, 0, 0.03).slab([rrect(W * 0.99, H * 0.995, 0.185, 8), rrect(W * 0.9, H * 0.95, 0.15, 8)], 0.05, 0.012); p.use('ink').at(0, 0, 0.031).slab(rrect(W * 0.9, H * 0.95, 0.15, 8), 0.006, 0); p.use('mint').at(0.0, -0.36, 0.036).slab([rrect(0.4, 0.4, 0.2, 10), rrect(0.34, 0.34, 0.17, 10)], 0.006, 0); });
  const inside = layer(p => {
    p.use('deep').at(0, 0.55, 0).slab(rrect(0.82, 0.62, 0.06), 0.035, 0.008); p.use('ink').at(-0.14, 0.5, 0.03).slab(rrect(0.26, 0.26, 0.02), 0.035, 0.008); p.use('snow').at(-0.14, 0.5, 0.049).mark(0.13, 0.006); p.use('steel').at(0.17, 0.42, 0.028).slab(rrect(0.2, 0.14, 0.015), 0.03, 0.006).at(-0.24, 0.74, 0.028).slab(rrect(0.24, 0.1, 0.015), 0.03, 0.006); p.use('coin'); [0, 1, 2, 3, 4, 5].forEach(i => p.at(0.06 + i * 0.045, 0.3, 0.022).box(0.022, 0.04, 0.012, 0.003, 1)); p.use('ink'); for (const [x, y] of [[0.19, 0.78], [0.19, 0.62]]) { p.at(x, y, 0.045, HALF).cyl(0.075, 0.07, 0.014, 24); } p.use('blue'); for (const [x, y] of [[0.19, 0.78], [0.19, 0.62]]) p.at(x, y, 0.082).egg(0.04, 0.04, 0.012);
    p.use('blue').at(-0.06, -0.28, 0.012).slab(rrect(0.62, 0.94, 0.06), 0.075, 0.022); p.use('snow').at(-0.06, -0.12, 0.052).slab(rrect(0.4, 0.05, 0.02), 0.006, 0).at(-0.06, -0.2, 0.052).slab(rrect(0.3, 0.035, 0.015), 0.006, 0); p.use('gold').at(-0.06, -0.45, 0.053).slab([[0.05, 0.13], [-0.09, -0.02], [-0.005, -0.02], [-0.05, -0.14], [0.09, 0.02], [0.005, 0.02]], 0.01, 0.002, 1); p.use('steel').at(0.35, -0.3, 0).box(0.05, 0.8, 0.03, 0.012, 1); p.use('grey').at(0, -0.86, 0.005).box(0.7, 0.1, 0.05, 0.02, 2);
  });
  const plate = layer(p => { p.use('steel').slab([rrect(W * 0.96, H * 0.965, 0.17, 8), rrect(W * 0.72, 0.52, 0.06).map(q => [q[0], q[1] + 0.52]), rrect(W * 0.72, 0.96, 0.08).map(q => [q[0], q[1] - 0.3])], 0.026, 0.008); p.use('coin'); for (const [x, y] of [[-0.41, 0.84], [0.41, 0.84], [-0.41, 0.22], [0.41, 0.22], [-0.41, -0.84], [0.41, -0.84]]) p.at(x, y, 0.014, HALF).cyl(0.022, 0.016, 0.004, 14); });
  const glass = layer(p => {
    p.use('chrome').at(0, 0, -0.012).slab(rrect(W, H, 0.19, 8), 0.04, 0.014); p.use('glassy').slab(rrect(W * 0.985, H * 0.992, 0.185, 8), 0.04, 0.012); p.use('screen').at(0, 0, 0.021).slab(rrect(W * 0.9, H * 0.945, 0.145, 8), 0.005, 0); p.use('black').at(0, H * 0.425, 0.026).slab(rrect(0.25, 0.06, 0.03), 0.004, 0);
    p.use('green').at(0, 0.4, 0.034).slab(rrect(0.72, 0.5, 0.08), 0.03, 0.01); p.use('snow').at(0, 0.4, 0.052).mark(0.3, 0.014); ['blue', 'gold', 'pink', 'violet', 'mint', 'sky'].forEach((c, i) => p.use(c).at(-0.25 + (i % 3) * 0.25, -0.05 - Math.floor(i / 3) * 0.26, 0.034).slab(rrect(0.2, 0.2, 0.055), 0.03, 0.01)); p.use('ink').at(0, -0.72, 0.034).slab(rrect(0.72, 0.16, 0.08), 0.03, 0.01);
  });
  const screw = layer(p => { p.use('coin').at(0, 0, 0, HALF).cyl(0.045, 0.026, 0.006, 20).at(0, 0, -0.05, HALF).cyl(0.018, 0.1, 0.004, 12); p.use('ink').at(0, 0, 0.014).box(0.055, 0.012, 0.006, 0.002, 1).at(0, 0, 0.014).box(0.012, 0.055, 0.006, 0.002, 1); });
  const driver = layer(p => { p.use('chrome').at(0, 0, 0.26, HALF).cyl(0.02, 0.5, 0.005, 14).at(0, 0, 0.03, HALF).cyl(0.012, 0.06, 0.003, 10); p.use('ink').at(0, 0, 0.53, HALF).cyl(0.05, 0.06, 0.014, 20); p.use('gold').at(0, 0, 0.78, HALF).lathe([[0, -0.24], [0.06, -0.24], [0.085, -0.18], [0.078, -0.06], [0.095, 0.08], [0.09, 0.2], [0.06, 0.245], [0, 0.25]], 28); p.use('ink'); for (let i = 0; i < 6; i++) { const b = TAU * i / 6; p.at(0.086 * Math.cos(b), 0.086 * Math.sin(b), 0.79).box(0.014, 0.014, 0.26, 0.006, 1); } });
  const ok = layer(p => badge(p, 0.2)), sparks = Array.from({ length: 5 }, (_, i) => layer(p => { p.noShadow = true; p.use(['gold', 'mint', 'pink', 'blue', 'gold'][i]).box(0.06, 0.06, 0.06, 0.016); }));

  return t => {
    t %= L; const a = TAU * t / L, o = i => pop(span(t, 0.35 + i * 0.1, 0.6)) - ease(span(t, 3.55 - i * 0.08, 0.6)), lift = 0.02 * sin(a * 2);
    // Lying back, layers rising towards the viewer
    all.to(0.02, -0.12 + lift, 0, -1.02, 0, 0); all.g.rotation.set(-1.02, 0, 0.42 + 0.05 * sin(a));
    shell.to(0, 0, -0.06 - 0.2 * o(0)); inside.to(0, 0, 0.0 + 0.09 * o(0)); plate.to(0, 0, 0.05 + 0.42 * o(1)); glass.to(-0.16 * o(2), 0.56 * o(2), 0.09 + 0.74 * o(2), 0.16 * o(2), 0, 0.05 * o(2));
    const work = span(t, 1.05, 0.35) * (1 - span(t, 3.0, 0.3)), turn = t > 1.4 ? (Math.min(t, 2.95) - 1.4) * 6 : 0, sx = 0.41, sy = -0.84, sz = 0.05 + 0.42 * o(1) + 0.16 * (1 - ease(span(t, 1.4, 1.5)));
    screw.to(sx, sy, sz, 0, 0, -turn, work > 0 || t > 1.4 && t < 3.5 ? 1 : 0.0); driver.to(sx, sy, sz + 0.012 + 0.7 * (1 - ease(Math.min(1, work))), 0, 0, -turn, work > 0.02 ? Math.min(1, work * 2) : 0);
    sparks.forEach((p, i) => { const u = ((t - 1.4) * 0.9 + i * 0.2) % 1, b = i * 1.26, live = t > 1.45 && t < 2.95; p.to(sx + 0.24 * u * Math.cos(b), sy + 0.24 * u * Math.sin(b), sz + 0.16 * u, 3 * u, 2 * u, 0, live ? Math.sin(Math.PI * u) : 0); });
    ok.to(0.42, 0.86, 0.3, 0, 0, 0.08 * sin(a * 3), t > 4.05 ? pop(span(t, 4.05, 0.35)) * (1 - ease(span(t, 4.95, 0.25))) : 0); void hump;
  };
};
