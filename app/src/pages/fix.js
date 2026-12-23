// The same part printed several ways, standing on columns as tall as what each can hold every day.
import { shop } from '../shop.js';
import { Rig } from '../rig.js';
import { Balloon } from '../balloon.js';
import { adviseNow, bondOf, getSum, minutesOf, needSum, plain, ready, revive, run, solve, strengthOf, sumFrom, upName } from '../engine.js';
import { rate } from '../core/summary.js';
import { sameUp } from '../core/advice.js';
import { MATERIALS, sweeper, combine, G } from '../core/strength.js';
import { shellOf } from '../core/defaults.js';
import { zoneMesh } from '../core/reinforce.js';
import { bedStats } from '../core/mesh.js';
import { shoot } from '../stage.js';
import { clock } from '../core/estimate.js';
import { esc, fmt, limit, toast, toUnit, unit, why, save, slug } from '../ui.js';
import { transform, transformLike, toBed, writeSTL } from '../core/mesh.js';

export default async function fix(root, app, signal, current, args) {
  const from = args.get('job') && shop.job(args.get('job')); if (from) app.use(await revive({ ...from, job: from.id }));
  const p = await app.need(); if (!current()) return; if (!ready(p)) { toast('First mark where it is held and pulled.'); return app.go('bench'); }
  const J = p.job && shop.job(p.job), start = plain(p); let dead = false, list = [], pick = 0, busy = '', zone = null;
  const Z = q => ({ ...p, ...q }), key = q => JSON.stringify([q.up.map(v => +v.toFixed(3)), q.walls, q.infill, !!q.zoned]);
  root.innerHTML = `<section class="mat"><header><h1>One ${esc(p.name.toLowerCase())}, printed <span id="n"></span> ways</h1><p>Columns show what each can hold every day. The string is the ${fmt(p.want)} it needs.</p></header><div class="cols" role="group" aria-label="Ways to print it"></div><div id="act" aria-live="polite"></div>
  <div class="tilt"><div class="live a" tabindex="0" role="application" aria-label="The part on the printer bed. Arrow keys turn it."></div><div class="live b" id="ball" tabindex="0" role="application" aria-label="Strength in every direction. Arrow keys tilt the part."></div><div class="talk"><h2>Or any angle at all</h2><p>This shape is every way you could lay it on the bed. The further out it reaches, the more it holds that way up. Drag the red pin.</p><p class="ans" aria-live="polite"></p><div class="row"><button type="button" class="btn plain" id="angle">Add this angle to the comparison</button></div></div></div></section>`;
  const $ = s => root.querySelector(s);
  const build = () => {
    const s = getSum({ ...p, zoned: null }), out = [{ name: 'As it is', q: Z({ zoned: p.zoned }) }]; if (!s) return out; const t = s.turn && !sameUp(s.turn, p.up) ? s.turn : null, add = (name, q) => { if (!out.some(o => key(o.q) === key(q))) out.push({ name, q }); };
    if (t) add('Turned', Z({ up: t, zoned: null })); add('Two more walls', Z({ walls: Math.min(12, p.walls + 2), zoned: null })); if (t) add('Turned, two more walls', Z({ up: t, walls: Math.min(12, p.walls + 2), zoned: null })); if (!dead) out.push({ name: 'Weak spot solid', q: Z({ zoned: zone }), zone: true }); add('Solid all through', Z({ up: t || p.up, infill: 100, zoned: null })); extra.forEach(e => add(e.name, e.q)); return out;
  }, extra = [];
  const rateQ = q => { const s = getSum(q); return s && rate(s, q.mat, bondOf(q).range); }, blocked = o => o.zone && !zone;
  const draw = () => {
    list = build(); $('#n').textContent = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][list.length] || list.length; const R = list.map(o => blocked(o) ? null : rateQ(o.q)), top = Math.max(p.want * 1.25, ...R.filter(Boolean).map(r => r.everyday)) * 1.06, H = Math.round(Math.max(150, Math.min(330, innerHeight - (innerWidth < 760 ? 480 : 590)))), y = v => v / top * H, tick = [.1, .2, .5, 1, 2, 5, 10, 20, 50, 100, 500].find(t => toUnit(top) / t <= 6) || 1000;
    const marks = Array.from({ length: Math.floor(toUnit(top) / tick) + 1 }, (_, i) => `<i style="bottom:${i * tick / toUnit(top) * H}px"><span>${+(i * tick).toFixed(1)}</span></i>`).join('');
    $('.cols').style.setProperty('--h', H + 'px'); $('.cols').innerHTML = `<div class="rule" aria-hidden="true">${marks}<em>${unit()}</em></div><div class="string" style="bottom:calc(var(--foot) + ${y(p.want)}px)"><b>${fmt(p.want)}</b></div>${list.map((o, i) => { const r = R[i], ok = r && r.everyday >= p.want, z = o.zone && zone && shop.shapes.get(zone.mesh), m = z ? { zone: z } : {}; return `<button type="button" class="col ${r ? ok ? 'ok' : 'low' : 'idle'}" data-i="${i}" aria-pressed="${i === pick}"><img src="${shoot(p.key + (z ? zone.mesh : ''), p.mesh, { color: o.q.color, up: o.q.up, stand: true, pitch: .3, trim: true, ...m })}" alt=""><span class="bar2" style="height:${r ? Math.max(6, y(r.everyday)) : 6}px"></span><span class="cap"><b>${r ? limit(r.everyday) : busy === i || o.zone && busy === 'zone' ? 'Working' : o.zone ? 'Find it' : 'Waiting'}</b><span>${esc(o.name)}</span><small>${r ? `${r.grams.toFixed(0)} g, ${clock(minutesOf(o.q))}` : '&nbsp;'}</small></span></button>`; }).join('')}`;
    const o = list[pick], r = R[pick], b = R[0]; $('#act').innerHTML = !r ? (o?.zone ? '<p>Finding the smallest spot worth making solid takes about half a minute.</p>' : '<p>Working through them one at a time.</p>') : `<p><b>${esc(o.name)}${o.name === 'As it is' ? '' : `, ${esc(upName(p, o.q.up))}`}.</b> ${o.q.walls} walls, ${o.q.infill}% infill${o.zone ? ', orange zone printed solid' : ''}. ${pick && b ? `${(r.kg / b.kg).toFixed(1)} times the strength for ${r.grams >= b.grams ? `${(r.grams - b.grams).toFixed(1)} g more` : `${(b.grams - r.grams).toFixed(1)} g less`} plastic.` : `Should break near ${fmt(r.kg)}.`} ${r.everyday >= p.want ? '' : `Still short of ${fmt(p.want)}.`}</p><div class="row">${key(o.q) === key({ ...p, ...start }) && !pick ? '' : `<button type="button" class="btn" data-a="use">Use this one</button>`}${o.zone ? '<button type="button" class="btn plain" data-a="zone">Save the two STLs</button>' : ''}<a class="btn plain" href="#/${J ? 'job?id=' + esc(J.id) : 'bench'}">${J ? 'Back to the job' : 'Back to the bench'}</a></div>`;
  };
  async function zoneRun() {
    if (zone || busy === 'zone') return; busy = 'zone'; draw(); try { const s = await solve({ ...p, zoned: null }), S = strengthOf(p), F = await run('reinforce', { mesh: p.mesh, key: s.key, opts: { holds: p.holds, load: p.load, dir: p.dir, up: p.up, shell: shellOf(p.walls, p.infill), E0: 2300, S, rhoMat: MATERIALS[p.mat].rho } }, k => { const c = $('.col[data-i="' + list.findIndex(o => o.zone) + '"] .cap b'); if (c) c.textContent = `${Math.round(k * 100)}%`; });
      if (signal.aborted) return; if (F.pick < 0) { pick = 0; toast('Making the weak spot solid would not help this part. Turning it or adding walls does more.'); zone = null; busy = ''; dead = true; draw(); return; } const q = F.points[F.pick], base = getSum({ ...p, zoned: null }), id = 'z' + Date.now().toString(36); await shop.keepShape(id, zoneMesh(F.grid, q.zone));
      zone = { cap: q.load, L: q.load / S.z, P: 1e9, vol: q.grams * 1000 / MATERIALS[p.mat].rho, height: base.height, support: base.support, contact: base.contact, turn: null, mesh: id }; busy = ''; draw(); } catch (e) { busy = ''; if (e.message !== 'CANCELLED') { toast(why(e), { bad: true }); draw(); } }
  }
  if (p.zoned) { await shop.shape(p.zoned.mesh).catch(() => {}); }
  draw(); app.stage.mount($('.tilt'));
  root.addEventListener('click', async e => {
    const c = e.target.closest('.col'), a = e.target.closest('[data-a]')?.dataset.a; if (c) { pick = +c.dataset.i; const o = list[pick]; if (o.zone && !zone && !dead) { draw(); zoneRun(); return; } draw(); root.querySelector(`.col[data-i="${pick}"]`).focus({ preventScroll: true }); if (rig?.sol) lay(o.q.up); }
    if (a === 'use') { const { up, walls, infill, zoned } = list[pick].q; Object.assign(p, { up: [...up], walls, infill, zoned }); app.keep(); if (J) shop.change(`the old settings of ${J.name}`, () => Object.assign(J, plain(p), { job: undefined })); toast(J ? `${J.name} updated` : 'Done. It is on the bench.', J ? { undo: true } : {}); app.go(J ? 'job?id=' + J.id : 'bench'); }
    if (a === 'zone') { const R = toBed(p.up), f = slug(p.name); save(writeSTL(transform(p.mesh, R), f), f + '.stl', 'model/stl'); setTimeout(() => save(writeSTL(transformLike(shop.shapes.get(zone.mesh), R, p.mesh), f + ' zone'), f + '-solid-zone.stl', 'model/stl'), 400); toast('Open both as one object. Set the zone to modifier, 100% infill.'); }
    if (e.target.id === 'angle') { const q = Z({ up: [...at], zoned: null }); e.target.disabled = true; e.target.textContent = 'Checking it'; try { await needSum(q); extra.push({ name: 'Your angle', q }); draw(); pick = list.findIndex(o => key(o.q) === key(q)); draw(); $('.cols').scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (x) { if (x.message !== 'CANCELLED') toast(why(x), { bad: true }); } e.target.disabled = false; e.target.textContent = 'Add this angle to the comparison'; }
  }, { signal });
  let rig, ball, at = [...p.up]; const solved = await solve({ ...p, zoned: null }).catch(e => { if (e.message === 'CANCELLED') throw e; $('#act').innerHTML = `<p role="alert">${esc(why(e))}</p><a class="btn" href="#/bench">Back to the bench</a>`; return null; }); if (!current() || !solved) return; sumFrom({ ...p, zoned: null }, solved); draw();
  const f = sweeper(combine(solved.a.S, p.dir), strengthOf(p), solved.a.use), kgOf = n => f(n).load / G, view = { ...p, zoned: null };
  rig = new Rig(app.stage, $('.live.a'), view, { look: [.7, -1.2], pitch: .42, zoom: .72, marks: false, cord: false, spot: false, tag: false, cool: true }); rig.give(solved); ball = new Balloon(app.stage, $('#ball'), kgOf, n => lay(n, true), signal); signal.addEventListener('abort', () => { rig.end(); ball.end(); }); addEventListener('resize', draw, { signal });
  function lay(n, live) { at = n.map(v => +v.toFixed(4)); ball.set(at); rig.part.up(at); rig.view.stand(at, live ? 0 : 600); rig.view.bed(at, { plate: '#12382e' }); const s = bedStats(p.mesh, at), kg = kgOf(at); $('.ans').innerHTML = `<b>${limit(kg * .2)}</b> every day, ${esc(upName(p, at))}. ${s.contact < 40 ? 'It hardly touches the bed, so it needs a raft. ' : ''}${s.support > 2000 ? 'Needs supports.' : 'Little or no support.'}`; }
  lay(at);
  for (let i = 0; i < list.length; i++) { const o = list[i]; if (o.zone || getSum(o.q)) continue; busy = i; draw(); try { await needSum(o.q); } catch (e) { if (e.message === 'CANCELLED') return; } if (signal.aborted) return; busy = ''; draw(); }
  if (pick === 0) { const r = adviseNow(p); if (r.fix) { const i = list.findIndex(o => !blocked(o) && (rateQ(o.q)?.everyday ?? 0) >= p.want); if (i > 0) { pick = i; draw(); } } }
}
