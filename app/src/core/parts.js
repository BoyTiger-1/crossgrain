// Built-in parts, described as signed distance functions so edges can be rounded and joints filleted.
import { surfaceNets, weld } from './mesh.js';

const { hypot, max, min, abs, PI, atan2, cos, sin } = Math;
export const box = (x, y, z, a, b, r = 0) => { // corners a, b
  const q = [x, y, z].map((v, i) => abs(v - (a[i] + b[i]) / 2) - (b[i] - a[i]) / 2 + r);
  return hypot(max(q[0], 0), max(q[1], 0), max(q[2], 0)) + min(max(q[0], q[1], q[2]), 0) - r;
};
const seg = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = max(0, min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
const path = (x, y, pts) => { let d = 1e9; for (let i = 1; i < pts.length; i++) d = min(d, seg(x, y, pts[i - 1], pts[i])); return d; };
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k / 4; };
const smax = (a, b, k) => -smin(-a, -b, k);
/** Extrude a 2D distance over |t| < half with rounded edges r. */
const extrude = (d2, t, half, r = 0) => { const a = d2 + r, b = abs(t) - half + r; return min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - r; };
const cyl = (u, v, t, r, t0, t1, e = 0) => extrude(hypot(u, v) - r, t - (t0 + t1) / 2, (t1 - t0) / 2, e);
const arc = (cx, cy, r, a0, a1, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * PI / 180; return [cx + r * cos(a), cy + r * sin(a)]; });

const hookPath = [[2, 31], ...arc(28, 31, 14, 180, 360).slice(3)];
const cHook = [[0, 42], [0, 6], ...arc(6, 6, 6, 180, 270, 6), [44, 0], ...arc(44, 6, 6, -90, 0, 6), [50, 16]];
const pull = [[4, 0], [4, 22], ...arc(14, 22, 10, 180, 90, 8), [86, 32], ...arc(86, 22, 10, 90, 0, 8), [96, 0]];

export const PARTS = [
  {
    id: 'hook', name: 'Coat hook', blurb: 'Screwed to a wall. A heavy bag pulls it down.', use: 'a bag',
    lo: [-1, -9, -1], hi: [49, 9, 73], cell: 0.7,
    sdf(x, y, z) {
      let d = box(x, y, z, [0, -8, 0], [5, 8, 72], 1.4);
      d = smin(d, extrude(path(x, z, hookPath) - 4, y, 6.5, 1.2), 5); d = max(d, -x, abs(y) - 8); // flat back and sides
      for (const c of [9, 63]) d = max(d, x > 7 ? -9 : 2.2 + max(0, x - 3) * 1.1 - hypot(y, z - c));
      return d;
    },
    holds: [{ p: [4, 0, 9], r: 5.4 }, { p: [4, 0, 63], r: 5.4 }], load: { p: [28, 0, 21], r: 7, n: [0, 0, 1] }, dir: [0, 0, -1], up: [1, 0, 0],
    poses: [['On its back', [1, 0, 0]], ['Standing up', [0, 0, 1]], ['On its side', [0, 1, 0]]], view: [0.75, -1.25, 0.42],
  },
  {
    id: 'bracket', name: 'Shelf bracket', blurb: 'Two screws in the wall, a shelf on top.', use: 'one end of a shelf',
    lo: [-1, -11, -1], hi: [77, 11, 65], cell: 0.85,
    sdf(x, y, z) {
      let d = min(box(x, y, z, [0, -10, 0], [5, 10, 64], .8), box(x, y, z, [0, -10, 59], [76, 10, 64], .8));
      const rib = extrude(max(seg(x, z, [2, 8], [66, 61]) - 3.2, -100), y, 2.5, .6);
      d = smin(d, rib, 3); d = smin(min(d, 1e3), box(x, y, z, [0, -10, 55], [9, 10, 64], .5), 4); d = max(d, -x, z - 64, abs(y) - 10);
      for (const [a, b] of [[14, 0], [48, 0]]) d = max(d, 2.2 - hypot(y - (a === 14 ? 6.2 : 6.2), z - a));
      for (const a of [14, 48]) d = max(d, 2.2 - hypot(y + 6.2, z - a));
      return d;
    },
    holds: [[6.2, 14], [-6.2, 14], [6.2, 48], [-6.2, 48]].map(([y, z]) => ({ p: [4, y, z], r: 4.6 })), load: { p: [62, 0, 64], r: 11, n: [0, 0, 1] }, dir: [0, 0, -1], up: [0, 0, -1],
    poses: [['Shelf face down', [0, 0, -1]], ['Wall face down', [1, 0, 0]], ['On its side', [0, 1, 0]]], view: [0.8, -1.3, 0.3],
  },
  {
    id: 'headphones', name: 'Headphone hook', blurb: 'Screwed under a desk. The band hangs in the tray.', use: 'headphones',
    lo: [-4, -11, -4], hi: [54, 11, 45], cell: 0.75,
    sdf(x, y, z) {
      let d = extrude(path(x, z, cHook) - 2.6, y, 10, .8);
      d = smin(d, box(x, y, z, [-2.6, -10, 39], [26, 10, 43.6], .8), 4); d = max(d, z - 43.6, abs(y) - 10);
      for (const a of [9, 20]) d = max(d, 2.1 - hypot(x - a, y));
      return d;
    },
    holds: [{ p: [9, 0, 41], r: 5 }, { p: [20, 0, 41], r: 5 }], load: { p: [32, 0, 2.6], r: 9, n: [0, 0, 1] }, dir: [0, 0, -1], up: [0, 0, -1],
    poses: [['Top face down', [0, 0, -1]], ['On its end', [1, 0, 0]], ['On its side', [0, 1, 0]]], view: [0.7, -1.3, 0.4],
  },
  {
    id: 'pull', name: 'Drawer pull', blurb: 'The handle that comes off when a full drawer sticks.', use: 'a sticking drawer',
    lo: [-4, -7, -1], hi: [104, 7, 38], cell: 0.8,
    sdf(x, y, z) {
      let d = extrude(path(x, z, pull) - 4.6, y, 5.5, 1.8);
      d = max(d, -z);
      for (const a of [4, 96]) d = max(d, -cyl(x - a, y, z, 1.6, -5, 15));
      return d;
    },
    holds: [{ p: [4, 0, 6], r: 7 }, { p: [96, 0, 6], r: 7 }], load: { p: [50, 0, 27.4], r: 14, n: [0, 0, -1] }, dir: [0, 0, 1], up: [0, 0, 1],
    poses: [['Standing on its feet', [0, 0, 1]], ['On its side', [0, 1, 0]]], view: [0.5, -1.4, 0.5],
  },
  {
    id: 'peg', name: 'Tool peg', blurb: 'A round peg on a plate. The same shape a Moscow lab broke 80 times.', use: 'a drill',
    lo: [-31, -31, -1], hi: [31, 31, 61], cell: 1.1,
    sdf: (x, y, z) => pegSdf(0)(x, y, z),
    holds: [{ p: [0, 0, 0], r: 45, n: [0, 0, -1] }], load: { p: [10, 0, 52], r: 5, n: [1, 0, 0] }, dir: [-1, 0, 0], up: [0, 0, 1],
    poses: [['Plate down', [0, 0, 1]], ['On its side', [0, 1, 0]]], view: [0.9, -1.1, 0.5],
  },
];
export function pegSdf(fillet) {
  return (x, y, z) => {
    const r = hypot(x, y), a = extrude(r - 29.9, z - 4.95, 4.95), b = extrude(r - 10, z - 30, 30);
    let d = min(a, b);
    if (fillet) { const u = r - 10, v = z - 9.9; if (u > -1 && v > -1 && u < fillet && v < fillet) d = min(d, max(fillet - hypot(fillet - u, fillet - v), u - fillet, v - fillet)); }
    return d;
  };
}
export function buildPart(p, cell = p.cell) { const q = cell * 1.6; return surfaceNets(p.sdf.bind(p), p.lo.map(v => v - q), p.hi.map(v => v + q), cell); }

/** Extrude an outline with holes to a closed mesh. `triangulate(points, holes)` returns index triples. */
export function extrudeOutline(outline, holes, thick, triangulate) {
  const area = r => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  const o = area(outline) < 0 ? [...outline].reverse() : outline, hs = holes.map(h => area(h) > 0 ? [...h].reverse() : h), all = [...o, ...hs.flat()], out = [];
  for (const [a, b, c] of triangulate(o, hs)) { const A = all[a], B = all[b], C = all[c], cw = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < 0; const [q, r] = cw ? [C, B] : [B, C]; out.push(...A, thick, ...q, thick, ...r, thick, ...A, 0, ...r, 0, ...q, 0); }
  for (const r of [o, ...hs]) r.forEach((p, i) => { const q = r[(i + 1) % r.length]; out.push(...p, 0, ...q, 0, ...q, thick, ...p, 0, ...q, thick, ...p, thick); });
  return weld(Float32Array.from(out), 1e-4);
}

/** Bend-test strip: 8 x 4 mm, a hole 60 mm above the raised line. Printed standing up. */
export const STRIP_PART = {
  lo: [-10, -10, 0], hi: [10, 10, 74], cell: 0.6,
  sdf(x, y, z) { let d = min(box(x, y, z, [-4, -2, 0], [4, 2, 74]), box(x, y, z, [-9, -9, 0], [9, 9, 1.6]), box(x, y, z, [-4.6, -2.6, 5], [4.6, 2.6, 6])); return max(d, 1.8 - hypot(x, z - 66)); },
  holds: [{ p: [0, 0, 0], r: 13 }, { p: [0, 0, 3], r: 5.4 }], load: { p: [0, 2, 66], r: 4, n: [0, 1, 0] }, dir: [0, 1, 0],
};
