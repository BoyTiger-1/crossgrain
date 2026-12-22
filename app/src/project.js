// The part being worked on, its solution, saving and sharing.
import { PARTS, buildPart } from './core/parts.js';
import { MATERIALS, strengths, combine, breakLoad, G } from './core/strength.js';
import { shellOf, EVERYDAY, MISS } from './core/defaults.js';
import { unpack } from './core/pack.js';
import { toVertices } from './core/field.js';
import { learn } from './core/printer.js';

const memo = new Map();
export const sampleMesh = id => { if (!memo.has(id)) memo.set(id, buildPart(PARTS.find(p => p.id === id))); return memo.get(id); };
export const sample = id => PARTS.find(p => p.id === id);
export function fromSample(id) { const p = sample(id); return { id: 'sample-' + id, sample: id, name: p.name, mesh: sampleMesh(id), holds: p.holds, load: p.load, dir: p.dir, up: p.up, mat: 'pla', walls: 3, infill: 15, want: 5, zone: null }; }
export const fromMesh = (mesh, name) => ({ id: 'p' + Date.now().toString(36), name, mesh, holds: [], load: null, dir: [0, 0, -1], up: [0, 0, 1], mat: 'pla', walls: 3, infill: 15, want: 5, zone: null });

// Worker with one job at a time; a newer job of the same kind replaces a waiting one.
let worker, seq = 0; const wait = new Map();
const boot = () => { worker = new Worker(new URL('./core/worker.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data }) => { const w = wait.get(data.id); if (!w) return; if (data.progress !== undefined) return w.onProgress?.(data.progress); wait.delete(data.id); data.error ? w.no(new Error(data.error)) : w.yes(data.out); }; };
export function run(job, args, onProgress) { if (!worker) boot(); const id = ++seq; return new Promise((yes, no) => { wait.set(id, { yes, no, onProgress }); worker.postMessage({ id, job, args }); }); }
export function cancelAll() { if (!wait.size) return; worker.terminate(); wait.forEach(w => w.no(new Error('CANCELLED'))); wait.clear(); boot(); }

const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-4);
export const keyOf = p => JSON.stringify([p.id, p.holds, p.load, p.walls, p.infill, p.up.map(v => +v.toFixed(3))]);
const cache = new Map();
export const cached = p => cache.get(keyOf(p));
export async function solve(p, onProgress) {
  const key = keyOf(p); if (cache.has(key)) return cache.get(key);
  let sol; const s = p.sample && sample(p.sample);
  if (s && p.holds === s.holds && p.load === s.load && p.walls === 3 && p.infill === 15) {
    const i = s.poses.findIndex(q => near(q[1], p.up));
    if (i >= 0 && (p.sample === 'hook' || near(s.up, p.up))) try { const r = await fetch(`solved/${p.sample}-${i}.bin`); if (r.ok) { const a = unpack(await r.arrayBuffer()); sol = { a, v: toVertices(p.mesh, a) }; } } catch { /* fall through and solve here */ }
  }
  if (!sol) sol = await run('analyse', { mesh: p.mesh, key, opts: { holds: p.holds, load: p.load, up: p.up, shell: shellOf(p.walls, p.infill), target: 14000, tol: 1e-4 } }, onProgress);
  sol.key = key; if (cache.size > 7) cache.delete(cache.keys().next().value); cache.set(key, sol); return sol;
}

export const settings = { get() { try { return { tests: {}, unit: 'kg', ...JSON.parse(localStorage.getItem('crossgrain') || '{}') }; } catch { return { tests: {}, unit: 'kg' }; } }, set(o) { try { localStorage.setItem('crossgrain', JSON.stringify({ ...settings.get(), ...o })); } catch { /* private window */ } } };
export const bondOf = mat => { const t = settings.get().tests[mat] || []; return { ...learn(MATERIALS[mat].z, t), n: t.length }; };
export const strengthOf = (p, i = 1) => strengths(MATERIALS[p.mat], bondOf(p.mat).range[i]);
export function verdict(p, sol, dir = p.dir) {
  const st = combine(sol.a.S, dir), b = [0, 1, 2].map(i => breakLoad(st, p.up, strengthOf(p, i), sol.a.use)), kg = b[1].load / G;
  return { ...b[1], kg, low: b[0].load / G / MISS, high: b[2].load / G * MISS, everyday: kg * EVERYDAY, grams: sol.a.plastic * MATERIALS[p.mat].rho / 1000, st };
}
export const fmt = kg => { if (!Number.isFinite(kg)) return '–'; const lb = settings.get().unit === 'lb', v = lb ? kg * 2.20462 : kg; return (v >= 100 ? Math.round(v) : v >= 1 ? v.toFixed(1) : v.toFixed(2)) + ' ' + (lb ? 'lb' : 'kg'); };

// Saved parts live in IndexedDB on this device only.
const db = () => new Promise((yes, no) => { const r = indexedDB.open('crossgrain', 1); r.onupgradeneeded = () => r.result.createObjectStore('parts', { keyPath: 'id' }); r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, f) => { const d = await db(); return new Promise((yes, no) => { const t = d.transaction('parts', mode), q = f(t.objectStore('parts')); t.oncomplete = () => { d.close(); yes(q.result); }; t.onerror = () => no(t.error); }); };
export const shelf = { all: () => tx('readonly', s => s.getAll()), put: p => tx('readwrite', s => s.put(p)), del: id => tx('readwrite', s => s.delete(id)) };
export const plain = p => ({ ...p, mesh: p.sample ? null : p.mesh, zone: null });
export const revive = p => { if (!p.sample) return p; const s = sample(p.sample), q = { ...p, mesh: sampleMesh(p.sample) }; if (JSON.stringify(p.holds) === JSON.stringify(s.holds)) q.holds = s.holds; if (JSON.stringify(p.load) === JSON.stringify(s.load)) q.load = s.load; return q; };

export const toFile = p => JSON.stringify({ app: 'crossgrain', v: 1, ...plain(p), mesh: p.sample ? null : { pos: Array.from(p.mesh.pos, v => +v.toFixed(3)), idx: Array.from(p.mesh.idx) } });
export function fromFile(text) {
  const o = JSON.parse(text), num = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite), patch = q => q && num(q.p, 3) && Number.isFinite(q.r) && (!q.n || num(q.n, 3));
  if (o.app !== 'crossgrain' || !num(o.up, 3) || !num(o.dir, 3) || !Array.isArray(o.holds) || !o.holds.every(patch) || (o.load && !patch(o.load)) || !MATERIALS[o.mat]) throw new Error('This is not a Crossgrain part file.');
  if (o.sample ? !sample(o.sample) : !(o.mesh && o.mesh.pos.every(Number.isFinite) && o.mesh.idx.every(i => Number.isInteger(i) && i >= 0 && i < o.mesh.pos.length / 3))) throw new Error('This part file is damaged.');
  const p = { id: 'p' + Date.now().toString(36), sample: o.sample || undefined, name: String(o.name).slice(0, 60), holds: o.holds, load: o.load, dir: o.dir, up: o.up, mat: o.mat, walls: Math.min(12, Math.max(1, +o.walls || 3)), infill: Math.min(100, Math.max(0, +o.infill || 0)), want: +o.want || 5, zone: null };
  return revive({ ...p, mesh: o.sample ? null : { pos: Float32Array.from(o.mesh.pos), idx: Uint32Array.from(o.mesh.idx) } });
}
export const toLink = p => p.sample ? location.origin + location.pathname + '#/load?p=' + encodeURIComponent(btoa(toFile({ ...p, name: p.name.replace(/[^\x20-\x7e]/g, '') }))) : null;
