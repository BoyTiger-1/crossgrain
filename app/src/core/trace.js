// Photo of a flat part on plain paper -> outline with holes, in millimetres.

/** Distance of every pixel from the paper colour (median of the border), 0..255. */
export function contrast(rgba, w, h) {
  const med = c => { const v = []; for (let x = 0; x < w; x += 2) v.push(rgba[(x) * 4 + c], rgba[((h - 1) * w + x) * 4 + c]); for (let y = 0; y < h; y += 2) v.push(rgba[y * w * 4 + c], rgba[(y * w + w - 1) * 4 + c]); v.sort((a, b) => a - b); return v[v.length >> 1]; };
  const b = [med(0), med(1), med(2)], d = new Uint8Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = Math.min(255, Math.hypot(rgba[i * 4] - b[0], rgba[i * 4 + 1] - b[1], rgba[i * 4 + 2] - b[2]) / 1.4);
  return d;
}
export function otsu(d) {
  const H = new Float64Array(256); for (const v of d) H[v]++; let sum = 0; for (let i = 0; i < 256; i++) sum += i * H[i];
  let wb = 0, sb = 0, best = 0, t = 40; for (let i = 0; i < 256; i++) { wb += H[i]; if (!wb) continue; const wf = d.length - wb; if (!wf) break; sb += i * H[i]; const v = wb * wf * (sb / wb - (sum - sb) / wf) ** 2; if (v > best) { best = v; t = i; } }
  return t;
}
function dist2(mask, w, h, on) { // squared distance to the nearest pixel whose value is `on`
  const INF = 1e9, f = new Float64Array(w * h); for (let i = 0; i < f.length; i++) f[i] = !!mask[i] === on ? 0 : INF;
  const n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n);
  const pass = (len, get, set) => {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 0; q < len; q++) g[q] = get(q);
    for (let q = 1; q < len; q++) { let s = (g[q] + q * q - g[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); while (s <= z[k]) { k--; s = (g[q] + q * q - g[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); } v[++k] = q; z[k] = s; z[k + 1] = INF; }
    k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; set(q, (q - v[k]) ** 2 + g[v[k]]); }
  };
  for (let x = 0; x < w; x++) pass(h, y => f[y * w + x], (y, r) => { f[y * w + x] = r; });
  for (let y = 0; y < h; y++) pass(w, x => f[y * w + x], (x, r) => { f[y * w + x] = r; });
  return f;
}
/** Grow then shrink by r pixels: heals a crack between two halves laid side by side. */
export function closeGap(mask, w, h, r) {
  if (r < .5) return mask; const a = dist2(mask, w, h, true), g = new Uint8Array(mask.length); for (let i = 0; i < g.length; i++) g[i] = a[i] <= r * r ? 1 : 0;
  const b = dist2(g, w, h, false), o = new Uint8Array(mask.length); for (let i = 0; i < o.length; i++) o[i] = b[i] > r * r || mask[i] ? 1 : 0; return o;
}
function blobs(mask, w, h, val) {
  const lab = new Int32Array(mask.length), out = []; const st = [];
  for (let s = 0; s < mask.length; s++) { if (!!mask[s] !== val || lab[s]) continue; const id = out.length + 1; let n = 0, edge = false; st.push(s); lab[s] = id;
    while (st.length) { const c = st.pop(), x = c % w, y = c / w | 0; n++; if (!x || !y || x === w - 1 || y === h - 1) edge = true; for (const q of [x ? c - 1 : -1, x < w - 1 ? c + 1 : -1, y ? c - w : -1, y < h - 1 ? c + w : -1]) if (q >= 0 && !!mask[q] === val && !lab[q]) { lab[q] = id; st.push(q); } }
    out.push({ id, n, edge }); }
  return { lab, out };
}
/** Follow the pixel edges around one label. */
function outline(inside, w, h) {
  const next = new Map(), key = (x, y) => y * (w + 1) + x, add = (a, b) => { const l = next.get(a); l ? l.push(b) : next.set(a, [b]); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!inside(x, y)) continue; if (!inside(x, y - 1)) add(key(x, y), key(x + 1, y)); if (!inside(x + 1, y)) add(key(x + 1, y), key(x + 1, y + 1)); if (!inside(x, y + 1)) add(key(x + 1, y + 1), key(x, y + 1)); if (!inside(x - 1, y)) add(key(x, y + 1), key(x, y)); }
  let best = []; while (next.size) { const s = next.keys().next().value, l = []; let c = s; do { l.push([c % (w + 1), c / (w + 1) | 0]); const q = next.get(c), n = q.pop(); if (!q.length) next.delete(c); c = n; } while (c !== s && next.has(c)); if (l.length > best.length) best = l; }
  return best;
}
export function simplify(pts, eps) {
  const n = pts.length; if (n < 8) return pts; let a = 0, far = 0; for (let i = 0; i < n; i++) { const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > far) { far = d; a = i; } }
  const keep = new Uint8Array(n); keep[0] = keep[a] = 1; const st = [[0, a], [a, n]];
  while (st.length) { const [s, e] = st.pop(), P = pts[s], Q = pts[e % n], dx = Q[0] - P[0], dy = Q[1] - P[1], l = Math.hypot(dx, dy) || 1; let m = 0, k = -1; for (let i = s + 1; i < e; i++) { const d = Math.abs((pts[i][0] - P[0]) * dy - (pts[i][1] - P[1]) * dx) / l; if (d > m) { m = d; k = i; } } if (m > eps) { keep[k] = 1; st.push([s, k], [k, e]); } }
  return pts.filter((_, i) => keep[i]);
}
const relax = (pts, k) => { for (let t = 0; t < k; t++) pts = pts.map((p, i) => { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; }); return pts; };

/** @returns outline and holes in pixels, y down */
export function traceImage(rgba, w, h, { threshold, gap = 0 } = {}) {
  const d = contrast(rgba, w, h), t = threshold ?? otsu(d); let mask = new Uint8Array(d.length); for (let i = 0; i < d.length; i++) mask[i] = d[i] > t ? 1 : 0;
  mask = closeGap(mask, w, h, gap); const { lab, out } = blobs(mask, w, h, true), inner = out.filter(o => !o.edge).sort((a, b) => b.n - a.n)[0];
  if (!inner || inner.n < w * h * .003) return { threshold: t, outline: null, holes: [], pieces: 0 };
  const me = (x, y) => x >= 0 && y >= 0 && x < w && y < h && lab[y * w + x] === inner.id, solid = new Uint8Array(mask.length); for (let i = 0; i < mask.length; i++) solid[i] = lab[i] === inner.id ? 1 : 0;
  const bg = blobs(solid, w, h, false), eps = Math.max(.7, w / 900), holes = [];
  for (const b of bg.out) if (!b.edge && b.n > Math.max(30, inner.n * .0015)) holes.push(simplify(relax(outline((x, y) => x >= 0 && y >= 0 && x < w && y < h && bg.lab[y * w + x] === b.id, w, h), 6), eps * .7));
  // Another big blob right beside this one is probably the other half (a ruler sits further away).
  const near = dist2(solid, w, h, true), gapTo = new Float64Array(out.length + 1).fill(1e9); for (let i = 0; i < lab.length; i++) if (lab[i]) gapTo[lab[i]] = Math.min(gapTo[lab[i]], near[i]);
  const big = 1 + out.filter(o => o.id !== inner.id && o.n > inner.n * .08 && gapTo[o.id] < (w * .05) ** 2).length;
  return { threshold: t, outline: simplify(relax(outline(me, w, h), 6), eps), holes, pieces: big, area: inner.n };
}
export const toMillimetres = (pts, mmPerPx, h) => pts.map(([x, y]) => [x * mmPerPx, (h - y) * mmPerPx]);
