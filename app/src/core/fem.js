// Small-strain linear elasticity on a voxel grid.
// 8-node bricks with Wilson incompatible modes (good in bending), matrix-free,
// conjugate gradients preconditioned by a geometric multigrid V-cycle.
// Units: mm, N, MPa.

const XI = [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
export const CORNERS = XI.map(c => c.map(v => (v + 1) / 2));

export function isoD(nu, E = 1) {
  const l = E * nu / ((1 + nu) * (1 - 2 * nu)), m = E / (2 * (1 + nu));
  const D = new Float64Array(36);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) D[i * 6 + j] = l + (i === j ? 2 * m : 0);
  for (let i = 3; i < 6; i++) D[i * 6 + i] = m;
  return D;
}

// Strain order: xx yy zz xy yz zx (engineering shear).
function fillB(B, col, cols, gx, gy, gz) {
  B[0 * cols + col] = gx; B[1 * cols + col + 1] = gy; B[2 * cols + col + 2] = gz;
  B[3 * cols + col] = gy; B[3 * cols + col + 1] = gx;
  B[4 * cols + col + 1] = gz; B[4 * cols + col + 2] = gy;
  B[5 * cols + col] = gz; B[5 * cols + col + 2] = gx;
}

/** Stiffness of a unit cube with material matrix D. Scale by h (edge length). */
export function brickK(D) {
  const n = 33, K = new Float64Array(n * n), g = 1 / Math.sqrt(3);
  for (const a of [-g, g]) for (const b of [-g, g]) for (const c of [-g, g]) {
    const B = new Float64Array(6 * n);
    XI.forEach((x, i) => fillB(B, i * 3, n,
      x[0] * (1 + x[1] * b) * (1 + x[2] * c) / 4,
      x[1] * (1 + x[0] * a) * (1 + x[2] * c) / 4,
      x[2] * (1 + x[0] * a) * (1 + x[1] * b) / 4));
    fillB(B, 24, n, -4 * a, 0, 0); fillB(B, 27, n, 0, -4 * b, 0); fillB(B, 30, n, 0, 0, -4 * c);
    const w = 1 / 8;
    for (let i = 0; i < n; i++) for (let p = 0; p < 6; p++) {
      const bi = B[p * n + i]; if (!bi) continue;
      for (let q = 0; q < 6; q++) {
        const d = D[p * 6 + q] * bi * w; if (!d) continue;
        for (let j = 0; j < n; j++) K[i * n + j] += d * B[q * n + j];
      }
    }
  }
  // Condense the nine internal modes.
  for (let k = 32; k >= 24; k--) {
    const p = K[k * n + k];
    for (let i = 0; i < k; i++) {
      const f = K[i * n + k] / p;
      if (f) for (let j = 0; j < k; j++) K[i * n + j] -= f * K[k * n + j];
    }
  }
  const Ke = new Float64Array(576);
  for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) Ke[i * 24 + j] = (K[i * n + j] + K[j * n + i]) / 2;
  return Ke;
}

function makeLevel(nx, ny, nz, E, scale) {
  const nnx = nx + 1, nny = ny + 1, nnz = nz + 1, NN = nnx * nny * nnz;
  const off = CORNERS.map(c => c[0] + nnx * (c[1] + nny * c[2]));
  let count = 0; for (let e = 0; e < E.length; e++) if (E[e] > 0) count++;
  // Compact numbering: only nodes that touch material.
  const id = new Int32Array(NN).fill(-1), conn = new Int32Array(count * 8), Ee = new Float64Array(count), cell = new Int32Array(count);
  let k = 0;
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const e = x + nx * (y + ny * z); if (!(E[e] > 0)) continue;
    const b = x + nnx * (y + nny * z);
    for (let i = 0; i < 8; i++) { conn[k * 8 + i] = b + off[i]; id[b + off[i]] = 0; }
    cell[k] = e; Ee[k++] = E[e] * scale;
  }
  let n = 0; for (let i = 0; i < NN; i++) if (id[i] === 0) id[i] = n++;
  const grid = new Int32Array(n); for (let i = 0; i < NN; i++) if (id[i] >= 0) grid[id[i]] = i;
  for (let i = 0; i < conn.length; i++) conn[i] = id[conn[i]];
  return { nx, ny, nz, nnx, nny, nnz, n, id, grid, conn, Ee, cell, count, E, scale };
}

function apply(L, Ke, u, r) {
  r.fill(0);
  const { conn, Ee, count, fixed } = L, v = L.tmpV, idx = L.tmpI;
  for (let e = 0; e < count; e++) {
    const e8 = e * 8;
    for (let i = 0; i < 8; i++) {
      const g = conn[e8 + i] * 3, i3 = i * 3;
      idx[i3] = g; idx[i3 + 1] = g + 1; idx[i3 + 2] = g + 2;
      v[i3] = u[g]; v[i3 + 1] = u[g + 1]; v[i3 + 2] = u[g + 2];
    }
    const s = Ee[e];
    for (let i = 0, p = 0; i < 24; i++, p += 24) {
      r[idx[i]] += s * (Ke[p] * v[0] + Ke[p + 1] * v[1] + Ke[p + 2] * v[2] + Ke[p + 3] * v[3] + Ke[p + 4] * v[4] + Ke[p + 5] * v[5]
        + Ke[p + 6] * v[6] + Ke[p + 7] * v[7] + Ke[p + 8] * v[8] + Ke[p + 9] * v[9] + Ke[p + 10] * v[10] + Ke[p + 11] * v[11]
        + Ke[p + 12] * v[12] + Ke[p + 13] * v[13] + Ke[p + 14] * v[14] + Ke[p + 15] * v[15] + Ke[p + 16] * v[16] + Ke[p + 17] * v[17]
        + Ke[p + 18] * v[18] + Ke[p + 19] * v[19] + Ke[p + 20] * v[20] + Ke[p + 21] * v[21] + Ke[p + 22] * v[22] + Ke[p + 23] * v[23]);
    }
  }
  for (let i = 0; i < L.n; i++) if (fixed[i]) { r[i * 3] = u[i * 3]; r[i * 3 + 1] = u[i * 3 + 1]; r[i * 3 + 2] = u[i * 3 + 2]; }
}

function finishLevel(L, Ke, fixed) {
  L.fixed = fixed; L.tmpV = new Float64Array(24); L.tmpI = new Int32Array(24);
  const d = new Float64Array(L.n * 3);
  for (let e = 0; e < L.count; e++) for (let i = 0; i < 8; i++) for (let c = 0; c < 3; c++) d[L.conn[e * 8 + i] * 3 + c] += L.Ee[e] * Ke[(i * 3 + c) * 25];
  L.dinv = new Float64Array(L.n * 3);
  for (let i = 0; i < L.n; i++) for (let c = 0; c < 3; c++) L.dinv[i * 3 + c] = fixed[i] ? 1 : 1 / d[i * 3 + c];
  for (const k of ['x', 'b', 'r', 'd']) L[k] = new Float64Array(L.n * 3);
}

function coarsen(L) {
  const nx = L.nx + 1 >> 1, ny = L.ny + 1 >> 1, nz = L.nz + 1 >> 1, E = new Float64Array(nx * ny * nz);
  for (let e = 0; e < L.E.length; e++) if (L.E[e] > 0) {
    const x = e % L.nx, y = (e / L.nx | 0) % L.ny, z = e / (L.nx * L.ny) | 0;
    E[(x >> 1) + nx * ((y >> 1) + ny * (z >> 1))] += L.E[e] / 8;
  }
  const C = makeLevel(nx, ny, nz, E, L.scale * 2), fixed = new Uint8Array(C.n);
  // Trilinear transfer, stored sparsely: fine node -> up to eight coarse nodes.
  const ptr = new Int32Array(L.n + 1), ci = [], cw = [];
  for (let i = 0; i < L.n; i++) {
    const g = L.grid[i], x = g % L.nnx, y = (g / L.nnx | 0) % L.nny, z = g / (L.nnx * L.nny) | 0;
    const xs = x & 1 ? [x >> 1, (x >> 1) + 1] : [x >> 1], ys = y & 1 ? [y >> 1, (y >> 1) + 1] : [y >> 1], zs = z & 1 ? [z >> 1, (z >> 1) + 1] : [z >> 1];
    const w = 1 / (xs.length * ys.length * zs.length);
    for (const c of zs) for (const b of ys) for (const a of xs) {
      const q = C.id[a + C.nnx * (b + C.nny * c)];
      if (q >= 0) { ci.push(q); cw.push(w); if (L.fixed[i] && w >= 0.5) fixed[q] = 1; }
    }
    ptr[i + 1] = ci.length;
  }
  C.ptr = ptr; C.ci = Int32Array.from(ci); C.cw = Float64Array.from(cw);
  return [C, fixed];
}

function denseFactor(L, Ke) {
  const n = L.n * 3, A = new Float64Array(n * n);
  for (let e = 0; e < L.count; e++) for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) {
    const a = L.conn[e * 8 + (i / 3 | 0)], b = L.conn[e * 8 + (j / 3 | 0)];
    if (L.fixed[a] || L.fixed[b]) continue;
    A[(a * 3 + i % 3) * n + b * 3 + j % 3] += L.Ee[e] * Ke[i * 24 + j];
  }
  let mx = 0; for (let i = 0; i < n; i++) mx = Math.max(mx, A[i * n + i]);
  for (let i = 0; i < n; i++) A[i * n + i] += L.fixed[i / 3 | 0] ? 1 : mx * 1e-9;
  for (let j = 0; j < n; j++) {
    let s = A[j * n + j]; for (let k = 0; k < j; k++) s -= A[j * n + k] ** 2;
    const d = Math.sqrt(Math.max(s, mx * 1e-12)); A[j * n + j] = d;
    for (let i = j + 1; i < n; i++) { let t = A[i * n + j]; for (let k = 0; k < j; k++) t -= A[i * n + k] * A[j * n + k]; A[i * n + j] = t / d; }
  }
  L.chol = A;
}
function denseSolve(L, b, x) {
  const n = L.n * 3, A = L.chol;
  for (let i = 0; i < n; i++) { let t = b[i]; for (let k = 0; k < i; k++) t -= A[i * n + k] * x[k]; x[i] = t / A[i * n + i]; }
  for (let i = n - 1; i >= 0; i--) { let t = x[i]; for (let k = i + 1; k < n; k++) t -= A[k * n + i] * x[k]; x[i] = t / A[i * n + i]; }
}

/**
 * Factory for repeated solves on one grid.
 * @param {{nx:number,ny:number,nz:number,h:number}} g
 * @param {Float64Array} E  Young's modulus per cell, 0 = empty
 * @param {(gridNode:number)=>boolean} isFixed
 */
export function createSolver(g, E, isFixed, nu = 0.35, D = isoD(nu)) {
  const Ke = brickK(D), levels = [];
  let L = makeLevel(g.nx, g.ny, g.nz, E, g.h), fixed = new Uint8Array(L.n), nf = 0;
  for (let i = 0; i < L.n; i++) if (isFixed(L.grid[i])) { fixed[i] = 1; nf++; }
  if (nf < 3) throw new Error('NOT_HELD');
  finishLevel(L, Ke, fixed); levels.push(L);
  while (L.n > 220 && levels.length < 7) {
    const [C, f] = coarsen(L); finishLevel(C, Ke, f); levels.push(C);
    if (C.n >= L.n * 0.8) { L = C; break; } L = C;
  }
  if (L.n <= 700) denseFactor(L, Ke);

  // Damping from a power-iteration estimate of the largest eigenvalue of D^-1 K.
  for (const L of levels) {
    if (L.chol) continue;
    const v = L.d, r = L.r, n = L.n * 3; let lam = 1;
    for (let i = 0; i < n; i++) v[i] = L.fixed[i / 3 | 0] ? 0 : Math.sin(i * 12.9898) + 0.1;
    for (let t = 0; t < 12; t++) {
      apply(L, Ke, v, r); let s = 0;
      for (let i = 0; i < n; i++) { r[i] *= L.dinv[i]; s = Math.max(s, Math.abs(r[i])); }
      let a = 0, b = 0; for (let i = 0; i < n; i++) { a += r[i] * r[i]; b += v[i] * v[i]; }
      lam = Math.sqrt(a / b); for (let i = 0; i < n; i++) v[i] = r[i] / s;
    }
    L.omega = 1.25 / (lam * 1.1);
  }
  const smooth = (L, b, x, times, zero) => {
    const { r, dinv, omega } = L, n = b.length;
    for (let t = 0; t < times; t++) {
      if (zero && t === 0) { for (let i = 0; i < n; i++) x[i] = omega * dinv[i] * b[i]; continue; }
      apply(L, Ke, x, r);
      for (let i = 0; i < n; i++) x[i] += omega * dinv[i] * (b[i] - r[i]);
    }
  };
  const vcycle = (l, b, x) => {
    const L = levels[l];
    if (L.chol) return denseSolve(L, b, x);
    if (l === levels.length - 1) return smooth(L, b, x, 30, true);
    smooth(L, b, x, 2, true);
    const C = levels[l + 1], r = L.r; apply(L, Ke, x, r);
    C.b.fill(0);
    for (let i = 0; i < L.n; i++) {
      if (L.fixed[i]) continue;
      const a = b[i * 3] - r[i * 3], c = b[i * 3 + 1] - r[i * 3 + 1], d = b[i * 3 + 2] - r[i * 3 + 2];
      for (let p = C.ptr[i]; p < C.ptr[i + 1]; p++) { const q = C.ci[p] * 3, w = C.cw[p]; C.b[q] += w * a; C.b[q + 1] += w * c; C.b[q + 2] += w * d; }
    }
    for (let i = 0; i < C.n; i++) if (C.fixed[i]) C.b[i * 3] = C.b[i * 3 + 1] = C.b[i * 3 + 2] = 0;
    vcycle(l + 1, C.b, C.x);
    for (let i = 0; i < L.n; i++) {
      if (L.fixed[i]) continue;
      for (let p = C.ptr[i]; p < C.ptr[i + 1]; p++) { const q = C.ci[p] * 3, w = C.cw[p]; x[i * 3] += w * C.x[q]; x[i * 3 + 1] += w * C.x[q + 1]; x[i * 3 + 2] += w * C.x[q + 2]; }
    }
    smooth(L, b, x, 2, false);
  };

  const F = levels[0], n = F.n * 3;
  return {
    level: F, Ke,
    /** @param {Float64Array} f nodal loads, compact numbering */
    solve(f, { tol = 1e-6, maxIter = 400, x0, onIter } = {}) {
      const x = x0 ? Float64Array.from(x0) : new Float64Array(n), r = new Float64Array(n), z = new Float64Array(n), p = new Float64Array(n), q = new Float64Array(n);
      const b = Float64Array.from(f); for (let i = 0; i < F.n; i++) if (F.fixed[i]) b[i * 3] = b[i * 3 + 1] = b[i * 3 + 2] = 0;
      if (x0) { apply(F, Ke, x, r); for (let i = 0; i < n; i++) r[i] = b[i] - r[i]; } else r.set(b);
      let bn = 0; for (let i = 0; i < n; i++) bn += b[i] * b[i]; bn = Math.sqrt(bn) || 1;
      let rz = 0, it = 0, rel = 1;
      for (; it < maxIter; it++) {
        let rn = 0; for (let i = 0; i < n; i++) rn += r[i] * r[i]; rel = Math.sqrt(rn) / bn;
        if (onIter) onIter(it, rel);
        if (rel < tol) break;
        vcycle(0, r, z);
        let nrz = 0; for (let i = 0; i < n; i++) nrz += r[i] * z[i];
        const beta = it ? nrz / rz : 0; rz = nrz;
        for (let i = 0; i < n; i++) p[i] = z[i] + beta * p[i];
        apply(F, Ke, p, q);
        let pq = 0; for (let i = 0; i < n; i++) pq += p[i] * q[i];
        const a = rz / pq;
        for (let i = 0; i < n; i++) { x[i] += a * p[i]; r[i] -= a * q[i]; }
      }
      return { u: x, iterations: it, residual: rel };
    },
  };
}

/** Stress at element centres for full-density material (E0·D·strain). Six values per element. */
export function elementStress(level, u, E0, h, nu = 0.35, D = isoD(nu)) {
  const out = new Float32Array(level.count * 6), e6 = new Float64Array(6);
  for (let e = 0; e < level.count; e++) {
    e6.fill(0);
    for (let i = 0; i < 8; i++) {
      const g = level.conn[e * 8 + i] * 3, x = XI[i], a = x[0] / (4 * h), b = x[1] / (4 * h), c = x[2] / (4 * h), ux = u[g], uy = u[g + 1], uz = u[g + 2];
      e6[0] += a * ux; e6[1] += b * uy; e6[2] += c * uz; e6[3] += b * ux + a * uy; e6[4] += c * uy + b * uz; e6[5] += c * ux + a * uz;
    }
    for (let i = 0; i < 6; i++) { let s = 0; for (let j = 0; j < 6; j++) s += D[i * 6 + j] * e6[j]; out[e * 6 + i] = s * E0; }
  }
  return out;
}
