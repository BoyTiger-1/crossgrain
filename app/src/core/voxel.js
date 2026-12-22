// Mesh -> voxel grid with partial volumes, and the walls/infill density model.

export function chooseH(volume, target = 15000) { return Math.min(4, Math.max(0.35, Math.cbrt(volume / target))); }

/** Exact z-coverage on a 3x3 bundle of rays per column. Returns covered fraction per cell. */
export function voxelise(mesh, lo, hi, h, sub = 3) {
  const pad = 1, dim = lo.map((l, i) => Math.ceil((hi[i] - l) / h - 1e-6) + 2 * pad), [nx, ny, nz] = dim;
  if (nx * ny * nz > 6e6) throw new Error('This part is too thin and long to analyse at once.');
  const o = lo.map((l, i) => (l + hi[i]) / 2 - dim[i] * h / 2), frac = new Float32Array(nx * ny * nz);
  const p = mesh.pos, t = mesh.idx, s = h / sub, sx = nx * sub, sy = ny * sub, hits = new Map(), ox = o[0] + s * 0.5007, oy = o[1] + s * 0.4993;
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3, ax = p[a], ay = p[a + 1], bx = p[b], by = p[b + 1], cx = p[c], cy = p[c + 1];
    const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(det) < 1e-12) continue;
    const x0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - ox) / s)), x1 = Math.min(sx - 1, Math.floor((Math.max(ax, bx, cx) - ox) / s));
    const y0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - oy) / s)), y1 = Math.min(sy - 1, Math.floor((Math.max(ay, by, cy) - oy) / s));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = ox + x * s - ax, py = oy + y * s - ay, u = (px * (cy - ay) - (cx - ax) * py) / det, v = ((bx - ax) * py - px * (by - ay)) / det;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const k = x + sx * y; let l = hits.get(k); if (!l) hits.set(k, l = []);
      l.push(p[a + 2] + u * (p[b + 2] - p[a + 2]) + v * (p[c + 2] - p[a + 2]));
    }
  }
  const w = 1 / (sub * sub);
  for (const [k, l] of hits) {
    l.sort((a, b) => a - b);
    const q = []; for (const z of l) if (!q.length || z - q[q.length - 1] > 1e-5) q.push(z); // shared edges
    const col = (k % sx / sub | 0) + nx * ((k / sx | 0) / sub | 0);
    for (let i = 0; i + 1 < q.length; i += 2) {
      const a = (q[i] - o[2]) / h, b = (q[i + 1] - o[2]) / h;
      for (let z = Math.max(0, Math.floor(a)); z < Math.min(nz, Math.ceil(b)); z++) frac[col + nx * ny * z] += w * Math.max(0, Math.min(b, z + 1) - Math.max(a, z));
    }
  }
  for (let i = 0; i < frac.length; i++) if (frac[i] < 0.08) frac[i] = 0; else if (frac[i] > 1) frac[i] = 1;
  return { nx, ny, nz, h, o, frac: largestPiece(frac, nx, ny, nz) };
}

export function components(mask, nx, ny, nz) {
  const lab = new Int32Array(mask.length), sizes = [0], st = [];
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || lab[s]) continue;
    const id = sizes.length; let n = 0; st.push(s); lab[s] = id;
    while (st.length) {
      const c = st.pop(); n++; const x = c % nx, y = (c / nx | 0) % ny, z = c / (nx * ny) | 0, go = q => { if (mask[q] && !lab[q]) { lab[q] = id; st.push(q); } };
      if (x) go(c - 1); if (x < nx - 1) go(c + 1); if (y) go(c - nx); if (y < ny - 1) go(c + nx); if (z) go(c - nx * ny); if (z < nz - 1) go(c + nx * ny);
    }
    sizes.push(n);
  }
  return { lab, sizes };
}
function largestPiece(frac, nx, ny, nz) {
  const { lab, sizes } = components(frac, nx, ny, nz); if (sizes.length < 2) return frac;
  const best = sizes.indexOf(Math.max(...sizes)); return frac.map((v, i) => lab[i] === best ? v : 0);
}

/**
 * Share of plastic in each cell for walls + solid top/bottom + infill, printed with `up` as the build direction.
 * Walls are measured inside each layer; solid skins along the build direction, as a slicer does.
 */
export function density(g, up, { wall = 1.2, skin = 1, infill = 0.15 }) {
  const { nx, ny, nz, h, frac } = g, rho = new Float32Array(frac.length);
  if (infill >= 0.999) return rho.fill(1);
  const a = Math.abs(up[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  let e1 = cr(up, a); const l = Math.hypot(...e1); e1 = e1.map(v => v / l); const e2 = cr(up, e1), dirs = [];
  for (let k = 0; k < 12; k++) { const t = k * Math.PI / 6; dirs.push(e1.map((v, i) => (v * Math.cos(t) + e2[i] * Math.sin(t)) * wall / h)); }
  dirs.push(up.map(v => v * skin / h), up.map(v => -v * skin / h));
  const at = (x, y, z) => { // trilinear, cell-centred
    x -= .5; y -= .5; z -= .5; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k; let s = 0;
    for (let c = 0; c < 8; c++) { const X = i + (c & 1), Y = j + (c >> 1 & 1), Z = k + (c >> 2); if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue; s += frac[X + nx * (Y + ny * Z)] * (c & 1 ? u : 1 - u) * (c >> 1 & 1 ? v : 1 - v) * (c >> 2 ? w : 1 - w); }
    return s;
  };
  for (let z = 0, c = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, c++) {
    if (!frac[c]) continue;
    if (frac[c] < 0.5) { rho[c] = 1; continue; }
    let solid = 0;
    for (let s = 0; s < 8; s++) {
      const X = x + .25 + .5 * (s & 1), Y = y + .25 + .5 * (s >> 1 & 1), Z = z + .25 + .5 * (s >> 2);
      for (const d of dirs) if (at(X + d[0], Y + d[1], Z + d[2]) < 0.5) { solid++; break; }
    }
    rho[c] = solid / 8 + (1 - solid / 8) * infill;
  }
  return rho;
}

/** Grid nodes under a touched patch: centre p, radius r; `n` limits it to surfaces facing the same way. */
export function patchNodes(mesh, g, patch, level) {
  const p = mesh.pos, t = mesh.idx, out = new Set(), { p: c, r, n } = patch, step = g.h * 0.6, nnx = g.nx + 1, nny = g.ny + 1;
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i] * 3, b = t[i + 1] * 3, d = t[i + 2] * 3;
    let far = false;
    for (let k = 0; k < 3; k++) if (Math.min(p[a + k], p[b + k], p[d + k]) > c[k] + r || Math.max(p[a + k], p[b + k], p[d + k]) < c[k] - r) far = true;
    if (far) continue;
    const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], v = [p[d] - p[a], p[d + 1] - p[a + 1], p[d + 2] - p[a + 2]];
    if (n) { const m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0.35 * Math.hypot(...m)) continue; }
    const k = Math.min(400, Math.max(1, Math.ceil(Math.max(Math.hypot(...u), Math.hypot(...v), Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2])) / step)));
    for (let q = 0; q <= k; q++) for (let w = 0; w + q <= k; w++) {
      const s = [0, 1, 2].map(m => p[a + m] + u[m] * q / k + v[m] * w / k);
      if ((s[0] - c[0]) ** 2 + (s[1] - c[1]) ** 2 + (s[2] - c[2]) ** 2 > r * r) continue;
      const X = Math.round((s[0] - g.o[0]) / g.h), Y = Math.round((s[1] - g.o[1]) / g.h), Z = Math.round((s[2] - g.o[2]) / g.h);
      const id = level ? level.id[X + nnx * (Y + nny * Z)] : 0; if (id >= 0) out.add(X + nnx * (Y + nny * Z));
    }
  }
  return out;
}
