import test from 'node:test';
import assert from 'node:assert/strict';
import { createSolver, elementStress } from '../src/core/fem.js';
import { parseSTL, writeSTL, surfaceNets, volume, openEdges, bounds, toBed, transform, flatDirections } from '../src/core/mesh.js';
import { voxelise, density } from '../src/core/voxel.js';
import { principal, layerIndex, breakLoad, sweeper, strengths, MATERIALS, sphere, combine } from '../src/core/strength.js';
import { analyse, splitPieces } from '../src/core/analyse.js';
import { reinforce, zoneMesh } from '../src/core/reinforce.js';
import { PARTS, buildPart, box, extrudeOutline } from '../src/core/parts.js';
import { traceImage, simplify } from '../src/core/trace.js';
import { learn, stripStress, stripGrams, KEEP } from '../src/core/printer.js';
import { css } from '../src/core/tint.js';

const near = (a, b, t, m) => assert.ok(Math.abs(a - b) <= t, `${m || ''} ${a} vs ${b} (±${t})`);
const cube = () => surfaceNets((x, y, z) => box(x, y, z, [0, 0, 0], [10, 10, 10]), [-2, -2, -2], [12, 12, 12], 1);

test('patch test: uniform tension gives uniform stress and σ/E', () => {
  const g = { nx: 6, ny: 6, nz: 6, h: 1 }, E = new Float64Array(216).fill(1000), s = createSolver(g, E, i => i % 7 === 0, 0), L = s.level, f = new Float64Array(L.n * 3);
  for (let i = 0; i < L.n; i++) { const q = L.grid[i], y = (q / 7 | 0) % 7, z = q / 49 | 0; if (q % 7 === 6) f[i * 3] = (y % 6 ? 1 : .5) * (z % 6 ? 1 : .5); }
  const r = s.solve(f, { tol: 1e-10 }), st = elementStress(L, r.u, 1000, 1, 0);
  for (let e = 0; e < L.count; e++) near(st[e * 6], 1, 1e-4);
});
test('cantilever deflection matches Timoshenko beam theory within 3 %', () => {
  const nx = 60, n = 6, g = { nx, ny: n, nz: n, h: 1 }, s = createSolver(g, new Float64Array(nx * n * n).fill(2300), i => i % (nx + 1) === 0), L = s.level, f = new Float64Array(L.n * 3), tip = [];
  for (let i = 0; i < L.n; i++) if (L.grid[i] % (nx + 1) === nx) tip.push(i); for (const i of tip) f[i * 3 + 2] = 10 / tip.length;
  const { u } = s.solve(f), w = tip.reduce((a, i) => a + u[i * 3 + 2], 0) / tip.length, I = n ** 4 / 12, th = 10 * nx ** 3 / (3 * 2300 * I) + 10 * nx / (5 / 6 * 2300 / 2.7 * n * n);
  near(w / th, 1, .03);
});
test('a part held nowhere is refused', () => { assert.throws(() => createSolver({ nx: 2, ny: 2, nz: 2, h: 1 }, new Float64Array(8).fill(1), () => false), /NOT_HELD/); });
test('principal stresses', () => { const p = principal(3, 1, 2, 0, 0, 0); near(p[0], 3, 1e-9); near(p[1], 2, 1e-9); near(p[2], 1, 1e-9); const q = principal(0, 0, 0, 5, 0, 0); near(q[0], 5, 1e-9); near(q[2], -5, 1e-9); });
test('layer index: pure peel, pure shear, squash', () => {
  const S = strengths(MATERIALS.pla);
  near(layerIndex([0, 0, S.z, 0, 0, 0], [0, 0, 1], S), 1, 1e-9); near(layerIndex([0, 0, 0, 0, S.s, 0], [0, 0, 1], S), 1, 1e-9);
  assert.equal(layerIndex([0, 0, -50, 0, 0, 0], [0, 0, 1], S), 0); assert.equal(layerIndex([50, 0, 0, 0, 0, 0], [0, 0, 1], S), 0);
});
test('pulling along the layers is stronger than across, never the reverse', () => {
  const S = strengths(MATERIALS.pla), st = Float32Array.from([1, 0, 0, 0, 0, 0]), f = sweeper(st, S); let last = 0;
  for (let d = 90; d >= 0; d -= 5) { const a = d * Math.PI / 180, l = f([Math.sin(a), 0, Math.cos(a)]).load; if (d <= 40) assert.ok(l >= last - 1e-9); last = l; }
  near(f([1, 0, 0]).load, S.z, 1e-4); near(f([0, 0, 1]).load, S.xy, 1e-4);
});
test('fast sweep agrees with the plain loop in every direction', () => {
  let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647 - .5, st = Float32Array.from({ length: 6000 }, rnd), S = strengths(MATERIALS.petg), f = sweeper(st, S);
  for (const n of sphere(60)) { const a = f(n), b = breakLoad(st, n, S); near(a.load, b.load, 1e-6); assert.equal(a.at, b.at); }
});
test('voxel volume equals mesh volume', () => { const m = cube(), g = voxelise(m, [0, 0, 0], [10, 10, 10], .7); let v = 0; for (const f of g.frac) v += f; near(v * .343 / volume(m), 1, .01); });
test('walls are solid, the core is infill', () => { const g = voxelise(cube(), [0, 0, 0], [10, 10, 10], 1), r = density(g, [0, 0, 1], { wall: 1.2, skin: 1, infill: .2 }), at = (x, y, z) => r[x + 1 + g.nx * (y + 1 + g.ny * (z + 1))]; near(at(5, 5, 5), .2, 1e-6); near(at(0, 5, 5), 1, 1e-6); near(at(5, 5, 9), 1, 1e-6); });
test('STL round trip, binary and text', () => {
  const m = cube(), b = parseSTL(writeSTL(m)); near(volume(b), volume(m), .5); assert.equal(openEdges(b), 0);
  const t = parseSTL(new TextEncoder().encode('solid a\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid').buffer); assert.equal(t.idx.length, 3);
  assert.throws(() => parseSTL(new TextEncoder().encode('hello, this is not a model').buffer), /STL/);
});
test('built-in parts are closed solids', () => { for (const p of PARTS) { const m = buildPart(p); assert.ok(volume(m) > 5000, p.id); assert.ok(openEdges(m) / m.idx.length < .002, `${p.id} ${openEdges(m)}`); } });
test('turning a part puts the chosen side down', () => { const n = [.6, 0, .8], R = toBed(n), z = [0, 1, 2].map(r => R[r * 3] * n[0] + R[r * 3 + 1] * n[1] + R[r * 3 + 2] * n[2]); near(z[2], 1, 1e-9); near(z[0], 0, 1e-9); const b = bounds(transform(cube(), R)); near(b.lo[2], 0, 1e-5); });
test('a cube has six ways to sit flat', () => { assert.equal(flatDirections(cube()).length, 6); });
const hook = PARTS[0], hm = buildPart(hook), ha = analyse(hm, { holds: hook.holds, load: hook.load, target: 7000 });
test('coat hook: on its side beats on its back by at least half again', () => {
  const S = strengths(MATERIALS.pla), st = combine(ha.S, hook.dir), back = breakLoad(st, [1, 0, 0], S, ha.use), side = breakLoad(st, [0, 1, 0], S, ha.use);
  assert.equal(back.mode, 'layer'); assert.ok(side.load > back.load * 1.5, `${side.load} ${back.load}`);
  const p = splitPieces(ha, back.at, [1, 0, 0], ha.node.filter((_, i) => ha.U[i * 9] === 0 && ha.U[i * 9 + 8] === 0)); assert.ok(p.apart); assert.ok(p.side.includes(1) && p.side.includes(2));
});
test('loads mix linearly: a slanted pull is the sum of its parts', () => { const a = combine(ha.S, [0, 0, -1]), b = combine(ha.S, [1, 0, 0]), c = combine(ha.S, [.6, 0, -.8]); for (let i = 0; i < a.length; i += 997) near(c[i], .6 * b[i] + .8 * a[i], 1e-6); });
test('targeted plastic is stronger than the hollow print and lighter than solid', () => {
  const S = strengths(MATERIALS.pla), r = reinforce(hm, ha.grid, { holds: hook.holds, load: hook.load, dir: hook.dir, up: [0, 1, 0], shell: { wall: .8, skin: .8, infill: .15 }, E0: 2300, S, rhoMat: 1.24, budgets: [.1, .3], uniform: [] });
  const p = r.points; assert.ok(r.pick > 0); assert.ok(p[r.pick].load > p[0].load * 1.1); assert.ok(p[r.pick].grams < p.at(-1).grams); const z = zoneMesh(ha.grid, p[r.pick].zone); assert.ok(volume(z) > 0); assert.equal(openEdges(z) / z.idx.length < .02, true);
});
test('trace: a disc with a hole on paper', () => {
  const w = 300, h = 240, d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { const r = Math.hypot(i % w - 150, (i / w | 0) - 120), v = r < 80 && r > 25 ? 50 : 235; d.set([v, v, v, 255], i * 4); }
  const t = traceImage(d, w, h); assert.equal(t.holes.length, 1); const A = p => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2); near(A(t.outline) / (Math.PI * 6400), 1, .02); near(A(t.holes[0]) / (Math.PI * 625), 1, .05);
});
test('trace: the crack slider joins two halves', () => {
  const w = 200, h = 100, d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { const x = i % w, y = i / w | 0, v = y > 30 && y < 70 && x > 20 && x < 180 && Math.abs(x - 100) > 3 ? 40 : 230; d.set([v, v, v, 255], i * 4); }
  assert.equal(traceImage(d, w, h).pieces, 2); assert.equal(traceImage(d, w, h, { gap: 6 }).pieces, 1);
});
test('outline becomes a closed solid of the right volume', () => { const m = extrudeOutline([[0, 0], [10, 0], [10, 10], [0, 10]], [], 3, () => [[0, 1, 2], [0, 2, 3]]); near(volume(m), 300, 1e-3); assert.equal(openEdges(m), 0); });
test('simplify keeps corners', () => { const p = []; for (let i = 0; i < 10; i++) p.push([i, 0]); for (let i = 0; i < 10; i++) p.push([10, i]); for (let i = 10; i > 0; i--) p.push([i, 10]); for (let i = 10; i > 0; i--) p.push([0, i]); assert.equal(simplify(p, .1).length, 4); });
test('printer learning moves toward the test and narrows, and never trusts one strip fully', () => {
  const z = MATERIALS.pla.z, g = stripGrams(40); near(stripStress(g), 40, 1e-9); const a = learn(z, []), b = learn(z, [g]), c = learn(z, [g, g, g]); near(a.range[1], z[1], 1e-9);
  assert.ok(b.range[1] > a.range[1] && c.range[1] > b.range[1] && c.range[1] < 40 * KEEP); assert.ok(c.range[2] / c.range[0] < a.range[2] / a.range[0]);
});
test('tint colours: rest is magenta, pull is blue, squash is yellow', () => { const h = s => css(s).match(/\w\w/g).map(v => parseInt(v, 16)); const [r, g, b] = h(0); assert.ok(r > g && b > g); const p = h(.8); assert.ok(p[2] > p[0]); const q = h(-.9); assert.ok(q[0] > q[2]); });
import { pack, unpack } from '../src/core/pack.js';
test('saved solutions survive packing', () => { const b = unpack(pack(ha).buffer), S = strengths(MATERIALS.pla), f = a => breakLoad(combine(a.S, hook.dir), [1, 0, 0], S, a.use).load; near(f(b) / f(ha), 1, 1e-3); assert.equal(b.grid.nx, ha.grid.nx); });
