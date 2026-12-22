// Put plastic only where the part is about to give: grow a solid zone, re-solve, repeat.
import { setup, smoothStress } from './analyse.js';
import { density } from './voxel.js';
import { elementStress } from './fem.js';
import { layerIndex, plasticIndex, breakLoad } from './strength.js';
import { surfaceNets } from './mesh.js';

export function reinforce(mesh, g, { holds, load, dir, up, shell, E0, S, rhoMat, onProgress, budgets = [.03, .07, .13, .22, .35], uniform = [.3, .5, .75] }) {
  const total = budgets.length + uniform.length + 2; let done = 0;
  const vol = g.h ** 3 * 1e-3 * rhoMat, grams = rho => { let m = 0; for (let i = 0; i < rho.length; i++) m += g.frac[i] * rho[i]; return m * vol; };
  const solve = rho => {
    const { solver, L, push, near } = setup(mesh, g, holds, load, rho, E0), f = new Float64Array(L.n * 3);
    for (const i of push) for (let k = 0; k < 3; k++) f[i * 3 + k] = dir[k] / push.length;
    const r = solver.solve(f, { tol: 1e-4, maxIter: 250 }), st = smoothStress(L, g, elementStress(L, r.u, E0, g.h), 6);
    const use = new Uint8Array(L.count); for (let e = 0; e < L.count; e++) use[e] = !near[e] && g.frac[L.cell[e]] >= .4 ? 1 : 0;
    onProgress?.(++done / total); return { L, st, use, ...breakLoad(st, up, S, use) };
  };
  const base = density(g, up, shell), first = solve(base), points = [{ kind: 'base', load: first.load, grams: grams(base), zone: null }];
  let room = 0; for (let i = 0; i < base.length; i++) if (base[i] < .995) room += g.frac[i] * (1 - base[i]);
  const rho = Float32Array.from(base), zone = new Uint8Array(base.length); let cur = first, spent = 0;
  for (const b of budgets) {
    const { L, st } = cur, idx = new Float32Array(L.count), s = [0, 0, 0, 0, 0, 0], order = [];
    for (let e = 0; e < L.count; e++) { for (let j = 0; j < 6; j++) s[j] = st[e * 6 + j]; idx[e] = Math.max(layerIndex(s, up, S), plasticIndex(s, S)); order.push(e); }
    order.sort((a, c) => idx[c] - idx[a]);
    for (const e of order) { if (spent >= b * room) break; const c = L.cell[e]; if (zone[c]) continue; zone[c] = 1; if (rho[c] < .995) { spent += g.frac[c] * (1 - rho[c]); rho[c] = 1; } }
    cur = solve(rho); points.push({ kind: 'zone', load: cur.load, grams: grams(rho), zone: Uint8Array.from(zone) });
  }
  for (const q of uniform) { if (q <= shell.infill + .02) { done++; continue; } const r = density(g, up, { ...shell, infill: q }), v = solve(r); points.push({ kind: 'fill', infill: q, load: v.load, grams: grams(r) }); }
  const full = density(g, up, { ...shell, infill: 1 }), v = solve(full); points.push({ kind: 'fill', infill: 1, load: v.load, grams: grams(full) });
  return { points, pick: choose(points) };
}
/** Lightest zone that reaches 90 % of the best zone's gain. */
export function choose(points) {
  const base = points[0].load, z = points.map((p, i) => [p, i]).filter(([p]) => p.kind === 'zone'), top = Math.max(...z.map(([p]) => p.load));
  if (top <= base * 1.03) return -1;
  return z.find(([p]) => p.load - base >= .9 * (top - base))[1];
}

/** A closed blob around the marked cells, for use as a modifier in a slicer. */
export function zoneMesh(g, zone) {
  const { nx, ny, nz, h, o } = g, b = new Float32Array(zone.length), nb = [1, -1, nx, -nx, nx * ny, -nx * ny];
  for (let i = 0; i < zone.length; i++) { let v = zone[i] * 2, w = 2; for (const d of nb) if (i + d >= 0 && i + d < zone.length) { v += zone[i + d]; w++; } b[i] = v / w; }
  const f = (x, y, z) => {
    x = (x - o[0]) / h - .5; y = (y - o[1]) / h - .5; z = (z - o[2]) / h - .5; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k; let s = 0;
    for (let c = 0; c < 8; c++) { const X = i + (c & 1), Y = j + (c >> 1 & 1), Z = k + (c >> 2); if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue; s += b[X + nx * (Y + ny * Z)] * (c & 1 ? u : 1 - u) * (c >> 1 & 1 ? v : 1 - v) * (c >> 2 ? w : 1 - w); }
    return .25 - s;
  };
  return surfaceNets(f, o.map(v => v - 2.5 * h), [o[0] + (nx + 2) * h, o[1] + (ny + 2) * h, o[2] + (nz + 2) * h], h);
}
