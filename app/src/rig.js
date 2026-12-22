// A part you can touch: turn it, pull it, snap it, put it back.
import { Part, T } from './stage.js';
import { splitPieces } from './core/analyse.js';
import { verdict, strengthOf, fmt } from './project.js';
import { G } from './core/strength.js';

export class Rig {
  constructor(stage, el, p, o = {}) {
    Object.assign(this, { stage, el, p, o, kg: o.kg ?? 0, broken: false }); this.abort = new AbortController();
    this.part = new Part(p.mesh); this.view = stage.view({ el, part: this.part, yaw: Math.atan2(o.look?.[1] ?? -1.25, o.look?.[0] ?? .75), pitch: o.pitch ?? .32, zoom: o.zoom ?? 1, from: o.from }); this.view.bleed = o.bleed ?? 0; this.view.shift = o.shift ?? 0;
    this.tag = Object.assign(document.createElement('div'), { className: 'tag', hidden: true }); this.spot = Object.assign(document.createElement('div'), { className: 'spot', hidden: true }); el.append(this.spot, this.tag);
    this.view.onDraw = b => this.labels(b); this.part.up(p.up); this.part.strengths(strengthOf(p)); this.marks(); this.listen();
  }
  marks() { if (this.o.marks !== false) this.part.marks(this.p.holds, this.p.load, this.o.markOn ?? 1); this.stage.dirty = true; }
  give(sol) { this.sol = sol; this.part.setSolution(sol.a, sol.v); this.mend(true); this.refresh(); }
  refresh() { const p = this.p; this.part.up(p.up); this.part.strengths(strengthOf(p)); this.marks(); if (this.sol && p.load) { this.v = verdict(p, this.sol, p.dir); this.apply(); } this.o.onVerdict?.(this.v); this.stage.dirty = true; }
  get max() { return this.o.max ?? (this.v ? this.v.kg * 1.25 : 10); }
  apply() {
    const { p, v } = this; if (!v) return;
    this.part.force(p.dir, Math.min(this.kg, this.broken ? 0 : v.kg) * G, v.load);
    const L = this.part.size; if (this.o.cord !== false) this.view.pull(this.broken ? null : { p: p.load.p, dir: p.dir, len: L * (.17 + .3 * Math.min(1.1, this.kg / this.max)) }); this.stage.dirty = true;
  }
  set(kg, quiet) { if (this.broken) { if (kg > this.v.kg * .97) { this.kg = kg; return; } this.mend(); } this.kg = Math.max(0, kg); this.apply(); if (!quiet) this.o.onKg?.(this.kg); if (this.v && this.kg >= this.v.kg) this.snap(); }
  aim(dir) { this.p.dir = dir; this.v = verdict(this.p, this.sol, dir); this.apply(); this.o.onVerdict?.(this.v); }
  snap() {
    if (this.broken || !this.v) return; const { a } = this.sol, { at, mode, st } = this.v; let m = this.p.up;
    if (mode === 'plastic') { const s = st.subarray(at * 6, at * 6 + 6); m = pullDirection(s); }
    const held = []; for (let i = 0; i < a.node.length; i++) { let z = true; for (let k = 0; k < 9; k++) if (a.U[i * 9 + k]) { z = false; break; } if (z) held.push(a.node[i]); }
    const s = splitPieces(a, at, m, held); this.broken = true; this.part.cut(s, this.p.dir); this.apply(); this.o.onSnap?.(this.v);
    this.el.classList.add('snapped'); this.stop = this.stage.tween(900, t => this.part.setFall(1 - (1 - t) ** 3));
  }
  mend(quiet) { if (!this.broken) return; this.stop?.(); this.broken = false; this.part.cut(null); this.el.classList.remove('snapped'); if (!quiet) this.o.onMend?.(); }
  weakPoint() { const { a } = this.sol, g = a.grid, c = a.cell[this.v.at]; return [g.o[0] + (c % g.nx + .5) * g.h, g.o[1] + ((c / g.nx | 0) % g.ny + .5) * g.h, g.o[2] + ((c / (g.nx * g.ny) | 0) + .5) * g.h]; }
  labels(b) {
    const on = this.v && this.o.cord !== false && !this.broken; this.tag.hidden = !on || this.o.tag === false;
    if (on && this.view.tipAt) { const q = this.view.project(this.view.tipAt); this.tipXY = q; const x = q.x - b.x, y = q.y - b.y; this.tag.style.transform = `translate(${Math.min(b.w - 90, Math.max(0, x + 16))}px, ${y - 14}px)`; const t = fmt(this.kg); if (this.tag.textContent !== t) this.tag.textContent = t; }
    const w = this.v && this.o.spot !== false; this.spot.hidden = !w; if (w) { const q = this.view.project(this.weakPoint()); this.spot.style.transform = `translate(${q.x - b.x}px, ${q.y - b.y}px)`; const t = this.broken ? 'Snapped here' : 'Goes here first'; if (this.spot.textContent !== t) this.spot.textContent = t; }
  }
  listen() {
    const { el } = this, sig = { signal: this.abort.signal }, onTip = (x, y) => this.o.cord !== false && !this.broken && this.tipXY && Math.hypot(x - this.tipXY.x, y - this.tipXY.y) < 30; let mode, lx, ly, moved;
    el.addEventListener('touchstart', e => { const t = e.touches[0]; if (onTip(t.clientX, t.clientY) || this.o.place) e.preventDefault(); }, { ...sig, passive: false });
    el.addEventListener('pointerdown', e => { if (e.target.closest('button,input,a')) return; lx = e.clientX; ly = e.clientY; moved = 0; mode = onTip(lx, ly) ? 'pull' : 'orbit'; el.setPointerCapture(e.pointerId); el.classList.add('grab'); }, sig);
    el.addEventListener('pointermove', e => {
      if (!mode) { el.style.cursor = onTip(e.clientX, e.clientY) ? 'grab' : this.o.place ? 'crosshair' : 'move'; return; }
      const dx = e.clientX - lx, dy = e.clientY - ly; moved += Math.abs(dx) + Math.abs(dy); lx = e.clientX; ly = e.clientY;
      if (mode === 'orbit') { this.view.orbit(dx, dy); return; }
      const c = this.view.cam, root = this.part.root, inv = root.matrixWorld.clone().invert(), a = new T.Vector3(...this.p.load.p).applyMatrix4(root.matrixWorld), n = c.getWorldDirection(new T.Vector3()), hit = this.view.ray(e.clientX, e.clientY).ray.intersectPlane(new T.Plane().setFromNormalAndCoplanarPoint(n, a), new T.Vector3()); if (!hit) return;
      const d = hit.applyMatrix4(inv).sub(new T.Vector3(...this.p.load.p)), len = d.length() / this.part.size; if (len < .05) return; this.aim(snapAxis(d.normalize().toArray())); this.set(Math.max(0, (len - .17) / .3) * this.max);
    }, sig);
    const up = e => { if (!mode) return; const m = mode; mode = null; el.classList.remove('grab'); if (m === 'orbit' && moved < 6 && this.o.place) { const h = this.view.hit(e.clientX, e.clientY); this.o.place(h); } };
    el.addEventListener('pointerup', up, sig); el.addEventListener('pointercancel', () => { mode = null; el.classList.remove('grab'); }, sig);
    el.addEventListener('keydown', e => { const k = { ArrowLeft: [-14, 0], ArrowRight: [14, 0], ArrowUp: [0, -14], ArrowDown: [0, 14] }[e.key]; if (k && e.target === el) { e.preventDefault(); this.view.orbit(...k); } }, sig);
  }
  end() { this.abort.abort(); this.stop?.(); const r = this.view.rect(); this.view.remove(); this.part.dispose(); this.tag.remove(); this.spot.remove(); return r; }
}
const snapAxis = d => { for (let i = 0; i < 3; i++) if (Math.abs(d[i]) > .985) return d.map((v, k) => k === i ? Math.sign(v) : 0); return d; };
/** Direction of the largest pull in a stress tensor (xx yy zz xy yz zx). */
export function pullDirection(s) { let v = new T.Vector3(.5, .3, .8); const sh = Math.max(...s.map(Math.abs)) * 3; for (let i = 0; i < 80; i++) v = new T.Vector3((s[0] + sh) * v.x + s[3] * v.y + s[5] * v.z, s[3] * v.x + (s[1] + sh) * v.y + s[4] * v.z, s[5] * v.x + s[4] * v.y + (s[2] + sh) * v.z).normalize(); return v.toArray(); }
