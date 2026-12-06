// The circuit board behind the launch dial, laid out for the screen it plays on. The dial's ring is the bus every trace
// leads to: each of the five stops has a socket (the service icons click into them), and traces engraved in the board
// run from the sockets out to the edges of the screen, bending only at 45 degrees as on a real board. A small chip sits
// above the ring and two more low in the corners. `flows` are the data pulses: only a few traces carry them, always
// in pairs, one running in and one out at the same moment, so they cross half way.
//
// Everything is measured from the ring (its centre, radius and height), so the board fits any phone; sizes in
// between scale with the ring (`u`).

export type Pt = { x: number; y: number };
/** A copper trace, from its inner end (at the ring, a socket or a chip) out to the edge or another part. */
export type Trace = { pts: Pt[]; cum: number[]; pad: boolean; socket: boolean };
export type Chip = { x: number; y: number; w: number; h: number };
export type Socket = { x: number; y: number; r: number };
/**
 * One data pulse on a trace. `inbound` runs from the edge to the inner end. `trips` is how many runs it makes in
 * one turn of the sky's clock (whole numbers, so the loop is seamless); `start` is when (in seconds) its first run begins.
 */
export type Flow = { trace: number; inbound: boolean; trips: number; start: number };
export type Board = { traces: Trace[]; sockets: Socket[]; chips: Chip[]; vias: Pt[]; flows: Flow[]; u: number };

type Step = [degrees: number, length: number];
type Frame = {
  width: number;
  height: number;
  cx: number;
  cy: number;
  radius: number;
  /** The ring's height against its width. */
  tilt: number;
  /** The service icons on the ring, and where the first one stops (radians; the bottom is PI / 2). */
  count: number;
  front: number;
  /** A service icon's size, and how far below the bottom socket's centre the lit icon reaches. */
  tile: number;
  litReach: number;
};

const SQ2 = Math.SQRT2;
const RAD = Math.PI / 180;
const EDGE = 24; // traces run this far past the screen's edge, so they never end in view

/** From `p` along `deg` until just past the screen's edge. */
function toEdge(p: Pt, deg: number, width: number, height: number) {
  const dx = Math.cos(deg * RAD);
  const dy = Math.sin(deg * RAD);
  let t = Infinity;
  if (dx > 1e-6) t = Math.min(t, (width + EDGE - p.x) / dx);
  if (dx < -1e-6) t = Math.min(t, (-EDGE - p.x) / dx);
  if (dy > 1e-6) t = Math.min(t, (height + EDGE - p.y) / dy);
  if (dy < -1e-6) t = Math.min(t, (-EDGE - p.y) / dy);
  return Math.max(0, t);
}

export function buildBoard(f: Frame): Board {
  const { width, height, cx, cy, radius, tilt, count, front, tile } = f;
  const u = radius / 142;
  const traces: Trace[] = [];
  const flows: Flow[] = [];
  const vias: Pt[] = [];
  const chips: Chip[] = [];

  const walk = (start: Pt, steps: Step[]) => {
    const pts = [start];
    let p = start;
    for (const [deg, len] of steps) {
      const l = len === Infinity ? toEdge(p, deg, width, height) : Math.max(0, len);
      p = { x: p.x + Math.cos(deg * RAD) * l, y: p.y + Math.sin(deg * RAD) * l };
      pts.push(p);
    }
    return pts;
  };
  const add = (start: Pt, steps: Step[], opts: { pad?: boolean; socket?: boolean } = {}) => {
    const pts = walk(start, steps);
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y));
    traces.push({ pts, cum, pad: opts.pad ?? true, socket: opts.socket ?? false });
    return traces.length - 1;
  };
  /** Two pulses on `trace`, one each way, setting off together `trips` times a turn of the clock from `start`. */
  const pair = (trace: number, start: number, trips = 2) => {
    flows.push({ trace, inbound: true, trips, start }, { trace, inbound: false, trips, start });
  };
  const last = (trace: number) => traces[trace]!.pts[traces[trace]!.pts.length - 1]!;
  /** A direction drawn for the left side, turned into the same direction on side `s` (-1 left, 1 right). */
  const h = (s: number, deg: number) => (s < 0 ? deg : 180 - deg);
  const ring = (angle: number, extra = 0): Pt => ({ x: cx + Math.cos(angle) * (radius + extra), y: cy + Math.sin(angle) * (radius + extra) * tilt });

  // Sockets: where the dial stops, sized to the icon resting there (nearer ones are larger).
  const sockets: Socket[] = Array.from({ length: count }, (_, k) => {
    const a = front + (k / count) * Math.PI * 2;
    const near = (Math.sin(a) + 1) / 2;
    return { ...ring(a), r: (tile / 2) * (0.74 + near * 0.2) + 5 };
  });
  const rim = (s: Socket, deg: number): Pt => ({ x: s.x + Math.cos(deg * RAD) * s.r, y: s.y + Math.sin(deg * RAD) * s.r });

  // The main bus, under the lit icon at the bottom: five traces fanning out to the bottom edge.
  const bottom = sockets[0]!;
  const y0 = bottom.y + f.litReach;
  const b0 = add({ x: cx, y: y0 }, [[90, Infinity]], { socket: true });
  pair(b0, 0.3);
  for (const s of [-1, 1]) {
    add({ x: cx + s * 14 * u, y: y0 - 4 * u }, [[90, 40 * u], [h(s, 135), 30 * u * SQ2], [90, Infinity]], { socket: true });
    add({ x: cx + s * 26 * u, y: y0 - 12 * u }, [[90, 14 * u], [h(s, 135), 54 * u * SQ2], [90, Infinity]], { socket: true });
  }

  for (const s of [-1, 1]) {
    const left = s < 0; // the two sides never run in step

    // Between the bottom socket and the side ones: a trace from the ring, down to the bottom edge.
    const gap = add(ring(front - s * (Math.PI / count), 10 * u), [[h(s, 135), 30 * u * SQ2], [90, Infinity]]);

    // The side sockets: one trace straight out, one down and one up along the screen's edge.
    const side = sockets[s < 0 ? 1 : count - 1]!;
    const margin = s < 0 ? (side.x - side.r) / 2 : width - (width - side.x - side.r) / 2;
    add(rim(side, h(s, 180)), [[h(s, 180), Infinity]], { socket: true });
    const downAt = rim(side, h(s, 140));
    const down = add(downAt, [[h(s, 135), Math.abs(downAt.x - margin) * SQ2], [90, Infinity]], { socket: true });
    const upAt = rim(side, h(s, 220));
    const up = add(upAt, [[h(s, 225), Math.abs(upAt.x - margin) * SQ2], [270, Infinity]], { socket: true });
    pair(down, left ? 1.2 : 4.6);

    // The upper sockets: three traces up to the top edge.
    const upper = sockets[s < 0 ? 2 : count - 2]!;
    const ua = add(rim(upper, h(s, 250)), [[270, Infinity]], { socket: true });
    const ub = add(rim(upper, h(s, 215)), [[h(s, 225), 22 * u], [270, Infinity]], { socket: true });
    add(rim(upper, h(s, 285)), [[270, 18 * u], [h(s, 315), 22 * u], [270, Infinity]], { socket: true });
    pair(ua, left ? 5.6 : 3.3);

    // A couple of loose vias in the upper corner, between the edge trace and the upper sockets.
    const upLane = last(up).x;
    const ubLane = last(ub).x;
    vias.push({ x: (upLane + ubLane) / 2, y: upper.y * 0.42 }, { x: (upLane + ubLane) / 2 + s * 9 * u, y: upper.y * 0.42 + 26 * u });

    // A chip low in the corner, between the edge trace and the gap trace.
    const gapLane = last(gap).x;
    const room = Math.abs(gapLane - margin) - 18 * u;
    if (room >= 24 * u) {
      const chip = { x: (margin + gapLane) / 2, y: side.y + (height - side.y) * 0.56, w: Math.min(38 * u, room), h: 24 * u };
      chips.push(chip);
      add({ x: chip.x - chip.w / 4, y: chip.y + chip.h / 2 }, [[90, Infinity]], { pad: false });
      add({ x: chip.x + chip.w / 4, y: chip.y + chip.h / 2 }, [[90, Infinity]], { pad: false });
      const tail = add({ x: chip.x, y: chip.y - chip.h / 2 }, [[270, 34 * u]], { pad: false });
      vias.push(last(tail));
    }
  }

  // The chip above the ring, wired to the ring's top and out to the top edge.
  const top = ring(-Math.PI / 2);
  const chip = { x: cx, y: Math.max(top.y * 0.5, 64), w: 48 * u, h: 30 * u };
  chips.push(chip);
  add({ x: cx, y: top.y - 5 * u }, [[270, top.y - 5 * u - (chip.y + chip.h / 2)]]);
  const pin0 = add({ x: cx, y: chip.y - chip.h / 2 }, [[270, Infinity]], { pad: false });
  pair(pin0, 2.0);
  for (const s of [-1, 1]) {
    add({ x: cx + s * 12 * u, y: chip.y - chip.h / 2 }, [[270, 10 * u], [h(s, 225), 10 * u * SQ2], [270, Infinity]], { pad: false });
    add({ x: cx + (s * chip.w) / 2, y: chip.y + 5 * u }, [[h(s, 180), 12 * u], [h(s, 225), 10 * u * SQ2], [270, Infinity]], { pad: false });
  }

  return { traces, sockets, chips, vias, flows, u };
}
