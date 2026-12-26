// The team: a pickup partner, a field executive and a customer, each with their moment.
import { badge, coin, person, phone } from '../bits.js';
import { HALF, TAU, hump, rrect, show, sin, stroke, arc } from '../kit.js';

export default k => {
  const L = 4.8;
  k.set({ length: L, rest: 1.0, size: 1.42, yaw: 0.3, pitch: 0.17, look: [0, -0.04, 0], sway: 0.1, shade: 1.7 });
  k.part(p => { p.use('snow').at(0, -0.955, 0).cyl(1.24, 0.09, 0.035, 64); p.use('glow').at(0, -0.907, 0, HALF).ring(1.12, 0.012, TAU, 80, 6); });
  const A = person(k, null, { shirt: 'green', legs: 'navy', skin: 'skin', hair: 'cap', logo: true }), B = person(k, null, { shirt: 'blue', legs: 'ink', skin: 'skin2', hair: 'short', lanyard: true }), C = person(k, null, { shirt: 'pink', legs: 'navy', skin: 'skin3', hair: 'bun' });
  const aR = A.arm(1, p => { p.from(0.015, -0.27, 0.225, -0.35, 0.1).at(); phone(p, 0.3, { ui: 'tick' }); }), aL = A.arm(-1);
  const bR = B.arm(1), bL = B.arm(-1, p => { p.from(-0.015, -0.24, 0.25, -0.5).at(); p.use('wood').slab(rrect(0.24, 0.32, 0.025), 0.018, 0.005); p.use('snow').at(0, -0.01, 0.012).slab(rrect(0.2, 0.26, 0.01), 0.006, 0); p.use('steel').at(0, 0.145, 0.016).box(0.09, 0.035, 0.02, 0.008, 1); p.use('green'); [0.06, 0, -0.06].forEach(y => p.at(-0.06, y, 0.02).tick(0.05, 0.006)); p.use('grey'); [0.06, 0, -0.06].forEach(y => p.at(0.03, y, 0.017).slab(rrect(0.1, 0.014, 0.006), 0.004, 0)); });
  const cR = C.arm(1), cL = C.arm(-1);
  const bubble = make => k.part(p => { p.use('snow').slab(rrect(0.5, 0.36, 0.12), 0.09, 0.034); p.at(-0.06, -0.2, 0).slab([[-0.075, 0.05], [-0.03, -0.09], [0.075, 0.05]], 0.07, 0.014); make(p); });
  const b1 = bubble(p => { p.from(0, 0, 0.055); badge(p, 0.115, 'green', 0.04); p.from(); }), b2 = bubble(p => { p.use('blue').at(0, 0, 0.05).slab([arc(0, 0, 0.1, 0, TAU * 0.97, 24)], 0.02, 0.006); p.use('snow').at(0, 0, 0.066).slab(stroke([[0, 0.06], [0, 0], [0.045, -0.02]], 0.02), 0.01, 0); }), b3 = bubble(p => { p.from(0, 0, 0.055); coin(p, 0.115, 0.04); p.from(); });

  return t => {
    t %= L; const a = TAU * t / L, hA = hump(t, 0.35, 0.05, 0.22), hB = hump(t, 1.95, 0.05, 0.22), hC = hump(t, 3.5, 0.05, 0.22), br = i => 0.006 * sin(a * 3 + i);
    A.all.to(0, -0.91 + 0.09 * hA, 0.2, 0, 0, 0, 1.06, 1.06 * (1 + br(0)), 1.06); B.all.to(0.7, -0.91 + 0.08 * hB, -0.22, 0, -0.28, 0, 0.96, 0.96 * (1 + br(1)), 0.96); C.all.to(-0.7, -0.91 + 0.08 * hC, -0.2, 0, 0.3, 0, 0.92, 0.92 * (1 + br(2)), 0.92);
    A.face(0.18 * sin(a), 0, 0.05 * sin(a * 2)); B.face(-0.25 + 0.3 * sin(a + 2), 0, 0.05 * sin(a * 2 + 1)); C.face(0.25 + 0.25 * sin(a + 4), 0, 0.06 * sin(a * 2 + 2));
    const wave = hump(t, 0.35, 0.9, 0.3); A.place(aR, 1, -0.95 - 0.1 * sin(a * 2), 0.14); A.place(aL, -1, -2.35 * wave - 0.05, -0.2 - 0.45 * wave - 0.22 * wave * sin(a * 8));
    B.place(bL, -1, -0.62 + 0.05 * sin(a * 2), 0.1); B.place(bR, 1, -0.2 - 0.9 * hump(t, 1.95, 0.7, 0.3) - 0.1 * sin(a * 3), 0.1); C.place(cL, -1, -0.15 - 1.9 * hump(t, 3.5, 0.6, 0.28), -0.12); C.place(cR, 1, -0.15 - 1.9 * hump(t, 3.5, 0.6, 0.28), 0.12);
    b1.to(0.24, 0.84 + 0.02 * sin(a * 3), 0.3, 0, 0.1, 0.03 * sin(a * 2), show(t, 0.55, 1.9, 0.4)); b2.to(0.95, 0.66 + 0.02 * sin(a * 3), -0.2, 0, 0.1, 0.03 * sin(a * 2), show(t, 2.15, 3.45, 0.4)); b3.to(-0.55, 0.62 + 0.02 * sin(a * 3), -0.05, 0, 0.1, 0.03 * sin(a * 2), show(t, 3.65, 4.5, 0.35));
  };
};
