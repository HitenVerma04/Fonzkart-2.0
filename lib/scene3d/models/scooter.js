// Free pickup: a Fonzkart rider on a scooter, with the logo on the backpack. Rides towards +x.
import { HALF, TAU, clamp, cos, ease, hump, mix, poly, pop, rrect, sin, span } from '../kit.js';

export default k => {
  const L = 4;
  k.set({ length: L, rest: 0.45, size: 1.33, yaw: 0.5, pitch: 0.2, look: [-0.04, 0.05, 0], shade: 1.9, sway: 0.07 });
  const all = k.group(), body = k.group(all);

  /* ---- scooter ---- */
  k.part(p => {
    // Rear body, the wheel arch cut out of it
    p.use('snow').at(0, 0, 0).slab(poly([[-1.08, -0.3], [-1.0, -0.1, 0.1], [-0.3, -0.07, 0.12], [-0.16, -0.3, 0.14], [-0.13, -0.62, 0.05], [-0.3, -0.66], [-0.36, -0.52, 0.12], [-0.6, -0.4, 0.14], [-0.84, -0.5, 0.12], [-0.93, -0.5, 0.06]], 0.1), 0.42, 0.09, 4);
    for (const s of [1, -1]) {
      p.use('green').at(-0.6, -0.31, s * 0.19).egg(0.4, 0.185, 0.115);
      p.use('ink'); [0, 1, 2].forEach(i => p.at(-0.44 + i * 0.05, -0.32, s * 0.297, 0, s * 0.18, 0.2).box(0.016, 0.1, 0.014, 0.005, 1));
      p.use('snow').at(-0.78, -0.28, s * 0.282, 0, -s * 0.3).box(0.16, 0.022, 0.012, 0.005, 1);
    }
    // Floor
    p.use('deep').at(0.1, -0.62, 0).box(0.72, 0.08, 0.42, 0.035);
    p.use('ink').at(0.1, -0.575, 0).box(0.58, 0.02, 0.34, 0.01, 2);
    [-0.12, -0.04, 0.04, 0.12].forEach(z => p.use('steel').at(0.1, -0.56, z).box(0.5, 0.012, 0.016, 0.004, 1));
    // Leg shield and horn cover
    p.use('snow').at(0.43, -0.23, 0, -0.3, HALF).slab(rrect(0.6, 0.86, 0.2), 0.09, 0.035);
    p.use('green').at(0.5, -0.24, 0, -0.3, HALF).slab(poly([[-0.09, 0.34], [0.09, 0.34], [0.12, -0.28], [-0.12, -0.28]], 0.05), 0.06, 0.022);
    p.use('snow').at(0.535, -0.13, 0, -0.3, HALF).mark(0.15, 0.02);
    // Head
    p.use('green').at(0.37, 0.24, 0, 0, 0, -0.3).egg(0.17, 0.14, 0.15);
    p.use('chrome').at(0.5, 0.25, 0, 0, 0, -HALF + 0.12).cyl(0.105, 0.06, 0.02, 28);
    p.use('lamp').at(0.525, 0.252, 0, 0, 0, -HALF + 0.12).cyl(0.082, 0.04, 0.018, 24);
    p.use('ink').at().pipe([[0.27, 0.36, -0.36], [0.34, 0.35, -0.15], [0.36, 0.33, 0], [0.34, 0.35, 0.15], [0.27, 0.36, 0.36]], 0.024);
    for (const s of [1, -1]) {
      p.use('rubber').at().pipe([[0.31, 0.36, s * 0.24], [0.255, 0.362, s * 0.41]], 0.036);
      p.use('steel').at().pipe([[0.38, 0.34, s * 0.2], [0.4, 0.325, s * 0.3], [0.36, 0.32, s * 0.39]], 0.011);
      p.use('steel').at().pipe([[0.34, 0.36, s * 0.2], [0.37, 0.48, s * 0.27], [0.35, 0.56, s * 0.34]], 0.011);
      p.use('ink').at(0.34, 0.6, s * 0.37, 0, 0, HALF).cyl(0.068, 0.026, 0.01, 22); p.use('chrome').at(0.326, 0.6, s * 0.37, 0, 0, HALF).cyl(0.056, 0.012, 0.004, 22);
    }
    // Seat, tail light, plate, exhaust
    p.use('ink').at().slab(poly([[-1.04, -0.05], [-1.0, 0.05, 0.05], [-0.62, 0.03, 0.1], [-0.28, 0.0, 0.06], [-0.2, -0.09, 0.05]], 0.03), 0.34, 0.045);
    p.use('glowPink').at(-1.075, -0.2, 0).box(0.05, 0.07, 0.22, 0.02, 2);
    p.use('snow').at(-1.04, -0.46, 0, 0.35, -HALF).slab(rrect(0.24, 0.14, 0.02), 0.014, 0.004); p.use('ink').at(-1.05, -0.46, 0, 0.35, -HALF).slab(rrect(0.17, 0.035, 0.008), 0.018, 0);
    p.use('steel').at().pipe([[-0.36, -0.68, 0.2], [-0.62, -0.7, 0.24], [-0.74, -0.66, 0.25]], 0.028); p.at(-0.92, -0.6, 0.25, 0, 0, HALF - 0.16).cyl(0.062, 0.36, 0.02, 20); p.use('ink').at(-1.11, -0.57, 0.25, 0, 0, HALF - 0.16).cyl(0.036, 0.02, 0.004, 16);
  }, body);

  // Front fork and mudguard sit with the front wheel
  const fork = k.part(p => {
    for (const s of [1, -1]) p.use('steel').at().pipe([[0.78, -0.71, s * 0.115], [0.66, -0.38, s * 0.105], [0.56, -0.12, s * 0.05]], 0.026);
    p.use('green').at(0.78, -0.71, 0, 0, 0, 0.28).ring(0.27, 0.115, 2.35, 26, 14);
    p.use('ink').at(0.78, -0.71, 0, HALF).cyl(0.05, 0.27, 0.01, 18);
  }, all);
  const wheel = x => k.part(p => {
    p.use('rubber').ring(0.212, 0.078, TAU, 40, 14);
    for (let i = 0; i < 20; i++) { const a = TAU * i / 20; p.at(0.287 * cos(a), 0.287 * sin(a), 0, 0, 0, a).box(0.012, 0.03, 0.09, 0.004, 1); }
    p.use('snow').at(0, 0, 0, HALF).cyl(0.15, 0.09, 0.02, 32);
    for (const s of [1, -1]) {
      p.use('chrome').at(0, 0, s * 0.045).ring(0.142, 0.014, TAU, 32, 6);
      for (let i = 0; i < 5; i++) { const a = TAU * i / 5; p.use('ink').at(0.088 * cos(a), 0.088 * sin(a), s * 0.042, HALF).cyl(0.026, 0.02, 0.004, 14); }
      p.use('green').at(0, 0, s * 0.05, HALF).cyl(0.045, 0.04, 0.012, 20);
    }
  }, all);
  const front = wheel(0.78), rear = wheel(-0.62);

  /* ---- rider ---- */
  const legs = k.part(p => {
    for (const s of [1, -1]) {
      p.use('navy').at().pipe([[-0.5, 0.07, s * 0.12], [-0.24, 0.1, s * 0.2], [0.0, 0.0, s * 0.215], [0.06, -0.12, s * 0.21], [0.03, -0.42, s * 0.185]], 0.112, { r2: 0.066, sides: 16, seg: 24 });
      p.use('snow').at(0.09, -0.47, s * 0.185, 0, 0, 0.02).box(0.24, 0.1, 0.12, 0.045); p.use('ink').at(0.1, -0.52, s * 0.185).box(0.265, 0.04, 0.128, 0.016, 2); p.use('green').at(0.08, -0.45, s * 0.247).box(0.1, 0.03, 0.01, 0.004, 1);
    }
  }, body);
  const torso = k.group(body); // leans and breathes around the hips
  k.part(p => {
    p.use('blue').at(0.05, 0.27, 0, 0, 0, -0.2).egg(0.185, 0.33, 0.235).at(0.09, 0.46, 0, 0, 0, -0.2).egg(0.165, 0.13, 0.25);
    p.use('navy').at(0.0, 0.015, 0).egg(0.185, 0.11, 0.21);
    p.use('mint').at(0.05, 0.25, 0, 0, 0, -0.2).lathe([[0.19, -0.022], [0.242, -0.02], [0.244, 0.02], [0.19, 0.022]], 32);
    p.use('mint').at().pipe([[0.08, 0.57, -0.1], [0.16, 0.565, 0], [0.08, 0.57, 0.1]], 0.036);
    p.use('skin').at(0.1, 0.61, 0).cyl(0.075, 0.16, 0.02, 18);
    for (const s of [1, -1]) {
      p.use('blue').at().pipe([[0.08, 0.5, s * 0.2], [0.17, 0.33, s * 0.32], [0.36, 0.24, s * 0.35], [0.6, 0.25, s * 0.33]], 0.086, { r2: 0.06, sides: 14, seg: 22 });
      p.use('mint').at(0.55, 0.246, s * 0.333, 0, 0, HALF).cyl(0.067, 0.04, 0.012, 18);
      p.use('ink').at(0.655, 0.26, s * 0.33).egg(0.075, 0.06, 0.07);
    }
  }, torso);
  const head = k.part(p => {
    p.use('skin').at(0.02, 0.02, 0).egg(0.185, 0.2, 0.18); p.at(0.2, -0.01, 0).egg(0.028, 0.025, 0.026);
    for (const s of [1, -1]) { p.use('ink').at(0.183, 0.035, s * 0.066).egg(0.014, 0.024, 0.017); p.use('rose').at(0.165, -0.035, s * 0.098).egg(0.014, 0.016, 0.022); }
    p.use('ink').at().pipe([[0.18, -0.07, -0.045], [0.192, -0.083, 0], [0.18, -0.07, 0.045]], 0.0085);
    // Helmet
    const shell = []; for (let i = 0; i <= 12; i++) { const a = -0.34 + (HALF + 0.34) * i / 12; shell.push([0.246 * cos(a), 0.246 * sin(a)]); }
    p.use('green').at(-0.02, 0.05, 0, 0, 0, 0.26).lathe([[0.215, -0.082], ...shell], 40);
    p.use('ink').at(-0.02, 0.05, 0, 0, 0, 0.26).lathe([[0.2, -0.092], [0.236, -0.1], [0.244, -0.082], [0.2, -0.07]], 40);
    p.use('snow').at(-0.02, 0.05, 0, 0, 0, 0.26).ring(0.244, 0.02, Math.PI * 0.94, 36, 8);
    // Peak
    p.use('ink').from(0.13, 0.125, 0, 0, HALF).at(0, 0, 0, HALF + 0.12).slab(poly([[-0.2, 0, 0.02], [0.2, 0, 0.02], [0.17, 0.17, 0.09], [-0.17, 0.17, 0.09]], 0.05), 0.026, 0.01).from();
    p.use('ink').at().pipe([[-0.04, 0.0, 0.215], [0.04, -0.15, 0.13], [0.07, -0.185, 0]], 0.0115); p.at().pipe([[-0.04, 0.0, -0.215], [0.04, -0.15, -0.13], [0.07, -0.185, 0]], 0.0115);
    for (const s of [1, -1]) p.use('snow').at(-0.02, 0.05, s * 0.236, HALF).cyl(0.045, 0.03, 0.01, 20);
  }, torso);

  /* ---- backpack ---- */
  const bag = k.part(p => {
    p.use('green').box(0.5, 0.72, 0.66, 0.085, 4);
    p.use('deep').at(0, 0.235, 0).box(0.506, 0.016, 0.666, 0.008, 2); // lid seam
    p.use('ink').at(0, -0.34, 0).box(0.47, 0.07, 0.63, 0.03);
    p.use('ink').at(0, 0.385, 0).at().pipe([[0.02, 0.35, -0.1], [0.02, 0.415, -0.07], [0.02, 0.415, 0.07], [0.02, 0.35, 0.1]], 0.02);
    for (const s of [1, -1]) {
      const ry = s > 0 ? 0 : Math.PI;
      p.use('snow').at(0, -0.02, s * 0.331, 0, ry).mark(0.4, 0.022);
      p.use('lime').at(0, -0.285, s * 0.331, 0, ry).slab(rrect(0.4, 0.028, 0.012), 0.012, 0.003);
      p.use('ink').at().pipe([[0.24, 0.24, s * 0.19], [0.38, 0.26, s * 0.19], [0.5, 0.12, s * 0.2], [0.47, -0.12, s * 0.22], [0.25, -0.22, s * 0.22]], 0.026);
    }
    p.use('snow').at(-0.252, -0.02, 0, 0, -HALF).mark(0.44, 0.022);
    p.use('lime').at(-0.252, -0.285, 0, 0, -HALF).slab(rrect(0.5, 0.028, 0.012), 0.012, 0.003);
  }, torso);

  /* ---- speed ---- */
  const lines = [['mint', 0.72, -0.62, 0.34], ['gold', 0.2, -0.75, 0.3], ['blue', -0.22, -0.7, 0.36], ['pink', 0.46, -0.66, 0.26], ['mint', -0.5, -0.8, 0.3]].map(([c, y, z, len], i) => ({ y, z, i, p: k.part(p => { p.noShadow = true; p.use(c).at().pipe([[-len / 2, 0, 0], [len / 2, 0, 0]], 0.017); }) }));
  const dashes = Array.from({ length: 7 }, () => k.part(p => { p.noShadow = true; p.use('mint').at(0, 0, 0).box(0.26, 0.016, 0.06, 0.008, 1); }));
  const puffs = Array.from({ length: 3 }, () => k.part(p => { p.noShadow = true; p.use('snow').ball(0.09, 16, 12).at(0.07, 0.03, 0.03).ball(0.06, 14, 10); }));

  return t => {
    t %= L;
    const hop1 = hump(t, 2.0, 0.02, 0.2), hop2 = hump(t, 2.22, 0.02, 0.2); // front wheel meets a bump, then the rear one
    const buzz = 0.006 * sin(TAU * 12 * t / L), tilt = (hop1 - hop2) * 0.13, up = (hop1 + hop2) * 0.055;
    all.to(0.02, 0, 0);
    front.to(0.78, -0.71 + hop1 * 0.13, 0, 0, 0, -TAU * 8 * t / L); rear.to(-0.62, -0.71 + hop2 * 0.13, 0, 0, 0, -TAU * 8 * t / L);
    fork.to(0, hop1 * 0.12, 0);
    body.to(-0.03 * tilt, up + buzz, 0, 0, 0, tilt);
    legs.to();
    const land = hump(t, 2.5, 0.02, 0.22), late = hump(t, 2.28, 0.03, 0.26);
    torso.to(-0.46, 0.06 + late * 0.05 - land * 0.025, 0, 0, 0, 0.012 * sin(TAU * 2 * t / L) - late * 0.05 + land * 0.06);
    head.to(0.12, 0.83 + late * 0.02, 0, 0, 0.22 * hump(t, 0.9, 0.35, 0.4), -0.03 + 0.03 * sin(TAU * 2 * t / L + 0.6) - land * 0.05);
    bag.to(-0.36, 0.36 + late * 0.075 - land * 0.02, 0, 0, 0, -0.17 + late * 0.07 - land * 0.045 + 0.008 * sin(TAU * 4 * t / L));
    lines.forEach(({ y, z, i, p }) => { const u = (t / L * 4 + i * 0.37) % 1, s = Math.min(1, 6 * u, (1 - u) * 5); p.to(mix(1.12, -1.35, u), y, z, 0, 0, 0, Math.max(1e-4, s), Math.max(1e-4, s)); });
    dashes.forEach((p, i) => { const x = 1.45 - ((i / 7 + t / L * 8 / 7) % 1) * 2.9, s = clamp((1.22 - Math.abs(x)) * 4); p.to(x, -0.99, 0.0, 0, 0, 0, s); });
    puffs.forEach((p, i) => { const u = (t / L * 6 + i / 3) % 1; p.to(-1.14 - 0.26 * u, -0.6 + 0.2 * u, 0.25 + 0.05 * i, 0, 0, u, (0.35 + 0.95 * u) * Math.min(1, (1 - u) * 3) * Math.min(1, u * 8)); });
  };
};
