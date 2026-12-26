// The Fonzkart hub: boxes stop in the scanner gate, then a robot arm stamps them with a tick.
import { badge, parcel } from '../bits.js';
import { HALF, TAU, clamp, cos, ease, hump, mix, pop, rrect, sin, span } from '../kit.js';

export default k => {
  const L = 3.2, TOP = -0.42, STOPS = [-1.62, -0.56, 0.56, 1.62];
  k.set({ length: L, rest: 2.35, size: 1.78, yaw: 0.5, pitch: 0.3, look: [0.02, -0.1, -0.05], sway: 0.05, shade: 2.1 });
  k.part(p => {
    p.use('snow').at(0, -0.955, -0.08).box(3.0, 0.09, 1.9, 0.045); p.use('mint').at(0, -0.905, -0.08, -HALF).slab([rrect(2.86, 1.76, 0.16), rrect(2.8, 1.7, 0.14)], 0.01, 0);
    // Belt, rails, legs, side lights
    p.use('rubber').at(0, TOP - 0.1, 0.12).slab(rrect(2.84, 0.2, 0.1, 8), 0.56, 0.015); for (const z of [0.44, -0.2]) { p.use('snow').at(0, TOP - 0.09, z).box(2.72, 0.17, 0.06, 0.028); p.use('green').at(0, TOP - 0.09, z + 0.033).box(2.5, 0.03, 0.008, 0.004, 1); }
    p.use('steel'); for (const x of [-1.15, -0.4, 0.4, 1.15]) for (const z of [0.42, -0.18]) p.at(x, -0.72, z).box(0.07, 0.42, 0.07, 0.02, 2); for (const x of [-1.32, 1.32]) p.at(x, TOP - 0.1, 0.12, HALF).cyl(0.05, 0.7, 0.01, 18);
    // Gate
    for (const z of [0.6, -0.36]) { p.use('snow').at(STOPS[1], -0.3, z).box(0.34, 1.24, 0.13, 0.05); p.use('ink').at(STOPS[1], -0.28, z + (z > 0 ? -0.066 : 0.066)).box(0.2, 0.86, 0.01, 0.004, 1); p.use('glow').at(STOPS[1], -0.26, z + (z > 0 ? -0.072 : 0.072)).box(0.03, 0.8, 0.01, 0.004, 1); }
    p.use('snow').at(STOPS[1], 0.36, 0.12).box(0.42, 0.24, 1.13, 0.07); p.use('green').at(STOPS[1], 0.63, 0.12).box(0.3, 0.32, 0.72, 0.07); p.use('snow').at(STOPS[1] + 0.152, 0.63, 0.12, 0, HALF).mark(0.22, 0.02).at(STOPS[1], 0.64, 0.482).mark(0.2, 0.02);
    p.use('ink').at(STOPS[1], 0.36, 0.688).slab(rrect(0.26, 0.11, 0.04), 0.02, 0.006); p.use('glow').at(STOPS[1] - 0.07, 0.36, 0.702, HALF).cyl(0.024, 0.01, 0.003, 14); p.use('glowGold').at(STOPS[1], 0.36, 0.702, HALF).cyl(0.024, 0.01, 0.003, 14); p.use('glowPink').at(STOPS[1] + 0.07, 0.36, 0.702, HALF).cyl(0.024, 0.01, 0.003, 14);
    p.use('ink').at(STOPS[1], 0.23, 0.12).box(0.24, 0.03, 0.6, 0.012, 1); p.use('snow').at(STOPS[1], -0.34, 0.668).slab(rrect(0.18, 0.4, 0.04), 0.01, 0.003); p.use('ink').at(STOPS[1], -0.3, 0.675).slab(rrect(0.13, 0.22, 0.02), 0.008, 0); p.use('glow').at(STOPS[1], -0.27, 0.68).tick(0.1, 0.006);
    // Arm base, a stack of finished boxes
    p.use('ink').at(0.98, -0.86, -0.7).cyl(0.26, 0.12, 0.04, 34); p.use('snow').at(0.98, -0.66, -0.7).cyl(0.19, 0.34, 0.05, 30, 0.15); p.use('green').at(0.98, -0.54, -0.7).cyl(0.168, 0.05, 0.015, 30);
    p.from(-1.12, -0.76, -0.68, 0, 0.12); parcel(p, 0.42, 0.3, 0.36); p.from(-1.16, -0.48, -0.7, 0, -0.18); parcel(p, 0.34, 0.25, 0.3); p.from();
  });
  const ribs = Array.from({ length: 13 }, () => k.part(p => { p.noShadow = true; p.use('road').box(0.022, 0.008, 0.5, 0.003, 1); }));
  const boxes = [0, 1, 2].map(i => { const g = k.group(); k.part(p => parcel(p, ...[[0.5, 0.36, 0.42], [0.5, 0.36, 0.42], [0.5, 0.36, 0.42]][i]), g); return { g, tick: k.part(p => { p.from(0, 0, 0, -HALF); badge(p, 0.115, 'green', 0.045); }, g) }; });
  const beam = k.part(p => { p.noShadow = true; p.use('beam').slab(rrect(0.012, 0.012, 0.004), 0.7, 0).at(0, 0, 0).box(0.02, 0.6, 0.76, 0.004, 1); }), line = k.part(p => { p.noShadow = true; p.use('glow').box(0.026, 0.016, 0.78, 0.006, 1); });
  // Robot arm: two links and a stamp, bent to reach where it should
  const A = 0.66, B = 0.7, base = [0.98, -0.44, -0.7];
  const turret = k.group(), upper = k.part(p => { p.use('snow').at(0, A / 2, 0).box(0.15, A + 0.02, 0.13, 0.06); p.use('green').at(0, A / 2, 0.066).box(0.05, A * 0.6, 0.012, 0.005, 1); p.use('ink').at(0, 0, 0, HALF).cyl(0.125, 0.22, 0.03, 26); p.use('green').at(0, 0, 0.112, HALF).cyl(0.07, 0.02, 0.006, 22); }, turret);
  const fore = k.part(p => { p.use('ink').at(0, 0, 0, HALF).cyl(0.1, 0.2, 0.03, 24); p.use('gold').at(0, 0, 0.102, HALF).cyl(0.055, 0.02, 0.006, 20); p.use('snow').at(0, B / 2, 0).box(0.115, B, 0.105, 0.05); p.use('ink').at(0, B, 0, HALF).cyl(0.066, 0.13, 0.02, 20); }, turret);
  const hand = k.part(p => { p.use('steel').at(0, -0.07, 0).cyl(0.034, 0.12, 0.008, 16); p.use('green').at(0, -0.15, 0).cyl(0.105, 0.07, 0.024, 28); p.use('glow').at(0, -0.188, 0).cyl(0.09, 0.01, 0.003, 26); }, turret);

  return t => {
    t %= L; const go = ease(span(t, 0, 1.15)), top = TOP + 0.18;
    boxes.forEach(({ g, tick }, i) => {
      const x = mix(STOPS[i], STOPS[i + 1], go), s = i === 0 ? pop(clamp(go * 1.6)) : i === 2 ? 1 - ease(clamp((go - 0.55) / 0.45)) : 1;
      const press = i === 1 ? hump(t, 1.98, 0, 0.1) : 0; g.to(x, top - (i === 2 ? 0.1 * go : 0), 0.12, 0, 0, 0, s, s * (1 - 0.07 * press), s);
      tick.to(0, 0.19, 0, 0, 0, 0, i === 2 ? 1 : i === 1 && t > 2.05 ? pop(span(t, 2.05, 0.35)) : 0);
    });
    ribs.forEach((p, i) => { const x = -1.3 + ((i / 13 + (go * 1.1) / 2.6) % 1) * 2.6; p.to(x, TOP + 0.003, 0.12, 0, 0, 0, clamp((1.3 - Math.abs(x)) * 12)); });
    const scan = span(t, 1.25, 1.3), y = -0.05 - 0.34 * (0.5 - 0.5 * cos(scan * TAU)); beam.to(STOPS[1], -0.12, 0.12, 0, 0, 0, scan > 0 && scan < 1 ? 1 : 0); line.to(STOPS[1] + 0.26, y, 0.12, 0, 0, 0, 0); line.to(STOPS[1], y, 0.12, 0, 0, 0, scan > 0 && scan < 1 ? 1 : 0);
    // The stamp's path: waits above, comes down on the box, goes back up
    const down = ease(span(t, 1.6, 0.42)) - ease(span(t, 2.15, 0.5)), idle = 0.03 * sin(TAU * t / L);
    const tx = STOPS[2], tz = 0.12, ty = mix(0.52 + idle, top + 0.185 + 0.19, down), dx = Math.hypot(tx - base[0], tz - base[2]), dy = ty - base[1], d = Math.min(A + B - 0.01, Math.hypot(dx, dy)), a0 = Math.atan2(dy, dx) + Math.acos(clamp((A * A + d * d - B * B) / (2 * A * d), -1, 1));
    const ex = A * cos(a0), ey = A * sin(a0), a1 = Math.atan2(dy - ey, dx - ex);
    turret.to(...base, 0, Math.atan2(-(tz - base[2]), tx - base[0]), 0); upper.to(0, 0, 0, 0, 0, a0 - HALF); fore.to(ex, ey, 0, 0, 0, a1 - HALF); hand.to(dx, dy, 0);
  };
};
