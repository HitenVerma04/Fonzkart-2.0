// Line doodles for the apps' backgrounds, after the brand pattern: thin green pen lines on paper. Most stand
// alone (phones and gadgets, pins and maps, money and paperwork, parcels, vans and scooters, the hub's tools) and some
// tell a small story: a field executive and a customer settling a pickup on their phones, a rider on the way to a pin,
// the executive at a customer's door, a payout landing in a wallet, a phone checked under a magnifier or getting its
// price, parcels on the hub's conveyor and into the van, people at their laptops keeping it all running.
//
// The Partner app's launch intro shows every doodle at once, spread over the whole screen behind the warehouse; its
// screens get a lighter, still wall made from the same set (fewer doodles, laid out afresh for each screen). The
// Customer app's home background uses the doodles a buyer or seller would recognise (doodleLayers), in a few layers
// that drift a little. A wall is plain SVG path data in screen units, worked out once: five paths in all, however many
// doodles it holds. (Moved here from apps/partner/src/launch so both apps share it.)

export type Pt = [number, number];
export type Rect = { x: number; y: number; w: number; h: number };

/** A seeded random number generator (the same as the Partner app's launch scene), so a layout can be repeated. */
class Dice {
  constructor(private seed: number) {
    this.seed = Math.abs(Math.floor(seed)) % 2147483646 + 1;
    // the first draws follow the seed closely (nearby seeds give nearby numbers): skip them
    for (let i = 0; i < 4; i++) this.next();
  }
  next(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }
}

/** A wall's paths: faint waves behind, light green fills, solid marks (the F), pen lines, sparkles; and the doodles' size. */
export type Wall = { waves: string; tint: string; solid: string; line: string; spark: string; scale: number };

type Doodle = { id: string; w: number; h: number; story?: boolean; draw: (k: Sketch) => void };

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Takes path data in a doodle's own units and writes it in wall units, into one of the wall's layers. */
class Sketch {
  readonly out: Wall = { waves: '', tint: '', solid: '', line: '', spark: '', scale: 1 };
  private tf: (p: Pt) => Pt = p => p;

  /** Runs `draw` with the doodle's box (w × h) at x, y, scaled by s and turned `turn` degrees about its middle. */
  within(box: { w: number; h: number }, x: number, y: number, s: number, turn: number, draw: () => void) {
    const parent = this.tf;
    const a = (turn * Math.PI) / 180, c = Math.cos(a), si = Math.sin(a);
    const cx = box.w / 2, cy = box.h / 2;
    this.tf = ([px, py]) => {
      const lx = px - cx, ly = py - cy;
      return parent([x + (cx + lx * c - ly * si) * s, y + (cy + lx * si + ly * c) * s]);
    };
    draw();
    this.tf = parent;
  }

  use(d: Doodle, x: number, y: number, s = 1, turn = 0) {
    this.within(d, x, y, s, turn, () => d.draw(this));
  }

  private at(p: Pt): string {
    const q = this.tf(p);
    return `${r1(q[0])} ${r1(q[1])}`;
  }

  /** Path data (absolute M L H V C Q A Z) moved into wall units. */
  private map(d: string): string {
    const tokens = d.match(/[MLHVCQAZ]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? [];
    let out = '';
    let i = 0;
    let cmd = 'M';
    let cur: Pt = [0, 0];
    let start: Pt = [0, 0];
    const n = () => Number(tokens[i++]);
    while (i < tokens.length) {
      const t = tokens[i]!;
      if (/^[A-Z]$/.test(t)) {
        cmd = t;
        i++;
        if (cmd === 'Z') { out += 'Z'; cur = start; }
        continue;
      }
      if (cmd === 'M') { cur = [n(), n()]; start = cur; out += `M${this.at(cur)}`; cmd = 'L'; }
      else if (cmd === 'L') { cur = [n(), n()]; out += `L${this.at(cur)}`; }
      else if (cmd === 'H') { cur = [n(), cur[1]]; out += `L${this.at(cur)}`; }
      else if (cmd === 'V') { cur = [cur[0], n()]; out += `L${this.at(cur)}`; }
      else if (cmd === 'C') {
        const a: Pt = [n(), n()], b: Pt = [n(), n()];
        cur = [n(), n()];
        out += `C${this.at(a)} ${this.at(b)} ${this.at(cur)}`;
      } else if (cmd === 'Q') {
        const a: Pt = [n(), n()];
        cur = [n(), n()];
        out += `Q${this.at(a)} ${this.at(cur)}`;
      } else if (cmd === 'A') {
        const rx = n(), ry = n(), rot = n(), large = n(), sweep = n();
        cur = [n(), n()];
        const o = this.tf([0, 0]), e = this.tf([1, 0]);
        const s = Math.hypot(e[0] - o[0], e[1] - o[1]);
        const turn = (Math.atan2(e[1] - o[1], e[0] - o[0]) * 180) / Math.PI;
        out += `A${r1(rx * s)} ${r1(ry * s)} ${r1(rot + turn)} ${large} ${sweep} ${this.at(cur)}`;
      } else i++;
    }
    return out;
  }

  line(d: string) { this.out.line += this.map(d); }
  tint(d: string) { this.out.tint += this.map(d); }
  /** A light green fill with a pen outline. */
  tinted(d: string) { const m = this.map(d); this.out.tint += m; this.out.line += m; }
  solid(d: string) { this.out.solid += this.map(d); }
  spark(d: string) { this.out.spark += this.map(d); }

  /** Pen dots at these points. */
  dots(points: Pt[]) {
    this.line(points.map(([x, y]) => `M${x - 0.3} ${y}L${x + 0.3} ${y}`).join(''));
  }

  /** A closed smooth curve through the points (Catmull-Rom as cubic Béziers). */
  smooth(points: Pt[], tinted = false) {
    const p = (j: number) => points[((j % points.length) + points.length) % points.length]!;
    let d = `M${p(0)[0]} ${p(0)[1]}`;
    for (let j = 0; j < points.length; j++) {
      const p0 = p(j - 1), q1 = p(j), q2 = p(j + 1), p3 = p(j + 2);
      d += `C${q1[0] + (q2[0] - p0[0]) / 6} ${q1[1] + (q2[1] - p0[1]) / 6} ${q2[0] - (p3[0] - q1[0]) / 6} ${q2[1] - (p3[1] - q1[1]) / 6} ${q2[0]} ${q2[1]}`;
    }
    if (tinted) this.tinted(`${d}Z`);
    else this.line(`${d}Z`);
  }
}

// ------------------------------------------------------------------------------------------------ shapes

/** A circle, an ellipse and a rounded box as path data. */
const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`;
const oval = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
const box = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}`
  + `H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;

/** The rupee sign in an 8 × 10.5 box at x, y. */
const rupee = (x: number, y: number, s = 1) =>
  `M${x} ${y}H${x + 8 * s}M${x} ${y + 3 * s}H${x + 8 * s}M${x + 1.5 * s} ${y}C${x + 6 * s} ${y} ${x + 6 * s} ${y + 6 * s} ${x + 1.5 * s} ${y + 6 * s}`
  + `H${x + 0.5 * s}L${x + 6.5 * s} ${y + 10.5 * s}`;

/** A bold, slightly leaning F (the Fonzkart mark) in an 11 × 13 box at x, y, as a solid shape. */
const fMark = (x: number, y: number, s = 1) => {
  const P = (u: number, v: number) => `${x + u * s} ${y + v * s}`;
  return `M${P(2.5, 0)}L${P(11, 0)}L${P(10.3, 3)}L${P(5.3, 3)}L${P(4.9, 5)}L${P(9, 5)}L${P(8.3, 8)}L${P(4.3, 8)}L${P(3.3, 13)}L${P(0, 13)}Z`;
};

/** A five-pointed star. */
function star(cx: number, cy: number, r: number): string {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    d += `${i ? 'L' : 'M'}${cx + Math.cos(a) * rr} ${cy + Math.sin(a) * rr}`;
  }
  return `${d}Z`;
}

/** A four-pointed sparkle. */
const sparkle = (cx: number, cy: number, r: number) =>
  `M${cx} ${cy - r}Q${cx} ${cy} ${cx + r} ${cy}Q${cx} ${cy} ${cx} ${cy + r}Q${cx} ${cy} ${cx - r} ${cy}Q${cx} ${cy} ${cx} ${cy - r}`;

/** A point on a quadratic curve. */
const onCurve = (a: Pt, c: Pt, b: Pt, t: number): Pt => [
  (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0],
  (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1],
];

// ------------------------------------------------------------------------------------------------ the doodles

const phone: Doodle = {
  id: 'phone', w: 16, h: 30, draw: k => {
    k.line(box(1, 1, 14, 28, 3));
    k.line('M6 4H10');
    k.tint(box(3, 7, 10, 15, 1));
    k.line(circle(8, 25.5, 1));
  },
};

const phoneCheck: Doodle = {
  id: 'phoneCheck', w: 28, h: 30, draw: k => {
    k.line(box(1, 1, 14, 28, 3));
    k.line('M6 4H10');
    k.line(circle(8, 25.5, 1));
    k.tinted(circle(21, 21, 6));
    k.line('M18.2 21.2L20.3 23.2L24 19');
  },
};

const pin: Doodle = {
  id: 'pin', w: 20, h: 28, draw: k => {
    k.tinted('M10 27C10 27 2 18.5 2 11A8 8 0 0 1 18 11C18 18.5 10 27 10 27Z');
    k.line(circle(10, 11, 3));
  },
};

const shield: Doodle = {
  id: 'shield', w: 24, h: 28, draw: k => {
    k.tinted('M12 1.5L22 5.5V13C22 20 17.5 24.5 12 26.5C6.5 24.5 2 20 2 13V5.5Z');
    k.line('M7.5 13.5L10.8 16.8L16.8 10');
  },
};

const wallet: Doodle = {
  id: 'wallet', w: 28, h: 22, draw: k => {
    k.line('M4 6L18 1.5L20.5 6');
    k.line(box(1, 6, 26, 15, 3));
    k.tinted('M27 10.5H20A3 3 0 0 0 20 16.5H27Z');
    k.line(circle(21.2, 13.5, 0.9));
  },
};

const coins: Doodle = {
  id: 'coins', w: 22, h: 24, draw: k => {
    k.tinted(oval(11, 5, 9, 3));
    k.line('M2 5V19M20 5V19');
    k.line('M2 19A9 3 0 0 0 20 19');
    k.line('M2 9.7A9 3 0 0 0 20 9.7M2 14.4A9 3 0 0 0 20 14.4');
  },
};

const rupeeBubble: Doodle = {
  id: 'rupeeBubble', w: 30, h: 26, draw: k => {
    k.tinted('M7 1.5H23A6 6 0 0 1 29 7.5V13.5A6 6 0 0 1 23 19.5H12L6.5 24.5V19.2A6 6 0 0 1 1 13.5V7.5A6 6 0 0 1 7 1.5Z');
    k.line(rupee(11, 5.2, 0.9));
  },
};

const calendar: Doodle = {
  id: 'calendar', w: 26, h: 24, draw: k => {
    k.line(box(1, 3, 24, 20, 3));
    k.line('M1 8.5H25M7 1V5.5M19 1V5.5');
    k.line('M6 13H7M11 13H12M16 13H17M6 18H7M11 18H12');
    k.tinted(box(15, 15.5, 5, 5, 1.2));
  },
};

const clipboard: Doodle = {
  id: 'clipboard', w: 22, h: 28, draw: k => {
    k.line('M7 3.5H3.5A2.5 2.5 0 0 0 1 6V24.5A2.5 2.5 0 0 0 3.5 27H18.5A2.5 2.5 0 0 0 21 24.5V6A2.5 2.5 0 0 0 18.5 3.5H15');
    k.tinted(box(7, 1, 8, 5, 1.5));
    k.line('M5 11.5L6.6 13L9.2 10.2M12 11.8H17.5M5 17.5L6.6 19L9.2 16.2M12 17.8H17.5M6 23H8M12 23H16');
  },
};

const gear: Doodle = {
  id: 'gear', w: 26, h: 26, draw: k => {
    const c = 13;
    const points: string[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      for (const [da, r] of [[-0.14, 12], [0.14, 12], [0.26, 9], [Math.PI / 4 - 0.26, 9]] as const) {
        points.push(`${c + Math.cos(a + da) * r} ${c + Math.sin(a + da) * r}`);
      }
    }
    k.line(`M${points.join('L')}Z`);
    k.tinted(circle(c, c, 3.6));
  },
};

const cloud: Doodle = {
  id: 'cloud', w: 32, h: 16, draw: k => {
    k.line('M7 15C2 15 1 8.5 6 7.5C6.5 3 12 0.5 16 4C18.5 1 25.5 1.5 25.5 7.5C30.5 7.5 31.5 15 26 15Z');
  },
};

const tree: Doodle = {
  id: 'tree', w: 20, h: 30, draw: k => {
    k.tinted('M10 1C16 1 18.5 6.5 17 10C19.5 13.5 16 19 10.5 18C4.5 19 0.5 14 2.8 10.5C1 6 4 1 10 1Z');
    k.line('M10 29V12M10 21L6.5 17.5M10 17.5L13 14.5');
  },
};

const pine: Doodle = {
  id: 'pine', w: 18, h: 30, draw: k => {
    k.line('M9 1L15 11H12L17 20H1L6 11H3Z');
    k.line('M9 20V29');
  },
};

const leaf: Doodle = {
  id: 'leaf', w: 22, h: 22, draw: k => {
    k.tinted('M2 20C2 9.5 9 2 20 2C20 12.5 12.5 20 2 20Z');
    k.line('M2 20L13 9M7.5 14.5V10M10.5 11.5H15');
  },
};

const skyline: Doodle = {
  id: 'skyline', w: 56, h: 30, draw: k => {
    k.line('M1 29C12 24.5 44 24.5 55 29');
    k.line('M10 26.8V11H17V26.2M28.5 25.6V13H35V25.6M36.5 25.8V17H42V26.2');
    k.tinted('M18.5 25.8V4H27V25.6Z');
    k.line('M12.5 14.5H14.5M12.5 18.5H14.5M21 8H24.5M21 12H24.5M21 16H24.5M30.5 16.5H33M30.5 20.5H33');
    k.tinted(circle(48, 19, 3.6));
    k.line('M48 22.6V26.5');
  },
};

const parcel: Doodle = {
  id: 'parcel', w: 26, h: 26, draw: k => {
    k.line('M2 8L13 3L24 8L13 13Z');
    k.line('M2 8V19L13 24.5L24 19V8M13 13V24.5');
    k.tint('M13 13L24 8V19L13 24.5Z');
    k.line('M7.5 5.5L18.5 10.5');
  },
};

const openBox: Doodle = {
  id: 'openBox', w: 32, h: 35, draw: k => {
    k.line('M5 18L16 23L27 18V29L16 34L5 29ZM16 23V34');
    k.tint('M16 23L27 18V29L16 34Z');
    k.line('M5 18L16 13.5L27 18');
    k.line('M5 18L2 13.5L9.5 10.5M27 18L30 13.5L22.5 10.5');
    k.line('M16 9V4.5M11 7L9 3.5M21 7L23 3.5');
  },
};

const truck: Doodle = {
  id: 'truck', w: 46, h: 27, draw: k => {
    k.line(box(1, 3, 28, 15, 2));
    k.line('M29 7H37.5L44 13.5V18H29');
    k.line('M31.5 9.5H37L40.5 13H31.5Z');
    k.tinted(circle(9, 22.5, 3.5));
    k.tinted(circle(36.5, 22.5, 3.5));
    k.solid(fMark(10, 6, 0.65));
  },
};

const scooter: Doodle = {
  id: 'scooter', w: 44, h: 40, draw: k => {
    k.line(circle(8, 34, 5));
    k.line(circle(36, 34, 5));
    k.line('M2 32C2 26 6 24 12 24H17L19 31H30M30 31L34.5 16M32 16H37.5');
    k.tinted(box(1, 11, 12, 11, 1.5));
    k.solid(fMark(3.6, 13.6, 0.5));
    k.line('M18.5 6.6A3.6 3.6 0 0 0 25.6 6.6');
    k.solid('M18.4 6.6C18.4 2.2 25.6 1.9 25.7 6.2Z');
    k.line('M25.6 6.2L28.6 6.8');
    k.tinted('M19.5 11H24L26 21H18Z');
    k.line('M24.5 13L29.5 17.5L33.5 16.5M19 21L26 22.5L26.5 30.5');
  },
};

const laptop: Doodle = {
  id: 'laptop', w: 32, h: 22, draw: k => {
    k.line(box(5, 1, 22, 15, 2));
    k.line('M1 18.5H31L29 21H3Z');
    k.tint(box(7, 3, 18, 11, 1));
    k.solid(fMark(11.5, 4, 0.6));
  },
};

const watch: Doodle = {
  id: 'watch', w: 18, h: 30, draw: k => {
    k.line('M5 7L6 1.5H12L13 7M5 23L6 28.5H12L13 23M16 13H17.5');
    k.line(box(2, 7, 14, 16, 4));
    k.tint(box(4, 9, 10, 12, 2.5));
    k.line('M9 12V15.5L11.5 16.8');
  },
};

const tablet: Doodle = {
  id: 'tablet', w: 22, h: 30, draw: k => {
    k.line(box(1, 1, 20, 28, 3));
    k.tint(box(3.5, 4, 15, 18, 1));
    k.line(circle(11, 25.5, 1));
  },
};

const bell: Doodle = {
  id: 'bell', w: 24, h: 26, draw: k => {
    k.tinted('M12 3C7 3 5.5 7.5 5.5 11V16.5L2.5 20H21.5L18.5 16.5V11C18.5 7.5 17 3 12 3Z');
    k.line('M12 1V3M9.5 22.5A2.5 2.5 0 0 0 14.5 22.5');
  },
};

const scan: Doodle = {
  id: 'scan', w: 30, h: 22, draw: k => {
    k.line('M1 6V1H6M24 1H29V6M29 16V21H24M6 21H1V16');
    k.line('M7 5V17M9.5 5V17M13 5V17M15 5V17M18.5 5V17M21 5V17M23 5V17');
  },
};

const rating: Doodle = {
  id: 'rating', w: 40, h: 20, draw: k => {
    k.line('M7 1H33A6.5 6.5 0 0 1 33 14H13L8 19V14H7A6.5 6.5 0 0 1 7 1Z');
    for (const x of [11.5, 17.5, 23.5, 29.5]) k.tinted(star(x, 7.5, 2.7));
  },
};

const recycle: Doodle = {
  id: 'recycle', w: 28, h: 28, draw: k => {
    const c = 14, r = 10;
    const p = (a: number): Pt => [c + Math.cos(a) * r, c + Math.sin(a) * r];
    for (let i = 0; i < 3; i++) {
      const a0 = ((-90 + i * 120 + 14) * Math.PI) / 180, a1 = a0 + (88 * Math.PI) / 180;
      const [x0, y0] = p(a0), [x1, y1] = p(a1);
      k.line(`M${x0} ${y0}A${r} ${r} 0 0 1 ${x1} ${y1}`);
      const t: Pt = [-Math.sin(a1), Math.cos(a1)], nr: Pt = [Math.cos(a1), Math.sin(a1)];
      const tip: Pt = [x1 + t[0] * 1.5, y1 + t[1] * 1.5], back: Pt = [x1 - t[0] * 2, y1 - t[1] * 2];
      k.line(`M${back[0] + nr[0] * 2.6} ${back[1] + nr[1] * 2.6}L${tip[0]} ${tip[1]}L${back[0] - nr[0] * 2.6} ${back[1] - nr[1] * 2.6}`);
    }
  },
};

const lock: Doodle = {
  id: 'lock', w: 22, h: 28, draw: k => {
    k.line(box(1, 12, 20, 15, 3));
    k.line('M5.5 12V8A5.5 5.5 0 0 1 16.5 8V12');
    k.tinted(circle(11, 17.5, 1.7));
    k.line('M11 19.2V22');
  },
};

const rosette: Doodle = {
  id: 'rosette', w: 26, h: 34, draw: k => {
    const points: Pt[] = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, r = i % 2 ? 9.6 : 11;
      points.push([13 + Math.cos(a) * r, 12 + Math.sin(a) * r]);
    }
    k.smooth(points, true);
    k.line('M8.8 12.2L11.8 15.2L17.2 9.2');
    k.line('M7.5 20.5L5 32L8.6 29.6L11 32.8L12 22.8M18.5 20.5L21 32L17.4 29.6L15 32.8L14 22.8');
  },
};

const chart: Doodle = {
  id: 'chart', w: 30, h: 28, draw: k => {
    k.line('M2 2V26H29');
    k.tinted('M6.5 26V19H10.5V26ZM13.5 26V14.5H17.5V26ZM20.5 26V10H24.5V26Z');
    k.line('M5 15L11.5 9L16 12L27 2M22.5 2H27V6.5');
  },
};

const team: Doodle = {
  id: 'team', w: 34, h: 24, draw: k => {
    k.line(circle(17, 7, 4.2));
    k.tinted('M9.5 23C9.5 16.5 12.5 13.5 17 13.5C21.5 13.5 24.5 16.5 24.5 23Z');
    k.line(circle(6.5, 10, 3.2));
    k.line('M1 23C1 18.5 3 16 6.5 16C8 16 9.2 16.4 10 17');
    k.line(circle(27.5, 10, 3.2));
    k.line('M33 23C33 18.5 31 16 27.5 16C26 16 24.8 16.4 24 17');
  },
};

const org: Doodle = {
  id: 'org', w: 32, h: 28, draw: k => {
    k.tinted(circle(16, 5, 3.6));
    k.line('M16 8.6V12.5M6.5 12.5H25.5M6.5 12.5V16M25.5 12.5V16');
    for (const x of [6.5, 25.5]) {
      k.line(circle(x, 19, 2.6));
      k.line(`M${x - 4.5} 27C${x - 4.5} 24 ${x - 2.5} 22.6 ${x} 22.6C${x + 2.5} 22.6 ${x + 4.5} 24 ${x + 4.5} 27`);
    }
  },
};

const fTile: Doodle = {
  id: 'fTile', w: 26, h: 26, draw: k => {
    k.tinted(box(1, 1, 24, 24, 6));
    k.solid(fMark(7.2, 6.5, 1));
  },
};

const wrench: Doodle = {
  id: 'wrench', w: 26, h: 26, draw: k => {
    k.line('M2.5 20.8L11.6 11.7C10.4 7.6 13.6 3.2 18.2 3.4L15.2 6.4L16 9.9L19.5 10.7L22.5 7.7C22.7 12.3 18.3 15.5 14.2 14.3'
      + 'L5.1 23.4C4.4 24.1 3.2 24.1 2.5 23.4C1.8 22.7 1.8 21.5 2.5 20.8Z');
  },
};

const magnifier: Doodle = {
  id: 'magnifier', w: 26, h: 26, draw: k => {
    k.tinted(circle(11, 11, 8));
    k.line('M17 17L24 24M7.5 11L10 13.5L14.5 8.5');
  },
};

const receipt: Doodle = {
  id: 'receipt', w: 20, h: 28, draw: k => {
    k.line('M2 1H18V26L15.3 24L12.7 26L10 24L7.3 26L4.7 24L2 26Z');
    k.line('M5.5 6.5H14.5M5.5 10.5H14.5M5.5 14.5H11M5.5 19.5H9M12 19.5H14.5');
  },
};

const idCard: Doodle = {
  id: 'idCard', w: 30, h: 22, draw: k => {
    k.line(box(1, 1, 28, 20, 3));
    k.tinted(circle(9, 9, 2.8));
    k.line('M4.5 17C4.5 14 6.5 12.8 9 12.8C11.5 12.8 13.5 14 13.5 17M17 7.5H25M17 11.5H23M17 15.5H24');
  },
};

const battery: Doodle = {
  id: 'battery', w: 28, h: 14, draw: k => {
    k.line(box(1, 1, 23, 12, 3));
    k.line('M26 5V9');
    k.tinted(box(3.5, 3.5, 11, 7, 1.5));
  },
};

const note: Doodle = {
  id: 'note', w: 30, h: 18, draw: k => {
    k.line(box(1, 1, 28, 16, 2.5));
    k.tinted(circle(15, 9, 4.2));
    k.line(rupee(12.9, 6.6, 0.5));
    k.line('M5 5H5.6M24.4 13H25');
  },
};

const qr: Doodle = {
  id: 'qr', w: 24, h: 24, draw: k => {
    k.line(box(1, 1, 8, 8, 1.5));
    k.line(box(15, 1, 8, 8, 1.5));
    k.line(box(1, 15, 8, 8, 1.5));
    k.solid(`${box(3.5, 3.5, 3, 3, 0.6)}${box(17.5, 3.5, 3, 3, 0.6)}${box(3.5, 17.5, 3, 3, 0.6)}`);
    k.line('M15 15H17M20 15H23M15 19H18M21 19V23M16 22.5H18');
  },
};

const house: Doodle = {
  id: 'house', w: 26, h: 24, draw: k => {
    k.line('M2 11L13 2L24 11M5 9V22H21V9');
    k.tinted('M11 22V15H15V22Z');
  },
};

const clock: Doodle = {
  id: 'clock', w: 24, h: 24, draw: k => {
    k.line(circle(12, 12, 10));
    k.line('M12 6.5V12L16 14.5');
    k.line('M12 3V3.8M21 12H20.2M12 21V20.2M3 12H3.8');
  },
};

const chat: Doodle = {
  id: 'chat', w: 28, h: 22, draw: k => {
    k.line('M6 1H22A5 5 0 0 1 27 6V12A5 5 0 0 1 22 17H10L5 21V16.6A5 5 0 0 1 1 12V6A5 5 0 0 1 6 1Z');
    k.solid(`${circle(9, 9, 1.3)}${circle(14, 9, 1.3)}${circle(19, 9, 1.3)}`);
  },
};

const handshake: Doodle = {
  id: 'handshake', w: 34, h: 24, draw: k => {
    k.tinted('M1 7H6V17H1Z');
    k.tinted('M33 7H28V17H33Z');
    k.line('M6 8.5C9 8 10.5 7 13 7.5');
    k.line('M6 15.5H9L15 20.5C15.9 21.3 17.3 21.2 18 20.3');
    k.line('M28 8.5L22.5 6.5C21 6 19.5 6.3 18.3 7.1L12.5 11C11.6 11.6 11.5 12.9 12.3 13.6C13.1 14.3 14.3 14.3 15.1 13.6L18.6 11');
    k.line('M18.6 11L25.8 17C26.6 17.7 26.6 18.9 25.8 19.5C25 20.1 24 20 23.3 19.4');
    k.line('M25.2 19.7C25.5 20.6 25 21.5 24 21.7C23.2 21.9 22.5 21.5 22.1 20.9');
    k.line('M22.4 21.2C22.4 22.1 21.6 22.8 20.7 22.7C20 22.6 19.5 22.2 19.3 21.6L18 20.3');
    k.line('M26.3 16.5L28 15.5');
  },
};

const bag: Doodle = {
  id: 'bag', w: 24, h: 28, draw: k => {
    k.line('M8 9V6A4 4 0 0 1 16 6V9');
    k.tinted('M3 9H21L22.5 27H1.5Z');
    k.line('M7.5 18L10.8 21.3L16.5 15');
  },
};

const van: Doodle = {
  id: 'van', w: 40, h: 24, draw: k => {
    k.line('M5.5 19.5H2V5A2 2 0 0 1 4 3H26L33 10.5H37A2 2 0 0 1 39 12.5V19.5H32.5M25.5 19.5H12.5');
    k.line('M26 3V10.5H33');
    k.tinted(circle(9, 19.5, 3.5));
    k.tinted(circle(29, 19.5, 3.5));
    k.solid(fMark(10, 6.5, 0.65));
  },
};

const boxStack: Doodle = {
  id: 'boxStack', w: 34, h: 28, draw: k => {
    k.line(box(1, 15, 15, 12, 1));
    k.tinted(box(18, 15, 15, 12, 1));
    k.tinted(box(9.5, 2, 15, 12, 1));
    k.line('M8.5 15V19M25.5 15V19M17 2V6');
  },
};

const dolly: Doodle = {
  id: 'dolly', w: 26, h: 32, draw: k => {
    k.line('M2.5 1.5H5.5V26H24');
    k.tinted(circle(8.5, 28, 3));
    k.tinted(box(8, 14.5, 13, 11, 1));
    k.line(box(9, 4, 11, 10, 1));
    k.line('M14.5 14.5V18M14.5 4V7');
  },
};

const piggyBank: Doodle = {
  id: 'piggyBank', w: 32, h: 24, draw: k => {
    k.tinted('M6 12C6 6.5 11 3.5 17 3.5C23 3.5 27.5 6.5 28 11L30.5 11.5V16L27.5 16.8C26.5 18.5 25 19.5 24 20V23H20.5V21.2'
      + 'C18.5 21.6 15.5 21.6 13.5 21.2V23H10V20C7.5 18.5 6 15.5 6 12Z');
    k.line('M11.5 5.8L10.5 1.8L15 4.2M14.5 7.5H19.5M29.3 13.3V14.3M6.2 10.5C3.5 10.5 2.5 8.5 4 7.5');
    k.solid(circle(24.2, 9.6, 0.9));
  },
};

const priceTag: Doodle = {
  id: 'priceTag', w: 28, h: 28, draw: k => {
    k.tinted('M15 2H25A1.5 1.5 0 0 1 26.5 3.5V13.5L13.5 26.5C12.7 27.3 11.4 27.3 10.6 26.5L2.5 18.4C1.7 17.6 1.7 16.3 2.5 15.5Z');
    k.line(circle(21.5, 7.5, 1.8));
    k.line(rupee(10.5, 11.5, 0.8));
  },
};

const envelope: Doodle = {
  id: 'envelope', w: 28, h: 20, draw: k => {
    k.line(box(1, 1, 26, 18, 2));
    k.tint('M2 2.5L14 11.5L26 2.5Z');
    k.line('M2 2.5L14 11.5L26 2.5');
  },
};

const headset: Doodle = {
  id: 'headset', w: 26, h: 27, draw: k => {
    k.line('M3 15V12A10 10 0 0 1 23 12V15');
    k.tinted(box(1, 13, 5, 9, 2));
    k.tinted(box(20, 13, 5, 9, 2));
    k.line('M22.5 22C22.5 24.5 20.5 25.5 16.5 25.5');
    k.solid(circle(15.3, 25.5, 1.3));
  },
};

const camera: Doodle = {
  id: 'camera', w: 30, h: 24, draw: k => {
    k.line('M4 7H8.5L11 3H19L21.5 7H26A2 2 0 0 1 28 9V20A2 2 0 0 1 26 22H4A2 2 0 0 1 2 20V9A2 2 0 0 1 4 7Z');
    k.tinted(circle(15, 14.5, 5.2));
    k.line(circle(15, 14.5, 2.3));
    k.line('M23.5 10.5H25');
  },
};

const earbuds: Doodle = {
  id: 'earbuds', w: 26, h: 24, draw: k => {
    // two buds standing side by side: a round head and a stem
    k.tinted(circle(7, 6.5, 4.5));
    k.line('M9.6 10.2V20.5A1.6 1.6 0 0 1 6.4 20.5V11');
    k.tinted(circle(19, 6.5, 4.5));
    k.line('M16.4 10.2V20.5A1.6 1.6 0 0 0 19.6 20.5V11');
  },
};

const plug: Doodle = {
  id: 'plug', w: 22, h: 30, draw: k => {
    k.line('M8 1V6M14 1V6');
    k.tinted(box(4, 6, 14, 10, 2));
    k.line('M8.5 16V19H13.5V16');
    k.line('M11 19V22C11 27 15.5 28.5 19 25.5');
  },
};

const simCard: Doodle = {
  id: 'simCard', w: 20, h: 26, draw: k => {
    k.line('M1 3A2 2 0 0 1 3 1H13L19 7V23A2 2 0 0 1 17 25H3A2 2 0 0 1 1 23Z');
    k.tinted(box(5, 10, 10, 10, 1.5));
    k.line('M5 15H15M10 10V20');
  },
};

const crackedPhone: Doodle = {
  id: 'crackedPhone', w: 16, h: 30, draw: k => {
    k.line(box(1, 1, 14, 28, 3));
    k.line('M6 4H10');
    k.line('M4 9L7.5 12.5L6 15L10.5 18.5L9 21.5M7.5 12.5L11 11');
    k.line(circle(8, 25.5, 1));
  },
};

const phoneBack: Doodle = {
  id: 'phoneBack', w: 16, h: 30, draw: k => {
    k.line(box(1, 1, 14, 28, 3));
    k.tinted(box(3, 3, 6.5, 8.5, 2));
    k.line(`${circle(6.25, 5.4, 1.1)}${circle(6.25, 8.9, 1.1)}`);
    k.solid(fMark(5.3, 15.5, 0.5));
  },
};

const map: Doodle = {
  id: 'map', w: 30, h: 26, draw: k => {
    k.tint('M10 2L20 6V24L10 20Z');
    k.line('M1 6L10 2L20 6L29 2V20L20 24L10 20L1 24Z');
    k.line('M10 2V20M20 6V24');
    k.dots([[4, 19], [6.5, 17], [9, 15.5], [12, 14.5], [15, 13.8], [18, 12.5]]);
    k.line('M21 9L24.5 12.5M24.5 9L21 12.5');
  },
};

const thumbsUp: Doodle = {
  id: 'thumbsUp', w: 24, h: 24, draw: k => {
    k.tinted(box(1, 10, 5, 13, 1));
    k.line('M6 12L10.5 3.5C11 2.4 12.4 2 13.4 2.6C14.4 3.2 14.8 4.4 14.4 5.5L13 10H20.5C22 10 23.2 11.4 22.9 12.9'
      + 'L21.2 20.9C21 22 20 22.8 18.9 22.8H6');
  },
};

const hourglass: Doodle = {
  id: 'hourglass', w: 20, h: 28, draw: k => {
    k.line('M2 1.5H18M2 26.5H18');
    k.line('M4 1.5C4 8 7.5 10.5 10 14C12.5 10.5 16 8 16 1.5M4 26.5C4 20 7.5 17.5 10 14C12.5 17.5 16 20 16 26.5');
    k.tint('M6 26.5C6.5 22 8.5 20.5 10 19C11.5 20.5 13.5 22 14 26.5Z');
    k.tint('M6.2 6H13.8C13 8.5 11.5 10 10 11.5C8.5 10 7 8.5 6.2 6Z');
  },
};

const calculator: Doodle = {
  id: 'calculator', w: 22, h: 28, draw: k => {
    k.line(box(1, 1, 20, 26, 3));
    k.tinted(box(4, 4, 14, 6, 1));
    let keys = '';
    for (const [x, y] of [[6, 15], [11, 15], [16, 15], [6, 19.5], [11, 19.5], [16, 19.5], [6, 24], [11, 24]] as const) keys += circle(x, y, 1.2);
    k.solid(keys);
    k.line('M14.8 23.3H17.2M14.8 24.8H17.2');
  },
};

const pen: Doodle = {
  id: 'pen', w: 35, h: 24, draw: k => {
    k.line('M1 20C4 15 6 14 7 16C8 18 6 21 9 19C11 17.5 12.5 15 14 16.5C15 17.5 15.5 19 17 18');
    k.tinted('M22 15L31.5 5.5C32.3 4.7 33.5 4.7 34 5.5C34.5 6.2 34.3 7.2 33.5 8L24 17.5L20.5 18.5Z');
    k.line('M30 7L32.5 9.5');
  },
};

const passcode: Doodle = {
  id: 'passcode', w: 36, h: 14, draw: k => {
    k.line(box(1, 1, 34, 12, 6));
    k.solid(`${star(9, 7, 2.6)}${star(15.5, 7, 2.6)}${star(22, 7, 2.6)}`);
    k.line('M28 4V10');
  },
};

const signpost: Doodle = {
  id: 'signpost', w: 26, h: 30, draw: k => {
    k.tinted(box(1, 1, 24, 16, 3));
    k.solid(fMark(7.5, 3.5, 0.85));
    k.line('M13 17V29M8 29H18');
  },
};

const radarPin: Doodle = {
  id: 'radarPin', w: 30, h: 31, draw: k => {
    k.use(pin, 5, 0);
    k.line('M3 27A12 3.6 0 0 0 27 27M7.5 27A7.5 2.2 0 0 0 22.5 27');
  },
};

const cart: Doodle = {
  id: 'cart', w: 30, h: 26, draw: k => {
    k.tint('M6.5 7H28L25 17H8.5Z');
    k.line('M1 2H5L8.5 17H25L28 7H6.5');
    k.line(`${circle(10.5, 22.5, 2.2)}${circle(23, 22.5, 2.2)}`);
    k.solid(fMark(14.5, 8.8, 0.45));
  },
};

const sprout: Doodle = {
  id: 'sprout', w: 24, h: 27, draw: k => {
    k.line('M12 24V11');
    k.tinted('M12 15C12 9 8 6 2 6C2 12 6 15 12 15Z');
    k.tinted('M12 12C12 6.5 15.5 3 22 3C22 9 18 12 12 12Z');
    k.line('M2 26C5 23 19 23 22 26');
  },
};

const key: Doodle = {
  id: 'key', w: 30, h: 16, draw: k => {
    k.tinted(circle(7, 8, 5.5));
    k.line(circle(5.5, 8, 1.6));
    k.line('M12.5 8H28.5M24.5 8V12M20 8V11');
  },
};

const megaphone: Doodle = {
  id: 'megaphone', w: 30, h: 24, draw: k => {
    k.tinted('M4 9H9L21 3V21L9 15H4A2 2 0 0 1 2 13V11A2 2 0 0 1 4 9Z');
    k.line('M7.5 15L9.5 22H12.5L11.5 15.8');
    k.line('M24.5 8.5C26 10 26 14 24.5 15.5M27 6C29.5 9 29.5 15 27 18');
  },
};

const trophy: Doodle = {
  id: 'trophy', w: 24, h: 28, draw: k => {
    k.tinted('M6 2H18V9A6 6 0 0 1 6 9Z');
    k.line('M6 4H2.5C2.5 9 4.5 10.5 7 11M18 4H21.5C21.5 9 19.5 10.5 17 11');
    k.line('M12 15V20');
    k.line(box(7, 20, 10, 4, 1));
    k.line('M5 26.5H19');
    k.solid(star(12, 7.5, 2.4));
  },
};

const pieChart: Doodle = {
  id: 'pieChart', w: 26, h: 26, draw: k => {
    k.line('M22 14A10 10 0 1 1 12 4V14Z');
    k.tinted('M14.5 1.5A10 10 0 0 1 24.5 11.5H14.5Z');
  },
};

const invoice: Doodle = {
  id: 'invoice', w: 22, h: 28, draw: k => {
    k.line('M2 1H14L20 7V27H2Z');
    k.line('M14 1V7H20');
    k.line(rupee(5, 5, 0.7));
    k.line('M5 15H16M5 18.5H16M5 22H11');
    k.tinted(circle(15.5, 22.5, 2.6));
  },
};

const office: Doodle = {
  id: 'office', w: 24, h: 30, draw: k => {
    k.line('M2 29V6H16V29M16 12H22V29M0 29H24');
    k.line('M5.5 10H7M10.5 10H12M5.5 14.5H7M10.5 14.5H12M5.5 19H7M10.5 19H12M18.5 16H19.5M18.5 20H19.5');
    k.tinted('M7 29V23.5H11V29Z');
    k.line('M9 6V1');
    k.tinted('M9 1H14.5L13.2 2.6L14.5 4.2H9Z');
  },
};

const navPhone: Doodle = {
  id: 'navPhone', w: 16, h: 30, draw: k => {
    k.line(box(1, 1, 14, 28, 3));
    k.dots([[4.5, 21], [6, 19.2], [7.6, 17.6], [9.2, 16.1], [10.6, 14.6]]);
    k.tinted('M11 12.5C11 12.5 8.5 9.8 8.5 7.8A2.5 2.5 0 0 1 13.5 7.8C13.5 9.8 11 12.5 11 12.5Z');
    k.line(circle(8, 25.5, 1));
  },
};

// ------------------------------------------------------------------------------------------------ the stories

/** A field executive (cap, green uniform, the F) and a customer settle a pickup on their phones: paid, ticked. */
const handover: Doodle = {
  id: 'handover', w: 104, h: 71, story: true, draw: k => {
    // the customer, facing right
    k.line(circle(20, 22, 6.5));
    k.tint('M13.6 21.2C13.6 16.5 16.6 15.4 20 15.4C23.6 15.4 26.5 17.2 26.4 21.6C24.4 19.2 19.5 18.6 13.6 21.2Z');
    k.line('M6 70C6 50 10 37 20 36.2C26.5 35.8 30 38.5 31.5 43M30.6 50C31 57 31 64 31 70M16.5 36.5L20 40L23.5 36.3');
    k.line('M29 42L35 52L44.5 45.5');
    k.line(box(43, 34, 7, 12, 1.5));
    // the executive, facing left
    k.line('M77.5 21A6.5 6.5 0 0 0 90.5 21');
    k.solid('M77.2 21C76.8 12.8 90.9 12.4 90.7 20.6Z');
    k.line('M77.2 21L71.8 22.2');
    k.tinted('M98 70C98 50 94 37 84 36.2C77.5 35.8 74 38.5 72.5 44C73 55 73 63 73 70Z');
    k.line('M75 42L69 52L59.5 45.5');
    k.line(box(54, 34, 7, 12, 1.5));
    k.solid(fMark(85, 46, 0.5));
    // between them: the price, settled
    k.line(circle(52, 13, 8.5));
    k.line(rupee(48.6, 8.5, 0.85));
    k.tinted(circle(61.5, 21.5, 4));
    k.line('M59.7 21.6L61 22.9L63.4 20.3');
    k.line('M47.5 31L45.8 28.4M56.5 31L58.2 28.4');
    k.line('M0 70.5C26 68 78 73 104 70');
  },
};

/** A delivery partner rides from the hub along a dotted route to the customer's pin. */
const ride: Doodle = {
  id: 'ride', w: 108, h: 42, story: true, draw: k => {
    k.line('M2 22L13 13L24 22M4.5 20V36H21.5V20');
    k.tinted('M10 36V28.5H16V36Z');
    const a: Pt = [27, 37], c: Pt = [60, 46], b: Pt = [96, 31];
    const dots: Pt[] = [];
    for (let i = 0; i <= 20; i++) {
      const p = onCurve(a, c, b, i / 20);
      if (p[0] < 44 || p[0] > 74) dots.push(p);
    }
    k.dots(dots);
    k.line('M40 21H44M38 25H43');
    k.use(scooter, 46, 10, 0.62);
    k.use(pin, 88, 6, 0.85);
  },
};

/** A payout: the price on the phone goes straight into the wallet, ticked. */
const payout: Doodle = {
  id: 'payout', w: 100, h: 34, story: true, draw: k => {
    k.line(box(2, 2, 16, 30, 3));
    k.line('M7.5 5H12.5');
    k.line(rupee(6.6, 11.5, 0.85));
    const a: Pt = [22, 18], c: Pt = [41, 4], b: Pt = [60, 18];
    let d = '';
    for (let i = 0; i < 9; i++) {
      const p = onCurve(a, c, b, i / 9), q = onCurve(a, c, b, i / 9 + 0.06);
      d += `M${p[0]} ${p[1]}L${q[0]} ${q[1]}`;
    }
    k.line(d);
    k.line('M55.5 15.2L60.5 18.5L54.6 19.8');
    k.use(wallet, 64, 9);
    k.tinted(circle(93, 9, 5));
    k.line('M90.8 9.2L92.5 10.9L95.4 7.6');
  },
};

/** An executive checks a phone under a magnifier: all good. */
const inspect: Doodle = {
  id: 'inspect', w: 80, h: 59, story: true, draw: k => {
    k.line('M9.5 18A6.5 6.5 0 0 0 22.5 18');
    k.solid('M9.3 17.6C8.9 9.6 23 9.2 22.8 17.2Z');
    k.line('M22.5 17.5L27.5 18.8');
    k.tinted('M2 58C2 40 6 32.5 16 32C22.5 31.8 26 34.5 27.5 40C27 48 27 53 27 58Z');
    k.solid(fMark(15, 41, 0.5));
    k.line('M25 37L32 46L40 41L45.5 35.5');
    k.tinted(circle(51.5, 29.5, 8.5));
    k.line('M47.5 29.8L50.5 32.8L55.5 26.8');
    k.line(box(61, 8, 16, 30, 3));
    k.line('M66.5 11H71.5');
    k.line('M0 58C20 56.5 60 59.5 80 57.5');
  },
};

/** The hub: a warehouse front with its shutter, the F on the gable and parcels by the door. */
const hub: Doodle = {
  id: 'hub', w: 92, h: 45, story: true, draw: k => {
    k.line('M4 20L46 4L88 20M10 17.7V44M82 17.7V44');
    k.solid(fMark(41, 9, 0.62));
    k.line('M32 44V26H60V44M32 30.5H60M32 35H60M32 39.5H60');
    k.line('M14 44V36H24V44M19 36V39');
    k.tinted(box(66, 34, 12, 10, 1));
    k.tinted(box(69, 25, 9, 9, 1));
    k.line('M0 44H92');
  },
};

/** Support: someone with a headset at a laptop (the F on its lid). */
const support: Doodle = {
  id: 'support', w: 66, h: 57, story: true, draw: k => {
    k.line(circle(33, 15, 7));
    k.line('M25 15A8 8 0 0 1 41 15');
    k.tinted(box(23.5, 13, 3.5, 6.5, 1.5));
    k.tinted(box(39, 13, 3.5, 6.5, 1.5));
    k.line('M25.5 19.5C26 24 28.5 25.5 31 25');
    k.line('M16.5 33C18 30.5 24 29 33 29C42 29 48 30.5 49.5 33');
    k.line(box(14, 33, 38, 20, 2));
    k.solid(fMark(27.5, 36.5, 0.7));
    k.line('M10 53H56L53.5 56.5H12.5Z');
  },
};

/** An old phone's second life: phone, round the loop, a new leaf. */
const secondLife: Doodle = {
  id: 'secondLife', w: 97, h: 28, story: true, draw: k => {
    k.use(phone, 0, 0.5, 0.9);
    k.line('M20 14H31M28 11L31 14L28 17');
    k.use(recycle, 34, 0);
    k.line('M66 14H77M74 11L77 14L74 17');
    k.use(leaf, 80, 5, 0.78);
  },
};

/** A route between two pins. */
const route: Doodle = {
  id: 'route', w: 60, h: 34, story: true, draw: k => {
    k.use(pin, 0, 7, 0.75);
    k.use(pin, 44, 0, 0.8);
    const dots: Pt[] = [];
    for (let i = 1; i < 12; i++) dots.push(onCurve([8, 29], [26, 38], [52, 23], i / 12));
    k.dots(dots);
  },
};

/** A field executive facing left (cap, uniform, the F) with a phone held out. Used inside the stories. */
const fe: Doodle = {
  id: 'fe', w: 44, h: 58, draw: k => {
    k.line('M23.5 9A6.5 6.5 0 0 0 36.5 9');
    k.solid('M23.2 9C22.8 0.8 36.9 0.4 36.7 8.6Z');
    k.line('M23.2 9L17.8 10.2');
    k.tinted('M44 58C44 38 40 25 30 24.2C23.5 23.8 20 26.5 18.5 32C19 43 19 51 19 58Z');
    k.line('M21 30L15 40L5.5 33.5');
    k.line(box(0, 22, 7, 12, 1.5));
    k.solid(fMark(31, 34, 0.5));
  },
};

/** Someone at a desk, working on a laptop with the F on its screen. */
const desk: Doodle = {
  id: 'desk', w: 72, h: 48, story: true, draw: k => {
    k.line(circle(17, 12.5, 6.5));
    k.tint('M10.6 11.7C10.6 7 13.6 5.9 17 5.9C20.6 5.9 23.5 7.7 23.4 12.1C21.4 9.7 16.5 9.1 10.6 11.7Z');
    k.line('M3 47.5C3 33 7 26.5 17 26C23 25.8 26.5 28.5 28 33.5');
    k.line('M26.5 31L33 40H42');
    k.tinted('M40 15H64L61.5 37.5H42.5Z');
    k.solid(fMark(47, 20.5, 0.85));
    k.line('M36 40H68L66 44H38Z');
    k.line('M0 47.5H72');
  },
};

/** Someone at a laptop with the numbers going up beside them. */
const analyst: Doodle = {
  id: 'analyst', w: 80, h: 55, story: true, draw: k => {
    k.line(circle(24, 14, 6.5));
    k.tint('M17.6 13C17.4 8.4 20.2 7.4 24 7.4C27.8 7.4 30.6 8.4 30.4 13C28 10.6 20 10.6 17.6 13Z');
    k.line('M7.5 33C9 30.5 15 29 24 29C33 29 39 30.5 40.5 33');
    k.line(box(5, 33, 38, 18, 2));
    k.solid(fMark(19.5, 36.5, 0.75));
    k.line('M1 51H47L44.5 54H3.5Z');
    k.line('M53 18V52H79');
    k.tinted('M57 52V42H62V52ZM65 52V36H70V52ZM73 52V28H78V52Z');
    k.line('M56 33L63 27L68 30L77 20M72.5 20H77V24.5');
  },
};

/** A field executive on the way with a parcel under one arm and the phone in the other hand. */
const carrier: Doodle = {
  id: 'carrier', w: 52, h: 67, story: true, draw: k => {
    k.line('M14 17A6.5 6.5 0 0 0 27 17');
    k.solid('M27.3 17C27.7 8.8 13.6 8.4 13.8 16.6Z');
    k.line('M27.3 17L32.7 18.2');
    k.tinted('M6.5 66C6.5 46 10.5 33 20.5 32.2C27 31.8 30.5 34.5 32 40C31.5 51 31.5 59 31.5 66Z');
    k.solid(fMark(17, 42, 0.5));
    k.line('M29.5 38L35.5 48L45 41.5');
    k.line(box(43.5, 30, 7, 12, 1.5));
    k.tinted(box(0, 38, 13, 12, 1));
    k.line('M6.5 38V42');
    k.line('M0 66.5C17 65.6 35 67.4 52 66.5');
  },
};

/** A customer reads the pickup invoice. */
const reader: Doodle = {
  id: 'reader', w: 42, h: 62, story: true, draw: k => {
    k.line(circle(21, 14, 6.5));
    k.tint('M14.6 13.2C14.6 8.5 17.6 7.4 21 7.4C24.6 7.4 27.5 9.2 27.4 13.6C25.4 11.2 20.5 10.6 14.6 13.2Z');
    k.line('M6 61C6 41 10 28.5 21 28C32 27.6 36 41 36 61');
    k.tinted('M10.5 34.5L30 32.5L32 55L12.5 57Z');
    k.line(rupee(14.5, 37.5, 0.55));
    k.line('M21 38.5L28 37.8M21 41.5L27 40.9M15 46.5L28.5 45.2M15.3 50L26 49');
    k.line('M10.2 44.5C8.4 44.6 8.4 47.6 10.5 47.6M31.6 42.5C33.4 42.6 33.4 45.6 31.3 45.6');
    k.line('M0 61.5C14 60.8 28 62.2 42 61.5');
  },
};

/** The executive at the customer's door, the pin over the house. */
const doorstep: Doodle = {
  id: 'doorstep', w: 92, h: 66, story: true, draw: k => {
    k.use(pin, 18.5, 0, 0.55);
    k.line('M2 38L24 20L46 38M6 35V65H42V35');
    k.tinted('M18 65V50H30V65Z');
    k.solid(circle(27.3, 58, 0.9));
    k.line(box(10, 40, 7, 6, 1));
    k.line(box(31, 40, 7, 6, 1));
    k.use(fe, 48, 7);
    k.line('M0 65.5C30 64.6 62 66.4 92 65.5');
  },
};

/** A phone scans the code and the payment is done. */
const scanPay: Doodle = {
  id: 'scanPay', w: 74, h: 40, story: true, draw: k => {
    k.use(qr, 0, 8);
    k.line('M26 11L29 12.5M31 13.5L34 15M26 29L29 27.5M31 26.5L34 25');
    k.use(phone, 36, 5, 1, -10);
    k.use(rupeeBubble, 55, 2, 0.62);
    k.tinted(circle(65, 31, 5));
    k.line('M62.8 31.2L64.5 32.9L67.4 29.6');
  },
};

/** Parcels ride a conveyor through the hub's scanner gate. */
const conveyor: Doodle = {
  id: 'conveyor', w: 94, h: 42, story: true, draw: k => {
    k.line(box(1, 28, 92, 8, 4));
    k.line(`${circle(9, 32, 1.8)}${circle(23, 32, 1.8)}${circle(37, 32, 1.8)}${circle(51, 32, 1.8)}${circle(65, 32, 1.8)}${circle(79, 32, 1.8)}`);
    k.line('M12 36V41M82 36V41M8 41H16M78 41H86');
    k.tinted(box(7, 17, 13, 11, 1));
    k.line('M13.5 17V20.5');
    k.line(box(27, 13, 15, 15, 1));
    k.line('M34.5 13V17.5');
    k.tinted(box(50, 19, 11, 9, 1));
    k.line('M55.5 19V22');
    k.line('M69 28V10M89 28V10');
    k.tinted(box(66, 2, 26, 8, 2));
    k.solid(fMark(76.6, 3.2, 0.42));
    k.line('M0 20H3.5M1 24H4.5');
  },
};

/** Parcels go out: a stack of boxes, into the van. */
const dispatch: Doodle = {
  id: 'dispatch', w: 92, h: 43, story: true, draw: k => {
    k.use(boxStack, 0, 17.7, 0.85);
    k.line('M32 29H38M35.5 26.5L38 29L35.5 31.5');
    k.use(van, 41, 13, 1.25);
    k.line('M0 42C30 41.2 62 42.8 92 42');
  },
};

/** The team that keeps the hub running. */
const crew: Doodle = {
  id: 'crew', w: 62, h: 35, story: true, draw: k => {
    k.use(team, 0, 8, 1.1);
    k.use(gear, 39, 0, 0.88);
  },
};

/** A phone gets its price. */
const quote: Doodle = {
  id: 'quote', w: 72, h: 34, story: true, draw: k => {
    k.use(phone, 0, 2);
    k.line('M21 17H32M29 14L32 17L29 20');
    k.use(priceTag, 36, 3);
    k.spark(sparkle(68, 6, 3.5));
    k.spark(sparkle(67, 28, 2.5));
  },
};

const DOODLES: Doodle[] = [
  handover, ride, payout, inspect, hub, support, secondLife, route,
  desk, analyst, carrier, reader, doorstep, scanPay, conveyor, dispatch, crew, quote,
  phone, phoneCheck, pin, shield, wallet, coins, rupeeBubble, calendar, clipboard, gear, cloud, tree, pine, leaf, skyline,
  parcel, openBox, truck, scooter, laptop, watch, tablet, bell, scan, rating, recycle, lock, rosette, chart, team, org,
  fTile, wrench, magnifier, receipt, idCard, battery, note, qr, house, clock, chat,
  handshake, bag, van, boxStack, dolly, piggyBank, priceTag, envelope, headset, camera, earbuds, plug, simCard,
  crackedPhone, phoneBack, map, thumbsUp, hourglass, calculator, pen, passcode, signpost, radarPin, cart, sprout, key,
  megaphone, trophy, pieChart, invoice, office, navPhone,
];

// ------------------------------------------------------------------------------------------------ the wall

const gapBetween = (a: Rect, b: Rect) => Math.hypot(
  Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w)),
  Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h)),
);

function shuffled<T>(items: readonly T[], dice: Dice): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(dice.next() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

type Placed = Rect & { d: Doodle; s: number; turn: number };

/**
 * Spreads the doodles out: each goes somewhere with room around it (and away from `clear`). Past a little more than
 * the gap, any spot is as good as another, so the doodles pack in closely, the way a pattern does, instead of the
 * first few taking all the space.
 */
function spread(items: Doodle[], s: number, W: number, H: number, clear: Rect[], dice: Dice, needAll: boolean): Placed[] | null {
  const taken: Rect[] = [...clear];
  const out: Placed[] = [];
  for (const d of items) {
    const ds = d.story ? s * 1.25 : s; // the stories bigger, so they read
    const w = d.w * ds, h = d.h * ds, gap = (d.story ? 9 : 6) * s;
    if (w > W - 8 || h > H - 8) { if (needAll) return null; continue; }
    let best: Rect | null = null;
    let bestScore = -1;
    for (let c = 0; c < 70; c++) {
      const r = { x: 4 + dice.next() * (W - w - 8), y: 4 + dice.next() * (H - h - 8), w, h };
      let near = Infinity;
      for (const t of taken) {
        near = Math.min(near, gapBetween(r, t));
        if (near < gap) break;
      }
      if (near < gap) continue;
      const score = Math.min(near, gap * 2.2) + dice.next() * gap;
      if (score > bestScore) { bestScore = score; best = r; }
    }
    if (!best) { if (needAll) return null; continue; } // no room: this size will not hold them all
    taken.push(best);
    const turn = (dice.next() - 0.5) * (d.story ? 3 : d.id === 'leaf' ? 50 : 12);
    out.push({ ...best, d, s: ds, turn });
  }
  return out;
}

/**
 * Lays out a wall of doodles over a width × height screen, leaving `clear` empty. `pick: 'all'` shows every doodle
 * (shrinking them a little if that is what it takes to fit); a number shows that many, picked by the seed.
 * `density` thins the sparkles and waves between them (1 for the intro, lower for the app's screens).
 */
export function doodleWall(o: WallOptions): Wall {
  return layOut(o, 1)[0]!;
}

type WallOptions = { width: number; height: number; seed: number; pick: 'all' | number; clear?: Rect[]; density?: number };

/**
 * The same wall in `layers` parts (each doodle and sparkle goes to one of them, in turn), so each part can drift on its
 * own. `only`: the doodles to use (ids), `size`: their scale (instead of the screen's), `waves`: the faint waves too.
 */
export function doodleLayers(o: WallOptions & { layers: number; only?: readonly string[]; size?: number; waves?: boolean }): Wall[] {
  return layOut(o, o.layers);
}

function layOut(o: WallOptions & { only?: readonly string[]; size?: number; waves?: boolean }, layers: number): Wall[] {
  const { width: W, height: H } = o;
  const clear = o.clear ?? [];
  const density = o.density ?? 1;
  const set = o.only ? DOODLES.filter(d => o.only!.includes(d.id)) : DOODLES;
  const order = shuffled(set, new Dice(o.seed));
  let chosen = order;
  if (o.pick !== 'all') {
    const stories = order.filter(d => d.story).slice(0, Math.max(1, Math.round(o.pick / 5)));
    const icons = order.filter(d => !d.story).slice(0, Math.max(0, o.pick - stories.length));
    chosen = [...stories, ...icons];
  }
  // the big ones first, so they find room
  chosen = [...chosen].sort((a, b) => b.w * b.h - a.w * a.h);

  // Every doodle takes a smaller size than a few of them (about two thirds on a phone, around the intro's
  // warehouse); a screen's background uses them a little smaller than drawn, so more of them fit.
  const all = o.pick === 'all';
  let s = o.size ?? Math.min(1.5, Math.max(0.95, Math.sqrt((W * H) / 300000))) * (all ? 0.8 : 0.85);
  let placed: Placed[] = [];
  let dice = new Dice(o.seed + 1);
  for (let attempt = 0; attempt < 9; attempt++) {
    dice = new Dice(o.seed + 1 + attempt * 7919);
    const last = attempt === 8;
    const got = spread(chosen, s, W, H, clear, dice, all && !last);
    if (got) { placed = got; break; }
    s *= 0.93;
  }

  const sketches = Array.from({ length: Math.max(1, layers) }, () => new Sketch());
  const k = sketches[0]!;
  placed.forEach((p, i) => { const on = sketches[i % sketches.length]!; on.within(p.d, p.x, p.y, p.s, p.turn, () => p.d.draw(on)); });

  // sparkles, dots and little leaves in the gaps
  const taken: Rect[] = [...clear, ...placed];
  const fillers = Math.round(((W * H) / 5200) * density);
  for (let i = 0; i < fillers; i++) {
    const size = 8;
    let best: Rect | null = null;
    let bestScore = -1;
    for (let c = 0; c < 10; c++) {
      const r = { x: 2 + dice.next() * (W - size - 4), y: 2 + dice.next() * (H - size - 4), w: size, h: size };
      let near = Infinity;
      for (const t of taken) {
        near = Math.min(near, gapBetween(r, t));
        if (near < 5) break;
      }
      if (near < 5) continue;
      if (near > bestScore) { bestScore = near; best = r; }
    }
    if (!best) continue;
    taken.push(best);
    const cx = best.x + size / 2, cy = best.y + size / 2;
    const kind = dice.next();
    const on = sketches[i % sketches.length]!;
    if (kind < 0.6) {
      on.spark(sparkle(cx, cy, 2.2 + dice.next() * 2));
    } else if (kind < 0.85) {
      on.solid(circle(cx, cy, 1.1));
    } else {
      on.spark(circle(cx, cy, 2));
    }
  }

  // faint waves across the screen, broken around everything on it
  const waves = Math.max(2, Math.round((H / 82) * Math.min(1, density + 0.3)));
  let wd = '';
  for (let i = 0; i < waves; i++) {
    const base = ((i + 0.5) * H) / waves + (dice.next() - 0.5) * 24;
    const amp = 4 + dice.next() * 7, len = 160 + dice.next() * 150, phase = dice.next() * Math.PI * 2;
    const slope = (dice.next() - 0.5) * 0.12;
    let run: Pt[] = [];
    const flush = () => {
      if (run.length > 3) wd += `M${run.map(p => `${r1(p[0])} ${r1(p[1])}`).join('L')}`;
      run = [];
    };
    for (let x = -6; x <= W + 6; x += 5) {
      const y = base + slope * (x - W / 2) + amp * Math.sin((2 * Math.PI * x) / len + phase);
      const blocked = taken.some(t => x > t.x - 5 && x < t.x + t.w + 5 && y > t.y - 5 && y < t.y + t.h + 5);
      if (blocked) flush();
      else run.push([x, y]);
    }
    flush();
  }
  if (o.waves !== false) k.out.waves = wd;
  for (const each of sketches) each.out.scale = s;
  return sketches.map(each => each.out);
}

/** How many doodles the intro shows (every one). */
export const DOODLE_COUNT = DOODLES.length;
