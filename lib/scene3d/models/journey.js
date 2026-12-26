// How selling works, as one living scene: a phone gets its price, is picked up, checked, and becomes money in the wallet.
// Four round stages stand behind a belt; the phone rides along it and changes at each one.
import { badge, coin, parcel, phone as phoneBit, tree } from '../bits.js';
import { HALF, TAU, clamp, ease, hump, mix, pop, rrect, sin, span } from '../kit.js';
import inspect from './inspect.js';
import phone from './phone.js';
import scooter from './scooter.js';
import wallet from './wallet.js';

export default k => {
  const L = 12, STEP = L / 4, X = [-4.5, -1.5, 1.5, 4.5], Z = -0.5, BZ = 0.92, BY = -0.74;
  k.set({ length: L, rest: 5.52, size: 1.86, yaw: 0, pitch: 0.27, look: [0, -0.08, 0], sway: 0.035, shade: 7.4, reach: 7.2, shadow: 0.55 });
  const edge = 6.35;
  k.part(p => {
    // Belt with two white rails, open at both ends
    p.use('rubber').at(0, BY - 0.075, BZ).box(edge * 2, 0.12, 0.62, 0.05); p.use('snow').at(0, BY - 0.07, BZ + 0.36).box(edge * 2, 0.2, 0.1, 0.045).at(0, BY - 0.07, BZ - 0.36).box(edge * 2, 0.2, 0.1, 0.045); p.use('green').at(0, BY - 0.07, BZ + 0.413).box(edge * 2 - 0.3, 0.035, 0.008, 0.004, 1);
    p.use('steel'); for (let i = 0; i < 9; i++) p.at(-5.6 + i * 1.4, -0.92, BZ).box(0.09, 0.16, 0.74, 0.03, 2);
    // Stages
    X.forEach((x, i) => { p.use('snow').at(x, -0.95, Z).cyl(1.14, 0.1, 0.045, 64); p.use('white').at(x, -0.895, Z).cyl(0.98, 0.03, 0.012, 60); p.use(['glow', 'glowGold', 'glowBlue', 'glowPink'][i]).at(x, -0.893, Z, HALF).ring(1.055, 0.016, TAU, 72, 6); });
    // Little gardens between them
    for (const [x, z, s, r] of [[-3.02, -1.12, 1.05, 1], [-2.78, -0.86, 0.75, 0], [3.0, -1.1, 1.0, 1], [3.22, -0.84, 0.72, 0]]) { p.from(x, -1, z).at(); tree(p, s * 1.5, r); p.from(); }
  });
  const dashes = Array.from({ length: 22 }, () => k.part(p => { p.noShadow = true; p.use('glow').box(0.3, 0.012, 0.05, 0.006, 1); }));
  const shows = [[phone, 0.86, 2, 0.35], [scooter, 0.84, 3, 0.1], [inspect, 0.86, 2, 0.35], [wallet, 0.82, 2, 0.35]].map(([m, s, n, y], i) => ({ m: k.put(m), s, n, y: -0.88 + s * 1.0 + (i === 1 ? 0.0 : 0.06), i, yaw: [0.12, 0.34, 0.16, 0.2][i] }));
  const halos = X.map((x, i) => k.part(p => { p.noShadow = true; p.use(['glow', 'glowGold', 'glowBlue', 'glowPink'][i]).at(0, 0, 0, HALF).ring(1, 0.012, TAU, 72, 6); }));

  // The traveller: phone → parcel → checked parcel → coins
  const rider = k.group(), device = k.part(p => phoneBit(p, 0.74, { ui: 'logo', back: 'mint' }), rider), box = k.part(p => parcel(p, 0.62, 0.42, 0.44), rider), tick = k.part(p => badge(p, 0.15), rider);
  // The scan tunnel between the second and the third stage
  const GX = 0.12, front = BZ + 0.5;
  k.part(p => {
    for (const s of [1, -1]) { p.use('snow').at(GX, -0.36, BZ + s * 0.5).slab([rrect(1.06, 1.2, 0.16), rrect(0.8, 0.76, 0.1)], 0.13, 0.035); p.use('glow').at(GX, -0.36, BZ + s * 0.5 + 0.066).slab([rrect(0.84, 0.8, 0.12), rrect(0.8, 0.76, 0.1)], 0.012, 0.003, 1); }
    p.use('snow').at(GX, 0.17, BZ).box(1.02, 0.13, 0.96, 0.05); p.use('grey').at(GX, 0.09, BZ).box(0.72, 0.05, 0.86, 0.02, 2);
    p.use('green').at(GX, 0.41, BZ + 0.18).box(0.66, 0.34, 0.2, 0.07); p.use('snow').at(GX, 0.41, BZ + 0.283).mark(0.23, 0.018); p.use('steel').at(GX, 0.24, BZ + 0.18).cyl(0.07, 0.06, 0.01, 24);
    ['fresh', 'gold', 'pink'].forEach((c, i) => p.use(c).at(GX - 0.41 + i * 0.075, 0.15, front + 0.068, HALF).cyl(0.024, 0.02, 0.006, 20));
    p.use('mint').at(GX + 0.34, 0.15, front + 0.068).box(0.2, 0.05, 0.012, 0.006, 1);
  });
  const beam = k.part(p => { p.noShadow = true; p.use('beam').box(0.02, 0.72, 0.84, 0.004, 1); });
  const coins = Array.from({ length: 5 }, () => k.part(p => coin(p, 0.17, 0.06)));

  return t => {
    t %= L; const a = TAU * t / L;
    dashes.forEach((p, i) => { const x = -edge + ((i / 22 + t / L * 12 / 22) % 1) * edge * 2; p.to(x, BY - 0.012, BZ, 0, 0, 0, clamp((edge - 0.25 - Math.abs(x)) * 2.5)); });
    shows.forEach(({ m, s, n, y, i, yaw }) => {
      m.play(((t / L * n * m.length) + [0.2, 0, 3.9, 0.55][i] * 1) % m.length);
      const on = hump((t + L - i * STEP + 0.5) % L, 0, 1.7, 0.5); m.to(X[i], y, Z, 0, yaw, 0, s * (1 + 0.045 * on));
      const u = (t + L - i * STEP) % L / 1.5; halos[i].to(X[i], -0.885, Z, 0, 0, 0, u < 1 ? 0.75 + 0.42 * ease(u) : 0, u < 1 ? 1 - 0.9 * u : 0);
    });
    // Along the belt: waits a moment at each stage
    const i = Math.min(3, Math.floor(t / STEP)), u = t - i * STEP, go = i < 3 ? ease(clamp((u - (STEP - 1.15)) / 1.15)) : 0, x = mix(X[i], X[Math.min(3, i + 1)], go), leaving = i === 3 ? ease(span(u, 1.0, 0.4)) : 0, start = i === 0 ? pop(span(u, 0.15, 0.5)) : 1;
    const settle = hump(t, 3.0 - 0.05, 0, 0.16) + hump(t, 6.0 - 0.05, 0, 0.16) + hump(t, 9.0 - 0.05, 0, 0.16);
    rider.to(x, BY, BZ, 0, 0, -0.05 * sin(Math.PI * go), start * (1 - leaving) * (1 + 0.03 * settle), start * (1 - leaving) * (1 - 0.06 * settle), start * (1 - leaving));
    const boxed = t < 3.35 ? 0 : t < 9.4 ? pop(span(t, 3.35, 0.4)) : 1; device.to(0, 0.39 + 0.05 * sin(a * 6) + 0.5 * hump(t, 3.05, 0, 0.3), 0, 0, 0.35 + TAU * ease(span(t, 0.4, 1.3)), 0, 1 - ease(span(t, 3.3, 0.22))); box.to(0, 0.21, 0, 0, 0.2, 0, boxed);
    tick.to(0.2, 0.5, 0.2, 0, 0.15, 0.08 * sin(a * 8), t > 6.2 ? pop(span(t, 6.2, 0.4)) : 0);
    const lit = hump(t, 5.12, 0.55, 0.14); beam.to(GX + 0.3 * sin((t - 5.1) * 7.5), -0.35, BZ, 0, 0, 0, lit, lit, 1);
    coins.forEach((p, j) => { const q = span(t, 10.05 + j * 0.13, 0.8), h = 4 * q * (1 - q); p.to(X[3] + mix(0.0, -0.32 + j * 0.14, q), mix(BY + 0.3, 0.42, q) + 0.75 * h, mix(BZ, Z + 0.1, q), 0.2, 9 * q + j, 0.2, Math.min(1, q * 8) * (1 - span(q, 0.92, 0.08))); });
  };
};
