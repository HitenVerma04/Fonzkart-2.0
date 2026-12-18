// The Partner app's launch scene as doodle line art: the Fonzkart warehouse seen from above at an isometric angle, its
// roof open over the packing hall (a conveyor, a forklift, people at work), and its two roads running off the screen.
// One delivery partner rides out of a loading door, another rides home on the other road. Grey pen lines on paper
// with a few green accents. Behind it all the launch intro lays the doodle wall of doodles.ts.
//
// The picture changes with the launch: the time of day (sun low in the morning, high at noon, low again in the
// evening, the moon and lit skylights at night), which road the rider leaves by and whether the truck is at the dock.
// Everything here is plain SVG path data, worked out once per launch; LiveScene moves the riders, the parcels and the
// forklift with transforms and opacity only.

export type Pt = [number, number];
export type Rect = { x: number; y: number; w: number; h: number };
export type Ink = 'ink' | 'soft' | 'faint' | 'green' | 'lamp' | 'none';
export type Paint = 'none' | 'top' | 'left' | 'right' | 'floor' | 'road' | 'door' | 'leaf' | 'leafDeep' | 'shadow' | 'paper' | 'glow';
export type Shape = { d: string; ink: Ink; paint: Paint; width: number };

export const PAPER = '#f7f9f8';

export const INK: Record<Exclude<Ink, 'none'>, string> = {
  ink: '#3d4b45',
  soft: '#9aa9a2',
  faint: '#d4dcd8',
  green: '#16a34a',
  lamp: '#e0a526',
};

export const PAINT: Record<Exclude<Paint, 'none'>, string> = {
  top: '#ffffff',
  left: '#f1f5f3',
  right: '#e3eae6',
  floor: '#edf2ef',
  road: '#eaefec',
  door: '#d6dfda',
  leaf: '#dcfce7',
  leafDeep: '#9fe2b6',
  shadow: 'rgba(20, 45, 30, 0.08)',
  paper: PAPER,
  glow: '#fdf3c4',
};

/** The scene's drawing space (a phone screen's shape; the Svg covers the screen), and the warehouse's place in it. */
export const VIEW = { w: 360, h: 640 };
const ORIGIN: Pt = [180, 292];
const COS = Math.cos(Math.PI / 6);

const r1 = (n: number) => Math.round(n * 10) / 10;
const pt = (p: Pt) => `${r1(p[0])} ${r1(p[1])}`;

/** World (x runs down-right, y down-left, z up) to the picture, around a given origin. */
export function iso(x: number, y: number, z = 0, origin: Pt = ORIGIN): Pt {
  return [origin[0] + (x - y) * COS, origin[1] + (x + y) / 2 - z];
}

/** A closed smooth curve through the points (Catmull-Rom as cubic Béziers). */
function closedCurve(points: Pt[]): string {
  const n = points.length;
  const p = (i: number) => points[((i % n) + n) % n]!;
  let d = `M${pt(p(0))}`;
  for (let i = 0; i < n; i++) {
    const p0 = p(i - 1), p1 = p(i), p2 = p(i + 1), p3 = p(i + 2);
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${pt(c1)} ${pt(c2)} ${pt(p2)}`;
  }
  return `${d}Z`;
}

/** A small seeded random, so one launch draws one consistent picture. */
export class Dice {
  constructor(private seed: number) {
    this.seed = Math.abs(Math.floor(seed)) % 2147483646 + 1;
    // the first draws follow the seed closely (nearby seeds give nearby numbers): skip them
    for (let i = 0; i < 4; i++) this.next();
  }
  next(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }
  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length) % items.length]!;
  }
}

/**
 * Draws like a pen: every straight line bows a little and runs a touch past its corners, round shapes wobble. The
 * wobble comes from a seeded random, so a picture is the same every time it is drawn.
 */
export class Pen {
  readonly shapes: Shape[] = [];
  private readonly dice: Dice;
  /** Which way shadows fall (picture units per unit of height), from the time of day. */
  shadowLean: Pt = [3, 2];

  constructor(seed: number, private readonly origin: Pt = ORIGIN) {
    this.dice = new Dice(seed);
  }

  private rand(): number {
    return this.dice.next();
  }

  at(x: number, y: number, z = 0): Pt {
    return iso(x, y, z, this.origin);
  }

  private stroke(a: Pt, b: Pt): string {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const over = Math.min(1.6, len * 0.07);
    const s = over * this.rand(), e = over * this.rand();
    const bow = (this.rand() - 0.5) * Math.min(1.8, len * 0.04);
    const m: Pt = [(a[0] + b[0]) / 2 - uy * bow, (a[1] + b[1]) / 2 + ux * bow];
    return `M${pt([a[0] - ux * s, a[1] - uy * s])}Q${pt(m)} ${pt([b[0] + ux * e, b[1] + uy * e])}`;
  }

  private push(d: string, ink: Ink, paint: Paint, width = 1.4) {
    const last = this.shapes[this.shapes.length - 1];
    // Neighbours drawn the same way share one path: fewer Svg nodes, same picture.
    if (last && last.ink === ink && last.paint === paint && last.width === width) last.d += d;
    else this.shapes.push({ d, ink, paint, width });
  }

  /** Pen lines through the points. */
  lines(points: Pt[], ink: Ink = 'ink', width?: number, closed = false) {
    let d = '';
    for (let i = 0; i < points.length - 1; i++) d += this.stroke(points[i]!, points[i + 1]!);
    if (closed && points.length > 2) d += this.stroke(points[points.length - 1]!, points[0]!);
    this.push(d, ink, 'none', width);
  }

  /** A flat colour with no outline. */
  fill(points: Pt[], paint: Paint) {
    this.push(`M${points.map(pt).join('L')}Z`, 'none', paint);
  }

  /** A filled shape with a pen outline. */
  face(points: Pt[], paint: Paint, ink: Ink = 'ink', width?: number) {
    this.fill(points, paint);
    this.lines(points, ink, width, true);
  }

  /** A block standing on the ground: the three faces the viewer sees, then each edge once. */
  block(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number,
    o: { top?: Paint; left?: Paint; right?: Paint; ink?: Ink; width?: number } = {}) {
    const P = (x: number, y: number, z: number) => this.at(x, y, z);
    const top = [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)];
    this.fill([P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0)], o.left ?? 'left');
    this.fill([P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0), P(x1, y0, z0)], o.right ?? 'right');
    this.fill(top, o.top ?? 'top');
    const ink = o.ink ?? 'ink';
    this.lines(top, ink, o.width, true);
    this.lines([P(x0, y1, z1), P(x0, y1, z0), P(x1, y1, z0), P(x1, y0, z0), P(x1, y0, z1)], ink, o.width);
    this.lines([P(x1, y1, z1), P(x1, y1, z0)], ink, o.width);
  }

  /** A round blob in the picture (a tree top, a head), wobbling a little. */
  blob(c: Pt, rx: number, ry: number, paint: Paint, ink: Ink = 'ink', width?: number, wobble = 0.07, n = 8) {
    const start = this.rand() * Math.PI * 2;
    const points: Pt[] = [];
    for (let i = 0; i < n; i++) {
      const a = start + (i / n) * Math.PI * 2;
      const k = 1 + (this.rand() - 0.5) * 2 * wobble;
      points.push([c[0] + Math.cos(a) * rx * k, c[1] + Math.sin(a) * ry * k]);
    }
    this.push(closedCurve(points), ink, paint, width);
  }

  /** A round shape through points worked out in the world (a wheel standing up). */
  loop(points: Pt[], paint: Paint, ink: Ink = 'ink', width?: number) {
    this.push(closedCurve(points), ink, paint, width);
  }

  /** A soft shadow on the ground under something `height` tall, leaning with the time of day. */
  shadow(x: number, y: number, rx: number, ry: number, height = 10) {
    const points: Pt[] = [];
    const [lx, ly] = this.shadowLean;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const p = this.at(x + Math.cos(a) * rx, y + Math.sin(a) * ry, 0);
      points.push([p[0] + (lx * height) / 10, p[1] + (ly * height) / 10]);
    }
    this.push(closedCurve(points), 'none', 'shadow');
  }

  /** A four-pointed sparkle (picture units). */
  sparkle(c: Pt, r: number, ink: Ink = 'faint', width = 1.1) {
    const [x, y] = c;
    const d = `M${pt([x, y - r])}Q${pt([x, y])} ${pt([x + r, y])}Q${pt([x, y])} ${pt([x, y + r])}`
      + `Q${pt([x, y])} ${pt([x - r, y])}Q${pt([x, y])} ${pt([x, y - r])}`;
    this.push(d, ink, 'none', width);
  }

  /** A dotted trail between picture points, bending once (a delivery route). */
  trail(a: Pt, bend: Pt, b: Pt, ink: Ink = 'green') {
    let d = '';
    const dots = 11;
    for (let i = 0; i <= dots; i++) {
      const t = i / dots;
      const x = (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * bend[0] + t * t * b[0];
      const y = (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * bend[1] + t * t * b[1];
      d += `M${pt([x - 0.6, y])}L${pt([x + 0.6, y])}`;
    }
    this.push(d, ink, 'none', 1.8);
  }

  /** A raw path in picture units. */
  path(d: string, ink: Ink, paint: Paint = 'none', width?: number) {
    this.push(d, ink, paint, width);
  }
}

// ------------------------------------------------------------------------------------------------ the launch

export type TimeOfDay = 'morning' | 'day' | 'evening' | 'night';
export type Heading = 'x+' | 'x-' | 'y+' | 'y-';

/** What this launch looks like. */
export type Variant = {
  time: TimeOfDay;
  seed: number;
  /** Which loading door the rider leaves by; the other rider comes home by the other road. */
  outBy: 'A' | 'B';
  truckAtDock: boolean;
};

export function variantFor(now: Date, seed = now.getTime()): Variant {
  const h = now.getHours();
  const time: TimeOfDay = h >= 5 && h < 11 ? 'morning' : h >= 11 && h < 16 ? 'day' : h >= 16 && h < 19 ? 'evening' : 'night';
  const dice = new Dice(seed);
  return { time, seed, outBy: dice.next() < 0.5 ? 'A' : 'B', truckAtDock: dice.next() < 0.6 };
}

/** The two riders of a launch: where each runs (world points) and which way it faces. */
export function ridersOf(v: Variant): { heading: Heading; from: Pt; to: Pt; out: boolean }[] {
  const outA = { heading: 'x+' as const, from: [74, 7] as Pt, to: [300, 7] as Pt, out: true };
  const inA = { heading: 'x-' as const, from: [300, -7] as Pt, to: [74, -7] as Pt, out: false };
  const outB = { heading: 'y+' as const, from: [26, 54] as Pt, to: [26, 300] as Pt, out: true };
  const inB = { heading: 'y-' as const, from: [40, 300] as Pt, to: [40, 54] as Pt, out: false };
  return v.outBy === 'A' ? [outA, inB] : [outB, inA];
}

// ------------------------------------------------------------------------------------------------ little things

function tree(pen: Pen, x: number, y: number, size = 1) {
  pen.shadow(x + 1, y + 1, 6 * size, 4.5 * size, 14 * size);
  const foot = pen.at(x, y, 0);
  const top = pen.at(x, y, 13 * size);
  pen.lines([foot, top], 'ink', 1.3);
  pen.blob([top[0], top[1] - 5 * size], 7.5 * size, 8 * size, 'leaf', 'green', 1.3);
}

function person(pen: Pen, x: number, y: number, vest = false) {
  pen.shadow(x + 1, y + 1, 3.5, 3, 12);
  const feet = pen.at(x, y, 0);
  const hips = pen.at(x, y, 6);
  const neck = pen.at(x, y, 12);
  pen.lines([[feet[0] - 1.2, feet[1]], [hips[0] - 0.8, hips[1]]], 'ink', 1.3);
  pen.lines([[feet[0] + 1.2, feet[1]], [hips[0] + 0.8, hips[1]]], 'ink', 1.3);
  pen.face([[hips[0] - 2.6, hips[1] + 0.5], [neck[0] - 2.8, neck[1] + 1], [neck[0] + 2.8, neck[1] + 1], [hips[0] + 2.6, hips[1] + 0.5]],
    vest ? 'leaf' : 'top', vest ? 'green' : 'ink', 1.2);
  pen.blob([neck[0], neck[1] - 2.4], 2.4, 2.4, 'top', 'ink', 1.2, 0.04, 6);
}

function parcel(pen: Pen, x: number, y: number, z: number, w: number, d: number, h: number, green = false) {
  pen.block(x, y, z, x + w, y + d, z + h, green ? { top: 'leaf', left: 'leaf', right: 'leafDeep', ink: 'green' } : {});
  pen.lines([pen.at(x + w / 2, y, z + h), pen.at(x + w / 2, y + d, z + h)], green ? 'green' : 'soft', 1.1);
}

function wheel(pen: Pen, x: number, y: number, r: number, along: 'x' | 'y') {
  const points: Pt[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const u = Math.cos(a) * r, z = r + Math.sin(a) * r;
    points.push(along === 'x' ? pen.at(x + u, y, z) : pen.at(x, y + u, z));
  }
  pen.loop(points, 'top', 'ink', 1.3);
}

/** A delivery truck facing +x, its cargo box in pale green. */
function truck(pen: Pen, x: number, y: number) {
  pen.shadow(x + 18, y + 7, 24, 9, 16);
  wheel(pen, x + 6, y + 14, 3.2, 'x');
  wheel(pen, x + 30, y + 14, 3.2, 'x');
  pen.block(x, y, 3, x + 26, y + 14, 18, { top: 'leaf', left: 'leaf', right: 'leafDeep', ink: 'green' });
  pen.block(x + 27, y + 1, 3, x + 36, y + 13, 13);
}

// ------------------------------------------------------------------------------------------------ the roads

/** The warehouse's two roads: A out of door A along +x, B out of door B along +y, both off the screen. */
const ROAD_A = { y: 0, half: 17, from: 72 };
const ROAD_B = { x: 33, half: 17, from: 52 };
const FAR = 760;

function roads(pen: Pen) {
  const A = (x: number, y: number) => pen.at(x, ROAD_A.y + y);
  const B = (x: number, y: number) => pen.at(ROAD_B.x + x, y);
  pen.fill([A(ROAD_A.from, -ROAD_A.half), A(FAR, -ROAD_A.half), A(FAR, ROAD_A.half), A(ROAD_A.from, ROAD_A.half)], 'road');
  pen.fill([B(-ROAD_B.half, ROAD_B.from), B(ROAD_B.half, ROAD_B.from), B(ROAD_B.half, FAR), B(-ROAD_B.half, FAR)], 'road');
  for (const side of [-1, 1]) {
    pen.lines([A(ROAD_A.from, side * ROAD_A.half), A(FAR, side * ROAD_A.half)], 'soft', 1.2);
    pen.lines([B(side * ROAD_B.half, ROAD_B.from), B(side * ROAD_B.half, FAR)], 'soft', 1.2);
  }
  // centre dashes
  for (let x = ROAD_A.from + 12; x < 520; x += 18) pen.lines([A(x, 0), A(x + 7, 0)], 'soft', 1.3);
  for (let y = ROAD_B.from + 12; y < 520; y += 18) pen.lines([B(0, y), B(0, y + 7)], 'soft', 1.3);
}

// ------------------------------------------------------------------------------------------------ the warehouse

/** The roofed half: a tall block with skylights (lit at night) and the Fonzkart F painted on the roof. */
function roofedHall(pen: Pen, v: Variant) {
  const [x0, y0, x1, y1, h] = [-72, -52, -12, 52, 40];
  pen.shadow(-38, 4, 44, 60, 40);
  pen.block(x0, y0, 0, x1, y1, h);
  pen.lines([pen.at(x0 + 3, y0 + 3, h), pen.at(x1 - 3, y0 + 3, h), pen.at(x1 - 3, y1 - 3, h), pen.at(x0 + 3, y1 - 3, h)], 'faint', 1, true);
  for (const sy of [-40, -16]) {
    pen.face([pen.at(-62, sy, h), pen.at(-46, sy, h), pen.at(-46, sy + 16, h), pen.at(-62, sy + 16, h)],
      v.time === 'night' ? 'glow' : 'right', 'ink', 1.2);
  }
  pen.block(-36, -40, h, -26, -32, h + 6);
  // the F on the roof
  const F = (u: number, w: number) => pen.at(-58 + u, 30 - w, h);
  pen.lines([F(0, 0), F(0, 18)], 'green', 3.2);
  pen.lines([F(0, 18), F(11, 18)], 'green', 3.2);
  pen.lines([F(0, 10), F(8, 10)], 'green', 3.2);
  // the side loading door, and the door the conveyor comes out of
  pen.face([pen.at(-54, y1, 0), pen.at(-34, y1, 0), pen.at(-34, y1, 22), pen.at(-54, y1, 22)], 'door', 'ink', 1.2);
  for (let z = 5; z < 22; z += 5) pen.lines([pen.at(-53, y1, z), pen.at(-35, y1, z)], 'faint', 1);
  pen.face([pen.at(x1, -36, 0), pen.at(x1, -20, 0), pen.at(x1, -20, 14), pen.at(x1, -36, 14)], 'door', 'ink', 1.2);
}

/** The open hall: floor, back wall, a rack, the conveyor (its parcels move), the pallet, the packing table, the team. */
function openHall(pen: Pen, v: Variant) {
  const [x0, y0, x1, y1, h] = [-12, -52, 72, 52, 18];
  pen.fill([pen.at(x0, y0), pen.at(x1, y0), pen.at(x1, y1), pen.at(x0, y1)], 'floor');
  pen.face([pen.at(x0, y0 + 3, 0), pen.at(x1 - 3, y0 + 3, 0), pen.at(x1 - 3, y0 + 3, h), pen.at(x0, y0 + 3, h)], 'left', 'ink', 1.2);
  pen.face([pen.at(x0, y0, h), pen.at(x1, y0, h), pen.at(x1, y0 + 3, h), pen.at(x0, y0 + 3, h)], 'top', 'ink', 1.2);

  // one rack against the back wall
  for (const z of [0, 9, 18]) {
    pen.face([pen.at(6, -48, z), pen.at(34, -48, z), pen.at(34, -41, z), pen.at(6, -41, z)], 'top', 'soft', 1);
  }
  pen.lines([pen.at(6, -41, 0), pen.at(6, -41, 22)], 'ink', 1.2);
  pen.lines([pen.at(34, -41, 0), pen.at(34, -41, 22)], 'ink', 1.2);
  parcel(pen, 9, -47, 0, 8, 6, 7, true);
  parcel(pen, 22, -47, 9, 8, 6, 6);

  // the conveyor out of the roofed half, and the pallet at its end
  for (const lx of [4, 26, 46]) pen.lines([pen.at(lx, -22, 5), pen.at(lx, -22, 0)], 'ink', 1.2);
  pen.block(x0, -34, 5, 50, -22, 7);
  pen.shadow(60, -26, 8, 9, 6);
  pen.block(52, -38, 0, 68, -16, 3);
  parcel(pen, 54, -34, 3, 8, 8, 7, true);
  parcel(pen, 55, -25, 3, 7, 7, 5);

  // the team
  person(pen, 23, -16, true);
  pen.shadow(10, 22, 11, 6, 8);
  pen.block(0, 14, 6, 20, 24, 8);
  pen.lines([pen.at(2, 24, 6), pen.at(2, 24, 0)], 'ink', 1.1);
  pen.lines([pen.at(18, 24, 6), pen.at(18, 24, 0)], 'ink', 1.1);
  parcel(pen, 6, 16, 8, 8, 6, 5, v.seed % 2 === 0);
  person(pen, 9, 32, true);
}

/** The hall's front walls (drawn after its inside, they cover what is behind them) with the two loading doors. */
function frontWalls(pen: Pen) {
  const [x0, y0, x1, y1, h, t] = [-12, -52, 72, 52, 18, 3];
  pen.block(x1 - t, y0, 0, x1, -14, h);
  pen.block(x1 - t, 14, 0, x1, y1, h);
  pen.block(x1 - t, -14, 13, x1, 14, h);
  pen.block(x0, y1 - t, 0, 18, y1, h);
  pen.block(48, y1 - t, 0, x1 - t, y1, h);
  pen.block(18, y1 - t, 13, 48, y1, h);
  pen.lines([pen.at(x1, -8, 15.5), pen.at(x1, 8, 15.5)], 'green', 2.2);
  pen.lines([pen.at(26, y1, 15.5), pen.at(40, y1, 15.5)], 'green', 2.2);
}

// ------------------------------------------------------------------------------------------------ the sky stickers

/** The sun or the moon, drawn like a sticker on the map; where it sits tells the time of day. */
const SKY_AT: Record<TimeOfDay, Pt> = { morning: [62, 70], day: [180, 54], evening: [298, 70], night: [296, 64] };

function sky(pen: Pen, time: TimeOfDay) {
  const [x, y] = SKY_AT[time];
  pen.blob([x, y], 25, 25, 'paper', 'none', 1, 0.02, 10);
  if (time === 'night') {
    pen.path(`M${pt([x + 4, y - 15])}A15 15 0 1 0 ${pt([x + 13, y + 9])}A12 12 0 1 1 ${pt([x + 4, y - 15])}Z`, 'ink', 'glow', 1.5);
    pen.sparkle([x - 26, y + 18], 4, 'lamp', 1.2);
    pen.sparkle([x + 24, y - 20], 3, 'lamp', 1.2);
    pen.sparkle([x - 12, y - 26], 2.5, 'soft', 1.1);
    return;
  }
  pen.blob([x, y], 11, 11, 'glow', 'lamp', 1.5, 0.04, 9);
  const rays = 8;
  let d = '';
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + 0.2;
    d += `M${pt([x + Math.cos(a) * 16, y + Math.sin(a) * 16])}L${pt([x + Math.cos(a) * 21, y + Math.sin(a) * 21])}`;
  }
  pen.path(d, 'lamp', 'none', 1.6);
  // a small cloud beside it
  const cx = time === 'evening' ? x - 46 : x + 46, cy = y + 10;
  pen.path(`M${pt([cx - 14, cy + 5])}Q${pt([cx - 15, cy - 3])} ${pt([cx - 7, cy - 3])}Q${pt([cx - 4, cy - 11])} ${pt([cx + 4, cy - 7])}`
    + `Q${pt([cx + 13, cy - 8])} ${pt([cx + 13, cy + 1])}Q${pt([cx + 17, cy + 5])} ${pt([cx + 12, cy + 5])}Z`, 'soft', 'paper', 1.3);
}

// ------------------------------------------------------------------------------------------------ the scene

const LEAN: Record<TimeOfDay, Pt> = { morning: [5, 1.5], day: [1.5, 1.5], evening: [-5, 1.5], night: [0.5, 1] };

/** Everything that stands still this launch, back to front. */
export function staticScene(v: Variant): Shape[] {
  const pen = new Pen(20261215 + (v.seed % 1000));
  pen.shadowLean = LEAN[v.time];
  const dice = new Dice(v.seed);

  roads(pen);
  roofedHall(pen, v);
  openHall(pen, v);
  frontWalls(pen);
  if (v.truckAtDock) truck(pen, -66, 58);
  else { tree(pen, -48, 74, 1); tree(pen, -30, 70, 0.8); }

  // a route from the warehouse to a customer's pin, somewhere between the two roads
  const pinX = 100 + dice.next() * 40, pinY = 110 + dice.next() * 30;
  const pinAt = pen.at(pinX, pinY, 0);
  pen.trail(pen.at(80, 34, 0), pen.at(pinX - 10, 60, 0), [pinAt[0], pinAt[1] - 2]);
  pen.face([[pinAt[0], pinAt[1]], [pinAt[0] - 5, pinAt[1] - 10], [pinAt[0] + 5, pinAt[1] - 10]], 'leaf', 'green', 1.3);
  pen.blob([pinAt[0], pinAt[1] - 12], 5.5, 5.5, 'leaf', 'green', 1.4, 0.03, 7);
  pen.blob([pinAt[0], pinAt[1] - 12], 1.8, 1.8, 'top', 'green', 1.1, 0.02, 6);

  sky(pen, v.time);
  return pen.shapes;
}

/**
 * Where the still picture stands (picture units), so the doodle wall behind it leaves room: the warehouse with its
 * dock and the route to the pin, the sun or moon, and the two roads (as their centre lines and half widths).
 */
export function footprint(v: Variant): { rects: Rect[]; roads: { from: Pt; to: Pt; half: number }[] } {
  const [sx, sy] = SKY_AT[v.time];
  return {
    rects: [{ x: 58, y: 168, w: 248, h: 208 }, { x: 140, y: 335, w: 92, h: 106 }, { x: sx - 30, y: sy - 30, w: 60, h: 60 }],
    roads: [
      { from: iso(ROAD_A.from, ROAD_A.y), to: iso(FAR, ROAD_A.y), half: ROAD_A.half * COS },
      { from: iso(ROAD_B.x, ROAD_B.from), to: iso(ROAD_B.x, FAR), half: ROAD_B.half * COS },
    ],
  };
}

// ------------------------------------------------------------------------------------------------ moving pieces

/** A sprite's own drawing space, and where its ground point (what moves along the road) sits in it. */
export const SPRITE = { w: 56, h: 52, anchor: [28, 38] as Pt };

/** A delivery partner on a scooter heading one way along a road: the parcel box on the back is green. */
export function riderSprite(heading: Heading): Shape[] {
  const pen = new Pen(heading.charCodeAt(1) * 977 + heading.charCodeAt(0), SPRITE.anchor);
  const f: Pt = heading === 'x+' ? [1, 0] : heading === 'x-' ? [-1, 0] : heading === 'y+' ? [0, 1] : [0, -1];
  const s: Pt = [-f[1], f[0]];
  const K = 1.25;
  const W = (u: number, v: number): Pt => [(u * f[0] + v * s[0]) * K, (u * f[1] + v * s[1]) * K];
  const at = (u: number, v: number, z: number) => { const [x, y] = W(u, v); return pen.at(x, y, z * K); };
  const along = f[0] !== 0 ? 'x' as const : 'y' as const;

  pen.shadow(0, 0, along === 'x' ? 13 : 5, along === 'x' ? 5 : 13, 6);
  const parts: { depth: number; draw: () => void }[] = [];
  const depthOf = (u: number) => { const [x, y] = W(u, 0); return x + y; };
  const wheelAt = (u: number) => () => {
    const points: Pt[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      points.push(at(u + Math.cos(a) * 3, 0, 3 + Math.sin(a) * 3));
    }
    pen.loop(points, 'top', 'ink', 1.3);
  };
  parts.push({ depth: depthOf(-7), draw: wheelAt(-7) });
  parts.push({ depth: depthOf(8), draw: wheelAt(8) });
  parts.push({
    depth: depthOf(0),
    draw: () => {
      pen.face([at(-9, 0, 5), at(-9, 0, 9), at(-2, 0, 10), at(1, 0, 6.5), at(6, 0, 5)], 'top', 'ink', 1.3);
      pen.lines([at(7, 0, 4), at(5.5, 0, 15)], 'ink', 1.4);
      pen.lines([at(5.5, -3, 15), at(5.5, 3, 15)], 'ink', 1.4);
      pen.lines([at(-3, 0, 10), at(0, 0, 18)], 'ink', 2.6);
      pen.lines([at(0, 0, 17), at(5.5, 2, 15)], 'ink', 1.3);
      pen.lines([at(-3, 0, 10), at(2, 0, 9), at(3, 0, 5)], 'ink', 1.4);
      pen.blob(at(0.8, 0, 21.5), 3.1, 3.1, 'top', 'ink', 1.3, 0.03, 7);
    },
  });
  parts.push({
    depth: depthOf(-9),
    draw: () => {
      const a = W(-13, -4), b = W(-6, 4);
      pen.block(Math.min(a[0], b[0]), Math.min(a[1], b[1]), 9 * K, Math.max(a[0], b[0]), Math.max(a[1], b[1]), 17 * K,
        { top: 'leaf', left: 'leaf', right: 'leafDeep', ink: 'green', width: 1.3 });
    },
  });
  parts.sort((p, q) => p.depth - q.depth).forEach(p => p.draw());
  return pen.shapes;
}

/** A parcel riding the conveyor. */
export const PARCEL_BOX = { w: 24, h: 24, anchor: [12, 18] as Pt };
export function parcelSprite(): Shape[] {
  const pen = new Pen(4242, PARCEL_BOX.anchor);
  parcel(pen, -3.5, -4, 0, 7, 8, 6);
  return pen.shapes;
}

/** The forklift, forks toward +x, with a green parcel on them. */
export function forkliftSprite(): Shape[] {
  const pen = new Pen(777, SPRITE.anchor);
  pen.shadow(0, 0, 11, 7, 8);
  wheel(pen, -5, 5, 2.4, 'x');
  wheel(pen, 4, 5, 2.4, 'x');
  pen.block(-8, -5, 2, 4, 5, 9);
  pen.lines([pen.at(-6, -4, 9), pen.at(-6, -4, 17), pen.at(1, -4, 17), pen.at(1, -4, 9)], 'ink', 1.2);
  pen.lines([pen.at(-6, 4, 9), pen.at(-6, 4, 17), pen.at(1, 4, 17), pen.at(1, 4, 9)], 'ink', 1.2);
  pen.lines([pen.at(-6, -4, 17), pen.at(-6, 4, 17)], 'ink', 1.2);
  pen.lines([pen.at(5, -4, 1), pen.at(5, -4, 16)], 'ink', 1.6);
  pen.lines([pen.at(5, 4, 1), pen.at(5, 4, 16)], 'ink', 1.6);
  pen.lines([pen.at(5, -3, 3), pen.at(13, -3, 3)], 'ink', 1.4);
  pen.lines([pen.at(5, 3, 3), pen.at(13, 3, 3)], 'ink', 1.4);
  parcel(pen, 6, -4, 3.5, 7, 8, 7, true);
  return pen.shapes;
}
