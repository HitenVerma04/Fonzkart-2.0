// The building kit behind Fonzkart's 3D pictures: rounded boxes, bevelled slabs, turned shapes, pipes, and the motion curves.
// Plain three.js and no textures, so the same models run live on the website and are filmed for the apps (scripts/scene3d).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { F_MARK, WORD } from './brand.js';

export const TAU = Math.PI * 2;
export const HALF = Math.PI / 2;

/* ---------- motion ---------- */
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const mix = (a, b, t) => a + (b - a) * t;
/** 0 → 1 while `t` crosses from `from` to `from + len`. */
export const span = (t, from, len) => clamp((t - from) / len);
export const ease = t => t * t * (3 - 2 * t);
/** Eases in, goes a little too far, settles. */
export const pop = t => { const u = t - 1; return 1 + 2.2 * u * u * u + 1.2 * u * u; };
/** Up, hold, down again. */
export const hump = (t, from, hold, ramp) => ease(span(t, from, ramp)) * (1 - ease(span(t, from + ramp + hold, ramp)));
/** Pops in at `on`, shrinks away at `off`. */
export const show = (t, on, off, len = 0.45) => (t < on ? 0 : t < off ? pop(span(t, on, len)) : 1 - ease(span(t, off, 0.28)));
export const sin = Math.sin, cos = Math.cos, abs = Math.abs, max = Math.max, min = Math.min;

/* ---------- outlines (closed lists of [x, y]) ---------- */
export const rrect = (w, h, r = 0.05, s = 5) => {
  r = min(r, w / 2 - 1e-4, h / 2 - 1e-4);
  const out = [];
  for (const [cx, cy, a] of [[w / 2 - r, h / 2 - r, 0], [r - w / 2, h / 2 - r, 1], [r - w / 2, r - h / 2, 2], [w / 2 - r, r - h / 2, 3]]) {
    for (let i = 0; i <= s; i++) out.push([cx + r * cos((a + i / s) * HALF), cy + r * sin((a + i / s) * HALF)]);
  }
  return out;
};
export const disc = (r, n = 40, ry = r) => Array.from({ length: n }, (_, i) => [r * cos(TAU * i / n), ry * sin(TAU * i / n)]);
/** Rounds the corners of a polygon. A point may carry its own radius: [x, y, r]. */
export const poly = (points, r = 0.05, s = 4) => {
  const out = [], n = points.length;
  for (let i = 0; i < n; i++) {
    const p = points[i], a = points[(i + n - 1) % n], b = points[(i + 1) % n], q = p[2] ?? r;
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), k = min(q, la * 0.49, lb * 0.49);
    if (k < 1e-4) { out.push([p[0], p[1]]); continue; }
    const A = [p[0] + (a[0] - p[0]) * k / la, p[1] + (a[1] - p[1]) * k / la], B = [p[0] + (b[0] - p[0]) * k / lb, p[1] + (b[1] - p[1]) * k / lb];
    for (let j = 0; j <= s; j++) { const t = j / s, u = 1 - t; out.push([u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]]); }
  }
  return out;
};
/** A flat line of width `w` with round ends, as an outline. */
export const stroke = (points, w, s = 5) => {
  const L = [], R = [], n = points.length, dir = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
  for (let i = 0; i < n; i++) {
    const d1 = i ? dir(points[i - 1], points[i]) : dir(points[0], points[1]), d2 = i < n - 1 ? dir(points[i], points[i + 1]) : d1;
    let m = [d1[0] + d2[0], d1[1] + d2[1]]; const l = Math.hypot(...m) || 1; m = [m[0] / l, m[1] / l];
    const k = w / 2 / max(0.5, m[0] * d1[0] + m[1] * d1[1]);
    L.push([points[i][0] - m[1] * k, points[i][1] + m[0] * k]); R.push([points[i][0] + m[1] * k, points[i][1] - m[0] * k]);
  }
  const cap = (p, d) => { const a = Math.atan2(d[1], d[0]); return Array.from({ length: s - 1 }, (_, i) => { const q = a - HALF + Math.PI * (i + 1) / s; return [p[0] + cos(q) * w / 2, p[1] + sin(q) * w / 2]; }); };
  const e = dir(points[n - 2], points[n - 1]), b = dir(points[1], points[0]);
  return [...R, ...cap(points[n - 1], e), ...L.reverse(), ...cap(points[0], b)];
};
export const arc = (cx, cy, r, from, to, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const a = from + (to - from) * i / n; return [cx + r * cos(a), cy + r * sin(a)]; });
/** A soft curve through the points of a turned shape. */
export const curve = (points, n = 36) => new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], p[1], 0)), false, 'centripetal').getPoints(n).map(p => [Math.max(0, p.x), p.y]);
export const cog = (teeth, r0, r1, w = 0.5) => {
  const out = [], q = TAU / teeth;
  for (let i = 0; i < teeth; i++) for (const [r, k] of [[r0, -0.5], [r0, -w * 0.62], [r1, -w * 0.36], [r1, w * 0.36], [r0, w * 0.62]]) out.push([r * cos((i + k) * q), r * sin((i + k) * q)]);
  return poly(out, 0.035, 2);
};
/** The rupee sign in strokes, 1 high. */
export const RUPEE = [
  stroke([[-0.3, 0.44], [0.32, 0.44]], 0.115),
  stroke([[-0.3, 0.17], [0.32, 0.17]], 0.115),
  stroke([[-0.24, 0.44], [-0.06, 0.44], ...arc(-0.06, 0.17, 0.27, HALF, -HALF, 12), [-0.24, -0.1], [0.2, -0.46]], 0.125),
];
const ringOf = (cx, cy, rx, ry, w) => [disc(rx + w / 2, 26, ry + w / 2).map(q => [q[0] + cx, q[1] + cy]), disc(rx - w / 2, 22, ry - w / 2).map(q => [q[0] + cx, q[1] + cy])];
const W = 0.19;
/** Numbers as strokes, 1 high: [advance, ...shapes]. */
const DIGITS = {
  0: [0.72, ringOf(0, 0, 0.22, 0.41, W)], 1: [0.5, stroke([[-0.13, 0.27], [0.05, 0.41], [0.05, -0.41]], W)],
  2: [0.68, stroke([...arc(0, 0.19, 0.22, 2.9, -0.55, 12), [-0.21, -0.4], [0.24, -0.4]], W)], 3: [0.68, stroke([...arc(-0.01, 0.2, 0.2, 2.5, -1.45, 11), ...arc(-0.02, -0.18, 0.23, 1.45, -2.5, 13)], W)],
  4: [0.72, stroke([[0.1, -0.41], [0.1, 0.4], [-0.25, -0.17], [0.28, -0.17]], W)], 5: [0.68, stroke([[0.21, 0.4], [-0.15, 0.4], [-0.19, 0.06], ...arc(0, -0.15, 0.25, 2.1, -2.45, 13)], W)],
  6: [0.7, ringOf(0, -0.17, 0.22, 0.24, W), stroke([[-0.2, -0.08], [0.09, 0.41]], W)], 7: [0.64, stroke([[-0.23, 0.4], [0.23, 0.4], [-0.07, -0.41]], W)],
  8: [0.7, ringOf(0, 0.21, 0.18, 0.2, W), ringOf(0, -0.19, 0.23, 0.22, W)], 9: [0.7, ringOf(0, 0.17, 0.22, 0.24, W), stroke([[0.2, 0.08], [-0.09, -0.41]], W)],
  ',': [0.3, stroke([[0.03, -0.38], [-0.04, -0.54]], W * 0.9)], '.': [0.3, disc(0.11, 14).map(q => [q[0], q[1] - 0.39])], ':': [0.34, disc(0.1, 14).map(q => [q[0], q[1] + 0.18]), disc(0.1, 14).map(q => [q[0], q[1] - 0.22])],
  '%': [0.9, ringOf(-0.22, 0.24, 0.1, 0.12, 0.12), ringOf(0.22, -0.24, 0.1, 0.12, 0.12), stroke([[0.2, 0.4], [-0.2, -0.4]], 0.13)], '₹': [0.76, ...RUPEE], ' ': [0.3],
};
export const TICK = stroke([[-0.36, 0.02], [-0.1, -0.24], [0.38, 0.3]], 0.2);

const area = P => P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;

/* ---------- solids ---------- */
const build = (pos, nor, idx) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
};

export function boxGeo(w, h, d, r = 0.05, s = 3) {
  r = max(1e-4, min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
  const n = 2 * s + 2, half = [w / 2, h / 2, d / 2], pos = [], nor = [], idx = [];
  const line = Array.from({ length: n }, (_, i) => (i <= s ? [-1, Math.tan((i / s - 1) * Math.PI / 4)] : [1, Math.tan((i - s - 1) / s * Math.PI / 4)]));
  for (let k = 0; k < 3; k++) for (const sign of [1, -1]) {
    const u = (k + 1) % 3, v = (k + 2) % 3, o = pos.length / 3;
    for (const [sj, tj] of line) for (const [si, ti] of line) {
      const q = []; q[k] = sign; q[u] = ti; q[v] = tj;
      const l = Math.hypot(...q), p = []; q[0] /= l; q[1] /= l; q[2] /= l;
      p[k] = sign * (half[k] - r) + r * q[k]; p[u] = si * (half[u] - r) + r * q[u]; p[v] = sj * (half[v] - r) + r * q[v];
      pos.push(...p); nor.push(...q);
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = o + j * n + i, b = a + 1, c = a + n, e = c + 1;
      sign > 0 ? idx.push(a, b, c, b, e, c) : idx.push(a, c, b, b, c, e);
    }
  }
  return build(pos, nor, idx);
}

/** An outline (first ring; the rest are holes) given thickness, with rounded edges. */
export function slabGeo(rings, depth = 0.1, bevel = 0.02, s = 3) {
  if (typeof rings[0][0] === 'number') rings = [rings];
  const pos = [], nor = [], idx = [], rows = [];
  if (bevel <= 0) rows.push([0, depth / 2, 0, 1], [0, -depth / 2, 0, 1]);
  else for (const side of [1, -1]) for (let i = 0; i <= s; i++) {
    const a = HALF * (side > 0 ? 1 - i / s : i / s);
    rows.push([bevel * (1 - cos(a)), side * (depth / 2 - bevel * (1 - sin(a))), side * sin(a), cos(a)]);
  }
  const caps = [];
  rings.forEach((ring, ri) => {
    const P = (area(ring) > 0) === (ri === 0) ? ring : [...ring].reverse(), n = P.length, edge = [];
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1e-6; edge.push([dy / l, -dx / l, l]); }
    const V = []; // one entry per drawn corner: position, miter, normal
    const miters = [];
    for (let i = 0; i < n; i++) {
      const a = edge[(i + n - 1) % n], b = edge[i], dot = a[0] * b[0] + a[1] * b[1];
      let m = [a[0] + b[0], a[1] + b[1]]; let l = Math.hypot(...m) || 1; m = [m[0] / l, m[1] / l];
      const k = 1 / max(0.45, m[0] * a[0] + m[1] * a[1]), miter = [m[0] * k, m[1] * k];
      miters.push(miter);
      if (dot > 0.72) { let q = [a[0] * a[2] + b[0] * b[2], a[1] * a[2] + b[1] * b[2]]; l = Math.hypot(...q) || 1; V.push([P[i], miter, [q[0] / l, q[1] / l], i]); }
      else V.push([P[i], miter, [a[0], a[1]], i], [P[i], miter, [b[0], b[1]], i]);
    }
    const o = pos.length / 3, m = V.length;
    for (const [inset, z, nz, nr] of rows) for (const [p, mt, q] of V) { pos.push(p[0] - mt[0] * inset, p[1] - mt[1] * inset, z); nor.push(q[0] * nr, q[1] * nr, nz); }
    for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < m; i++) {
      const j = (i + 1) % m; if (V[i][3] === V[j][3]) continue;
      const a = o + r * m + i, b = o + r * m + j, c = a + m, e = b + m; idx.push(a, c, b, b, c, e);
    }
    caps.push(P.map((p, i) => new THREE.Vector2(p[0] - miters[i][0] * max(0, bevel), p[1] - miters[i][1] * max(0, bevel))));
  });
  const flat = caps.flat(), tris = THREE.ShapeUtils.triangulateShape(caps[0], caps.slice(1));
  for (const side of [1, -1]) {
    const o = pos.length / 3;
    for (const p of flat) { pos.push(p.x, p.y, side * depth / 2); nor.push(0, 0, side); }
    for (const [a, b, c] of tris) side > 0 ? idx.push(o + a, o + b, o + c) : idx.push(o + a, o + c, o + b);
  }
  return build(pos, nor, idx);
}

/** Turned on a lathe: [radius, height] from the bottom up. Corners sharper than ~50° stay crisp. */
export function latheGeo(points, seg = 32, sweep = TAU) {
  const pos = [], nor = [], idx = [], N = [];
  for (let i = 0; i < points.length - 1; i++) { const a = points[i], b = points[i + 1], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1e-6; N.push([dy / l, -dr / l, l]); }
  const rows = [];
  points.forEach((p, i) => {
    const a = N[i - 1], b = N[i];
    if (!a || !b) rows.push([p, a || b, i]);
    else if (a[0] * b[0] + a[1] * b[1] > 0.62) { const q = [a[0] * a[2] + b[0] * b[2], a[1] * a[2] + b[1] * b[2]], l = Math.hypot(...q); rows.push([p, [q[0] / l, q[1] / l], i]); }
    else rows.push([p, a, i], [p, b, i]);
  });
  for (const [p, n] of rows) for (let j = 0; j <= seg; j++) { const t = sweep * j / seg; pos.push(p[0] * sin(t), p[1], p[0] * cos(t)); nor.push(n[0] * sin(t), n[1], n[0] * cos(t)); }
  for (let r = 0; r < rows.length - 1; r++) {
    if (rows[r][2] === rows[r + 1][2]) continue;
    for (let j = 0; j < seg; j++) { const a = r * (seg + 1) + j, b = a + 1, c = a + seg + 1, e = c + 1; idx.push(a, b, c, b, e, c); }
  }
  return build(pos, nor, idx);
}
export const cylGeo = (r, h, bevel = 0.02, seg = 32, r2 = r) => {
  const b = min(bevel, h / 2 - 1e-4, r - 1e-4, r2 > 0 ? max(r2 - 1e-4, 1e-4) : 1e-4), P = [[0, -h / 2]];
  for (let i = 0; i <= 3; i++) { const a = HALF * i / 3; P.push([r - b + b * sin(a), -h / 2 + b - b * cos(a)]); }
  for (let i = 0; i <= 3; i++) { const a = HALF * i / 3; P.push([max(r2, 1e-3) - b + b * cos(a), h / 2 - b + b * sin(a)]); }
  P.push([0, h / 2]);
  return latheGeo(P, seg);
};

/** A round bar along the points; `r2` tapers it. */
export function pipeGeo(points, r, { closed = false, r2 = r, sides = 12, seg, caps = true } = {}) {
  const c = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], p[1], p[2] ?? 0)), closed, 'centripetal');
  const n = seg ?? max(6, points.length * 5), f = c.computeFrenetFrames(n, closed), pos = [], nor = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const p = c.getPointAt(i / n), k = closed && i === n ? 0 : i, q = mix(r, r2, i / n);
    for (let j = 0; j <= sides; j++) {
      const a = TAU * j / sides, x = -cos(a), y = sin(a);
      const nx = x * f.normals[k].x + y * f.binormals[k].x, ny = x * f.normals[k].y + y * f.binormals[k].y, nz = x * f.normals[k].z + y * f.binormals[k].z;
      pos.push(p.x + q * nx, p.y + q * ny, p.z + q * nz); nor.push(nx, ny, nz);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = a + sides + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = build(pos, nor, idx);
  if (closed || !caps) return g;
  const end = (p, q) => ballGeo(q, sides, 8).translate(p[0], p[1], p[2] ?? 0);
  return mergeGeometries([g, end(points[0], r), end(points[points.length - 1], r2)]);
}
export const ballGeo = (r, w = 24, h = 16) => new THREE.SphereGeometry(r, w, h).deleteAttribute('uv');
export const ringGeo = (R, tube, sweep = TAU, seg = 44, sides = 10) => new THREE.TorusGeometry(R, tube, sides, seg, sweep).deleteAttribute('uv');

/* ---------- materials ---------- */
// Base colour, roughness, and what is special about it. Whites and inks carry the shape; green is Fonzkart, the rest are accents.
export const PAINT = {
  white: ['#f3f6f8', 0.4], snow: ['#ffffff', 0.5], grey: ['#c3cfd6', 0.42], steel: ['#a9b7bf', 0.28, { metal: 0.75 }], chrome: ['#dfe7eb', 0.14, { metal: 0.95 }],
  ink: ['#26353f', 0.36], black: ['#141d23', 0.2, { clear: 1 }], rubber: ['#2a343b', 0.7], glassy: ['#0d1519', 0.08, { clear: 1 }],
  green: ['#19b062', 0.36, { clear: 0.35 }], deep: ['#0b7a43', 0.4], mint: ['#9fe8c4', 0.42], lime: ['#a6e22e', 0.38],
  gold: ['#f6a821', 0.34, { clear: 0.3 }], coin: ['#ffbd3a', 0.28, { metal: 0.22, clear: 0.6 }], coinDark: ['#d9860c', 0.36, { metal: 0.2 }],
  blue: ['#6d93fb', 0.36, { clear: 0.3 }], navy: ['#3a5196', 0.5], sky: ['#a9c4ff', 0.42], pink: ['#f0668f', 0.36, { clear: 0.3 }], rose: ['#ffb3c7', 0.42], violet: ['#8c79ee', 0.38, { clear: 0.3 }],
  kraft: ['#dda66b', 0.72], kraftIn: ['#b98249', 0.8], tape: ['#efc48c', 0.5], skin: ['#e0a67e', 0.6], skin2: ['#c48b62', 0.6], skin3: ['#f0c3a0', 0.6], hair: ['#2b211d', 0.6], wood: ['#c9935b', 0.6], fresh: ['#46d68b', 0.38, { clear: 0.3 }], road: ['#586974', 0.7], lawn: ['#bfeccd', 0.6], leaf: ['#35b56a', 0.55], leaf2: ['#1f9455', 0.55], soil: ['#7a5638', 0.8], water: ['#7db7ff', 0.18, { clear: 1 }],
  // Lit from inside
  glow: ['#69f0ae', 0.5, { glow: 0.95 }], glowGold: ['#ffd65c', 0.5, { glow: 0.95 }], glowPink: ['#ff8fb0', 0.5, { glow: 0.9 }], glowBlue: ['#8db6ff', 0.5, { glow: 0.95 }], lamp: ['#fff6d6', 0.5, { glow: 1 }], screen: ['#eef8f2', 0.25, { glow: 0.62 }],
  // See-through
  glass: ['#d6f5e6', 0.06, { alpha: 0.26, clear: 1 }], pane: ['#cfe9ff', 0.05, { alpha: 0.34, clear: 1 }], beam: ['#5dffae', 0.6, { alpha: 0.26, glow: 1 }],
};
export function paint(name) {
  const [color, roughness, x = {}] = PAINT[name];
  const M = x.clear ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new M({ color, roughness, metalness: x.metal ?? 0 });
  if (x.clear) { m.clearcoat = x.clear; m.clearcoatRoughness = 0.18; }
  if (x.glow) { m.emissive.set(color); m.emissiveIntensity = x.glow; m.color.multiplyScalar(0.25); }
  if (x.alpha) { m.transparent = true; m.opacity = x.alpha; m.depthWrite = false; }
  m.name = name;
  return m;
}

/* ---------- parts ---------- */
/** One piece that moves as a whole. Set the paint and the place, then add shapes: `p.use('green').at(0, 1, 0).box(…)`. */
class Part {
  constructor(kit, parent) { this.kit = kit; this.g = new THREE.Group(); (parent ? parent.g : kit.root).add(this.g); this.g.rotation.order = 'YXZ'; this.list = new Map(); this.m = new THREE.Matrix4(); this.base = new THREE.Matrix4(); this.paint = 'white'; }
  use(name) { this.paint = name; return this; }
  at(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    this.m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)).premultiply(this.base);
    return this;
  }
  /** Moves the origin for the shapes that follow (a small model inside a bigger one). */
  from(...o) { this.base.identity(); this.at(...o); this.base.copy(this.m); return this.at(); }
  add(geo) { geo.applyMatrix4(this.m); if (!this.list.has(this.paint)) this.list.set(this.paint, []); this.list.get(this.paint).push(geo); return this; }
  box(w, h, d, r, s) { return this.add(boxGeo(w, h, d, r, s)); }
  slab(rings, depth, bevel, s) { return this.add(slabGeo(rings, depth, bevel, s)); }
  lathe(points, seg, sweep) { return this.add(latheGeo(points, seg, sweep)); }
  cyl(r, h, bevel, seg, r2) { return this.add(cylGeo(r, h, bevel, seg, r2)); }
  ball(r, w, h) { return this.add(ballGeo(r, w, h)); }
  /** An egg: a ball stretched to these three radii. */
  egg(rx, ry, rz, w = 26, h = 18) { return this.add(ballGeo(1, w, h).scale(rx, ry, rz)); }
  ring(R, tube, sweep, seg, sides) { return this.add(ringGeo(R, tube, sweep, seg, sides)); }
  pipe(points, r, o) { return this.add(pipeGeo(points, r, o)); }
  /** The Fonzkart F, embossed, `h` high. */
  mark(h, depth = 0.02) { F_MARK.forEach(P => this.slab(P.map(p => [p[0] * h, p[1] * h]), depth, min(depth * 0.35, h * 0.012), 2)); return this; }
  /** ONZKA₹T; `ink` and `green` name the two paints. */
  word(h, depth = 0.02, ink = 'ink', green = 'green') {
    const was = this.paint;
    WORD.forEach(([isGreen, ...rings]) => { this.use(isGreen ? green : ink).slab(rings.map(P => P.map(p => [p[0] * h, p[1] * h])), depth, min(depth * 0.3, h * 0.012), 1); });
    this.paint = was;
    return this;
  }
  rupee(h, depth = 0.03) { RUPEE.forEach(P => this.slab(P.map(p => [p[0] * h, p[1] * h]), depth, min(depth * 0.3, h * 0.02), 2)); return this; }
  /** Numbers, ₹ , . : % in a row, centred. */
  text(t, h, depth = 0.02) {
    const cells = [...String(t)].map(c => DIGITS[c]); let x = -cells.reduce((s, c) => s + c[0], 0) * h / 2;
    for (const [adv, ...shapes] of cells) { x += adv * h / 2; for (const q of shapes) this.slab((typeof q[0][0] === 'number' ? [q] : q).map(P => P.map(v => [v[0] * h + x, v[1] * h])), depth, min(depth * 0.3, h * 0.02), 2); x += adv * h / 2; }
    return this;
  }
  tick(h, depth = 0.04) { return this.slab(TICK.map(p => [p[0] * h, p[1] * h]), depth, min(depth * 0.4, h * 0.05), 2); }
  /** Places the part. Hidden while its size is ~0. */
  to(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, sy = s, sz = s) {
    this.g.position.set(x, y, z); this.g.rotation.set(rx, ry, rz); this.g.scale.set(max(s, 1e-4), max(sy, 1e-4), max(sz, 1e-4)); this.g.visible = min(s, sy, sz) > 0.004;
    return this;
  }
  bake() {
    for (const [name, list] of this.list) {
      const mesh = new THREE.Mesh(list.length > 1 ? mergeGeometries(list) : list[0], this.kit.paint(name));
      const see = PAINT[name][2]?.alpha;
      mesh.castShadow = !see && !this.noShadow; mesh.receiveShadow = !see; if (see) mesh.renderOrder = 2; if (mesh.castShadow) mesh.layers.enable(1);
      this.g.add(mesh);
    }
    this.list.clear();
  }
}

/** Builds one model: `make(kit)` adds parts and returns `update(seconds)`. */
export function assemble(make, paints = new Map()) {
  const root = new THREE.Group(), parts = [];
  const kit = {
    root, view: { size: 1.25, yaw: 0.45, pitch: 0.26, look: [0, 0, 0], floor: -1, length: 4.8, rest: 2.4, sway: 0.1 },
    paint: name => { if (!paints.has(name)) paints.set(name, paint(name)); return paints.get(name); },
    part: (make2, parent) => { const p = new Part(kit, parent); parts.push(p); make2?.(p); return p; },
    group: parent => kit.part(null, parent),
    /** Another whole model inside this one; move it with `to`, run it with `play(seconds)`. */
    put: (make2, parent) => { const m = assemble(make2, paints), h = kit.group(parent); h.g.add(m.root); return { to: (...o) => h.to(...o), play: m.update, length: m.view.length }; },
    set: v => Object.assign(kit.view, v),
  };
  const update = make(kit) || (() => {});
  parts.forEach(p => p.bake());
  return { root, view: kit.view, update };
}
