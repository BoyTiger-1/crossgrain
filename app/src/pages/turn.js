import { Rig } from '../rig.js';
import { T } from '../stage.js';
import { solve, fmt, strengthOf } from '../project.js';
import { sweeper, combine, G } from '../core/strength.js';
import { flatDirections, bedStats } from '../core/mesh.js';
import { sample } from '../project.js';
import { WHY } from './load.js';
import { esc } from '../charts.js';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The ways up worth offering: strongest that sits flat, least scaffolding, strongest at any tilt, and the current one. */
export function options(mesh, kgOf, up, dirs) {
  const flats = flatDirections(mesh), big = Math.max(0, ...flats.map(f => f.contact)), ok = flats.filter(f => f.contact > Math.max(40, big * .12)).map(f => ({ ...f, kg: kgOf(f.n) })), out = [];
  const add = (label, o) => { if (o && !out.some(q => dot(q.n, o.n) > .985)) out.push({ label, ...o }); };
  add('As it is now', { n: up, kg: kgOf(up), ...bedStats(mesh, up) });
  if (ok.length) { const top = Math.max(...ok.map(f => f.kg)); add('Strongest lying flat', ok.filter(f => f.kg > top * .95).sort((a, b) => a.support - b.support)[0]); add('Least scaffolding', [...ok].sort((a, b) => a.support - b.support || b.kg - a.kg)[0]); }
  const any = dirs.map(n => ({ n, kg: kgOf(n) })).sort((a, b) => b.kg - a.kg)[0]; if (!out.some(q => q.kg > any.kg * .96)) add('Strongest at any tilt', { ...any, ...bedStats(mesh, any.n) });
  if (out.length < 4 && ok.length) add('Weakest lying flat', [...ok].sort((a, b) => a.kg - b.kg)[0]);
  return out;
}
export default async function turn(root, app, signal, current) {
  const p = app.need(); if (!p.holds.length || !p.load) return app.go('load');
  root.innerHTML = `${app.steps('turn')}<div class="turn"><div class="live" tabindex="0" role="application" aria-label="${esc(p.name)} on the printer bed. Arrow keys turn it."><div class="turnhead"><h1>Which way up?</h1><p class="answer"></p><p id="note"></p></div><div class="wait"><i></i><span>Solving the part</span></div></div>
  <div class="ball live" id="ball" tabindex="0" role="application" aria-label="Strength in every direction. Arrow keys tilt the part."><div class="ballhead"><p><b>Every way you could print it.</b> The further the surface reaches, the more it holds that way up. Drag the white pin.</p></div></div><div class="opts"></div></div>`;
  const $ = s => root.querySelector(s), start = [...p.up]; $('.who').textContent = p.name;
  const rig = new Rig(app.stage, $('.live'), p, { look: [.7, -1.2], zoom: .74, from: app.from, tag: false, cord: true, shift: -.07 }); app.from = null; let ball; signal.addEventListener('abort', () => { app.from = rig.end(); ball?.end(); });
  let sol; try { sol = await solve(p, k => $('.wait i')?.style.setProperty('--p', k * 100 + '%')); } catch (e) { if (e.message === 'CANCELLED') return; root.querySelector('.turn').innerHTML = `<div class="turnhead"><h1>That did not solve</h1><p class="err">${esc(WHY[e.message] || e.message)}</p></div>`; return; }
  if (!current()) return; $('.wait').hidden = true; rig.give(sol); rig.kg = rig.v.kg * .7; rig.apply();
  const f = sweeper(combine(sol.a.S, p.dir), strengthOf(p), sol.a.use), kgOf = n => f(n).load / G; ball = new Balloon(app.stage, $('#ball'), kgOf, n => pick(n, true), signal); const opts = options(p.mesh, kgOf, start, ball.dirs), poses = p.sample ? sample(p.sample).poses : [], known = new Map();
  let timer; const same = (a, b) => dot(a, b) > .9995, isPose = (q, n) => same(q[1], n) || (/side/.test(q[0]) && dot(q[1], n) < -.9995);
  const draw = (kg, checked) => { $('.answer').innerHTML = fmt(kg).replace(' ', '<span class="sr"> </span><small style="font-size:.36em;letter-spacing:-.02em;margin-left:.15em">') + '</small>'; const s = bedStats(p.mesh, p.up), named = poses.find(q => isPose(q, p.up)); $('#note').innerHTML = `${named ? named[0] + '. ' : ''}${s.contact < 40 ? 'Hardly touches the bed, so it needs a raft. ' : ''}${s.support > 2000 ? `About ${(s.support * .15 / 1000).toFixed(1)} cm³ of scaffolding. ` : 'Little or no scaffolding. '}${checked ? 'Checked with walls for this way up.' : '<span class="dim">Quick estimate, checking…</span>'}`;
    $('.opts').innerHTML = opts.map((o, i) => `<button data-i="${i}" aria-pressed="${same(o.n, p.up)}"><b>${fmt(known.get(i) ?? o.kg)}</b>${o.label}${poses.find(q => isPose(q, o.n)) ? '<br>' + poses.find(q => isPose(q, o.n))[0] : `<br>${o.support > 2000 ? 'needs scaffolding' : 'little scaffolding'}`}</button>`).join('') + `<a class="btn" href="#/fill">Use this way up</a>`; };
  async function pick(n, live) { p.up = n.map(v => +v.toFixed(4)); p.zone = null; p.fill = null; ball.set(p.up); rig.part.up(p.up); rig.view.stand(p.up, live ? 0 : 700); rig.view.bed(true, p.up); if (rig.sol !== sol) { rig.give(sol); } else rig.refresh(); rig.kg = rig.v.kg * .7; rig.apply(); draw(kgOf(p.up), false); clearTimeout(timer); timer = setTimeout(check, live ? 500 : 60); }
  async function check() { const want = [...p.up]; try { const s = await solve(p); if (signal.aborted || !same(want, p.up)) return; rig.give(s); rig.kg = rig.v.kg * .7; rig.apply(); const i = opts.findIndex(o => same(o.n, p.up)); if (i >= 0) known.set(i, rig.v.kg); draw(rig.v.kg, true); app.say(`${fmt(rig.v.kg)} this way up`); } catch (e) { if (e.message !== 'CANCELLED') $('#note').textContent = WHY[e.message] || e.message; } }
  $('.opts').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { const i = b.dataset.i; pick(opts[i].n).then(() => $(`.opts [data-i="${i}"]`)?.focus()); } }, { signal });
  pick(start);
}
/** A sphere pushed out by strength: radius = weight held when printed with that direction up. */
class Balloon {
  constructor(stage, el, kgOf, onPick, signal) {
    const g = new T.SphereGeometry(1, 72, 48), pos = g.attributes.position, col = new Float32Array(pos.count * 3), kg = [], lo = new T.Color('#3b0f33').convertLinearToSRGB(); this.dirs = [];
    for (let i = 0; i < pos.count; i++) { const v = new T.Vector3().fromBufferAttribute(pos, i).normalize(); this.dirs.push(v.toArray()); kg.push(kgOf(v.toArray())); } const top = Math.max(...kg); this.kgOf = kgOf; this.top = top;
    for (let i = 0; i < pos.count; i++) { const r = this.r(kg[i]), d = this.dirs[i], t = (kg[i] / top) ** 1.6; pos.setXYZ(i, d[0] * r, d[1] * r, d[2] * r); col.set([lo.r + (1 - lo.r) * t, lo.g + (1 - lo.g) * t, lo.b + (1 - lo.b) * t], i * 3); } g.setAttribute('color', new T.BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new T.ShaderMaterial({ vertexShader: 'attribute vec3 color; varying vec3 c,n,p; void main(){c=color;n=mat3(modelMatrix)*normal;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 c,n,p; uniform vec3 key; void main(){ float r=length(p), t=abs(fract(r*18.)-.5)*2., w=fwidth(r*18.); float l=smoothstep(1.-1.4*w-.08,1.,t); vec3 N=normalize(n); float d=.62+.42*max(0.,dot(N,normalize(key))); gl_FragColor=vec4(mix(c*d,vec3(.17,.04,.14),l*.55),1.);}', uniforms: { key: { value: new T.Vector3(1, -1, 1.4) } } });
    const mesh = this.mesh = new T.Mesh(g, m), root = new T.Group(); root.add(mesh); const box = new T.Box3().setFromCenterAndSize(new T.Vector3(), new T.Vector3(1.75, 1.75, 1.75));
    const part = { root, center: new T.Vector3(), size: box.getSize(new T.Vector3()).length() * .82, uni: { uKey: m.uniforms.key } }; this.view = stage.view({ el, part, yaw: -1.05, pitch: .42, zoom: .84 }); this.view.shift = -.05; this.view.pull({ p: [0, 0, 0], dir: [0, 0, 1], len: 1.2 });
    let mode, lx, ly; const tip = (x, y) => { const q = this.view.project(this.view.tipAt); return Math.hypot(x - q.x, y - q.y) < 34; }, sig = { signal };
    el.addEventListener('pointerdown', e => { mode = tip(e.clientX, e.clientY) ? 'pin' : 'orbit'; lx = e.clientX; ly = e.clientY; el.setPointerCapture(e.pointerId); }, sig); el.addEventListener('touchstart', e => { if (tip(e.touches[0].clientX, e.touches[0].clientY)) e.preventDefault(); }, { signal, passive: false });
    el.addEventListener('pointermove', e => { if (!mode) return; if (mode === 'orbit') { this.view.orbit(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; return; } const r = this.view.ray(e.clientX, e.clientY).ray, h = r.intersectSphere(new T.Sphere(new T.Vector3(), 1.1), new T.Vector3()) || r.closestPointToPoint(new T.Vector3(), new T.Vector3()); onPick(h.normalize().toArray()); }, sig);
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => { mode = null; }, sig);
    el.addEventListener('keydown', e => { const k = { ArrowLeft: [0, -.14], ArrowRight: [0, .14], ArrowUp: [.14, 0], ArrowDown: [-.14, 0] }[e.key]; if (!k) return; e.preventDefault(); const v = new T.Vector3(...this.at), a = Math.atan2(v.y, v.x) + k[1], z = Math.max(-1.55, Math.min(1.55, Math.asin(v.z) + k[0])); onPick([Math.cos(z) * Math.cos(a), Math.cos(z) * Math.sin(a), Math.sin(z)]); }, sig);
  }
  r(kg) { return .3 + .7 * kg / this.top; }
  set(n) { this.at = n; const r = this.r(this.kgOf(n)); this.view.pull({ p: n.map(v => v * r), dir: n, len: .24 }); }
  end() { this.view.remove(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
