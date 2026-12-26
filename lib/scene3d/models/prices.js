// Prices: tags swinging on a hook, and rupee stacks that grow.
import { coin } from '../bits.js';
import { HALF, TAU, disc, ease, poly, pop, rrect, sin, span } from '../kit.js';

const TAG = poly([[-0.46, -0.72, 0.13], [0.46, -0.72, 0.13], [0.46, 0.36, 0.12], [0.2, 0.68, 0.1], [-0.2, 0.68, 0.1], [-0.46, 0.36, 0.12]], 0.1, 6), HOLE = disc(0.075, 24).map(q => [q[0], q[1] + 0.5]).reverse();

export default k => {
  const L = 4.8;
  k.set({ length: L, rest: 2.9, size: 1.3, yaw: 0.42, pitch: 0.2, look: [0.04, 0.03, 0], sway: 0.07, shade: 1.5 });
  k.part(p => { p.use('chrome').at().pipe([[-0.32, 1.12, -0.42], [-0.32, 1.12, 0.1], [-0.32, 1.08, 0.2], [-0.32, 1.02, 0.25], [-0.32, 1.02, 0.31], [-0.32, 1.08, 0.36]], 0.026); p.use('snow').at(-0.32, 1.12, -0.44, HALF).cyl(0.11, 0.05, 0.02, 26); });
  const tag = (c, inside) => k.part(p => {
    p.use(c).at(0, -0.62, 0).slab([TAG, HOLE], 0.075, 0.026, 4); p.use('coin').at(0, -0.12, 0.034).ring(0.092, 0.022, TAU, 30, 8).at(0, -0.12, -0.034).ring(0.092, 0.022, TAU, 30, 8);
    p.use('ink').at().pipe([[-0.012, -0.12, 0.05], [-0.05, -0.02, 0.045], [-0.035, 0.1, 0.02], [0, 0.155, 0], [0.035, 0.1, -0.02], [0.05, -0.02, -0.045], [0.012, -0.12, -0.05]], 0.014);
    p.from(0, -0.62, 0.0375); inside(p); p.from();
  });
  const main = tag('green', p => { p.use('snow').at(0, -0.02, 0.008).from(0, -0.72, 0.045).rupee(0.62, 0.03); p.from(0, -1.17, 0.045); p.use('mint').slab(rrect(0.5, 0.06, 0.03), 0.014, 0.004); });
  const gold = tag('gold', p => { p.from(0, -0.72, 0.045); p.use('snow').text('%', 0.44, 0.028); }), pink = tag('pink', p => { p.from(0, -0.72, 0.045); p.use('snow').text('9', 0.44, 0.028); });
  const stacks = [[0.5, 0.42, 3], [0.86, -0.02, 5], [0.36, -0.2, 7]].map(([x, z, n]) => Array.from({ length: n }, (_, i) => ({ x, z, i, n, p: k.part(p => { p.from(0, 0, 0, -HALF); coin(p, 0.215, 0.085); }) })));
  const spin = k.part(p => coin(p, 0.215, 0.075));

  return t => {
    t %= L; const a = TAU * t / L;
    main.to(-0.32, 0.9, 0.31, 0.03 * sin(a * 2), -0.05 + 0.12 * sin(a), 0.1 * sin(a * 2)); gold.to(-0.32, 0.9, 0.2, 0.02 * sin(a * 2 + 1), -0.1, 0.24 + 0.12 * sin(a * 2 - 0.5)); pink.to(-0.32, 0.9, 0.1, 0.02 * sin(a * 2 + 2), -0.12, -0.27 + 0.12 * sin(a * 2 - 0.9));
    stacks.forEach((st, j) => st.forEach(({ x, z, i, n, p }) => { const on = 0.35 + j * 0.28 + i * 0.13, u = span(t, on, 0.42), out = ease(span(t, 4.25 + (n - i) * 0.03, 0.25)); const y = -1 + 0.043 + i * 0.086, wob = 0.012 * sin(i * 2.4 + j); p.to(x + wob, y + 0.75 * (1 - pop(u)) * (u < 1 ? 1 : 0), z + 0.012 * sin(i * 1.7), 0, i * 0.9, 0, u > 0 ? Math.min(1, u * 5) * (1 - out) : 0); }));
    const s = span(t, 1.75, 0.6), out = ease(span(t, 4.2, 0.25)); spin.to(0.86, -1 + 0.43 + 0.27 + 0.1 * (1 - pop(s)) + 0.02 * sin(a * 3), -0.02, 0, a * 3, 0, s > 0 ? Math.min(1, pop(s)) * (1 - out) : 0);
  };
};
