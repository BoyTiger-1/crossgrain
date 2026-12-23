import { Rig } from '../rig.js';
import { solve, fmt, verdict, shelf, plain, bondOf, settings } from '../project.js';
import { css } from '../core/tint.js';
import { MATERIALS } from '../core/strength.js';
import { esc } from '../charts.js';

export const ramp = () => `linear-gradient(90deg, ${Array.from({ length: 21 }, (_, i) => css(-1 + i / 10)).join(',')})`;
export const WHY = { NOT_HELD: 'The part is not held firmly enough. Mark where it is screwed, clamped or glued, on the same piece as the pull.', NOT_LOADED: 'The pull has to land on the part. Click a spot on its surface.' };
export function judge(v, want) { return want <= v.everyday ? ['Yes, with room to spare', 'That is under the everyday limit.'] : want < v.low ? ['Maybe, but not for daily use', 'It may hold today, but plastic under steady load keeps creeping, and prints vary.'] : want < v.kg ? ['Too close to call', 'Some prints of this part would break at that weight.'] : ['No, it breaks first', 'Try another way up, or fill the weak zone.']; }
export default async function load(root, app, signal) {
  const p = app.need(), name = s => root.querySelector(s);
  root.innerHTML = `${app.steps('load')}<div class="work"><div class="live" tabindex="0" role="application" aria-label="${esc(p.name)}. Arrow keys turn it."><div class="tools"></div><div class="scale" style="--ramp:${ramp()}"><i></i><div><span>squashed</span><span>at rest</span><span>pulled to its limit</span></div></div><div class="wait" hidden><i></i><span></span></div></div>
  <div class="side"><div id="top"></div><div id="ctl"></div></div></div>`;
  name('.who').textContent = p.name;
  const live = name('.live'), tools = name('.tools'), wait = name('.wait'), head = name('#top'), ctl = name('#ctl'); let mode = !p.holds.length ? 'hold' : !p.load ? 'push' : '', busy = 0;
  const rig = new Rig(app.stage, live, p, { look: p.sample ? undefined : [.75, -1.2], zoom: .92, from: app.from, kg: 0, onVerdict: () => draw(), onKg: k => { const r = name('#kg'); if (r) r.value = k / rig.max * 1000; draw(); }, onSnap: v => { draw(); app.say(`Snapped at ${fmt(v.kg)}`); }, onMend: () => draw(), place });
  app.from = null; signal.addEventListener('abort', () => { app.from = rig.end(); });
  function place(h) { if (!h || !mode) return; const s = rig.part.size; if (mode === 'hold') { if (p.holds.length >= 8) p.holds = []; p.holds = [...p.holds, { p: h.p, r: +Math.max(2.5, s * .055).toFixed(1) }]; } else { p.load = { p: h.p, r: +Math.max(2, s * .05).toFixed(1), n: h.n }; p.dir = Math.abs(h.n[2]) > .3 ? [0, 0, -1] : h.n.map(v => +v.toFixed(3)); mode = ''; } p.zone = null; p.fill = null; rig.sol = null; rig.v = null; rig.view.pull(null); rig.marks(); menu(); if (p.holds.length && p.load && !mode) go(); else draw(); }
  function menu() {
    rig.o.place = mode ? place : null; const first = !rig.sol && (!p.holds.length || !p.load);
    tools.innerHTML = mode ? `<p><b>${mode === 'hold' ? 'Click every place it is held: screws, clamps, glue.' : 'Click where it gets pulled or pushed.'}</b></p>${mode === 'hold' && p.holds.length ? `<button data-m="${p.load ? 'done' : 'push'}">${p.holds.length} marked, next</button><button class="text" data-m="clear">Start again</button>` : ''}` : `<button class="text" data-m="hold">Move where it is held</button><button class="text" data-m="push">Move the pull</button>`;
    if (first && mode === 'push' && !p.holds.length) mode = 'hold';
  }
  tools.addEventListener('click', e => { const m = e.target.dataset.m; if (!m) return; if (m === 'hold') p.holds = []; if (m === 'clear') { p.holds = []; mode = 'hold'; } else mode = m === 'done' ? '' : m; rig.marks(); menu(); if (!mode && p.holds.length && p.load) go(); else draw(); }, { signal });
  const draw = () => {
    const v = rig.v;
    if (!v) { head.innerHTML = busy ? '<h1>Working it out</h1>' : `<h1>${mode === 'push' ? 'Now, where is it pulled?' : 'Where is it held?'}</h1><p>Turn the part by dragging. White stripes show what is fixed. The ring shows the pull.</p>`; return; }
    const [say, why] = judge(v, p.want);
    head.innerHTML = `<h1 class="sr">Pull on the ${esc(p.name.toLowerCase())}</h1><p class="lab">${rig.broken ? 'Snapped at about' : 'Snaps at about'}</p><p class="answer">${fmt(v.kg).replace(' ', '<span class="sr"> </span><small style="font-size:.36em;letter-spacing:-.03em;margin-left:.15em">')}</small></p><p style="margin-top:14px">${v.mode === 'layer' ? 'The layers peel apart first. Turning it may help.' : 'The plastic itself gives first, so this way up is already a good one.'}</p>
    <div class="pair" style="margin-top:18px"><div class="fig"><span class="lab">Everyday limit</span><b>${fmt(v.everyday)}</b></div><div class="fig"><span class="lab">Could be anywhere from</span><b>${fmt(v.low).replace(/ .*/, '')} to ${fmt(v.high)}</b></div></div>
    <p class="note" style="margin-top:18px"><b>Will it hold ${fmt(p.want)}? ${say}.</b> ${why}</p>`;
  };
  ctl.innerHTML = `<div style="display:grid;gap:18px"><label><span class="lab">Pull harder</span><input type="range" id="kg" min="0" max="1000" value="0"></label><div class="row"><button id="snap">Snap it</button><a class="btn line" href="#/turn">Find a better way up</a></div>
  <details><summary>Weight, plastic and settings</summary><div><div class="pair"><label><span class="lab">It has to hold (${settings.get().unit})</span><input type="number" id="want" min="0.1" max="500" step="0.1" value="${+(settings.get().unit === 'lb' ? p.want * 2.20462 : p.want).toFixed(1)}"></label><label><span class="lab">Plastic</span><select id="mat">${Object.entries(MATERIALS).map(([k, m]) => `<option value="${k}" ${k === p.mat ? 'selected' : ''}>${m.name}</option>`).join('')}</select></label></div>
  <div class="pair"><label><span class="lab">Walls <b id="wl">${p.walls}</b></span><input type="range" id="walls" min="1" max="8" value="${p.walls}"></label><label><span class="lab">Infill <b id="il">${p.infill}%</b></span><input type="range" id="infill" min="5" max="100" step="5" value="${p.infill}"></label></div><p class="dim" id="bond"></p></div></details>
  <div class="row"><button class="text" id="save">Keep it on the shelf</button><button class="text" id="unit">Show ${settings.get().unit === 'kg' ? 'pounds' : 'kilograms'}</button></div></div>`;
  const bond = () => { const b = bondOf(p.mat); name('#bond').innerHTML = b.n ? `Layer bond learned from ${b.n} of your own test strips.` : `Layer bond is a typical value for ${MATERIALS[p.mat].name}. <a href="#/printer">Measure your printer</a> to narrow the range. ${MATERIALS[p.mat].name} softens near ${MATERIALS[p.mat].soft} °C.`; }; bond();
  const on = (s, t, f) => name(s).addEventListener(t, f, { signal }); let timer;
  on('#kg', 'input', e => { if (rig.v) { rig.set(e.target.value / 1000 * rig.max, true); draw(); } }); on('#snap', 'click', () => { if (!rig.v) return; if (rig.broken) { rig.mend(); rig.set(0); } else { const a = rig.kg, to = rig.v.kg * 1.01; app.stage.tween(700, t => rig.set(a + (to - a) * t)); } });
  on('#want', 'input', e => { const v = +e.target.value; if (v > 0) { p.want = settings.get().unit === 'lb' ? v / 2.20462 : v; draw(); } }); on('#mat', 'change', e => { p.mat = e.target.value; p.fill = null; bond(); rig.refresh(); });
  for (const k of ['walls', 'infill']) on('#' + k, 'input', e => { p[k] = +e.target.value; p.fill = null; name(k === 'walls' ? '#wl' : '#il').textContent = p[k] + (k === 'infill' ? '%' : ''); clearTimeout(timer); timer = setTimeout(go, 350); });
  on('#save', 'click', async e => { try { const v = rig.v || {}; await shelf.put({ ...plain(p), id: p.id, kg: v.kg, everyday: v.everyday, saved: Date.now() }); e.target.textContent = 'Kept on this device'; } catch { e.target.textContent = 'This browser would not save it'; } }); on('#unit', 'click', () => { settings.set({ unit: settings.get().unit === 'kg' ? 'lb' : 'kg' }); dispatchEvent(new HashChangeEvent('hashchange')); });
  async function go() {
    const id = ++busy; wait.hidden = false; wait.querySelector('span').textContent = 'Solving the part'; if (!rig.v) draw();
    try { const s = await solve(p, k => wait.querySelector('i').style.setProperty('--p', k * 100 + '%')); if (id !== busy || signal.aborted) return; const kg = rig.kg; rig.kg = 0; rig.give(s); if (!rig.v || !Number.isFinite(rig.v.kg)) throw new Error('NOT_LOADED'); rig.kg = Math.min(kg || rig.v.kg * .55, rig.v.kg * .9); rig.apply(); name('#kg').value = rig.kg / rig.max * 1000; draw(); }
    catch (e) { if (id !== busy || e.message === 'CANCELLED') return; rig.v = null; mode = 'hold'; menu(); head.innerHTML = `<h1>That did not solve</h1><p class="err" role="alert">${esc(WHY[e.message] || e.message)}</p>`; } finally { if (id === busy) wait.hidden = true; }
  }
  const obs = new MutationObserver(() => { name('#snap').textContent = live.classList.contains('snapped') ? 'Put it back' : 'Snap it'; }); obs.observe(live, { attributes: true, attributeFilter: ['class'] }); signal.addEventListener('abort', () => obs.disconnect());
  menu(); draw(); if (!mode) await go(); void verdict;
}
