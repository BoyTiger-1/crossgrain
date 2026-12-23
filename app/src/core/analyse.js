// The whole pipeline for one part. Pure functions: runs in a worker, in Node and in the tests.
import { bounds, volume } from './mesh.js';
import { chooseH, voxelise, density, patchNodes, components } from './voxel.js';
import { createSolver, elementStress } from './fem.js';
import { FOAM } from './strength.js';

export function buildGrid(mesh, { h, target } = {}) {
  const { lo, hi } = bounds(mesh), v = Math.abs(volume(mesh));
  if (v < 50) throw new Error('This part is smaller than a pea. Is the file in inches or metres? Crossgrain reads millimetres.');
  return voxelise(mesh, lo, hi, h || chooseH(v, target));
}

export function setup(mesh, g, holds, load, rho, E0) {
  const E = new Float64Array(g.frac.length); for (let i = 0; i < E.length; i++) E[i] = g.frac[i] ? E0 * g.frac[i] * rho[i] ** FOAM : 0;
  const fix = new Set(); for (const q of holds) for (const k of patchNodes(mesh, g, q)) fix.add(k);
  const solver = createSolver(g, E, i => fix.has(i)), L = solver.level;
  const push = [...patchNodes(mesh, g, load)].map(i => L.id[i]).filter(i => i >= 0 && !L.fixed[i]);
  if (!push.length) throw new Error('NOT_LOADED');
  // Contact zones are left out of the verdict: real contact is softer than a point load.
  const near = new Uint8Array(L.count), mark = new Uint8Array(L.n);
  for (const i of push) mark[i] = 1; for (let i = 0; i < L.n; i++) if (L.fixed[i]) mark[i] = 1;
  for (let e = 0; e < L.count; e++) for (let i = 0; i < 8; i++) if (mark[L.conn[e * 8 + i]]) near[e] = 1;
  // The held and pushed places must be on the same solid piece.
  return { solver, L, push, near };
}

/** Average each cell with its neighbours, weighted by material. Failure is judged over about 2 cells, not a point. */
export function smoothStress(L, g, st, comps) {
  const { nx, ny } = g, inv = new Int32Array(g.frac.length).fill(-1), out = new Float32Array(st.length); for (let e = 0; e < L.count; e++) inv[L.cell[e]] = e;
  const nb = [1, -1, nx, -nx, nx * ny, -nx * ny];
  for (let e = 0; e < L.count; e++) {
    const c = L.cell[e]; let w = 2 * g.frac[c]; for (let k = 0; k < comps; k++) out[e * comps + k] = w * st[e * comps + k];
    for (const d of nb) { const q = c + d < 0 || c + d >= inv.length ? -1 : inv[c + d]; if (q < 0) continue; const f = g.frac[c + d] * 0.5; w += f; for (let k = 0; k < comps; k++) out[e * comps + k] += f * st[q * comps + k]; }
    for (let k = 0; k < comps; k++) out[e * comps + k] /= w;
  }
  return out;
}

/**
 * Solve three unit loads (1 N along x, y, z). Any pull is a mix of these.
 * @returns stresses (18 per cell) and displacements (9 per node)
 */
export function analyse(mesh, { holds, load, up = [0, 0, 1], shell = { wall: 1.2, skin: 1, infill: 1 }, E0 = 2300, h, target, tol = 1e-5, onProgress, grid, rho } = {}) {
  const g = grid || buildGrid(mesh, { h, target }), dens = rho || density(g, up, shell);
  const { solver, L, push, near } = setup(mesh, g, holds, load, dens, E0);
  const S = new Float32Array(L.count * 18), U = new Float32Array(L.n * 9), info = [];
  for (let k = 0; k < 3; k++) {
    const f = new Float64Array(L.n * 3); for (const i of push) f[i * 3 + k] = 1 / push.length;
    const r = solver.solve(f, { tol, maxIter: 300, onIter: (i, rel) => onProgress?.((k + Math.min(.98, Math.log10(Math.max(rel, tol)) / Math.log10(tol))) / 3) });
    if (!(r.residual < 1e-3)) throw new Error('NOT_HELD');
    info.push({ iterations: r.iterations, residual: r.residual });
    const st = smoothStress(L, g, elementStress(L, r.u, E0, g.h), 6);
    for (let e = 0; e < L.count; e++) for (let j = 0; j < 6; j++) S[e * 18 + k * 6 + j] = st[e * 6 + j];
    for (let i = 0; i < L.n; i++) for (let j = 0; j < 3; j++) U[i * 9 + k * 3 + j] = r.u[i * 3 + j];
  }
  const use = new Uint8Array(L.count); for (let e = 0; e < L.count; e++) use[e] = !near[e] && g.frac[L.cell[e]] >= 0.4 ? 1 : 0;
  let mass = 0; for (let i = 0; i < dens.length; i++) mass += g.frac[i] * dens[i];
  return { grid: { nx: g.nx, ny: g.ny, nz: g.nz, h: g.h, o: g.o, frac: g.frac }, cell: L.cell, node: L.grid, S, U, use, plastic: mass * g.h ** 3, info, push: Int32Array.from(push, i => L.grid[i]) };
}

/** Which cells come away when the part parts at `at` across plane normal m? 1 = held side, 2 = loose side, 0 = empty. */
/** Break the part along the layer through the weakest cell. If that layer still hangs on both sides (it passes behind the screws, say), use the nearest layer that lets the pulled side go. */
export function splitPieces(a, at, m, holdNodes) { let first; for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6]) { const s = splitAt(a, at, m, holdNodes, k); first ||= s; if (s.apart) return s; } return first; }
function splitAt(a, at, m, holdNodes, shift) {
  const { nx, ny, nz, h, o, frac } = a.grid, c0 = a.cell[at], P = c => [o[0] + (c % nx + .5) * h, o[1] + ((c / nx | 0) % ny + .5) * h, o[2] + ((c / (nx * ny) | 0) + .5) * h];
  const q = P(c0), d0 = q[0] * m[0] + q[1] * m[1] + q[2] * m[2] + shift * h, cut = new Uint8Array(frac.length), dist = c => { const p = P(c); return p[0] * m[0] + p[1] * m[1] + p[2] * m[2] - d0; };
  for (let i = 0; i < a.cell.length; i++) { const c = a.cell[i]; if (Math.abs(dist(c)) < h * 0.87) cut[c] = 1; }
  const cc = components(cut, nx, ny, nz), pieceAt = cc.lab[c0] || -1, hold = new Set(holdNodes);
  const nodeCells = n => { const nnx = nx + 1, nny = ny + 1, x = n % nnx, y = (n / nnx | 0) % nny, z = n / (nnx * nny) | 0, l = []; for (let i = 0; i < 8; i++) { const X = x - (i & 1), Y = y - (i >> 1 & 1), Z = z - (i >> 2); if (X >= 0 && Y >= 0 && Z >= 0 && X < nx && Y < ny && Z < nz) l.push(X + nx * (Y + ny * Z)); } return l; };
  let all = false, lab, loose;
  for (;;) {
    const solid = new Uint8Array(frac.length); for (const c of a.cell) if (!(cut[c] && (all || cc.lab[c] === pieceAt))) solid[c] = 1;
    const k = components(solid, nx, ny, nz); lab = k.lab; loose = new Set(); const held = new Set();
    for (const n of hold) for (const c of nodeCells(n)) if (lab[c]) held.add(lab[c]);
    for (const n of a.push) for (const c of nodeCells(n)) if (lab[c] && !held.has(lab[c])) loose.add(lab[c]);
    if (loose.size || all) break; all = true;
  }
  const side = new Uint8Array(frac.length); let nLoose = 0;
  for (const c of a.cell) if (lab[c]) { side[c] = loose.has(lab[c]) ? 2 : 1; if (side[c] === 2) nLoose++; }
  // Cells on the cut take the label of the nearest labelled cell on their own side of the plane.
  for (const c of a.cell) if (!side[c]) { const s = dist(c) >= 0 ? 1 : -1; let v = 0; for (let k = 1; k <= 3 && !v; k++) { const x = c % nx + Math.round(m[0] * s * k), y = (c / nx | 0) % ny + Math.round(m[1] * s * k), z = (c / (nx * ny) | 0) + Math.round(m[2] * s * k); if (x >= 0 && y >= 0 && z >= 0 && x < nx && y < ny && z < nz) v = side[x + nx * (y + ny * z)]; } side[c] = v || 1; }
  // Spread the labels a few empty cells outwards so the drawn surface always finds one.
  const sgn = c => dist(c) >= 0, nb = [1, -1, nx, -nx, nx * ny, -nx * ny]; let edge = [...a.cell];
  for (let k = 0; k < 4; k++) { const next = []; for (const c of edge) for (const d of nb) { const q = c + d; if (q < 0 || q >= side.length || side[q] || sgn(q) !== sgn(c)) continue; side[q] = side[c]; next.push(q); } edge = next; }
  return { side, d0, apart: nLoose > 0, normal: m };
}
