// Everything the workshop remembers. One document plus the part shapes, kept in this browser and nowhere else.
import { PARTS, buildPart } from './core/parts.js';
import { MATERIALS } from './core/strength.js';
import { FLOW, LAYER } from './core/estimate.js';

export const uid = k => k + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const fresh = () => ({ v: 2, prefs: { unit: 'kg', printer: 'p1', filament: 'f1' }, printers: [{ id: 'p1', name: 'Printer 1', flow: FLOW, layer: LAYER }], filaments: [{ id: 'f1', name: 'PLA roll', mat: 'pla', color: '#f4f1e8' }], strips: [], times: [], breaks: [], parts: [], jobs: [], sums: {}, bench: null });

const open = () => new Promise((yes, no) => { const r = indexedDB.open('crossgrain', 2); r.onupgradeneeded = () => { const d = r.result; for (const [s, o] of [['parts', { keyPath: 'id' }], ['doc'], ['mesh']]) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, o); }; r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked')); });
let dbp; const store = async (name, mode, f) => { const d = await (dbp ||= open()); return new Promise((yes, no) => { const t = d.transaction(name, mode), q = f(t.objectStore(name)); t.oncomplete = () => yes(q?.result); t.onerror = () => no(t.error); }); };

export const shop = Object.assign(new EventTarget(), {
  doc: fresh(), kept: true, past: [], shapes: new Map(),
  async load() {
    try {
      const d = await store('doc', 'readonly', s => s.get('shop')); if (d) this.doc = { ...fresh(), ...d, prefs: { ...fresh().prefs, ...d.prefs } }; else await this.moveIn();
    } catch { this.kept = false; }
  },
  /** Bring over parts and strips saved by the first version of Crossgrain. */
  async moveIn() {
    let old = {}; try { old = JSON.parse(localStorage.getItem('crossgrain') || '{}'); } catch { /* unreadable */ } const d = this.doc; if (old.unit === 'lb') d.prefs.unit = 'lb';
    for (const [mat, list] of Object.entries(old.tests || {})) { if (!MATERIALS[mat] || !list.length) continue; let f = d.filaments.find(f => f.mat === mat); if (!f) d.filaments.push(f = { id: uid('f'), name: MATERIALS[mat].name + ' roll', mat, color: '#f4f1e8' }); for (const g of list) d.strips.push({ id: uid('s'), printer: 'p1', filament: f.id, grams: g, date: today() }); }
    const parts = await store('parts', 'readonly', s => s.getAll()).catch(() => []);
    for (const p of parts || []) { const key = p.sample || uid('m'); if (!p.sample) { if (!p.mesh?.pos) continue; await this.keepShape(key, p.mesh); } d.parts.push({ id: uid('k'), key, sample: p.sample, name: p.name, note: '', made: today(), versions: [{ n: 1, date: today(), note: 'Kept on the old shelf', setup: { holds: p.holds, load: p.load, dir: p.dir, up: p.up, walls: p.walls, infill: p.infill } }] }); }
    if (d.parts.length || d.strips.length) this.save();
  },
  /** Change the document. `name` is what the undo message calls it; leave it out for changes nobody would undo. */
  change(name, f) { if (name) { this.past.push({ name, was: JSON.stringify(this.doc) }); if (this.past.length > 40) this.past.shift(); } const r = f(this.doc); this.save(); this.dispatchEvent(new CustomEvent('change', { detail: name })); return r; },
  undo() { const p = this.past.pop(); if (!p) return null; const sums = this.doc.sums; this.doc = JSON.parse(p.was); this.doc.sums = { ...sums, ...this.doc.sums }; this.save(); this.dispatchEvent(new CustomEvent('change', { detail: 'undo' })); return p.name; },
  save() { clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 150); },
  async flush() { clearTimeout(this.timer); try { await store('doc', 'readwrite', s => s.put(JSON.parse(JSON.stringify(this.doc)), 'shop')); this.kept = true; } catch { if (this.kept) this.dispatchEvent(new Event('lost')); this.kept = false; } },
  async keepShape(key, mesh) { this.shapes.set(key, mesh); try { await store('mesh', 'readwrite', s => s.put({ pos: mesh.pos, idx: mesh.idx }, key)); } catch { this.kept = false; } return key; },
  async shape(key) { if (!this.shapes.has(key)) { const s = PARTS.find(p => p.id === key), m = s ? buildPart(s) : await store('mesh', 'readonly', o => o.get(key)).catch(() => null); if (!m) throw new Error('The shape of this part is missing. Open its STL again.'); this.shapes.set(key, m); } return this.shapes.get(key); },
  printer(id) { return this.doc.printers.find(p => p.id === id) || this.doc.printers[0]; },
  filament(id) { return this.doc.filaments.find(f => f.id === id) || this.doc.filaments[0]; },
  job(id) { return this.doc.jobs.find(j => j.id === id); }, part(id) { return this.doc.parts.find(p => p.id === id); },
  clear() { this.doc = fresh(); this.past = []; return this.flush(); }, fresh,
});
addEventListener('pagehide', () => shop.flush()); addEventListener('visibilitychange', () => document.hidden && shop.timer && shop.flush());
