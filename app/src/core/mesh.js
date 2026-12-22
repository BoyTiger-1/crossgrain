// Triangle meshes: {pos: Float32Array(3n), idx: Uint32Array(3m)}. Units mm.

export function weld(tri, tol = 1e-3) {
  const map = new Map(), pos = [], idx = new Uint32Array(tri.length / 3), q = v => Math.round(v / tol);
  for (let i = 0; i < idx.length; i++) {
    const x = tri[i * 3], y = tri[i * 3 + 1], z = tri[i * 3 + 2], k = q(x) + ',' + q(y) + ',' + q(z);
    let id = map.get(k); if (id === undefined) { id = pos.length / 3; map.set(k, id); pos.push(x, y, z); }
    idx[i] = id;
  }
  const keep = [];
  for (let t = 0; t < idx.length; t += 3) if (idx[t] !== idx[t + 1] && idx[t + 1] !== idx[t + 2] && idx[t] !== idx[t + 2]) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  return { pos: Float32Array.from(pos), idx: Uint32Array.from(keep) };
}

export function parseSTL(buf) {
  const dv = new DataView(buf);
  if (buf.byteLength < 15) throw new Error('This file is empty.');
  const n = buf.byteLength >= 84 ? dv.getUint32(80, true) : 0;
  let tri;
  if (n && 84 + n * 50 === buf.byteLength) {
    if (n > 600000) throw new Error('This model has more than 600,000 triangles. Simplify it first.');
    tri = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) for (let j = 0; j < 9; j++) tri[i * 9 + j] = dv.getFloat32(84 + i * 50 + 12 + j * 4, true);
  } else {
    const text = new TextDecoder().decode(buf);
    if (!/^\s*solid/.test(text)) throw new Error('This does not look like an STL file.');
    const out = [], re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g; let m;
    while ((m = re.exec(text))) out.push(+m[1], +m[2], +m[3]);
    tri = Float32Array.from(out);
  }
  if (!tri.length || tri.length % 9 || tri.some(v => !Number.isFinite(v))) throw new Error('This STL file is damaged.');
  return weld(tri, 1e-3);
}

export function writeSTL(mesh, name = 'crossgrain') {
  const m = mesh.idx.length / 3, buf = new ArrayBuffer(84 + m * 50), dv = new DataView(buf);
  for (let i = 0; i < Math.min(79, name.length); i++) dv.setUint8(i, name.charCodeAt(i) & 127);
  dv.setUint32(80, m, true);
  const p = mesh.pos;
  for (let t = 0; t < m; t++) {
    const [a, b, c] = [mesh.idx[t * 3] * 3, mesh.idx[t * 3 + 1] * 3, mesh.idx[t * 3 + 2] * 3], n = triNormal(p, a, b, c), o = 84 + t * 50;
    const v = [...n, p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], p[c], p[c + 1], p[c + 2]];
    for (let j = 0; j < 12; j++) dv.setFloat32(o + j * 4, v[j], true);
  }
  return buf;
}

export function triNormal(p, a, b, c) {
  const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
  const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

export function bounds(mesh) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], p = mesh.pos;
  for (let i = 0; i < p.length; i++) { const k = i % 3; if (p[i] < lo[k]) lo[k] = p[i]; if (p[i] > hi[k]) hi[k] = p[i]; }
  return { lo, hi, size: hi.map((v, i) => v - lo[i]) };
}

export function volume(mesh) {
  let v = 0; const p = mesh.pos, t = mesh.idx;
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3;
    v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return v / 6;
}

/** Count edges not shared by exactly two triangles. */
export function openEdges(mesh) {
  const e = new Map(), t = mesh.idx, n = mesh.pos.length / 3;
  for (let i = 0; i < t.length; i += 3) for (let j = 0; j < 3; j++) {
    const a = t[i + j], b = t[i + (j + 1) % 3], k = Math.min(a, b) * n + Math.max(a, b); e.set(k, (e.get(k) || 0) + 1);
  }
  let bad = 0; for (const v of e.values()) if (v !== 2) bad++;
  return bad;
}

/** Rotation matrix (row-major) taking unit vector n to +z. */
export function toBed(n) {
  const [x, y, z] = n;
  if (z < -0.999999) return [1, 0, 0, 0, -1, 0, 0, 0, -1];
  const k = 1 / (1 + z);
  return [1 - x * x * k, -x * y * k, -x, -x * y * k, 1 - y * y * k, -y, x, y, z];
}

/** Same turn and the same drop as another mesh, so two files line up in a slicer. */
export function transformLike(mesh, R, ref) {
  const lo = [1e9, 1e9, 1e9], q = [ref, mesh].map(m => { const o = new Float32Array(m.pos.length); for (let i = 0; i < o.length; i++) { const r = i % 3, b = i - r; o[i] = R[r * 3] * m.pos[b] + R[r * 3 + 1] * m.pos[b + 1] + R[r * 3 + 2] * m.pos[b + 2]; } return o; });
  for (let i = 0; i < q[0].length; i++) lo[i % 3] = Math.min(lo[i % 3], q[0][i]); for (let i = 0; i < q[1].length; i++) q[1][i] -= lo[i % 3]; return { pos: q[1], idx: mesh.idx };
}
export function transform(mesh, R, dropToBed = true) {
  const p = mesh.pos, q = new Float32Array(p.length); let lo = [1e9, 1e9, 1e9];
  for (let i = 0; i < p.length; i += 3) for (let r = 0; r < 3; r++) {
    const v = R[r * 3] * p[i] + R[r * 3 + 1] * p[i + 1] + R[r * 3 + 2] * p[i + 2]; q[i + r] = v; if (v < lo[r]) lo[r] = v;
  }
  if (dropToBed) for (let i = 0; i < q.length; i++) q[i] -= lo[i % 3];
  return { pos: q, idx: mesh.idx };
}

/** Naive surface nets on a signed distance function (negative inside). */
export function surfaceNets(f, lo, hi, cell) {
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / cell) + 1), [nx, ny, nz] = n, V = new Float32Array(nx * ny * nz);
  for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) V[i] = f(lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell);
  const id = new Int32Array(V.length).fill(-1), pos = [], sy = nx, sz = nx * ny;
  const co = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1], ed = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const c = x + sy * y + sz * z; let m = 0; for (let k = 0; k < 8; k++) if (V[c + co[k]] < 0) m |= 1 << k;
    if (m === 0 || m === 255) continue;
    let a = 0, b = 0, d = 0, q = 0;
    for (const [i, j] of ed) { if (!((m >> i ^ m >> j) & 1)) continue; const vi = V[c + co[i]], t = vi / (vi - V[c + co[j]]); a += (i & 1) + t * ((j & 1) - (i & 1)); b += (i >> 1 & 1) + t * ((j >> 1 & 1) - (i >> 1 & 1)); d += (i >> 2) + t * ((j >> 2) - (i >> 2)); q++; }
    let P = [lo[0] + (x + a / q) * cell, lo[1] + (y + b / q) * cell, lo[2] + (z + d / q) * cell];
    // Pull the vertex on to the true surface so flat faces stay flat.
    for (let it = 0; it < 3; it++) {
      const e = cell * 0.05, v = f(...P), g = [f(P[0] + e, P[1], P[2]) - v, f(P[0], P[1] + e, P[2]) - v, f(P[0], P[1], P[2] + e) - v].map(w => w / e), l = g[0] ** 2 + g[1] ** 2 + g[2] ** 2;
      if (l < 0.1) break; const s = Math.max(-cell * .4, Math.min(cell * .4, v / l)); P = P.map((w, i) => w - s * g[i]);
    }
    id[c] = pos.length / 3; pos.push(...P);
  }
  const idx = [], quad = (a, b, c, d, flip) => flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d);
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const c = x + sy * y + sz * z, v = V[c] < 0;
    if (v !== V[c + 1] < 0) quad(id[c - sy - sz], id[c - sz], id[c], id[c - sy], !v);
    if (v !== V[c + sy] < 0) quad(id[c - 1 - sz], id[c - 1], id[c], id[c - sz], !v);
    if (v !== V[c + sz] < 0) quad(id[c - 1 - sy], id[c - sy], id[c], id[c - 1], !v);
  }
  return { pos: Float32Array.from(pos), idx: Uint32Array.from(idx) };
}

/** How the part would sit on the bed if n points up. Areas mm², volume mm³. */
export function bedStats(mesh, n) {
  const p = mesh.pos, t = mesh.idx; let lo = 1e9, hi = -1e9;
  for (let i = 0; i < p.length; i += 3) { const d = p[i] * n[0] + p[i + 1] * n[1] + p[i + 2] * n[2]; if (d < lo) lo = d; if (d > hi) hi = d; }
  let contact = 0, support = 0;
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z); if (!l) continue;
    const down = -(x * n[0] + y * n[1] + z * n[2]) / l; if (down < 0.72) continue;
    const h = ((p[a] + p[b] + p[c]) * n[0] + (p[a + 1] + p[b + 1] + p[c + 1]) * n[1] + (p[a + 2] + p[b + 2] + p[c + 2]) * n[2]) / 3 - lo;
    if (h < 0.35 && down > 0.95) contact += l / 2; else support += l / 2 * down * h;
  }
  return { height: hi - lo, contact, support };
}

/** Directions that put a flat face on the bed, largest face first. */
export function flatDirections(mesh, max = 14) {
  const p = mesh.pos, t = mesh.idx, bins = [];
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3, n = triNormal(p, a, b, c);
    const area = Math.hypot(...[0, 1, 2].map(k => { const u = (k + 1) % 3, v = (k + 2) % 3; return (p[b + u] - p[a + u]) * (p[c + v] - p[a + v]) - (p[b + v] - p[a + v]) * (p[c + u] - p[a + u]); })) / 2;
    let q = bins.find(q => q.n[0] * n[0] + q.n[1] * n[1] + q.n[2] * n[2] > 0.9995);
    if (!q) { if (bins.length > 400) continue; q = { n, area: 0 }; bins.push(q); } q.area += area;
  }
  return bins.sort((a, b) => b.area - a.area).slice(0, 40).map(q => ({ n: q.n.map(v => -v || 0), ...bedStats(mesh, q.n.map(v => -v)) }))
    .filter(q => q.contact > 25).sort((a, b) => b.contact - a.contact)
    .filter((q, i, l) => !l.slice(0, i).some(o => o.n[0] * q.n[0] + o.n[1] * q.n[1] + o.n[2] * q.n[2] > 0.985)).slice(0, max);
}
