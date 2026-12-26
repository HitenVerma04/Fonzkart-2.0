// Settings: three meshing gears and a spanner that turns a nut.
import { gearWheel } from '../bits.js';
import { HALF, TAU, arc, cos, ease, mix, sin, span } from '../kit.js';

export default k => {
  const L = 5;
  k.set({ length: L, rest: 1.2, size: 1.3, yaw: 0.45, pitch: 0.16, look: [0.02, 0.0, 0], sway: 0.12, shade: 1.3 });
  const all = k.group();
  const G = [{ n: 12, R: 0.68, x: -0.34, y: 0.1, c: 'green' }, { n: 8, R: 0.462, c: 'gold', th: 0.55 }, { n: 7, R: 0.41, c: 'blue', th: -0.98 }];
  const pitch = g => g.R * 0.91;
  for (const g of G.slice(1)) { const d = pitch(G[0]) + pitch(g); g.x = G[0].x + d * cos(g.th); g.y = G[0].y + d * sin(g.th); }
  G.forEach((g, i) => { g.p = k.part(p => gearWheel(p, g.R, g.n, g.c, 'snow', 0.24 - i * 0.02), all); });
  k.part(p => { p.use('steel'); G.forEach(g => p.at(g.x, g.y, -0.04, HALF).cyl(g.R * 0.13, 0.42, 0.02, 18)); }, all);
  const spanner = k.part(p => {
    const head = (cx, r, s) => { const o = arc(cx, 0, r, s > 0 ? 0.62 : Math.PI + 0.62, s > 0 ? TAU - 0.62 : 3 * Math.PI - 0.62, 20); const m = r * 0.48; return [...o, [cx + s * r * 0.34, -m * s], [cx - s * r * 0.12, -m * 0.55 * s], [cx - s * r * 0.12, m * 0.55 * s], [cx + s * r * 0.34, m * s]]; };
    p.use('chrome').slab(head(0, 0.19, -1), 0.085, 0.02); p.at(0.58, 0, 0).slab([[-0.42, -0.062], [0.42, -0.05], [0.42, 0.05], [-0.42, 0.062]], 0.075, 0.024); p.at(1.08, 0, 0).slab([arc(0, 0, 0.12, 0, TAU * 0.98, 26), arc(0, 0, 0.062, 0, TAU * 0.98, 6)], 0.085, 0.02); p.use('pink').at(0.56, 0, 0).slab([[-0.2, -0.036], [0.2, -0.03], [0.2, 0.03], [-0.2, 0.036]], 0.09, 0.012);
  }, all);
  const nut = k.part(p => { p.use('coin').slab([arc(0, 0, 0.115, 0, TAU * 5 / 6, 5)], 0.13, 0.02); p.use('coinDark').at(0, 0, 0.06, HALF).cyl(0.058, 0.04, 0.008, 20); }, all);
  const sparks = Array.from({ length: 6 }, (_, i) => k.part(p => { p.noShadow = true; p.use(['gold', 'mint', 'pink'][i % 3]).box(0.07, 0.07, 0.07, 0.018); }, all));

  return t => {
    t %= L; const a = TAU * t / L, f0 = -t / L * TAU * 7 / 12 * 1; // seven teeth a loop, so every wheel lands on a tooth again
    all.to(0, 0.03 * sin(a * 2), 0);
    G.forEach((g, i) => { const q0 = TAU / G[0].n, q = TAU / g.n, rot = i ? g.th + Math.PI - q * (0.5 - (g.th - f0) / q0) : f0; g.p.to(g.x, g.y, i * 0.015, 0, 0, rot); });
    // The spanner pulls, lets go, and goes back
    const pull = t < 2.5 ? ease(span(t, 0.3, 0.9)) - ease(span(t, 1.4, 0.7)) : ease(span(t, 2.8, 0.9)) - ease(span(t, 3.9, 0.7)), off = t < 2.5 ? Math.sin(Math.PI * span(t, 1.4, 0.7)) : Math.sin(Math.PI * span(t, 3.9, 0.7));
    const turned = (ease(span(t, 0.3, 0.9)) + ease(span(t, 2.8, 0.9))) * TAU / 6;
    spanner.to(-0.86, -0.64, 0.3 + 0.12 * off, 0, 0, mix(0.12, 0.12 + TAU / 6, pull)); nut.to(-0.86, -0.64, 0.3, 0, 0, turned + 0.12 + 0.26);
    sparks.forEach((p, i) => { const s = t < 2.5 ? span(t, 0.75, 0.75) : span(t, 3.25, 0.75), b = i * 1.05 + 0.4; p.to(-0.86 + cos(b) * 0.5 * ease(s), -0.64 + sin(b) * 0.42 * ease(s) + 0.1 * s, 0.4, 4 * s, 5 * s + i, 0, s > 0 && s < 1 ? Math.sin(Math.PI * s) : 0); });
  };
};
