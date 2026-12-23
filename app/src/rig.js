// A part you can touch: turn it, pull it, snap it, put it back.
import { Part, T } from './stage.js';
import { splitPieces } from './core/analyse.js';
import { verdict, strengthOf } from './engine.js';
import { fmt } from './ui.js';
import { G } from './core/strength.js';

/** Long flat parts are shown a little smaller so they stay between the words. */
const wide = p => { const s = p.box.getSize(new T.Vector3()); return Math.min(1, .72 / (Math.hypot(s.x, s.y) / p.size)); };
const NEAR = .13, FAR = .2;
export class Rig {
  constructor(stage, el, p, o = {}) {
    Object.assign(this, { stage, el, p, o, kg: o.kg ?? 0, broken: false }); this.abort = new AbortController();
    this.part = new Part(p.mesh); this.view = stage.view({ el, part: this.part, yaw: Math.atan2(o.look?.[1] ?? -1.25, o.look?.[0] ?? .75), pitch: o.pitch ?? .32, zoom: (o.zoom ?? 1) * (o.room ? wide(this.part) : 1), room: o.room }); this.view.shift = o.shift ?? 0; this.view.slide = o.slide ?? 0; this.part.paint(p.color || '#f4f1e8');
    this.tag = Object.assign(document.createElement('div'), { className: 'tag', hidden: true }); this.spot = Object.assign(document.createElement('div'), { className: 'spot', hidden: true }); el.append(this.spot, this.tag); if (o.dims) { el.insertAdjacentHTML('beforeend', '<svg class="dims" aria-hidden="true"><g><path/><text/></g><g><path/><text/></g></svg>'); this.dims = el.lastElementChild; }
    this.view.onDraw = b => this.labels(b); this.part.up(p.up); this.part.strengths(strengthOf(p)); this.marks(); this.listen();
  }
  marks() { this.view.prop(this.p.holds); if (this.o.marks !== false) this.part.marks(this.p.holds, this.p.load, this.o.markOn ?? 1); this.stage.dirty = true; }
  give(sol) { const cold = !this.sol; this.sol = sol; if (cold) this.stage.tween(500, t => this.part.warm(this.o.cool ? 0 : t)); this.part.setSolution(sol.a, sol.v); this.mend(true); this.refresh(); }
  refresh() { const p = this.p; this.part.paint(p.color || '#f4f1e8'); this.part.up(p.up); this.part.strengths(strengthOf(p)); this.marks(); if (this.sol && p.load) { this.v = verdict(p, this.sol, p.dir); this.apply(); } this.o.onVerdict?.(this.v); this.stage.dirty = true; }
  get max() { return this.o.max ?? (this.v ? this.v.kg * 1.25 : 10); }
  apply() {
    const { p, v } = this; if (!v) return;
    this.part.force(p.dir, Math.min(this.kg, this.broken ? 0 : v.kg) * G, v.load);
    const L = this.part.size; if (this.o.cord !== false) this.view.pull(this.broken ? null : { p: p.load.p, dir: p.dir, len: L * (NEAR + FAR * Math.min(1.1, this.kg / this.max)), load: Math.min(1.1, this.kg / this.max), ...this.o.rope }); this.stage.dirty = true; this.o.onTick?.();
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
    if (this.dims) this.measure(b);
    if (this.o.hang && this.view.tipAt) { const q = this.view.project(this.broken ? this.rest || this.view.tipAt : this.view.tipAt); if (!this.broken) this.rest = [...this.view.tipAt]; this.o.hang.style.transform = `translate(${q.x - b.x}px, ${q.y - b.y}px)`; }
    const w = this.v && this.o.spot !== false; this.spot.hidden = !w; if (w) { const q = this.view.project(this.weakPoint()); this.spot.style.transform = `translate(${q.x - b.x}px, ${q.y - b.y}px)`; const t = this.broken ? 'Broke here' : 'Goes here first'; if (this.spot.textContent !== t) this.spot.textContent = t; }
  }
  /** Height and longest side, drawn like a shop drawing and turning with the part. */
  measure(b) {
    const { min: a, max: z } = this.part.box, P = (x, y, h) => { const q = this.view.project([x, y, h]); return [q.x - b.x, q.y - b.y]; }, xs = [a.x, z.x], ys = [a.y, z.y], mid = P(...this.part.center.toArray());
    const edges = [[xs.flatMap(x => ys.map(y => [P(x, y, a.z), P(x, y, z.z), z.z - a.z])).sort((p, q) => p[0][0] - q[0][0])[0]], [ys.map(y => [P(a.x, y, a.z), P(z.x, y, a.z), z.x - a.x]), xs.map(x => [P(x, a.y, a.z), P(x, z.y, a.z), z.y - a.y])].flat().map(e => [e, Math.hypot(e[0][0] - e[1][0], e[0][1] - e[1][1])]).sort((p, q) => q[1] + q[0][0][1] + q[0][1][1] - p[1] - p[0][0][1] - p[0][1][1]).map(e => e[0])];
    [...this.dims.children].forEach((g, i) => {
      const [p, q, mm] = edges[i][0], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); g.style.display = l < 46 || this.broken ? 'none' : ''; if (l < 46) return; let nx = -dy / l, ny = dx / l; if ((p[0] + q[0] - 2 * mid[0]) * nx + (p[1] + q[1] - 2 * mid[1]) * ny < 0) { nx = -nx; ny = -ny; }
      const o = 26, A = [p[0] + nx * o, p[1] + ny * o], B = [q[0] + nx * o, q[1] + ny * o], ux = dx / l, uy = dy / l, h = (c, s) => `M${c[0]} ${c[1]}l${ux * 10 * s + nx * 3.5} ${uy * 10 * s + ny * 3.5}M${c[0]} ${c[1]}l${ux * 10 * s - nx * 3.5} ${uy * 10 * s - ny * 3.5}`, gap = 27, m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
      g.firstChild.setAttribute('d', `M${p[0] + nx * 7} ${p[1] + ny * 7}L${A[0] + nx * 6} ${A[1] + ny * 6}M${q[0] + nx * 7} ${q[1] + ny * 7}L${B[0] + nx * 6} ${B[1] + ny * 6}M${A[0]} ${A[1]}L${m[0] - ux * gap} ${m[1] - uy * gap}M${m[0] + ux * gap} ${m[1] + uy * gap}L${B[0]} ${B[1]}${h(A, 1)}${h(B, -1)}`); let r = Math.atan2(dy, dx) * 180 / Math.PI; if (r > 91 || r < -89) r += 180; const t = g.lastChild; t.setAttribute('transform', `translate(${m[0]} ${m[1]}) rotate(${r})`); t.textContent = Math.round(mm);
    });
  }
  listen() {
    const { el } = this, sig = { signal: this.abort.signal }, onTip = (x, y) => this.o.cord !== false && !this.broken && this.tipXY && Math.hypot(x - this.tipXY.x, y - this.tipXY.y) < 38; let mode, lx, ly, moved;
    el.addEventListener('touchstart', e => { const t = e.touches[0]; if (onTip(t.clientX, t.clientY) || this.o.place) e.preventDefault(); }, { ...sig, passive: false });
    el.addEventListener('pointerdown', e => { if (e.target.closest('button,input,a')) return; lx = e.clientX; ly = e.clientY; moved = 0; mode = onTip(lx, ly) ? 'pull' : 'orbit'; if (mode === 'pull') { const q = this.view.tipAt, a = this.p.load.p; this.grip = Math.hypot(q[0] - a[0], q[1] - a[1], q[2] - a[2]) / this.part.size - (NEAR + FAR * Math.min(1.1, this.kg / this.max)); } el.setPointerCapture(e.pointerId); el.classList.add('grab'); }, sig);
    el.addEventListener('pointermove', e => {
      if (!mode) { el.style.cursor = onTip(e.clientX, e.clientY) ? 'grab' : this.o.place ? 'crosshair' : 'move'; return; }
      const dx = e.clientX - lx, dy = e.clientY - ly; moved += Math.abs(dx) + Math.abs(dy); lx = e.clientX; ly = e.clientY;
      if (mode === 'orbit') { this.view.orbit(dx, dy); return; }
      const c = this.view.cam, root = this.part.root, inv = root.matrixWorld.clone().invert(), a = new T.Vector3(...this.p.load.p).applyMatrix4(root.matrixWorld), n = c.getWorldDirection(new T.Vector3()), hit = this.view.ray(e.clientX, e.clientY).ray.intersectPlane(new T.Plane().setFromNormalAndCoplanarPoint(n, a), new T.Vector3()); if (!hit) return;
      const d = hit.applyMatrix4(inv).sub(new T.Vector3(...this.p.load.p)), len = d.length() / this.part.size; if (len < .05) return; if (this.o.steer !== false) this.aim(snapAxis(d.normalize().toArray())); this.set(Math.max(0, (len - this.grip - NEAR) / FAR) * this.max);
    }, sig);
    const up = e => { if (!mode) return; const m = mode; mode = null; el.classList.remove('grab'); if (m === 'orbit' && moved < 6 && this.o.place) { const h = this.view.hit(e.clientX, e.clientY); this.o.place(h); } };
    el.addEventListener('pointerup', up, sig); el.addEventListener('pointercancel', () => { mode = null; el.classList.remove('grab'); }, sig);
    el.addEventListener('keydown', e => { const k = { ArrowLeft: [-14, 0], ArrowRight: [14, 0], ArrowUp: [0, -14], ArrowDown: [0, 14] }[e.key]; if (k && e.target === el) { e.preventDefault(); this.view.orbit(...k); } }, sig);
  }
  end() { this.abort.abort(); this.stop?.(); const r = this.view.rect(); this.view.remove(); this.part.dispose(); this.tag.remove(); this.spot.remove(); this.dims?.remove(); return r; }
}
const snapAxis = d => { for (let i = 0; i < 3; i++) if (Math.abs(d[i]) > .985) return d.map((v, k) => k === i ? Math.sign(v) : 0); return d; };
/** Direction of the largest pull in a stress tensor (xx yy zz xy yz zx). */
export function pullDirection(s) { let v = new T.Vector3(.5, .3, .8); const sh = Math.max(...s.map(Math.abs)) * 3; for (let i = 0; i < 80; i++) v = new T.Vector3((s[0] + sh) * v.x + s[3] * v.y + s[5] * v.z, s[3] * v.x + (s[1] + sh) * v.y + s[4] * v.z, s[5] * v.x + s[4] * v.y + (s[2] + sh) * v.z).normalize(); return v.toArray(); }
