// Every number on the Proof page comes from here. Run: npm run validate
import { writeFileSync, mkdirSync } from 'node:fs';
import { createSolver, elementStress } from '../src/core/fem.js';
import { surfaceNets, volume } from '../src/core/mesh.js';
import { pegSdf, PARTS } from '../src/core/parts.js';
import { analyse } from '../src/core/analyse.js';
import { combine, breakLoad, layerIndex, plasticIndex, SHEAR, COMPRESS } from '../src/core/strength.js';

const out = { made: new Date().toISOString().slice(0, 10) }, r3 = v => +v.toPrecision(4);

// 1. Cantilever against Timoshenko beam theory.
out.beam = [2, 3, 4, 6, 8, 12].map(n => {
  const L = 60, b = 12, h = b / n, nx = L / h, g = { nx, ny: n, nz: n, h }, E = 2300, s = createSolver(g, new Float64Array(nx * n * n).fill(E), i => i % (nx + 1) === 0), V = s.level, f = new Float64Array(V.n * 3), tip = [];
  for (let i = 0; i < V.n; i++) if (V.grid[i] % (nx + 1) === nx) tip.push(i); for (const i of tip) f[i * 3 + 2] = 10 / tip.length;
  const { u, iterations } = s.solve(f), w = tip.reduce((a, i) => a + u[i * 3 + 2], 0) / tip.length, I = b ** 4 / 12, th = 10 * L ** 3 / (3 * E * I) + 10 * L / (5 / 6 * E / 2.7 * b * b);
  const st = elementStress(V, u, E, h); let m = 0; const col = nx / 2 | 0; for (let e = 0; e < V.count; e++) if (V.cell[e] % nx === col) m = Math.max(m, Math.abs(st[e * 6]));
  const x = (col + .5) * h, y = b / 2 - h / 2; return { cells: n, deflection: r3(w / th), stress: r3(m / (10 * (L - x) * y / I)), iterations };
});

// 2. Plate with a round hole under tension: peak stress against Kirsch (3) with Howland's finite-width correction.
out.hole = [4, 6, 8, 12].map(n => {
  const D = 10, W = 60, Ln = 80, h = D / n, nx = Math.round(Ln / h), ny = Math.round(W / h), nz = 2, E = 2300, frac = new Float64Array(nx * ny * nz);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { let c = 0; for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) if (Math.hypot((x + (a + .5) / 8) * h - Ln / 2, (y + (b + .5) / 8) * h - W / 2) > D / 2) c++; const v = c / 64; frac[x + nx * (y + ny * z)] = v < .08 ? 0 : v * E; }
  const g = { nx, ny, nz, h }, s = createSolver(g, frac, i => i % (nx + 1) === 0, .3), V = s.level, f = new Float64Array(V.n * 3); // sides free
  for (let i = 0; i < V.n; i++) { const q = V.grid[i], x = q % (nx + 1), y = (q / (nx + 1) | 0) % (ny + 1), z = q / ((nx + 1) * (ny + 1)) | 0; if (x === nx) f[i * 3] = h * h * (y % ny ? 1 : .5) * (z % nz ? 1 : .5); }
  const { u } = s.solve(f), st = elementStress(V, u, E, h, .3); let m = 0; for (let e = 0; e < V.count; e++) if (frac[V.cell[e]] > .4 * E) m = Math.max(m, st[e * 6]);
  const k = D / W, kg = (2 + .284 * (1 - k) - .6 * (1 - k) ** 2 + 1.32 * (1 - k) ** 3) / (1 - k), a = D / 2; return { across: n, peak: r3(m), theory: r3(kg), atSample: r3(kg * (2 + (a / (a + h / 2)) ** 2 + 3 * (a / (a + h / 2)) ** 4) / 6) };
});

// 3. Tension at an angle to the layers. Only the 0 and 90 degree strengths go in. Vanaei et al. 2023 (CC BY).
const va = { source: 'Vanaei et al. 2023', across: 20, along: 65, measured: [[0, 20], [30, 25], [45, 30], [60, 50], [90, 65]] };
const pred = (deg, z, xy) => { const a = deg * Math.PI / 180, S = { z, xy, s: z * SHEAR, c: xy * COMPRESS }, st = [1, 0, 0, 0, 0, 0], n = [Math.cos(a), 0, Math.sin(a)]; return 1 / Math.max(layerIndex(st, n, S), plasticIndex(st, S)); };
out.angle = { ...va, rows: va.measured.map(([d, m]) => ({ deg: d, measured: m, predicted: r3(pred(d, va.across, va.along)) })), curve: Array.from({ length: 46 }, (_, i) => [i * 2, r3(pred(i * 2, va.across, va.along))]) };

// 4. Whole parts. Kuznetsov et al. 2019 broke a peg on a plate in 16 builds, five of each (CC BY).
// Layer bond is NOT fitted: 50.5 MPa is the same lab's own bend test of the same filament, nozzle and layer height (2018, code N6L3).
const builds = [[1.2, .6, .2], [1.2, .6, .6], [1.2, 1.2, .2], [1.2, 1.2, .6], [2.4, .6, .2], [2.4, .6, .6], [2.4, 1.2, .2], [2.4, 1.2, .6]];
const loads = [[187, 365, 275, 462, 201, 357, 290, 483], [508, 648, 506, 650, 620, 896, 644, 906]], sd = [[13, 24, 18, 24, 28, 23, 28, 27], [30, 12, 36, 28, 36, 38, 45, 52]], mass = [[17.6, 33.4, 21, 34.9, 22.1, 35.6, 24.8, 36.9], [20, 34.1, 21.3, 35.4, 23.6, 35.9, 24.9, 37.2]];
const peg = PARTS.find(p => p.id === 'peg'), S = { z: 50.5, s: 50.5 * SHEAR, xy: 75, c: 75 * COMPRESS };
out.peg = { bond: 50.5, rows: [] };
[0, 6].forEach((fillet, k) => {
  const m = surfaceNets(pegSdf(fillet), [-32, -32, -2], [32, 32, 62], 1);
  builds.forEach(([wall, skin, infill], i) => {
    const a = analyse(m, { holds: peg.holds, load: peg.load, shell: { wall, skin, infill }, h: 1.2 }), b = breakLoad(combine(a.S, [-1, 0, 0]), [0, 0, 1], S, a.use), g = a.grid;
    out.peg.rows.push({ fillet, wall, skin, infill, measured: loads[k][i], sd: sd[k][i], predicted: Math.round(b.load), height: r3(g.o[2] + ((a.cell[b.at] / (g.nx * g.ny) | 0) + .5) * g.h), grams: r3(a.plastic * 1.24e-3), weighed: mass[k][i] });
    console.log(out.peg.rows.at(-1));
  });
});
const R = out.peg.rows, lr = R.map(r => Math.log(r.predicted / r.measured)), mean = a => a.reduce((s, v) => s + v, 0) / a.length, rank = a => { const s = [...a].sort((x, y) => x - y); return a.map(v => s.indexOf(v)); };
const rho = (a, b) => { const x = rank(a), y = rank(b), mx = mean(x), my = mean(y); return x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / Math.sqrt(x.reduce((s, v) => s + (v - mx) ** 2, 0) * y.reduce((s, v) => s + (v - my) ** 2, 0)); };
out.peg.stats = { bias: r3(Math.exp(mean(lr))), typicalFactor: r3(Math.exp(mean(lr.map(Math.abs)))), worst: r3(Math.exp(Math.max(...lr.map(Math.abs)))), within1_5: lr.filter(v => Math.abs(v) < Math.log(1.5)).length, within2: lr.filter(v => Math.abs(v) < Math.log(2)).length, rank: r3(rho(R.map(r => r.measured), R.map(r => r.predicted))), over: lr.filter(v => v > 0).length, worstOver: r3(Math.exp(Math.max(...lr))) };

// 5. Does the answer move when the grid gets finer?
const hook = PARTS[0], { buildPart } = await import('../src/core/parts.js'), hm = buildPart(hook), P = { z: 25, s: 25 * SHEAR, xy: 50.8, c: 50.8 * COMPRESS };
out.grid = [4000, 8000, 15000, 30000, 60000].map(target => { const a = analyse(hm, { holds: hook.holds, load: hook.load, target }), st = combine(a.S, hook.dir); return { cells: a.cell.length, h: r3(a.grid.h), back: r3(breakLoad(st, [1, 0, 0], P, a.use).load / 9.80665), side: r3(breakLoad(st, [0, 1, 0], P, a.use).load / 9.80665) }; });
// 6. Lying versus standing, same hook, against CNC Kitchen's ratio (their hook shape is not published, so only the ratio is compared).
out.ratio = { measured: { PLA: [73, 40], PETG: [55, 25], ASA: [57, 17] } };
mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true });
writeFileSync(new URL('../src/data/proof.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ beam: out.beam, hole: out.hole, angle: out.angle.rows, stats: out.peg.stats, grid: out.grid }, null, 1));
