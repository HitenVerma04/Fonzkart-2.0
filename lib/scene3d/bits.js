// Small things that several models share: a phone, a coin, a boxed parcel, a tick badge, a tree…
// Each adds its shapes to the part it is given, around the origin set with `p.from(…)`.
import { HALF, RUPEE, TAU, cos, disc, poly, rrect, sin, stroke } from './kit.js';

/** A phone `h` high, screen towards +z. `ui`: what it shows ('tiles' | 'logo' | 'tick' | 'blank'). */
export function phone(p, h = 1, { body = 'ink', back = 'green', ui = 'tiles', tone = 'green' } = {}) {
  const w = h * 0.49, d = h * 0.062, r = h * 0.085;
  p.use(body).slab(rrect(w, h, r, 6), d, d * 0.32);
  p.use(back).at(0, 0, -d * 0.5).slab(rrect(w * 0.955, h * 0.977, r * 0.9, 6), d * 0.12, d * 0.05);
  p.use('glassy').at(0, 0, d * 0.5).slab(rrect(w * 0.95, h * 0.975, r * 0.88, 6), d * 0.08, d * 0.03);
  p.use(ui === 'logo' ? 'green' : 'screen').at(0, 0, d * 0.545).slab(rrect(w * 0.88, h * 0.935, r * 0.7, 6), d * 0.05, 0);
  p.use('black').at(0, h * 0.425, d * 0.6).slab(rrect(w * 0.27, h * 0.026, h * 0.013), d * 0.06, 0);
  p.use('steel').at(w * 0.5, h * 0.13, 0).box(h * 0.014, h * 0.12, d * 0.42, h * 0.005, 1);
  p.at(-w * 0.5, h * 0.2, 0).box(h * 0.014, h * 0.075, d * 0.42, h * 0.005, 1).at(-w * 0.5, h * 0.1, 0).box(h * 0.014, h * 0.075, d * 0.42, h * 0.005, 1);
  if (ui === 'logo') p.use('snow').at(0, 0, d * 0.62).mark(h * 0.34, d * 0.12);
  if (ui === 'tick') { p.use(tone).at(0, h * 0.04, d * 0.66, HALF).cyl(w * 0.3, d * 0.2, d * 0.06, 30); p.use('snow').at(0, h * 0.04, d * 0.84).tick(w * 0.34, d * 0.14); p.use('grey').at(0, -h * 0.2, d * 0.62).slab(rrect(w * 0.5, h * 0.028, h * 0.014), d * 0.08, 0); p.at(0, -h * 0.26, d * 0.62).slab(rrect(w * 0.34, h * 0.022, h * 0.011), d * 0.08, 0); }
  if (ui === 'tiles') {
    p.use(tone).at(0, h * 0.27, d * 0.66).slab(rrect(w * 0.76, h * 0.2, h * 0.03), d * 0.14, d * 0.05);
    ['blue', 'gold', 'pink', 'violet'].forEach((c, i) => p.use(c).at((i % 2 ? 1 : -1) * w * 0.2, h * (i < 2 ? 0.055 : -0.125), d * 0.66).slab(rrect(w * 0.35, h * 0.155, h * 0.028), d * 0.14, d * 0.05));
    p.use('ink').at(0, -h * 0.3, d * 0.66).slab(rrect(w * 0.76, h * 0.09, h * 0.045), d * 0.14, d * 0.05);
  }
  // Camera island
  p.use(body).at(w * 0.2, h * 0.33, -d * 0.62).slab(rrect(w * 0.44, h * 0.2, h * 0.045), d * 0.36, d * 0.1);
  for (const [x, y] of [[0.1, 0.375], [0.1, 0.285], [0.3, 0.33]]) {
    p.use('chrome').at(w * x, h * y, -d * 0.86, HALF).cyl(h * 0.031, d * 0.22, d * 0.05, 20);
    p.use('glassy').at(w * x, h * y, -d * 0.98, HALF).cyl(h * 0.023, d * 0.1, d * 0.03, 18);
  }
}

/** A rupee coin lying in the x-y plane. */
export function coin(p, r = 0.25, d = 0.075) {
  p.use('coin').at(0, 0, 0, HALF).cyl(r, d, d * 0.28, 36);
  for (const s of [1, -1]) {
    p.use('coin').at(0, 0, s * d * 0.5).ring(r * 0.8, r * 0.055, TAU, 34, 6);
    p.use('coinDark').at(0, 0, s * d * 0.5, 0, s > 0 ? 0 : Math.PI).rupee(r * 0.95, d * 0.42);
  }
}

/** A round badge with a tick, facing +z. */
export function badge(p, r = 0.22, color = 'green', d = r * 0.42) {
  p.use('snow').at(0, 0, -d * 0.1, HALF).cyl(r * 1.13, d * 0.7, d * 0.22, 36);
  p.use(color).at(0, 0, d * 0.06, HALF).cyl(r, d, d * 0.26, 36);
  p.use('snow').at(0, 0, d * 0.6).tick(r * 1.08, d * 0.34);
}

/** A closed, taped and labelled parcel, centred. */
export function parcel(p, w = 0.6, h = 0.46, d = 0.5, { logo = true } = {}) {
  p.use('kraft').box(w, h, d, Math.min(w, h, d) * 0.035, 2);
  p.use('tape').box(w * 0.17, h * 1.012, d * 1.012, 0.004, 1);
  if (logo) p.use('deep').at(w * 0.29, h * 0.02, d * 0.5).mark(h * 0.4, 0.008);
  p.use('snow').at(-w * 0.3, h * 0.08, d * 0.505).slab(rrect(w * 0.26, h * 0.44, 0.01, 2), 0.008, 0);
  p.use('ink'); [0, 1, 2, 3, 4].forEach(i => p.at(-w * 0.385 + i * w * 0.042, h * 0.0, d * 0.512).box(w * (i % 2 ? 0.012 : 0.02), h * 0.14, 0.004, 0.001, 1));
  p.use('grey').at(-w * 0.3, h * 0.2, d * 0.512).box(w * 0.18, h * 0.035, 0.004, 0.001, 1);
}

export function tree(p, s = 1, round = true) {
  p.use('wood').at(0, 0.09 * s, 0).cyl(0.022 * s, 0.18 * s, 0.004, 10);
  if (round) { p.use('leaf').at(0, 0.27 * s, 0).ball(0.12 * s, 16, 12); p.use('leaf2').at(0.055 * s, 0.215 * s, 0.045 * s).ball(0.075 * s, 14, 10); }
  else { p.use('leaf2').at(0, 0.2 * s, 0).cyl(0.13 * s, 0.17 * s, 0.03 * s, 18, 0.05 * s); p.use('leaf').at(0, 0.32 * s, 0).cyl(0.095 * s, 0.16 * s, 0.025 * s, 18, 0.012 * s); }
}

/** A little person, feet at y = 0, about 1.45 high, facing +z. Returns its moving parts. */
export function person(k, parent, { shirt = 'green', legs = 'navy', skin = 'skin', hair = 'cap', logo = false, lanyard = false } = {}) {
  const all = k.group(parent);
  k.part(p => {
    for (const s of [1, -1]) { p.use(legs).at().pipe([[s * 0.08, 0.52, 0], [s * 0.09, 0.3, 0.01], [s * 0.09, 0.09, 0]], 0.078, { r2: 0.062, sides: 14, seg: 10 }); p.use('snow').at(s * 0.095, 0.045, 0.035).box(0.115, 0.09, 0.2, 0.042); p.use('ink').at(s * 0.095, 0.012, 0.035).box(0.12, 0.026, 0.206, 0.012, 2); }
    p.use(shirt).at(0, 0, 0, 0, 0, 0, [1, 1, 0.82]).lathe([[0, 0.46], [0.15, 0.46], [0.182, 0.49], [0.196, 0.6], [0.208, 0.78], [0.196, 0.88], [0.14, 0.965], [0.07, 1.0], [0, 1.0]], 34); p.use(legs).at(0, 0.485, 0, 0, 0, 0, [1, 1, 0.82]).lathe([[0, -0.05], [0.14, -0.04], [0.175, 0.0], [0.15, 0.03], [0, 0.03]], 28);
    p.use(skin).at(0, 1.0, 0).cyl(0.062, 0.12, 0.01, 18);
    if (logo) p.use('snow').at(0.0, 0.76, 0.166, -0.06).mark(0.2, 0.012);
    if (lanyard) { p.use('gold').at().pipe([[-0.085, 0.965, 0.09], [-0.03, 0.82, 0.162], [0, 0.74, 0.172]], 0.0085, { sides: 6 }).pipe([[0.085, 0.965, 0.09], [0.03, 0.82, 0.162], [0, 0.74, 0.172]], 0.0085, { sides: 6 }); p.use('snow').at(0, 0.665, 0.178, -0.05).slab(rrect(0.12, 0.16, 0.02), 0.014, 0.004); p.use('green').at(0, 0.695, 0.187, -0.05).slab(rrect(0.08, 0.05, 0.01), 0.006, 0); p.use('grey').at(0, 0.635, 0.187, -0.05).slab(rrect(0.08, 0.016, 0.007), 0.006, 0); }
  }, all);
  const head = k.part(p => {
    p.use(skin).egg(0.18, 0.192, 0.176).at(0, -0.01, 0.178).egg(0.022, 0.024, 0.02).at(0.178, -0.005, 0).egg(0.03, 0.042, 0.03).at(-0.178, -0.005, 0).egg(0.03, 0.042, 0.03);
    for (const s of [1, -1]) { p.use('ink').at(s * 0.066, 0.025, 0.164).egg(0.017, 0.024, 0.012); p.use('rose').at(s * 0.105, -0.045, 0.14).egg(0.022, 0.015, 0.012); }
    p.use('ink').at().pipe([[-0.045, -0.068, 0.162], [0, -0.086, 0.166], [0.045, -0.068, 0.162]], 0.0085, { sides: 6 });
    const dome = (r, from) => Array.from({ length: 11 }, (_, i) => { const a = from + (HALF - from) * i / 10; return [r * cos(a), r * sin(a)]; });
    if (hair === 'cap') { p.use('green').at(0, 0.055, -0.005, 0.1).lathe([[0.17, 0], ...dome(0.196, 0.02)], 34); p.use('deep').from(0, 0.075, 0.15, 0.12).at(0, 0, 0, HALF).slab(poly([[-0.14, -0.02, 0.02], [0.14, -0.02, 0.02], [0.115, 0.15, 0.08], [-0.115, 0.15, 0.08]], 0.04), 0.022, 0.008).from(); p.use('snow').at(0, 0.145, 0.176, -0.42).mark(0.1, 0.012); p.use('deep').at(0, 0.25, -0.02).ball(0.018, 10, 8); }
    if (hair === 'short') { p.use('hair').at(0, 0.03, -0.018, -0.32).lathe([[0.17, 0.0], ...dome(0.2, 0.04)], 32); p.at(0.05, 0.17, 0.1).egg(0.11, 0.05, 0.075).at(-0.06, 0.175, 0.09).egg(0.1, 0.045, 0.07); }
    if (hair === 'bun') { p.use('hair').at(0, 0.02, -0.02, -0.36).lathe([[0.17, -0.02], ...dome(0.202, -0.08)], 32); p.at(0, 0.21, -0.1).ball(0.085, 18, 14).at(-0.075, 0.15, 0.1, 0, 0, 0.5).egg(0.1, 0.045, 0.06).at(0.085, 0.14, 0.1, 0, 0, -0.6).egg(0.1, 0.042, 0.055); p.use('gold').at(0, 0.165, -0.085, HALF - 0.4).ring(0.055, 0.014, TAU, 22, 6); }
  }, all);
  const arm = (s, hold) => k.part(p => { p.use(shirt).at().pipe([[0, 0, 0], [s * 0.055, -0.13, 0.0], [s * 0.06, -0.22, 0.03]], 0.062, { r2: 0.054, sides: 14, seg: 10 }); p.use(skin).at().pipe([[s * 0.06, -0.22, 0.03], [s * 0.045, -0.31, 0.1], [s * 0.02, -0.35, 0.17]], 0.043, { r2: 0.038, sides: 12, seg: 9 }).at(s * 0.015, -0.355, 0.195).ball(0.05, 16, 12); if (hold) { p.from(s * 0.015, -0.34, 0.225); hold(p); p.from(); } }, all);
  const place = (part, s, rx = 0, rz = 0) => part.to(s * 0.19, 0.89, 0, rx, 0, rz);
  return { all, head, arm, place, face: (ry = 0, rx = 0, rz = 0, y = 0) => head.to(0, 1.17 + y, 0.012, rx, ry, rz) };
}

export function gearWheel(p, R, teeth, color, hub = 'snow', d = 0.2) {
  p.use(color).slab([gearOutline(teeth, R)], d, 0.035);
  p.use(hub).at(0, 0, d * 0.5, HALF).cyl(R * 0.52, 0.06, 0.02, 40);
  p.use('ink').at(0, 0, d * 0.5 + 0.03, HALF).cyl(R * 0.2, 0.05, 0.015, 26);
  for (let i = 0; i < 6; i++) p.use('ink').at(R * 0.36 * cos(TAU * i / 6), R * 0.36 * sin(TAU * i / 6), d * 0.5 + 0.026, HALF).cyl(R * 0.05, 0.03, 0.008, 14);
}
const gearOutline = (n, R) => {
  const out = [], q = TAU / n, r = R * 0.82;
  for (let i = 0; i < n; i++) for (const [k, f] of [[r, -0.33], [R, -0.19], [R, 0.19], [r, 0.33]]) out.push([k * cos((i + f) * q), k * sin((i + f) * q)]);
  return poly(out, 0.045, 3);
};
export { RUPEE, disc, stroke };
