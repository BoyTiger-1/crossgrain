// The bench: one part on its stand, words either side of it, and what to do about it.
import { Rig } from '../rig.js';
import { T } from '../stage.js';
import { shop, today } from '../shop.js';
import { solve, sumFrom, advise, adviseNow, ready, fromSample, revive, applyFix, withMat, plain, callOf, minutesOf, rateOf, run, sample } from '../engine.js';
import { esc, fmt, limit, unit, toUnit, fromUnit, toast, options, picker, CALL, why, SAFETY, say, day } from '../ui.js';
import { reason, fixLabel, range, basis } from '../words.js';
import { nextUp } from '../core/next.js';
import { clock } from '../core/estimate.js';
import { dropZone } from '../files.js';
import { heatCss } from '../core/heat.js';
import { css as lensCss } from '../core/tint.js';

const ease = t => 1 - (1 - t) ** 3, V = a => new T.Vector3(...a);
const DIRS = [['down', 'Down', [0, 0, -1]], ['up', 'Up', [0, 0, 1]], ['xp', 'Along the red axis', [1, 0, 0]], ['xn', 'Against the red axis', [-1, 0, 0]], ['yp', 'Along the green axis', [0, 1, 0]], ['yn', 'Against the green axis', [0, -1, 0]]];
const words = (root, [l, r]) => { const h = root.querySelector('.say'); if (h.dataset.now === l + r) return; h.dataset.now = l + r; h.innerHTML = `<span class="l">${esc(l)}</span> <span class="r">${esc(r)}</span>`; fit(h); };
/** Long words shrink until they fit beside the part. */
function fit(h) { h.style.fontSize = ''; const L = h.querySelector('.l'), R = h.querySelector('.r'); if (innerWidth < 760) { const k = Math.min(1, (innerWidth - 32) / Math.max(L.offsetWidth, R.offsetWidth)); if (k < 1) h.style.fontSize = parseFloat(getComputedStyle(h).fontSize) * k + 'px'; return; } const room = (el, left) => left ? el.offsetLeft + el.offsetWidth - 26 : innerWidth - el.offsetLeft - 26, work = h.closest('.work'), k = Math.min(1, (work ? innerWidth * .5 - L.offsetLeft - 120 : room(L, 1)) / L.offsetWidth, room(R) / R.offsetWidth); if (k < 1) h.style.fontSize = parseFloat(getComputedStyle(h).fontSize) * k + 'px'; }
const refit = (root, signal) => { const f = () => { const h = root.querySelector('.say'); h && fit(h); }; f(); document.fonts?.ready.then(f); addEventListener('resize', f, { signal }); };
const swing = (rig, from, to, ms = 900) => rig.stage.tween(ms, t => { const v = V(from).lerp(V(to), ease(t)); if (v.length() > .05) rig.part.up(v.toArray()); });
const lower = (rig, kg, ms = 900) => { const a = rig.kg; return rig.stage.tween(ms, t => rig.set(a + (kg - a) * ease(t), true)); };

export default async function bench(root, app, signal, current, args) {
  const page = document.body.dataset.page, jobs = shop.doc.jobs;
  if (page === 'home') { const list = nextUp(jobs, callOf, today()); return jobs.length ? todayView(root, app, signal, current, list) : intro(root, app, signal, current); }
  return work(root, app, signal, current, args);
}

const frame = (cls, l, r, lw, rw) => `<section class="bench ${cls}"><div class="live" tabindex="0" role="application" aria-label="The part on its stand. Arrow keys turn it."></div><h1 class="say" data-now="${lw}${rw}"><span class="l">${lw}</span> <span class="r">${rw}</span></h1><div class="side l">${l}</div><div class="side r">${r}</div></section>`;

/* First visit: a hook, and four things to hang on it. */
const THINGS = [['Headphones', .3, 'drop'], ['A wet coat', 2.5, 'drop'], ['A school bag', 6, 'drop'], ['A person', 75, 'hurt']];
async function intro(root, app, signal, current) {
  const p = await fromSample('hook'); if (!current()) return;
  root.innerHTML = frame('intro', `<p class="big">Hang something on this printed hook.</p><div class="hang">${THINGS.map(([n, kg, r], i) => `<button type="button" data-i="${i}" aria-pressed="false"><b>${n}</b><span>${r === 'hurt' ? '' : fmt(kg)}</span></button>`).join('')}</div>`,
    `<div id="why" aria-live="polite"><p class="big">A 3D print is a stack of layers, and it splits between them. See where before you print it.</p></div><div class="row" id="act"></div>`, 'Will it', 'hold?');
  const $ = s => root.querySelector(s); app.stage.mount($('.bench')); refit(root, signal); const phone = innerWidth < 760;
  const rig = new Rig(app.stage, $('.live'), p, { room: {}, dims: true, look: [.62, -1.2], pitch: .1, zoom: phone ? .74 : .66, shift: phone ? .02 : -.02, markOn: 0, steer: false, tag: true, onSnap: v => { say(`It broke at ${fmt(v.kg)}`); acts(); }, onMend: () => acts() }); signal.addEventListener('abort', () => rig.end());
  let r = null, busy = false;
  const acts = () => { $('#act').innerHTML = (r?.fix ? `<button type="button" class="btn" data-a="fix">${fixLabel(p, r)}</button>` : r?.call === 'go' ? '<button type="button" class="btn" data-a="job">Make it a job</button>' : '') + picker('own', 'Check my own part', '.stl,.json', r?.fix || r?.call === 'go' ? 'btn plain' : 'btn') + `<button type="button" class="link" data-a="break">${rig.broken ? 'Put it back' : 'Break it'}</button><button type="button" class="link" data-a="shop">See a workshop in use</button>`; };
  const tell = () => { r = adviseNow(p); words(root, CALL[r.call]); $('#why').innerHTML = `<p class="big">${esc(reason(p, r))}</p>`; acts(); };
  acts(); rig.view.look(rig.view.yaw - .55, .1, 1); const s = await solve(p); if (!current()) return; rig.give(s); rig.view.yaw -= .7; rig.view.look(Math.atan2(-1.2, .62), .1, 1500); lower(rig, 2.5);
  root.addEventListener('click', async e => {
    const h = e.target.closest('.hang button'), a = e.target.closest('[data-a]')?.dataset.a;
    if (h) { const [n, kg, risk] = THINGS[h.dataset.i]; root.querySelectorAll('.hang button').forEach(b => b.setAttribute('aria-pressed', b === h)); Object.assign(p, { want: kg, risk, what: n }); rig.mend(true); tell(); $('.bench').classList.add('chosen'); if (phone) requestAnimationFrame(() => ($('#act .btn') || $('#why')).scrollIntoView({ block: 'end', behavior: 'smooth' })); lower(rig, risk === 'hurt' ? 0 : kg); }
    if (a === 'break') { if (rig.broken) { rig.mend(); rig.set(0); lower(rig, p.want < rig.v.kg ? p.want : 0); acts(); } else lower(rig, rig.v.kg * 1.02, 800); }
    if (a === 'fix' && !busy) { busy = true; const was = [...p.up]; applyFix(p, r.fix); tell(); rig.mend(true); swing(rig, was, p.up.map(Math.abs)); const w = p.want; try { const q = await solve(p); if (current()) { const y = rig.kg; rig.give(q); rig.kg = y; rig.apply(); lower(rig, w); } } finally { busy = false; } }
    if (a === 'job') { app.use(p); app.go('job?new=1'); } if (a === 'shop') { const { sampleShop } = await import('../samples.js'); await sampleShop(); app.go('jobs'); }
  }, { signal });
  dropZone(root, app, signal, '#own');
}

/* Coming back: the next job is already on the stand. */
async function todayView(root, app, signal, current, list) {
  const top = list[0], j = top ? shop.job(top.id) : null, p = j ? await revive(j) : await app.need(); if (!current()) return;
  const verb = { Print: ['Print', 'this next.'], Turn: ['Turn', 'this one.'], Thicken: ['Thicken', 'this one.'], Rethink: ['Rethink', 'this one.'], Refuse: ['Say no', 'to this.'], Check: ['Check', 'this one.'], 'Look in on': ['Look in', 'on this.'], 'Hand over': ['Hand', 'this over.'], 'Ask about': ['Still', 'holding?'] }[top?.verb] || ['All', 'done.'];
  const strips = shop.doc.strips.length, breaks = shop.doc.breaks.length, line = x => `<a href="#/job?id=${esc(x.id)}" class="todo ${x.late ? 'late' : ''}"><b>${esc(x.verb)}</b><span>${esc(x.name)}${x.who ? `<small>${esc(x.who)}</small>` : ''}</span><em>${esc(x.when)}</em></a>`;
  root.innerHTML = frame('today', j ? `<p class="big">${esc(j.name)}${j.who ? ` for ${esc(j.who)}` : ''}${j.due ? `, ${esc(top.when)}` : ''}.</p><p>${esc(whyLine(p, j))}</p><div class="row"><a class="btn" href="#/job?id=${esc(j.id)}">Open the job</a></div>` : `<p class="big">Nothing is waiting. The bench is yours.</p><div class="row"><a class="btn" href="#/bench">Check a part</a></div>`,
    `<div class="slip paper"><h2>${list.length > 1 ? 'After that' : 'On the side'}</h2><div class="todos">${list.slice(1, 4).map(line).join('') || '<p>No other jobs are waiting.</p>'}${!strips ? '<a href="#/printers" class="todo"><b>Test</b><span>your printer<small>Three strips and a bottle of water make every answer sharper</small></span></a>' : !breaks ? '<a href="#/breaks" class="todo"><b>Log</b><span>a part that broke<small>It teaches this printer</small></span></a>' : ''}</div><div class="row"><a class="link" href="#/jobs">See every job</a>${picker('own', 'Check a new part', '.stl,.json', 'link')}</div></div>`, ...verb);
  const phone = innerWidth < 760; app.stage.mount(root.querySelector('.bench')); refit(root, signal); const rig = new Rig(app.stage, root.querySelector('.live'), p, { room: {}, dims: true, look: look(p), pitch: .12, zoom: phone ? .74 : .66, shift: phone ? .02 : -.02, markOn: 0, steer: false, spot: false, tag: true, cool: true }); signal.addEventListener('abort', () => rig.end()); dropZone(root, app, signal, '#own');
  rig.view.yaw -= .8; rig.view.look(rig.view.yaw + .8, .12, 1300); if (ready(p)) try { const s = await solve(p); if (current()) { rig.give(s); lower(rig, Math.min(p.want, rig.v.kg * .9)); } } catch (e) { if (e.message === 'CANCELLED') throw e; }
}
const look = p => p.sample ? sample(p.sample).view : [.75, -1.2];
function whyLine(p, j) { const r = adviseNow(p), s = rateOf(p); if (j.state === 'printing') return `About ${clock(minutesOf(p))} on ${shop.printer(p.printer).name}. Tick off the checklist as you go.`; if (j.state === 'done') return `Everyday limit ${limit(s.everyday)}. Print its label and safe-load sheet.`; if (j.state === 'out') return `Handed over ${day(j.out)}. Ask how it is holding, and note it if it broke.`; return r.need ? 'It has not been checked at these settings.' : reason(p, r); }

/* The working view. */
async function work(root, app, signal, current, args) {
  if (args.get('job')) { const j = shop.job(args.get('job')); if (j) app.use(await revive({ ...j, job: j.id })); }
  const p = await app.need(); if (!current()) return; const J = p.job && shop.job(p.job); if (p.job && !J) p.job = null;
  let mode = ready(p) ? '' : p.holds.length ? 'push' : 'hold', r = null, seq = 0, lens = false, timer;
  root.innerHTML = frame('work', '<div class="paper" id="ask"></div>', '<div class="paper" id="answer" aria-live="polite"></div>', 'Will it', 'hold?') ; const $ = s => root.querySelector(s); app.stage.mount($('.bench')); refit(root, signal); const phone = innerWidth < 760;
  $('.live').insertAdjacentHTML('beforeend', '<div class="wait" hidden><i></i><span>Working it out</span></div>');
  const rig = new Rig(app.stage, $('.live'), p, { room: {}, dims: true, look: look(p), pitch: .14, zoom: phone ? .76 : .6, shift: phone ? .02 : .055, steer: false, place, onSnap: v => { say(`It broke at ${fmt(v.kg)}`); answer(); }, onMend: () => answer(), onTick: () => slider() }); signal.addEventListener('abort', () => rig.end());
  const key = document.createElement('div'); key.className = 'key'; $('.live').append(key); const wait = $('.wait');
  const legend = () => { const f = lens ? lensCss : heatCss; key.innerHTML = `<span>squashed</span><i style="background:linear-gradient(90deg,${Array.from({ length: 13 }, (_, i) => f(-1 + i / 6)).join(',')})"></i><span>pulled apart</span><button type="button" class="link" data-a="lens" aria-pressed="${lens}">${lens ? 'Plain colours' : 'Polarised view'}</button>`; key.hidden = !rig.v; };
  const slider = () => { const s = $('#kg'); if (s && rig.v && document.activeElement !== s) s.value = rig.kg / rig.max * 1000; };
  function place(h) {
    if (!h || !mode) return; const s = rig.part.size, n = h.n.map(v => +v.toFixed(3)), at = h.p.map(v => +v.toFixed(3)); p.sample && (p.holds = [...p.holds]);
    if (mode === 'hold') p.holds = [...p.holds, { p: at, r: +Math.max(2.5, s * .055).toFixed(1) }].slice(-8); else { p.load = { p: at, r: +Math.max(2, s * .05).toFixed(1), n }; if (Math.abs(n[2]) < .3 && !p.dirSet) p.dir = [0, 0, -1]; mode = ''; }
    p.zoned = null; p.guessed = false; drop(); app.keep(); if (!mode && ready(p)) go(); else draw();
  }
  const drop = () => { rig.sol = null; rig.v = null; rig.view.pull(null); rig.part.warm(0); rig.marks(); r = null; };
  const dirNow = () => DIRS.find(d => V(d[2]).dot(V(p.dir)) > .999)?.[0] || 'own';
  function asked() {
    rig.o.place = mode ? place : null; rig.o.cord = !mode; const D = shop.doc;
    if (mode) { $('#ask').innerHTML = `<h2>${mode === 'hold' ? 'Click every place it is held' : 'Click where it gets pulled'}</h2><p>${mode === 'hold' ? 'Screws, clamps, glue. Drag to turn the part round.' : 'The spot where the weight hangs or the hand pulls.'}</p>${mode === 'hold' ? `<div class="row">${p.holds.length ? `<button type="button" class="btn" data-a="held">${p.holds.length} marked, next</button><button type="button" class="link" data-a="again">Start again</button>` : '<button type="button" class="btn plain" data-a="guess">Mark it for me</button>'}</div>${p.holds.length ? '' : '<p class="hint">That holds it by its largest flat face and pulls at the far end, whichever way is worst.</p>'}` : ''}`; return; }
    $('#ask').innerHTML = `<label class="name"><span class="sr">Name of this part</span><input id="name" value="${esc(p.name)}" maxlength="60" autocomplete="off"></label>${J ? `<p class="hint">Part of a job${J.who ? ` for ${esc(J.who)}` : ''}. Changes here change the job.</p>` : ''}
    <div class="duo"><label><span>It must hold</span><span class="with"><input type="number" id="want" min="0.01" max="2000" step="any" inputmode="decimal" value="${toUnit(p.want)}"><i>${unit()}</i></span></label><label><span>Pulled</span><select id="dir">${p.guessed || dirNow() === 'own' ? '<option value="own" selected>Worst way</option>' : ''}${DIRS.map(d => `<option value="${d[0]}" ${dirNow() === d[0] ? 'selected' : ''}>${d[1]}</option>`).join('')}</select></label></div>
    <fieldset><legend>If it broke</legend><label class="pick2"><input type="radio" name="risk" value="drop" ${p.risk !== 'hurt' ? 'checked' : ''}><span>Something drops</span></label><label class="pick2"><input type="radio" name="risk" value="hurt" ${p.risk === 'hurt' ? 'checked' : ''}><span>Someone could get hurt</span></label></fieldset>
    <details ${asked.open ? 'open' : ''}><summary>${p.walls} walls, ${p.infill}% infill, ${esc(shop.filament(p.filament).name)}</summary><div class="duo"><label><span>Walls</span><input type="number" id="walls" min="1" max="12" value="${p.walls}"></label><label><span>Infill %</span><input type="number" id="infill" min="0" max="100" step="5" value="${p.infill}"></label></div><div class="duo"><label><span>Printer</span><select id="printer">${options(D.printers, p.printer)}</select></label><label><span>Filament</span><select id="filament">${options(D.filaments, p.filament)}</select></label></div></details>
    <div class="row small"><button type="button" class="link" data-a="hold">Move where it is held</button><button type="button" class="link" data-a="push">Move the pull</button>${picker('own', 'Open another part', '.stl,.json', 'link')}</div>`;
    $('#ask details').addEventListener('toggle', e => { asked.open = e.target.open; });
  }
  function answer() {
    legend(); const box = $('#answer'), v = rig.v; box.hidden = !!mode; if (mode) { words(root, mode === 'hold' ? ['Where is', 'it held?'] : ['Where is', 'it pulled?']); return; }
    if (rig.failed) { words(root, ['Not', 'yet.']); box.innerHTML = `<h2>It could not be worked out</h2><p role="alert">${esc(rig.failed)}</p><div class="row"><button type="button" class="btn" data-a="hold">Mark it again</button></div>`; return; }
    if (!v && p.risk !== 'hurt') { words(root, CALL.unchecked); box.innerHTML = '<h2>Working it out</h2><p>The part is cut into about 14,000 small blocks and pulled three ways. It takes a few seconds.</p>'; return; }
    const pending = !r || r.need, call = pending ? null : r.call; words(root, call ? CALL[call] : ['Not like', 'this.']);
    box.innerHTML = `<p class="why">${esc(pending ? `At ${fmt(p.want)} it is over its everyday limit. Looking for a fix${'.'.repeat(1 + (answer.n || 0) % 3)}` : reason(p, r))}</p>${v && call !== 'never' ? `<dl><div><dt>Everyday limit</dt><dd>${limit(p.zoned ? r?.now?.everyday ?? v.everyday : v.everyday)}</dd></div><div><dt>Breaks at about</dt><dd>${fmt(p.zoned ? r?.now?.kg ?? v.kg : v.kg)}</dd></div><div><dt>Could be</dt><dd class="s">${range(rateOf(p) || v)}</dd></div><div><dt>To print</dt><dd class="s">${rateOf(p) ? `${rateOf(p).grams.toFixed(0)} g, ${clock(minutesOf(p))}` : ''}</dd></div></dl>` : ''}
    <div class="row">${r?.fix ? `<button type="button" class="btn" data-a="fix">${fixLabel(p, r)}</button>` : ''}${call === 'never' ? '' : J ? `<a class="btn ${r?.fix ? 'plain' : ''}" href="#/job?id=${esc(J.id)}">Back to the job</a>` : `<button type="button" class="btn ${r?.fix ? 'plain' : ''}" data-a="job">Make it a job</button>`}</div>
    ${v && call !== 'never' ? `<label class="pull"><span>Pull it by hand</span><input type="range" id="kg" min="0" max="1000" value="${rig.kg / rig.max * 1000}"></label>` : ''}<div class="row small">${call === 'never' ? '' : `<a class="link" href="#/fix">Compare every fix</a>`}<button type="button" class="link" data-a="wall">Hang it on the parts wall</button>${rig.broken ? '<button type="button" class="link" data-a="mend">Put it back together</button>' : ''}</div><p class="hint">${esc(call === 'never' ? SAFETY : basis(p))}${p.guessed && call !== 'never' ? ' The held and pulled spots are a guess. Move them if they are wrong.' : ''}</p>`;
  }
  const draw = () => { asked(); answer(); };
  async function think() { const id = ++seq; r = adviseNow(p); answer(); if (!r.need) return; try { await advise(p, () => { if (id !== seq || signal.aborted) return; answer.n = (answer.n || 0) + 1; const y = $('#answer .why'); if (y && r?.need) y.textContent = `At ${fmt(p.want)} it is over its everyday limit. Looking for a fix${'.'.repeat(1 + (answer.n >> 3) % 3)}`; }); if (id !== seq || signal.aborted) return; r = adviseNow(p); answer(); say(CALL[r.call]?.join(' ')); } catch (e) { if (e.message !== 'CANCELLED' && id === seq) { r = null; $('#answer .why').textContent = why(e); } } }
  async function go(from) {
    const id = ++seq; r = null; rig.failed = ''; wait.hidden = false; wait.querySelector('i').style.setProperty('--p', '0%'); draw();
    try {
      const s = await solve(p, k => wait.querySelector('i').style.setProperty('--p', k * 100 + '%')); if (id !== seq || signal.aborted) return; wait.hidden = true; const kg = rig.kg; if (from) swing(rig, from, p.up); rig.give(s); if (!Number.isFinite(rig.v?.kg)) throw new Error('NOT_LOADED');
      sumFrom(p, s); rig.kg = Math.min(kg, rig.v.kg * .9); rig.apply(); lower(rig, Math.min(p.want, rig.v.kg * .97)); draw(); await think();
    } catch (e) { if (e.message === 'CANCELLED' || id !== seq) return; wait.hidden = true; rig.v = null; rig.failed = why(e); answer(); }
  }
  const keep = () => { app.keep(); if (J) shop.change('', () => Object.assign(J, plain(p), { job: undefined })); };
  root.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'hold') { p.holds = []; p.zoned = null; mode = 'hold'; rig.failed = ''; drop(); draw(); } if (a === 'push') { mode = 'push'; draw(); } if (a === 'again') { p.holds = []; rig.marks(); draw(); } if (a === 'held') { mode = p.load ? '' : 'push'; keep(); mode ? draw() : go(); }
    if (a === 'guess') { const id = ++seq; e.target.disabled = true; e.target.textContent = 'Looking'; try { const g = await run('guess', { mesh: p.mesh, opts: { up: p.up, shell: { wall: p.walls * .4, skin: 1, infill: p.infill / 100 }, target: 14000, tol: 1e-4 } }); if (id !== seq) return; Object.assign(p, { holds: g.holds, load: g.load, dir: g.dir, guessed: true }); mode = ''; rig.marks(); keep(); go(); } catch (x) { if (x.message !== 'CANCELLED') { toast(why(x), { bad: true }); draw(); } } }
    if (a === 'fix') { const was = [...p.up]; applyFix(p, r.fix); keep(); rig.mend(true); toast('Settings changed. The slicer needs the same ones.'); go(was); }
    if (a === 'lens') { lens = !lens; rig.part.lens(lens); app.stage.dirty = true; legend(); } if (a === 'mend') { rig.mend(true); rig.kg = 0; rig.apply(); lower(rig, Math.min(p.want, rig.v.kg * .9)); answer(); }
    if (a === 'job') { keep(); app.go('job?new=1'); }
    if (a === 'wall') { const { hang } = await import('../wall.js'); if (await hang(p)) { keep(); draw(); } }
  }, { signal });
  root.addEventListener('input', e => {
    const { id, value, name } = e.target; if (id === 'kg') { if (rig.v) { rig.set(value / 1000 * rig.max, true); } return; }
    if (id === 'name') { p.name = value.trim().slice(0, 60) || 'Part'; keep(); return; } if (id === 'want') { const v = fromUnit(+value); if (v > 0) { p.want = v; keep(); clearTimeout(timer); timer = setTimeout(() => { if (rig.v) { if (rig.broken) rig.mend(true); lower(rig, Math.min(p.want, rig.v.kg * .97), 500); think(); } }, 300); } return; }
    if (name === 'risk') { p.risk = value; keep(); think(); return; } if (id === 'dir') { const d = DIRS.find(d => d[0] === value); if (!d) return; p.dir = d[2]; p.zoned = null; p.guessed = false; keep(); if (rig.sol) { rig.mend(true); sumFrom(p, rig.sol); rig.refresh(); rig.kg = 0; rig.apply(); lower(rig, Math.min(p.want, rig.v.kg * .9)); think(); } return; }
    if (id === 'walls' || id === 'infill') { const v = Math.round(+value), ok = id === 'walls' ? v >= 1 && v <= 12 : v >= 0 && v <= 100; if (!ok || value === '') return; p[id] = v; p.zoned = null; keep(); clearTimeout(timer); timer = setTimeout(() => { $('#ask summary').textContent = `${p.walls} walls, ${p.infill}% infill, ${shop.filament(p.filament).name}`; go2(); }, 500); }
    if (id === 'printer' || id === 'filament') { p[id] = value; withMat(p); p.zoned = null; keep(); $('#ask summary').textContent = `${p.walls} walls, ${p.infill}% infill, ${shop.filament(p.filament).name}`; if (rig.sol) { rig.mend(true); rig.refresh(); think(); } }
  }, { signal });
  async function go2() { const f = document.activeElement?.id; await go(); if (f && $('#' + f) && document.activeElement === document.body) $('#' + f).focus(); }
  dropZone(root, app, signal, '#own'); draw(); if (!mode) go();
}
