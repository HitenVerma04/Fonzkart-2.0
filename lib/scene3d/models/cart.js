// The Fonzkart cart from the logo, built in 3D: camera, laptop, tablet, watch and the F phone ride in it.
import { HALF, TAU, arc, cos, disc, hump, rrect, sin } from '../kit.js';

const S = 2.3 / 706, X = x => (x - 704) * S, Y = y => (293 - y) * S; // the logo's own drawing units

export default k => {
  const L = 4.4;
  k.set({ length: L, rest: 0.1, size: 1.46, yaw: 0.42, pitch: 0.18, look: [-0.06, 0.0, 0], sway: 0.09, shade: 1.7, floor: Y(577) });
  const all = k.group(), Z = 0.36;
  const curve = (cx, cy, from, to) => arc(cx, cy, 50.5, from, to, 6).map(q => [q[0], q[1]]);
  const frame = [[366.9, 23.94], [410, 23.94], [449, 23.94], [458, 60], [478.9, 206.7], [503, 354], ...curve(558.7, 381.94, Math.PI - 0.16, HALF), [650, 432.44], [745, 432.44], [840, 432.44], ...curve(930.93, 381.94, HALF, 0.36), [1010, 316], [1041.49, 233.79]].map(q => [X(q[0]), Y(q[1])]);
  k.part(p => {
    for (const s of [1, -1]) {
      p.use('green').at(0, 0, s * Z).pipe(frame, 0.048, { seg: 90, sides: 14 });
      p.use('lime').at(0, 0, s * (Z + 0.032)).pipe(frame.slice(8), 0.032, { seg: 60, sides: 12 });
      // Basket: see-through side, fine wires
      p.use('glass').at(0, 0, s * (Z - 0.005)).slab([[486, 270], [1012, 270], [964, 405], [948, 426], [560, 426], [524, 405]].map(q => [X(q[0]), Y(q[1])]).reverse(), 0.012, 0);
      p.use('mint'); for (let i = 1; i < 8; i++) { const a = i / 8, x0 = 497 + (1014 - 497) * a, x1 = 545 + (950 - 545) * a; p.at(0, 0, s * Z).pipe([[X(x0), Y(300)], [X(x1), Y(428)]], 0.0085, { seg: 2, sides: 6 }); } p.pipe([[X(492), Y(300)], [X(1014), Y(300)]], 0.013, { seg: 2, sides: 8 }).pipe([[X(502), Y(364)], [X(990), Y(364)]], 0.0085, { seg: 2, sides: 6 });
      for (const x of [591.5, 914]) { p.use('green').at().pipe([[X(x), Y(436), s * Z], [X(x), Y(480), s * (Z + 0.02)], [X(x), Y(520), s * (Z + 0.09)]], 0.026); }
    }
    p.use('green'); for (const [x, y] of [[498, 330], [700, 432.44], [860, 432.44], [1030, 262]]) p.at(X(x), Y(y), 0, HALF).cyl(0.026, Z * 2, 0.004, 14);
    p.use('ink').at(X(372), Y(23.94), 0, HALF).cyl(0.062, Z * 2 + 0.06, 0.02, 20); p.use('lime'); for (const s of [1, -1]) p.at(X(372), Y(23.94), s * (Z + 0.04), HALF).cyl(0.066, 0.05, 0.016, 20);
    p.use('glass').at(X(740), Y(420), 0).box(1.28, 0.012, Z * 2 - 0.06, 0.004, 1);
  }, all);
  const wheels = [591.5, 914].flatMap(x => [1, -1].map(s => ({ x: X(x), z: s * Z, p: k.part(p => { const R = 50.6 * S; p.use('green').at(0, 0, 0).slab([disc(R, 40), disc(R * 0.5, 30)], 0.085, 0.03); p.use('snow').at(0, 0, 0, HALF).cyl(R * 0.52, 0.06, 0.01, 30); p.use('fresh').at(0, 0, 0, HALF).cyl(R * 0.24, 0.1, 0.02, 20); p.use('grey'); for (let i = 0; i < 5; i++) { const a = TAU * i / 5; p.at(R * 0.37 * cos(a), R * 0.37 * sin(a), 0, HALF).cyl(R * 0.045, 0.07, 0.004, 10); } }, all) })));
  const thing = (cx, cy, z, make) => ({ x: X(cx), y: Y(cy), z, p: k.part(make, all) }), u = v => v * S;
  const at = (p, cx, cy, ox, oy, z = 0, ...r) => p.at((cx - ox) * S, (oy - cy) * S, z, ...r);
  const camera = thing(594, 155, 0.1, p => {
    p.use('steel').at(0, 0, 0).slab(rrect(u(143), u(96), 0.045), 0.2, 0.03); p.use('ink').at(0, 0, 0.008).slab(rrect(u(134), u(86), 0.035), 0.2, 0.022); p.use('steel'); at(p, 594, 104, 594, 155).box(u(56), u(28), 0.14, 0.022);
    p.use('blue'); at(p, 593.5, 160.5, 594, 155, 0.15, HALF).cyl(u(35), 0.12, 0.02, 34); p.use('ink'); at(p, 593.5, 160.5, 594, 155, 0.19, HALF).cyl(u(29), 0.1, 0.02, 32); p.use('water'); at(p, 593.5, 160.5, 594, 155, 0.235).egg(u(22), u(22), 0.035); p.use('snow'); at(p, 586, 151, 594, 155, 0.262).egg(u(6), u(6), 0.01);
    p.use('glowPink'); at(p, 646, 132, 594, 155, 0.108).ball(u(7), 14, 10); p.use('gold'); at(p, 542, 106, 594, 155, 0, 0).cyl(u(9), 0.04, 0.008, 18);
  });
  const watch = thing(897, 170, 0.08, p => {
    p.use('steel'); at(p, 897, 104, 897, 170, -0.01).box(u(46), u(58), 0.05, 0.018); at(p, 897, 236, 897, 170, -0.01).box(u(46), u(52), 0.05, 0.018); p.use('ink').at(0, 0, 0).slab(rrect(u(96), u(106), 0.07, 7), 0.13, 0.034); p.use('glassy').at(0, 0, 0.066).slab(rrect(u(80), u(90), 0.05, 6), 0.01, 0.003);
    p.use('glowBlue'); at(p, 897, 149, 897, 170, 0.074).slab(rrect(u(56), u(13), 0.016), 0.006, 0); p.use('glowGold'); at(p, 896.5, 180, 897, 170, 0.075).ring(u(15.5), u(3), TAU, 30, 6); p.use('gold'); at(p, 947, 160, 897, 170, 0).box(0.02, 0.05, 0.04, 0.008, 2);
  });
  const laptop = thing(621, 275, -0.08, p => {
    p.use('steel'); at(p, 621, 263, 621, 275, -0.06, -0.08).slab(rrect(u(160), u(104), 0.03), 0.03, 0.01); p.use('ink'); at(p, 621, 264, 621, 275, -0.044, -0.08).slab(rrect(u(150), u(95), 0.018), 0.014, 0.003); p.use('violet'); at(p, 621, 266, 621, 275, -0.034, -0.08).slab(rrect(u(139), u(84), 0.012), 0.012, 0.002);
    p.use('snow'); at(p, 600, 243, 621, 275, -0.022, -0.08).slab(rrect(u(64), u(8), 0.012), 0.006, 0); p.use('rose'); at(p, 612, 262, 621, 275, -0.024, -0.08).slab(rrect(u(92), u(8), 0.012), 0.006, 0); at(p, 603, 280, 621, 275, -0.026, -0.08).slab(rrect(u(74), u(8), 0.012), 0.006, 0);
    p.use('grey'); at(p, 621, 324, 621, 275, 0.1).box(u(188), 0.05, 0.36, 0.02); p.use('ink'); at(p, 621, 315, 621, 275, 0.08).box(u(150), 0.012, 0.2, 0.004, 1);
  });
  const tablet = thing(831, 266, -0.06, p => {
    p.use('ink').slab(rrect(u(217), u(124), 0.03), 0.06, 0.02); p.use('water').at(0, 0, 0.03).slab(rrect(u(196), u(103), 0.012), 0.008, 0); p.use('pink'); at(p, 786, 241, 831, 266, 0.042).slab(rrect(u(18), u(33), 0.012), 0.02, 0.005); p.use('gold'); at(p, 832, 241, 831, 266, 0.042).slab(rrect(u(46), u(33), 0.014), 0.02, 0.005); p.use('violet'); at(p, 892, 241, 831, 266, 0.042).slab(rrect(u(46), u(33), 0.014), 0.02, 0.005); p.use('snow'); at(p, 824, 278, 831, 266, 0.038).slab(rrect(u(181), u(11), 0.016), 0.01, 0.002);
  });
  const phone = thing(734, 186, 0.2, p => {
    p.use('chrome').slab(rrect(u(112), u(209), 0.058, 7), 0.075, 0.02); p.use('ink').at(0, 0, 0.004).slab(rrect(u(110), u(207), 0.056, 7), 0.076, 0.02); p.use('green').at(0, 0, 0.04).slab(rrect(u(93), u(190), 0.034, 6), 0.01, 0.002); p.use('snow').at(0, 0, 0.05).mark(u(86), 0.018); p.use('black'); at(p, 734, 101, 734, 186, 0.047).slab(rrect(u(26), u(7), 0.01), 0.004, 0);
  });
  const load = [camera, laptop, phone, tablet, watch];

  return t => {
    t %= L; const a = TAU * t / L, roll = 0.09 * sin(a);
    all.to(roll, 0.012 * Math.abs(sin(a * 4)), 0, 0, 0, -0.028 * cos(a));
    wheels.forEach(w => w.p.to(w.x, Y(526.25), w.z * 1.0 + Math.sign(w.z) * 0.07, 0, 0, -roll / (50.6 * S) - a));
    load.forEach((o, i) => { const h = hump(t, 0.9 + i * 0.22, 0.02, 0.24) + 0.4 * hump(t, 3.1 + i * 0.12, 0.02, 0.2); o.p.to(o.x, o.y - 0.13 + 0.19 * h, o.z, 0, 0.1 * sin(a + i) + 0.3 * h, 0.05 * sin(a * 2 + i * 1.3) * (0.4 + h), 1); });
  };
};
