// Opening files: an STL, one part, one job, or a whole workshop. Everything read from a file is checked before it is used.
import { parseSTL, bounds, openEdges, volume } from './core/mesh.js';
import { MATERIALS } from './core/strength.js';
import { shop, uid, today } from './shop.js';
import { sample, fromMesh, plain, revive } from './engine.js';
import { toast } from './ui.js';

const b64 = a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const un64 = (s, K) => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < u.length; i++) u[i] = t.charCodeAt(i); return new K(u.buffer); };
export const packMesh = m => ({ pos: b64(m.pos), idx: b64(m.idx) });
const fail = t => { throw new Error(t); }, num = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite), clamp = (v, a, b, d) => Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d, text = (v, n) => String(v ?? '').slice(0, n), date = v => /^\d{4}-\d\d-\d\d$/.test(v) ? v : '', id = (v, k) => /^[\w-]{1,40}$/.test(v) ? v : uid(k);
export function unpackMesh(o) { let m; try { m = typeof o.pos === 'string' ? { pos: un64(o.pos, Float32Array), idx: un64(o.idx, Uint32Array) } : { pos: Float32Array.from(o.pos), idx: Uint32Array.from(o.idx) }; } catch { fail('This file is damaged: the shape inside cannot be read.'); } const n = m.pos.length / 3; if (!m.idx.length || m.idx.length % 3 || n % 1 || m.pos.some(v => !Number.isFinite(v)) || m.idx.some(i => i >= n)) fail('This file is damaged: the shape inside cannot be read.'); return m; }

export async function readSTL(f) {
  if (f.size > 40e6) fail('That file is over 40 MB. Simplify the model first.'); const m = parseSTL(await f.arrayBuffer()), s = bounds(m).size;
  if (Math.max(...s) < 5) fail(`This part is only ${Math.max(...s).toFixed(2)} mm long. Was it saved in inches or metres? Export it in millimetres.`); if (openEdges(m) > m.idx.length * .02) fail('This model has holes in its surface, so inside and outside cannot be told apart. Repair it in your slicer and try again.');
  if (volume(m) < 0) for (let i = 0; i < m.idx.length; i += 3) [m.idx[i + 1], m.idx[i + 2]] = [m.idx[i + 2], m.idx[i + 1]]; return { mesh: m, name: f.name.replace(/\.stl$/i, '').slice(0, 60) };
}
const patch = q => q && num(q.p, 3) && Number.isFinite(q.r) && (!q.n || num(q.n, 3));
const three = a => a.map(v => +v);
/** One part's setup, cleaned. Throws a plain message when it cannot be used. */
export function cleanSetup(o) {
  if (!o || !num(o.up, 3) || !num(o.dir, 3) || !(Math.hypot(...o.up) > .5) || !(Math.hypot(...o.dir) > .5) || !Array.isArray(o.holds) || o.holds.length > 8 || !o.holds.every(patch) || (o.load && !patch(o.load))) fail('This is not a Crossgrain file, or it is damaged.'); if (o.sample && !sample(o.sample)) fail('This file uses a sample part that does not exist.');
  const zone = o.zoned && ['cap', 'L', 'P', 'vol', 'height', 'support', 'contact'].every(k => Number.isFinite(o.zoned[k])) ? { cap: o.zoned.cap, L: o.zoned.L, P: o.zoned.P, vol: o.zoned.vol, height: o.zoned.height, support: o.zoned.support, contact: o.zoned.contact, turn: num(o.zoned.turn, 3) ? three(o.zoned.turn) : null, mesh: id(o.zoned.mesh, 'z') } : null, pt = q => ({ p: three(q.p), r: +q.r, ...(q.n ? { n: three(q.n) } : {}) });
  return { key: o.sample ? o.sample : id(o.key, 'm'), ...(o.sample ? { sample: o.sample } : {}), name: text(o.name, 60) || 'Part', holds: o.holds.map(pt), load: o.load ? pt(o.load) : null, dir: three(o.dir), up: three(o.up), walls: Math.round(clamp(o.walls, 1, 12, 3)), infill: clamp(o.infill, 0, 100, 15), zoned: zone, want: clamp(o.want, .001, 5000, 2), risk: o.risk === 'hurt' ? 'hurt' : 'drop', what: text(o.what, 80), ...(o.guessed ? { guessed: true } : {}) };
}
const STATES = ['todo', 'printing', 'done', 'out', 'broke'];
export const cleanJob = o => ({ ...cleanSetup(o), id: id(o.id, 'j'), printer: id(o.printer, 'p'), filament: id(o.filament, 'f'), who: text(o.who, 60), note: text(o.note, 600), qty: Math.round(clamp(o.qty, 1, 999, 1)), due: date(o.due), made: date(o.made) || today(), out: date(o.out), ask: date(o.ask), state: STATES.includes(o.state) ? o.state : 'todo', checks: Object.fromEntries(Object.entries(o.checks || {}).filter(([k, v]) => /^\w{1,12}$/.test(k) && v === true)), took: clamp(o.took, 0, 1e5, 0) });
const cleanPart = o => { const v = (Array.isArray(o.versions) ? o.versions : []).slice(-60).map((v, i) => ({ n: Math.round(clamp(v.n, 1, 1e4, i + 1)), date: date(v.date) || today(), note: text(v.note, 300), setup: cleanSetup({ ...v.setup, key: o.key, sample: o.sample }) })); if (!v.length) fail('This file is damaged: a part has no versions.'); return { id: id(o.id, 'k'), key: o.sample && sample(o.sample) ? o.sample : id(o.key, 'm'), ...(o.sample ? { sample: o.sample } : {}), name: text(o.name, 60) || 'Part', note: text(o.note, 600), made: date(o.made) || today(), versions: v }; };
export function cleanShop(o) {
  const f = shop.fresh(), list = (k, g) => (Array.isArray(o[k]) ? o[k] : []).map(g), col = c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#f4f1e8';
  const d = { ...f, printers: list('printers', p => ({ id: id(p.id, 'p'), name: text(p.name, 40) || 'Printer', flow: clamp(p.flow, 1, 60, 8), layer: clamp(p.layer, .05, 1, .2) })), filaments: list('filaments', p => ({ id: id(p.id, 'f'), name: text(p.name, 40) || 'Filament', mat: MATERIALS[p.mat] ? p.mat : 'pla', color: col(p.color) })),
    strips: list('strips', s => ({ id: id(s.id, 's'), printer: id(s.printer, 'p'), filament: id(s.filament, 'f'), grams: clamp(s.grams, 50, 6000, 900), date: date(s.date) })), times: list('times', t => ({ id: id(t.id, 't'), printer: id(t.printer, 'p'), est: clamp(t.est, .1, 1e5, 60), actual: clamp(t.actual, .1, 1e5, 60), date: date(t.date) })),
    breaks: list('breaks', b => ({ id: id(b.id, 'b'), date: date(b.date), name: text(b.name, 60), printer: id(b.printer, 'p'), filament: id(b.filament, 'f'), kg: clamp(b.kg, .001, 1e4, 1), predicted: clamp(b.predicted, 0, 1e5, 0), bond: clamp(b.bond, 0, 200, 0), mode: b.mode === 'plastic' ? 'plastic' : 'layer', how: ['slow', 'time', 'knock'].includes(b.how) ? b.how : 'time', where: b.where === 'layers' ? 'layers' : 'across', note: text(b.note, 300), job: b.job ? id(b.job, 'j') : '', setup: b.setup ? cleanSetup(b.setup) : null })),
    parts: list('parts', cleanPart), jobs: list('jobs', cleanJob), prefs: { ...f.prefs, unit: o.prefs?.unit === 'lb' ? 'lb' : 'kg' } };
  if (!d.printers.length) d.printers = f.printers; if (!d.filaments.length) d.filaments = f.filaments; d.prefs.printer = d.printers[0].id; d.prefs.filament = d.filaments[0].id; return d;
}
const shapeKeys = d => new Set([...d.parts, ...d.jobs, ...d.breaks.map(b => b.setup).filter(Boolean)].flatMap(p => [!p.sample && p.key, p.zoned?.mesh, ...(p.versions || []).map(v => v.setup.zoned?.mesh)]).filter(Boolean));
const bundle = async keys => { const m = {}; for (const k of keys) try { m[k] = packMesh(await shop.shape(k)); } catch { /* a shape that is already gone */ } return m; };
export async function exportShop() { const { sums, bench, ...d } = shop.doc; void sums; void bench; return JSON.stringify({ app: 'crossgrain', kind: 'shop', v: 2, saved: today(), doc: d, meshes: await bundle(shapeKeys(d)) }); }
export async function exportOne(kind, o) { const { job, part, ...rest } = kind === 'setup' ? plain(o) : o; void job; void part; const keys = shapeKeys({ parts: kind === 'part' ? [o] : [], jobs: kind === 'part' ? [] : [o], breaks: [] }), f = o.filament && shop.filament(o.filament); return JSON.stringify({ app: 'crossgrain', kind, v: 2, saved: today(), item: rest, filament: f ? { name: f.name, mat: f.mat, color: f.color } : undefined, meshes: await bundle(keys) }); }
/** Read any Crossgrain file. Shapes get new names so a file can never replace one already here. */
export async function readFile(str) {
  let o; try { o = JSON.parse(str); } catch { fail('This is not a Crossgrain file.'); } if (o?.app !== 'crossgrain') fail('This is not a Crossgrain file.');
  if (o.v === 1) { const s = cleanSetup({ ...o, key: 'old' }); if (!s.sample) { s.key = uid('m'); await shop.keepShape(s.key, unpackMesh(o.mesh || {})); } return { kind: 'setup', item: s }; }
  const names = {}, meshes = Object.entries(o.meshes || {}); if (meshes.length > 2000) fail('This file is too large.'); for (const [k, m] of meshes) { const mesh = unpackMesh(m); names[k] = uid('m'); await shop.keepShape(names[k], mesh); }
  const re = s => { if (!s) return s; if (!s.sample) { if (!names[s.key]) fail('This file is damaged: a shape is missing.'); s.key = names[s.key]; } if (s.zoned) { if (names[s.zoned.mesh]) s.zoned.mesh = names[s.zoned.mesh]; else s.zoned = null; } s.versions?.forEach(v => { if (!v.setup.sample) v.setup.key = s.key; if (v.setup.zoned) { if (names[v.setup.zoned.mesh]) v.setup.zoned.mesh = names[v.setup.zoned.mesh]; else v.setup.zoned = null; } }); return s; };
  if (o.kind === 'shop') { const d = cleanShop(o.doc || {}); d.parts.forEach(re); d.jobs.forEach(re); d.breaks.forEach(b => re(b.setup)); return { kind: 'shop', doc: d }; }
  if (o.kind === 'part') return { kind: 'part', item: re(cleanPart(o.item || {})) }; if (o.kind === 'job' || o.kind === 'setup') return { kind: o.kind, item: re(o.kind === 'job' ? cleanJob(o.item || {}) : cleanSetup(o.item || {})) }; fail('This is not a Crossgrain file.');
}
/** Add another workshop's things to this one. Same id means same thing, so opening a file twice adds nothing. */
export function merge(d, o) { for (const k of ['printers', 'filaments', 'strips', 'times', 'breaks', 'parts', 'jobs']) { const have = new Set(d[k].map(x => x.id)); d[k].push(...o[k].filter(x => !have.has(x.id))); } }

/** Open whatever was dropped or picked and put it where it belongs. */
export async function openFile(app, f) {
  if (/\.stl$/i.test(f.name) || !/\.json$/i.test(f.name)) { const { mesh, name } = await readSTL(f); app.use(await fromMesh(mesh, name)); return app.show('bench'); }
  const r = await readFile(await f.text());
  if (r.kind === 'setup') { app.use(await revive(r.item)); return app.show('bench'); }
  if (r.kind === 'job') { const j = { ...r.item, id: uid('j'), printer: shop.doc.prefs.printer, filament: shop.doc.prefs.filament }; shop.change('the opened job', d => d.jobs.push(j)); toast('Job added', { undo: true }); return app.go('job?id=' + j.id); }
  if (r.kind === 'part') { r.item.id = uid('k'); shop.change('the opened part', d => d.parts.push(r.item)); toast('Hung on the parts wall', { undo: true }); return app.show('parts'); }
  shop.change('the opened workshop', d => merge(d, r.doc)); toast('Added to your workshop', { undo: true }); app.show('jobs');
}
export function dropZone(root, app, signal, input, many) {
  const open = async list => { if (!list.length) return; if (many) return many([...list]); try { await openFile(app, list[0]); } catch (e) { toast(e.message, { bad: true }); } };
  root.addEventListener('change', e => { if (e.target.matches(input)) { open([...e.target.files]); e.target.value = ''; } }, { signal });
  addEventListener('dragover', e => { e.preventDefault(); root.classList.add('drop'); }, { signal }); addEventListener('dragleave', e => { if (!e.relatedTarget) root.classList.remove('drop'); }, { signal }); addEventListener('drop', e => { e.preventDefault(); root.classList.remove('drop'); open([...e.dataTransfer.files]); }, { signal });
}
