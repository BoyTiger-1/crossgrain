import { Rig } from '../rig.js';
import { T } from '../stage.js';
import { solve, run, fmt, strengthOf, keyOf } from '../project.js';
import { MATERIALS, G } from '../core/strength.js';
import { shellOf } from '../core/defaults.js';
import { zoneMesh } from '../core/reinforce.js';
import { choose } from '../core/reinforce.js';
import { plot, dot, line, tips, esc } from '../charts.js';
import { WHY } from './load.js';

export default async function fill(root, app, signal, current) {
  const p = app.need(); if (!p.holds.length || !p.load) return app.go('load');
  root.innerHTML = `${app.steps('fill')}<div class="fill"><div class="live" tabindex="0" role="application" aria-label="${esc(p.name)} with the zone to fill. Arrow keys turn it."><div class="wait"><i></i><span>Trying ten ways to spend the plastic</span></div></div><div class="side"><div id="say"><h1>Fill only what is about to break.</h1><p style="margin-top:14px">Solid plastic everywhere is slow and wasteful. Crossgrain fills the most stressed cells, solves the part again, and repeats.</p></div><div id="chart"></div><div id="act"></div></div></div>`;
  const $ = s => root.querySelector(s); $('.who').textContent = p.name; const rig = new Rig(app.stage, $('.live'), p, { look: [.75, -1.2], zoom: .92, from: app.from, cord: false, tag: false, spot: false, markOn: 0 }); app.from = null; let zone; signal.addEventListener('abort', () => { zone?.geometry.dispose(); app.from = rig.end(); });
  try {
    const sol = await solve(p); if (!current()) return; rig.give(sol); rig.kg = rig.v.kg * .85; rig.apply(); const key = keyOf(p) + p.mat + strengthOf(p).z;
    if (p.fill?.key !== key) { p.fill = await run('reinforce', { mesh: p.mesh, key: sol.key, opts: { holds: p.holds, load: p.load, dir: p.dir, up: p.up, shell: shellOf(p.walls, p.infill), E0: 2300, S: strengthOf(p), rhoMat: MATERIALS[p.mat].rho } }, k => $('.wait i')?.style.setProperty('--p', k * 100 + '%')); p.fill.key = key; p.fill.at = p.fill.pick < 0 ? 0 : p.fill.pick; }
  } catch (e) { if (e.message === 'CANCELLED') return; $('.wait').hidden = true; $('#say').innerHTML = `<h1>That did not solve</h1><p class="err" role="alert">${esc(WHY[e.message] || e.message)}</p>`; return; }
  if (!current()) return; $('.wait').hidden = true; const F = p.fill, P = F.points, base = P[0], solid = P.at(-1);
  // Ghost the part so the zone inside shows.
  rig.part.uni.uGhost.value = .34; rig.part.body.material.transparent = true; rig.part.body.material.depthWrite = false; rig.part.body.renderOrder = 2;
  const show = () => {
    const q = P[F.at], z = q.zone && zoneMesh(F.grid, q.zone); if (zone) { rig.part.root.remove(zone); zone.geometry.dispose(); zone = null; } p.zone = z || null;
    if (z) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(z.pos, 3)); g.setIndex(new T.BufferAttribute(z.idx, 1)); g.computeVertexNormals(); zone = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: 'varying vec3 n; void main(){n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 n; void main(){float d=.55+.45*max(0.,dot(normalize(n),normalize(vec3(-.5,.8,.7)))); gl_FragColor=vec4(vec3(1.,.85,.49)*d,1.);}' })); rig.part.root.add(zone); }
    rig.stage.dirty = true;
    const more = q.load / base.load, kg = q.load / G, less = solid.grams - q.grams; $('#say').innerHTML = `<h1>${F.at === 0 && F.pick < 0 ? 'Filling will not help here.' : q.kind === 'zone' ? `${more.toFixed(1)} times the strength for ${(q.grams - base.grams).toFixed(1)} g.` : F.at === 0 ? 'Nothing extra filled.' : `${Math.round(q.infill * 100)}% infill everywhere.`}</h1><p style="margin-top:14px">${F.at === 0 && F.pick < 0 ? 'The walls already carry this load. Turning the part or adding walls does more.' : `Breaks at about ${fmt(kg)} and weighs ${q.grams.toFixed(1)} g. Printing it solid would hold ${fmt(solid.load / G)} and use ${less.toFixed(1)} g more.`} ${q.kind === 'zone' ? 'The yellow shape is the part to print solid.' : ''}</p>`;
    const gx = P.map(v => v.grams), x0 = Math.floor(Math.min(...gx) * .95), x1 = Math.ceil(Math.max(...gx) * 1.03), ym = Math.max(...P.map(v => v.load / G)) * 1.12, st = [1, 2, 5, 10, 20, 50, 100].find(s => ym / s <= 6) || 200, sx = [.5, 1, 2, 5, 10, 20, 50].find(s => (x1 - x0) / s <= 7) || 100, ticks = (a, b, s) => { const o = []; for (let v = Math.ceil(a / s) * s; v <= b; v += s) o.push(v); return o; };
    const c = plot({ w: 640, h: 330, x: [x0, x1], y: [0, ym], xl: 'grams of plastic', yl: 'breaks at, kg', xt: ticks(x0, x1 - sx * .9, sx), yt: ticks(0, ym, st) }), Z = P.map((v, i) => [v, i]), zs = Z.filter(([v]) => v.kind !== 'fill'), fs = Z.filter(([v]) => v.kind !== 'zone'), pt = ([v]) => [v.grams, v.load / G];
    const zl = zs.at(-1), fl = fs.at(-2) || fs[0];
    $('#chart').innerHTML = c.wrap(line(c.X, c.Y, fs.map(pt), 'stroke-dasharray="2 5"') + line(c.X, c.Y, zs.map(pt), 'style="stroke:#ffd97d"') + Z.map(([v, i]) => dot(c.X(v.grams), c.Y(v.load / G), `${v.kind === 'zone' ? 'Filled zone' : v.kind === 'fill' ? Math.round(v.infill * 100) + '% infill everywhere' : 'As it was'}: ${fmt(v.load / G)}, ${v.grams.toFixed(1)} g`, { id: i, on: i === F.at, fill: v.kind === 'zone' ? '#ffd97d' : v.kind === 'fill' ? '#87206f' : '#fff', stroke: v.kind === 'fill' ? '#fff' : 'none' })).join('') + `<text x="${c.X(zl[0].grams)}" y="${c.Y(zl[0].load / G) - 18}" text-anchor="middle" style="font-weight:600">only the weak zone</text><text x="${c.X(fl[0].grams) + 14}" y="${c.Y(fl[0].load / G) + 26}">more infill everywhere</text>`, 'Breaking weight against plastic used');
    $('#act').innerHTML = `<div class="row"><a class="btn" href="#/take">Take it away</a>${F.at !== 0 ? '<button class="text" id="none">Do not fill anything</button>' : F.pick > 0 ? '<button class="text" id="best">Use the suggested zone</button>' : ''}</div><p class="dim" style="margin-top:16px;font-size:16px">Click any dot to try it. The suggestion is the lightest zone that gets 90% of the gain.</p>`;
    $('#none')?.addEventListener('click', () => set(0), { signal }); $('#best')?.addEventListener('click', () => set(F.pick), { signal });
  };
  const set = (i, focus) => { F.at = i; show(); if (focus) root.querySelector(`[data-i="${i}"]`)?.focus(); }; tips($('#chart'), signal);
  $('#chart').addEventListener('click', e => { const g = e.target.closest('[data-i]'); if (g) set(+g.dataset.i); }, { signal }); $('#chart').addEventListener('keydown', e => { const g = e.target.closest('[data-i]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); set(+g.dataset.i, true); } }, { signal });
  show(); void choose;
}
