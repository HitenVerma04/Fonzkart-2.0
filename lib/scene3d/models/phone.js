// Get a price: the phone turns once to show its Fonzkart back, then its price pops out of the screen.
import { phone, coin, badge } from '../bits.js';
import { HALF, TAU, ease, pop, rrect, show, sin, span } from '../kit.js';

export default k => {
  const L = 5;
  k.set({ length: L, rest: 3.4, size: 1.3, yaw: 0.34, pitch: 0.2, look: [0.02, 0.02, 0.05], sway: 0.06, shade: 1.35 });
  const all = k.group();
  const W = 0.98, H = 2.0, D = 0.15;
  const body = k.part(p => {
    p.use('chrome').slab(rrect(W, H, 0.19, 8), D, 0.045, 4);
    p.use('ink').at(0, 0, 0).slab(rrect(W * 1.004, H * 1.002, 0.19, 8), D * 0.34, 0.02);
    p.use('glassy').at(0, 0, D / 2).slab(rrect(W * 0.955, H * 0.977, 0.17, 8), 0.022, 0.008);
    p.use('screen').at(0, 0, D / 2 + 0.0115).slab(rrect(W * 0.875, H * 0.935, 0.135, 8), 0.004, 0);
    p.use('black').at(0, H * 0.425, D / 2 + 0.016).slab(rrect(0.27, 0.065, 0.032), 0.006, 0); p.use('navy').at(0.09, H * 0.425, D / 2 + 0.02, HALF).cyl(0.018, 0.004, 0.001, 16);
    p.use('steel').at(W / 2, 0.24, 0).box(0.03, 0.26, 0.062, 0.012, 2).at(-W / 2, 0.42, 0).box(0.03, 0.15, 0.062, 0.012, 2).at(-W / 2, 0.22, 0).box(0.03, 0.15, 0.062, 0.012, 2).at(-W / 2, 0.6, 0).box(0.03, 0.08, 0.062, 0.012, 2);
    p.use('ink'); [-0.16, -0.12, -0.08, 0.08, 0.12, 0.16].forEach(x => p.at(x, -H / 2, 0).cyl(0.012, 0.012, 0.002, 10)); p.at(0, -H / 2, 0).box(0.09, 0.012, 0.035, 0.005, 1);
    // Back: glass, camera island, the F
    p.use('green').at(0, 0, -D / 2).slab(rrect(W * 0.955, H * 0.977, 0.17, 8), 0.024, 0.01);
    p.use('snow').from(0, -0.16, -D / 2 - 0.012, 0, Math.PI).mark(0.62, 0.02).from();
    p.use('deep').from(0.2, 0.64, -D / 2 - 0.03, 0, Math.PI).slab(rrect(0.46, 0.5, 0.13), 0.06, 0.022);
    for (const [x, y] of [[0.1, 0.12], [0.1, -0.12], [-0.11, 0]]) { p.use('chrome').at(x, y, 0.045, HALF).cyl(0.088, 0.06, 0.014, 28); p.use('glassy').at(x, y, 0.07, HALF).cyl(0.068, 0.03, 0.008, 26); p.use('blue').at(x + 0.018, y + 0.02, 0.086).egg(0.018, 0.018, 0.006); }
    p.use('lamp').at(-0.12, 0.15, 0.035, HALF).cyl(0.028, 0.016, 0.004, 16); p.from();
    // What the screen shows all the time
    p.use('ink').at(-0.27, 0.86, D / 2 + 0.016).slab(rrect(0.13, 0.03, 0.015), 0.004, 0); p.use('ink').at(0.28, 0.86, D / 2 + 0.016).slab(rrect(0.08, 0.036, 0.01), 0.004, 0);
  }, all);
  const z = D / 2 + 0.03;
  const hero = k.part(p => { // the phone being sold
    p.use('mint').slab(rrect(0.74, 0.56, 0.08), 0.045, 0.016);
    p.use('ink').at(-0.17, 0, 0.04).slab(rrect(0.2, 0.42, 0.04), 0.045, 0.014); p.use('sky').at(-0.17, 0, 0.065).slab(rrect(0.17, 0.385, 0.028), 0.008, 0); p.use('blue').at(-0.17, -0.07, 0.07).slab(rrect(0.12, 0.12, 0.02), 0.012, 0.003);
    p.use('ink').at(0.16, 0.13, 0.03).slab(rrect(0.27, 0.05, 0.02), 0.02, 0.005); p.use('leaf').at(0.13, 0.03, 0.03).slab(rrect(0.21, 0.036, 0.016), 0.02, 0.005).at(0.15, -0.04, 0.03).slab(rrect(0.25, 0.036, 0.016), 0.02, 0.005);
    [0, 1, 2, 3].forEach(i => p.use(i < 3 ? 'gold' : 'snow').at(0.045 + i * 0.075, -0.15, 0.035, HALF).cyl(0.026, 0.02, 0.006, 16));
  }, body);
  const tiles = ['blue', 'gold', 'pink'].map((c, i) => k.part(p => {
    p.use(c).slab(rrect(0.215, 0.215, 0.055), 0.05, 0.018);
    p.use('snow'); if (i === 0) p.at(0, 0, 0.03).slab(rrect(0.08, 0.13, 0.016), 0.02, 0.005); if (i === 1) p.at(0, 0.02, 0.03).slab(rrect(0.13, 0.085, 0.02), 0.02, 0.005).at(0, -0.055, 0.03).slab(rrect(0.05, 0.02, 0.008), 0.02, 0.004); if (i === 2) p.at(0, 0, 0.03, HALF).cyl(0.052, 0.02, 0.006, 20);
  }, body));
  const button = k.part(p => { p.use('green').slab(rrect(0.74, 0.19, 0.095), 0.06, 0.022); p.use('snow').at(-0.06, 0, 0.035).slab(rrect(0.3, 0.04, 0.02), 0.012, 0.003); p.at(0.17, 0, 0.035).slab([[-0.035, 0.05], [-0.01, 0.05], [0.04, 0], [-0.01, -0.05], [-0.035, -0.05], [0.012, 0]].reverse(), 0.012, 0); }, body);
  // The price card, its coin and its tick
  const card = k.part(p => {
    p.use('snow').slab(rrect(1.34, 0.46, 0.12), 0.075, 0.028);
    p.use('ink').from(0.19, 0.07, 0.042).text('₹24,500', 0.172, 0.014).from();
    p.use('grey').at(0.03, -0.1, 0.042).slab(rrect(0.4, 0.042, 0.02), 0.012, 0.003); p.use('leaf').at(0.4, -0.1, 0.042).slab(rrect(0.12, 0.042, 0.02), 0.012, 0.003);
  }, all);
  const money = k.part(p => coin(p, 0.185, 0.07), card), tick = k.part(p => badge(p, 0.135), card);
  const bits = [['gold', 0.8, 0.95], ['pink', -0.82, 0.55], ['blue', 0.9, -0.62], ['mint', -0.85, -0.5]].map(([c, x, y], i) => ({ x, y, i, p: k.part(p => { p.noShadow = true; p.use(c).box(0.1, 0.1, 0.1, 0.026); }, all) }));

  return t => {
    t %= L;
    const spin = ease(span(t, 0.35, 1.45)), out = t > 4.72 || t < 0.35 ? 1 - ease(span(t < 1 ? t + L : t, 4.72, 0.5)) : show(t, 1.75, 99, 0.55);
    all.to(0, 0.02 + 0.035 * sin(TAU * t / L * 2), 0, 0, 0, 0.02 * sin(TAU * t / L));
    body.to(0, 0, 0, -0.03, spin * TAU - 0.05, 0);
    const lift = (from, n) => (t > 1.6 ? pop(span(t, 1.55 + from * 0.09, 0.45)) : 1 - ease(span(t, 0.05 + from * 0.03, 0.25)));
    hero.to(0, 0.42, z + 0.03 * lift(0) + 0.012 * sin(TAU * t / L * 2), 0, 0, 0, 1);
    tiles.forEach((p, i) => p.to(-0.262 + i * 0.262, -0.03, z + 0.05 * lift(1 + i) * (0.75 + 0.45 * sin(TAU * (t / L * 3) - i * 1.1)), 0, 0, 0, 1));
    button.to(0, -0.74, z + 0.02, 0, 0, 0, 1);
    card.to(0.17, -0.37 - 0.06 * (1 - out) + 0.02 * sin(TAU * t / L * 2 - 1), 0.42 * out + 0.12, 0.02, 0.1 + 0.03 * sin(TAU * t / L * 2), 0, 0.98 * out);
    money.to(-0.44, 0, 0.085, 0, t > 2 ? TAU * ease(span(t, 2.15, 0.95)) : 0, 0, 1);
    tick.to(0.66, 0.27, 0.07, 0, 0, 0.12 * sin(TAU * t / L * 2), t > 1 ? show(t, 2.35, 99, 0.4) : 1);
    bits.forEach(({ x, y, i, p }) => { const s = t > 1 ? show(t, 1.95 + i * 0.09, 99, 0.5) * out : out; p.to(x * (0.72 + 0.28 * s), y + 0.05 * sin(TAU * t / L * 2 + i * 1.7), 0.12, TAU * t / L + i, TAU * t / L + i * 2, 0, s); });
  };
};
