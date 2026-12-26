// The store: striped awning, the real ONZKA₹T sign, phones in the window, a door that sends out a parcel.
import { badge, parcel, phone, tree } from '../bits.js';
import { HALF, TAU, clamp, cos, disc, ease, hump, poly, pop, rrect, show, sin, span } from '../kit.js';

export default k => {
  const L = 5;
  k.set({ length: L, rest: 0.05, size: 1.5, yaw: 0.44, pitch: 0.2, look: [0, -0.02, 0.1], sway: 0.07, shade: 1.9 });
  k.part(p => {
    // Pavement
    p.use('snow').at(0, -0.955, 0.16).box(2.3, 0.09, 1.72, 0.04); p.use('grey'); [-0.77, -0.26, 0.26, 0.77].forEach(x => p.at(x, -0.909, 0.7).box(0.012, 0.006, 0.6, 0.002, 1)); p.at(0, -0.909, 0.7).box(2.2, 0.006, 0.012, 0.002, 1);
    // Walls
    p.use('white').at(0, -0.32, -0.12).box(1.84, 1.2, 0.96, 0.05); p.use('ink').at(0, -0.86, -0.12).box(1.87, 0.11, 0.99, 0.03, 2); p.use('grey').at(0, 0.3, -0.12).box(1.92, 0.08, 1.04, 0.03, 2);
    // Side window and lamp
    p.use('ink').at(0.925, -0.3, -0.14, 0, HALF).slab(rrect(0.5, 0.5, 0.05), 0.03, 0.01); p.use('screen').at(0.935, -0.3, -0.14, 0, HALF).slab(rrect(0.42, 0.42, 0.03), 0.03, 0); p.use('ink').at(0.952, -0.3, -0.14).box(0.012, 0.42, 0.018, 0.003, 1).at(0.952, -0.3, -0.14).box(0.012, 0.018, 0.42, 0.003, 1);
    // Shop window with a lit room
    p.use('ink').at(-0.3, -0.42, 0.36).slab(rrect(1.0, 0.72, 0.05), 0.05, 0.016); p.use('screen').at(-0.3, -0.42, 0.372).slab(rrect(0.92, 0.64, 0.03), 0.04, 0);
    p.use('wood').at(-0.3, -0.72, 0.43).box(0.98, 0.05, 0.16, 0.018, 2); p.use('grey').at(-0.3, -0.34, 0.4).box(0.9, 0.014, 0.05, 0.004, 1);
    [['blue', -0.62], ['mint', -0.49], ['pink', -0.36], ['gold', -0.2], ['violet', -0.07], ['blue', 0.05]].forEach(([c, x], i) => p.use(c).at(x, -0.265 + (i % 2) * 0.008, 0.41).slab(rrect(0.07, 0.13, 0.014), 0.02, 0.005));
    // Door frame, step, mat
    p.use('ink').at(0.55, -0.5, 0.36).slab(rrect(0.5, 0.88, 0.05), 0.04, 0.014); p.use('screen').at(0.55, -0.5, 0.372).slab(rrect(0.42, 0.8, 0.03), 0.03, 0); p.use('leaf2').at(0.55, -0.9, 0.62).box(0.5, 0.02, 0.26, 0.008, 2);
    // Sign board with the real wordmark
    p.use('snow').at(0, 0.6, 0.3).slab(rrect(1.86, 0.5, 0.14, 6), 0.12, 0.04); p.use('green').at(0, 0.6, 0.28).slab(rrect(1.94, 0.58, 0.17, 6), 0.09, 0.03); p.use('ink').at(-0.6, 0.36, 0.2).box(0.05, 0.2, 0.05, 0.01, 1).at(0.6, 0.36, 0.2).box(0.05, 0.2, 0.05, 0.01, 1);
    p.from(0.13, 0.6, 0.366).word(0.196, 0.034); p.from(-0.71, 0.6, 0.36); p.use('ink').slab(rrect(0.19, 0.38, 0.04), 0.03, 0.01); p.use('green').at(0, 0, 0.014).slab(rrect(0.165, 0.35, 0.03), 0.012, 0.002); p.use('snow').at(0, 0, 0.024).mark(0.19, 0.014); p.from();
    // Roof things
    p.use('grey').at(-0.5, 0.4, -0.3).box(0.34, 0.2, 0.3, 0.03); p.use('ink').at(-0.5, 0.41, -0.148, HALF).cyl(0.07, 0.01, 0.002, 20); p.use('steel').at(0.62, 0.5, -0.34).cyl(0.012, 0.34, 0.003, 8); p.use('glowPink').at(0.62, 0.68, -0.34).ball(0.028);
    // Pots
    for (const x of [-0.95, 0.98]) { p.use('kraft').at(x, -0.83, 0.62).lathe([[0, -0.08], [0.07, -0.08], [0.1, 0.07], [0.11, 0.08], [0.09, 0.08], [0.085, 0.05], [0, 0.05]], 20); p.use('leaf').at(x, -0.64, 0.62).egg(0.115, 0.135, 0.115); p.use('leaf2').at(x + 0.05, -0.7, 0.68).ball(0.066).at(x - 0.06, -0.69, 0.66).ball(0.06); }
  });
  // Awning: seven stripes, each with its own round flap
  const n = 7, w = 2.0 / n, curve = []; for (let i = 0; i <= 8; i++) { const a = HALF * i / 8; curve.push([0.52 * sin(a), 0.3 * cos(a) - 0.3]); }
  const under = [...curve].reverse().map(q => [q[0] - 0.012, q[1] - 0.045]);
  k.part(p => { for (let i = 0; i < n; i++) p.use(i % 2 ? 'snow' : 'green').at(-1 + w * (i + 0.5), 0.33, 0.36, 0, -HALF, 0).slab([...curve, ...under].map(q => [q[0], q[1]]).reverse(), w * 0.985, 0.008, 2); });
  const flaps = Array.from({ length: n }, (_, i) => k.part(p => { const o = [[-w * 0.49, 0], [w * 0.49, 0]]; for (let j = 0; j <= 10; j++) { const a = -Math.PI * j / 10; o.push([w * 0.49 * cos(a), -0.055 + w * 0.42 * sin(a)]); } p.use(i % 2 ? 'snow' : 'green').slab([o[0], ...o.slice(2).reverse(), o[1]], 0.026, 0.009, 2); }));
  const lamps = [-0.55, 0.55].map(x => k.part(p => { p.use('ink').at().pipe([[0, 0.24, 0.0], [0, 0.32, 0.1], [0, 0.3, 0.25], [0, 0.24, 0.29]], 0.013); p.at(0, 0.21, 0.29).cyl(0.075, 0.07, 0.015, 22, 0.035); p.use('lamp').at(0, 0.172, 0.29).egg(0.05, 0.03, 0.05); }));
  const shelf = ['blue', 'gold', 'pink'].map((c, i) => k.part(p => { p.from(0, 0.15, 0).at(); phone(p, 0.29, { back: c, tone: c, ui: 'tiles' }); p.from(); p.use('ink').at(0, 0.0, 0).cyl(0.045, 0.016, 0.005, 18); }));
  const door = k.part(p => { p.use('green').at(0.21, 0, 0).slab([rrect(0.42, 0.8, 0.035), rrect(0.29, 0.44, 0.03).map(q => [q[0], q[1] + 0.12])], 0.045, 0.012); p.use('pane').at(0.21, 0.12, 0).slab(rrect(0.29, 0.44, 0.03), 0.012, 0); p.use('coin').at(0.375, -0.12, 0.04).ball(0.026); p.use('snow').at(0.21, 0.13, 0.024).slab(rrect(0.19, 0.09, 0.02), 0.012, 0.003); p.use('leaf').at(0.21, 0.13, 0.032).slab(rrect(0.12, 0.022, 0.008), 0.006, 0); });
  const pack = k.part(p => parcel(p, 0.3, 0.23, 0.26)), tick = k.part(p => badge(p, 0.12));

  return t => {
    t %= L;
    const a = TAU * t / L;
    flaps.forEach((p, i) => p.to(-1 + w * (i + 0.5), 0.045, 0.868, 0.1 + 0.13 * sin(a * 3 - i * 0.75), 0, 0));
    lamps.forEach((p, i) => p.to([-0.55, 0.55][i], 0.64, 0.26));
    shelf.forEach((p, i) => { const h = hump(t, 0.35 + i * 0.16, 0.02, 0.2) + hump(t, 3.75 + i * 0.16, 0.02, 0.2); p.to(-0.6 + i * 0.3, -0.69 + 0.055 * h, 0.44, 0, 0.12 + 0.35 * h, 0); });
    const open = t < 2.8 ? pop(span(t, 1.05, 0.5)) : 1 - ease(span(t, 2.95, 0.45));
    door.to(0.34, -0.5, 0.4, 0, -1.75 * open, 0);
    const go = span(t, 1.35, 1.25), x = 0.56 - 0.62 * ease(clamp((go - 0.45) / 0.55)), z = 0.4 + 0.45 * ease(clamp(go / 0.5));
    pack.to(x, -0.79 + 0.16 * Math.abs(sin(go * Math.PI * 3)) * (1 - go), z, 0, 1.2 * go, 0, Math.min(1, go * 6) * (1 - ease(span(t, 4.25, 0.35))));
    tick.to(x + 0.13, -0.56 + 0.02 * sin(a * 3), z + 0.12, 0, 0.3, 0, show(t, 2.7, 4.15, 0.4));
  };
};
