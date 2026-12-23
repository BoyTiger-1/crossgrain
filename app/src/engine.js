// From a part on the bench to an answer: solving, the summary memory, advice, and this printer's own strength.
import { PARTS } from './core/parts.js';
import { MATERIALS, strengths, combine, breakLoad, G } from './core/strength.js';
import { shellOf, EVERYDAY, MISS } from './core/defaults.js';
import { unpack } from './core/pack.js';
import { toVertices } from './core/field.js';
import { bondFrom } from './core/calibrate.js';
import { rate, summarise } from './core/summary.js';
import { decide, canon } from './core/advice.js';
import { minutes, timeScale } from './core/estimate.js';
import LADDER from './data/ladder.json';
import { shop } from './shop.js';

export const sample = id => PARTS.find(p => p.id === id);
const base = () => ({ printer: shop.printer(shop.doc.prefs.printer).id, filament: shop.filament(shop.doc.prefs.filament).id, walls: 3, infill: 15, zoned: null, want: 3, risk: 'drop', what: '' });
export async function fromSample(id) { const s = sample(id); return withMat({ ...base(), key: id, sample: id, name: s.name, mesh: await shop.shape(id), holds: s.holds, load: s.load, dir: s.dir, up: s.up }); }
export async function fromMesh(mesh, name) { const key = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); await shop.keepShape(key, mesh); return withMat({ ...base(), key, name, mesh, holds: [], load: null, dir: [0, 0, -1], up: [0, 0, 1] }); }
export const withMat = p => { p.mat = shop.filament(p.filament).mat; p.color = shop.filament(p.filament).color; return p; };
const KEEP = ['key', 'sample', 'name', 'holds', 'load', 'dir', 'up', 'walls', 'infill', 'zoned', 'printer', 'filament', 'want', 'risk', 'what', 'guessed', 'part', 'job'];
export const plain = p => JSON.parse(JSON.stringify(Object.fromEntries(KEEP.filter(k => p[k] !== undefined).map(k => [k, p[k]]))));
export async function revive(o) { const p = withMat({ ...base(), ...JSON.parse(JSON.stringify(o)) }); p.mesh = await shop.shape(p.key); return p; }

// Worker with one job at a time.
let worker, seq = 0; const wait = new Map();
const boot = () => { worker = new Worker(new URL('./core/worker.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data }) => { const w = wait.get(data.id); if (!w) return; if (data.progress !== undefined) return w.onProgress?.(data.progress); wait.delete(data.id); data.error ? w.no(new Error(data.error)) : w.yes(data.out); }; };
export function run(job, args, onProgress) { if (!worker) boot(); const id = ++seq; return new Promise((yes, no) => { wait.set(id, { yes, no, onProgress }); worker.postMessage({ id, job, args }); }); }
export function cancelAll() { if (!wait.size) return; worker.terminate(); wait.forEach(w => w.no(new Error('CANCELLED'))); wait.clear(); boot(); }

const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-4), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const stock = p => { const s = p.sample && sample(p.sample); return s && same(p.holds, s.holds) && same(p.load, s.load); };
const mark = p => { let h = 5381; for (const c of JSON.stringify([p.holds, p.load, p.dir.map(v => +v.toFixed(3))])) h = Math.imul(h, 33) ^ c.charCodeAt(0); return (h >>> 0).toString(36); };
export const sumKey = p => [stock(p) && near(p.dir, sample(p.sample).dir) ? p.sample : p.key + ':' + mark(p), canon(p.up), p.walls, p.infill].join('|');
export const getSum = p => p.zoned || LADDER[sumKey(p)] || shop.doc.sums[sumKey(p)] || null;
function keepSum(k, s) { const m = shop.doc.sums; m[k] = s; const all = Object.keys(m); if (all.length > 600) for (const q of all.slice(0, 100)) delete m[q]; shop.save(); }
const optsOf = p => ({ holds: p.holds, load: p.load, up: p.up, shell: shellOf(p.walls, p.infill), target: 14000, tol: 1e-4 });
export async function needSum(p, onProgress) { const g = getSum(p); if (g) return g; const s = await run('sum', { mesh: p.mesh, dir: p.dir, opts: optsOf(p) }, onProgress); keepSum(sumKey(p), s); return s; }

/** The same solve answers any pull direction, so a new direction only needs a new summary. */
export function sumFrom(p, sol) { if (!p.zoned && !getSum(p)) keepSum(sumKey(p), summarise(p.mesh, sol.a, { dir: p.dir, up: p.up })); }
const fieldKey = p => JSON.stringify([p.key, p.holds, p.load, p.walls, p.infill, p.up.map(v => +v.toFixed(3))]), cache = new Map();
/** The full stress field, for drawing and pulling. */
export async function solve(p, onProgress) {
  const key = fieldKey(p); if (cache.has(key)) return cache.get(key); let sol;
  if (stock(p) && p.walls === 3 && p.infill === 15) {
    const s = sample(p.sample), i = s.poses.findIndex(q => near(q[1], p.up)), have = p.sample === 'hook' || (i >= 0 && near(s.up, p.up));
    if (i >= 0 && have) try { const r = await fetch(`solved/${p.sample}-${i}.bin`); if (r.ok) { const a = unpack(await r.arrayBuffer()); sol = { a, v: toVertices(p.mesh, a) }; } } catch { /* solve it here instead */ }
  }
  if (!sol) sol = await run('analyse', { mesh: p.mesh, key, dir: p.dir, opts: optsOf(p) }, onProgress);
  if (sol.sum && !p.zoned) keepSum(sumKey(p), sol.sum); sol.key = key; if (cache.size > 5) cache.delete(cache.keys().next().value); cache.set(key, sol); return sol;
}

export function bondOf(p) { const mine = x => x.printer === p.printer && x.filament === p.filament; return bondFrom(p.mat, shop.doc.strips.filter(mine).map(s => s.grams), shop.doc.breaks.filter(mine)); }
export const strengthOf = (p, i = 1) => strengths(MATERIALS[p.mat], bondOf(p).range[i]);
export function verdict(p, sol, dir = p.dir) {
  const st = combine(sol.a.S, dir), b = [0, 1, 2].map(i => breakLoad(st, p.up, strengthOf(p, i), sol.a.use)), kg = b[1].load / G;
  return { ...b[1], kg, low: b[0].load / G / MISS, high: b[2].load / G * MISS, everyday: kg * EVERYDAY, grams: sol.a.plastic * MATERIALS[p.mat].rho / 1000, st };
}
export const rateOf = p => { const s = getSum(p); return s && rate(s, p.mat, bondOf(p).range); };
export const scaleOf = printer => timeScale(shop.doc.times.filter(t => t.printer === printer));
export const minutesOf = (p, s = getSum(p)) => minutes(s, shop.printer(p.printer), scaleOf(p.printer));
export const ready = p => p.holds.length > 0 && !!p.load;
/** Advice from what is already known; `need` is set when something has to be solved first. */
export const adviseNow = p => decide(p, p.want, p.risk, bondOf(p).range, getSum);
export async function advise(p, onStep) { const q = { ...p }; let n = 0; for (;;) { const r = adviseNow(q); if (!r.need) return r; await needSum(r.need, k => onStep?.(n, k)); onStep?.(++n, 0); } }
export const callOf = j => { const r = adviseNow(withMat({ ...j })); return r.need ? 'unchecked' : r.call; };
/** Take on a suggested way up and settings. */
export function applyFix(p, fix) { p.up = [...fix.up]; p.walls = fix.walls; p.infill = fix.infill; p.zoned = null; return p; }

const UPS = p => (p.sample ? sample(p.sample).poses : []);
/** Which way up, in words. */
export function upName(p, up = p.up) {
  const c = canon(up), q = UPS(p).find(q => near(q[1], up)) || UPS(p).find(q => /side/.test(q[0]) && near(canon(q[1]), c)); if (q) return q[0].toLowerCase();
  if (up[2] > .99) return 'as the file has it'; if (up[2] < -.99) return 'upside down'; return Math.abs(up[2]) < .1 ? 'on its side' : 'tilted';
}
