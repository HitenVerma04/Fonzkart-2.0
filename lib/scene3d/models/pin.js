// Areas and tracking: a little city with a Fonzkart van going round, and the F pin landing on the right door.
import { tree } from '../bits.js';
import { HALF, TAU, clamp, cos, disc, ease, hump, rrect, sin, span, stroke } from '../kit.js';

export default k => {
  const L = 5, T = -0.83;
  k.set({ length: L, rest: 2.6, size: 1.5, yaw: 0.62, pitch: 0.48, look: [0, -0.26, 0], sway: 0.05, shade: 1.9, floor: -1 });
  const house = (p, x, z, w, h, d, c, roof = 'snow') => {
    p.use(c).at(x, T + h / 2, z).box(w, h, d, 0.018, 2); p.use(roof).at(x, T + h + 0.012, z).box(w + 0.02, 0.028, d + 0.02, 0.01, 1);
    p.use(c === 'snow' || c === 'white' ? 'sky' : 'lamp'); const n = Math.max(1, Math.round(h / 0.13)), m = Math.max(1, Math.round(w / 0.11)), q = Math.max(1, Math.round(d / 0.11));
    for (let i = 0; i < n; i++) { const y = T + 0.075 + i * (h - 0.06) / n; for (let j = 0; j < m; j++) p.at(x + (j - (m - 1) / 2) * w / m, y, z + d / 2 + 0.002).box(w / m * 0.52, 0.055, 0.01, 0.003, 1); for (let j = 0; j < q; j++) p.at(x + w / 2 + 0.002, y, z + (j - (q - 1) / 2) * d / q).box(0.01, 0.055, d / q * 0.52, 0.003, 1); }
  };
  const R = 0.72, C = 0.24, S = R - C; // the ring road's middle line: a rounded square
  const road = q => { q = ((q % 1) + 1) % 1 * 4; const side = Math.floor(q), f = q - side, A = 2 * S, B = HALF * C, l = f * (A + B); let x, z, h; if (l < A) { x = -S + l; z = R; h = 0; } else { const a = (l - A) / C; x = S + C * sin(a); z = S + C * cos(a); h = a; } const c = cos(side * HALF), s = sin(side * HALF); return [x * c + z * s, -x * s + z * c, h + side * HALF]; };
  k.part(p => {
    p.use('snow').at(0, -0.915, 0, -HALF).slab(rrect(2.14, 2.14, 0.3, 8), 0.15, 0.05); p.use('lawn').at(0, T - 0.012, 0, -HALF).slab(rrect(2.0, 2.0, 0.25, 8), 0.024, 0.008);
    p.use('road').at(0, T - 0.004, 0, -HALF).slab([rrect(2 * R + 0.2, 2 * R + 0.2, C + 0.1, 8), rrect(2 * R - 0.2, 2 * R - 0.2, C - 0.1, 8)], 0.018, 0.003, 1);
    p.at(0, T - 0.004, 0.86, 0).box(0.2, 0.018, 0.28, 0.003, 1).at(0.86, T - 0.004, 0).box(0.28, 0.018, 0.2, 0.003, 1);
    p.use('snow'); for (let i = 0; i < 28; i++) { const [x, z, h] = road(i / 28); p.at(x, T + 0.006, z, 0, h).box(0.075, 0.004, 0.012, 0.001, 1); }
    p.use('water').at(-0.8, T, -0.8, -HALF).slab(disc(0.12, 26), 0.012, 0.004);
    p.use('snow').at(0, T + 0.004, 0).cyl(0.3, 0.02, 0.008, 40); p.use('mint').at(0, T + 0.016, 0, HALF).ring(0.24, 0.008, TAU, 40, 6);
    house(p, -0.38, -0.4, 0.26, 0.42, 0.24, 'blue'); house(p, -0.1, -0.46, 0.2, 0.26, 0.16, 'snow', 'pink'); house(p, 0.38, -0.4, 0.24, 0.56, 0.24, 'white', 'ink'); house(p, -0.44, 0.02, 0.17, 0.2, 0.2, 'gold'); house(p, 0.42, 0.06, 0.18, 0.27, 0.2, 'pink'); house(p, -0.38, 0.4, 0.22, 0.15, 0.2, 'snow', 'green'); house(p, 0.38, 0.42, 0.2, 0.19, 0.18, 'violet');
    for (const [x, z, s, r] of [[0.1, -0.47, 0.75, 1], [-0.2, 0.44, 0.7, 1], [0.18, 0.46, 0.62, 0], [-0.93, 0.3, 0.75, 1], [-0.92, -0.35, 0.8, 0], [0.92, -0.55, 0.75, 1], [0.3, 0.93, 0.62, 1], [-0.45, 0.93, 0.62, 0], [0.92, 0.5, 0.66, 0], [-0.35, -0.93, 0.8, 1], [0.35, -0.93, 0.8, 0]]) { p.from(x, T, z).at(); tree(p, s, r); p.from(); }
  });
  const van = k.part(p => {
    p.use('green').at(-0.03, 0.105, 0).box(0.21, 0.15, 0.135, 0.022, 2); p.use('snow').at(0.105, 0.085, 0).box(0.085, 0.11, 0.13, 0.026, 2); p.use('ink').at(0.128, 0.105, 0).box(0.045, 0.05, 0.112, 0.012, 2).at(-0.0, 0.035, 0).box(0.27, 0.025, 0.12, 0.008, 1); p.use('lamp').at(0.149, 0.06, 0.04).ball(0.012, 10, 8).at(0.149, 0.06, -0.04).ball(0.012, 10, 8);
    for (const s of [1, -1]) { p.use('snow').at(-0.035, 0.11, s * 0.068, 0, s > 0 ? 0 : Math.PI).mark(0.095, 0.004); for (const x of [-0.075, 0.09]) { p.use('rubber').at(x, 0.034, s * 0.062, HALF).cyl(0.034, 0.024, 0.008, 16); p.use('snow').at(x, 0.034, s * 0.075, HALF).cyl(0.015, 0.006, 0.002, 12); } }
  });
  const pin = k.part(p => {
    const c = 0.98, r = 0.37, P = [[0, 0], [0.022, 0.012], [0.036, 0.04]], al = Math.asin(r / c), tr = r * cos(al), ty = c - r * sin(al);
    P.push([tr * 0.42, ty * 0.44], [tr * 0.72, ty * 0.73], [tr, ty]); for (let i = 1; i <= 12; i++) { const a = -al + (HALF + al) * i / 12; P.push([r * cos(a), c + r * sin(a)]); }
    p.use('green').lathe(P, 44); p.use('snow').at(0, c, 0, HALF).cyl(0.245, 0.77, 0.03, 44); p.use('deep').at(0, c, 0.288).ring(0.25, 0.014, TAU, 44, 6).at(0, c, -0.288).ring(0.25, 0.014, TAU, 44, 6);
    p.use('green').at(0.0, c, 0.386).mark(0.32, 0.026).at(0.0, c, -0.386, 0, Math.PI).mark(0.32, 0.026);
  });
  const rings = [0, 1].map(() => k.part(p => { p.noShadow = true; p.use('glow').at(0, 0, 0, HALF).ring(0.3, 0.012, TAU, 48, 6); }));
  const bounce = u => { if (u >= 1) return 0; const s = [[0, 0.5, 1.75], [0.5, 0.78, 0.26], [0.78, 1, 0.07]].find(q => u < q[1]); const v = (u - s[0]) / (s[1] - s[0]); return s[0] === 0 ? s[2] * (1 - v * v) : s[2] * 4 * v * (1 - v); };

  return t => {
    t %= L; const a = TAU * t / L, u = span(t, 0.5, 1.15), out = ease(span(t, 4.55, 0.4));
    const hit = hump(t, 1.06, 0, 0.09) + 0.4 * hump(t, 1.38, 0, 0.07), s = t < 0.5 ? 0 : Math.min(1, (t - 0.5) * 9) * (1 - out);
    pin.to(0, T + 0.02 + bounce(u) + 0.6 * out + (t > 1.7 ? 0.018 * sin((t - 1.7) * 3) * (1 - out) : 0), 0, 0, 0.62 + 0.22 * sin(a), 0, s * (1 + 0.1 * hit), s * (1 - 0.16 * hit), s * (1 + 0.1 * hit));
    rings.forEach((p, i) => { const q = clamp((t - 1.08 - i * 0.55) / 1.3), q2 = clamp((t - 2.9 - i * 0.55) / 1.3), v = q > 0 && q < 1 ? q : q2 > 0 && q2 < 1 ? q2 : 0; p.to(0, T + 0.03, 0, 0, 0, 0, v ? 0.35 + 1.5 * ease(v) : 0, v ? 0.2 + 0.8 * (1 - v) : 0); });
    const [x, z, h] = road(t / L + 0.04); van.to(x, T + 0.006 + 0.003 * sin(a * 16), z, 0, h);
  };
};
