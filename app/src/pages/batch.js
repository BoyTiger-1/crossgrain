// A tray of parts checked in one go. Your own STLs are held and pulled by a stated guess until you mark them.
import { shop, uid, today } from '../shop.js';
import { advise, adviseNow, applyFix, fromMesh, fromSample, minutesOf, plain, rateOf, ready, run } from '../engine.js';
import { shoot } from '../stage.js';
import { readSTL, dropZone } from '../files.js';
import { PARTS } from '../core/parts.js';
import { clock } from '../core/estimate.js';
import { esc, limit, picker, plural, stamp, toast, toUnit, fromUnit, unit, why } from '../ui.js';
import { reason } from '../words.js';
const tray = []; let all = 3;
export default async function batch(root, app, signal, current) {
  let working = null; const n = () => tray.length;
  const cell = (t, i) => { const p = t.p, r = p && !t.bad && adviseNow(p), c = r && !r.need ? r.call : null, now = p && rateOf(p); return `<article class="slot ${c || ''}" data-i="${i}"><div class="cut">${p ? `<img src="${shoot(p.key, p.mesh, { color: p.color, up: p.up })}" alt="">` : ''}${t === working ? `<i class="run" style="--p:${t.at || 0}%"></i>` : ''}</div><div class="tie"><h3>${esc(t.name)}</h3>${t.bad ? `<p role="alert">${esc(t.bad)}</p>` : c ? `${stamp(c)}<p>${esc(c === 'go' ? `Everyday limit ${limit(now.everyday)}. ${r.now.grams.toFixed(0)} g, ${clock(minutesOf(p))}.` : r.fix ? `Now ${limit(r.now.everyday)}. Fixed, ${limit(r.fix.rate.everyday)}.` : reason(p, r))}</p>` : `<p>${t === working ? 'Working it out' : 'Waiting its turn'}</p>`}
    ${p ? `<label class="wt"><span class="sr">Weight ${esc(t.name)} must hold</span><span class="with"><input type="number" min="0.01" step="any" inputmode="decimal" data-w="${i}" value="${toUnit(p.want)}"><i>${unit()}</i></span></label>` : ''}<div class="row small">${r?.fix ? `<button type="button" class="link" data-a="fix">Fix it</button>` : ''}${p ? '<button type="button" class="link" data-a="bench">Open</button>' : ''}<button type="button" class="link" data-a="out" aria-label="Take ${esc(t.name)} out">Remove</button></div></div></article>`; };
  const draw = () => {
    const calls = tray.map(t => t.p && !t.bad ? adviseNow(t.p) : null), go = calls.filter(r => r?.call === 'go').length, fix = calls.filter(r => r?.fix).length, left = tray.filter((t, i) => !t.bad && (!t.p || calls[i]?.need)).length;
    root.innerHTML = `<section class="foam"><header><h1>${!n() ? 'Tip the whole batch in here' : left ? `${left} still to check` : `${go} of ${n()} good to go`}</h1>${n() ? `<label class="wt"><span>Each must hold</span><span class="with"><input type="number" id="all" min="0.01" step="any" inputmode="decimal" value="${toUnit(all)}"><i>${unit()}</i></span></label>` : ''}${picker('own', n() ? 'Add STLs' : 'Choose STL files', '.stl', n() ? 'btn plain' : 'btn', true)}${n() ? `${fix ? `<button type="button" class="btn" data-a="fixall">Fix ${fix === 1 ? 'the one that can be' : `the ${fix} that can be`}</button>` : ''}${go ? `<button type="button" class="btn green" data-a="jobs">Make ${plural(go, 'job')}</button>` : ''}` : '<button type="button" class="btn plain" data-a="demo">Try it with five samples</button>'}</header>
    ${n() ? `<div class="tray">${tray.map(cell).join('')}</div>${tray.some(t => t.p?.guessed) ? '<p class="foot">Your own files are checked by a guess: held by the largest flat face, pulled at the far end, whichever way is worst, printed the way the file lies. Open one to mark the real spots.</p>' : ''}<button type="button" class="link" data-a="empty">Empty the tray</button>` : `<div class="tray none">${PARTS.map(p => `<div class="slot"><div class="cut hollow" style="--m:url('${shoot(p.id, shop.shapes.get(p.id), { up: p.up })}')"></div></div>`).join('')}</div><p class="foot">Drop any number of files. Each one gets a plain answer: go, turn it, thicken it, or don’t print it.</p>`}</section>`;
  };
  await Promise.all(PARTS.map(p => shop.shape(p.id))); if (!current()) return; draw();
  const tick = k => { working && (working.at = k * 100); root.querySelector('.run')?.style.setProperty('--p', k * 100 + '%'); };
  async function pump() {
    if (working) return; for (;;) {
      const t = tray.find(t => !t.bad && (!t.p || adviseNow(t.p).need)); if (!t || signal.aborted) break; working = t; t.at = 0;
      try { if (!t.p) { const { mesh } = await readSTL(t.file); t.p = await fromMesh(mesh, t.name); t.p.want = all; } if (signal.aborted) break; draw();
        if (!ready(t.p)) { const g = await run('guess', { mesh: t.p.mesh, opts: { up: t.p.up, shell: { wall: t.p.walls * .4, skin: 1, infill: t.p.infill / 100 }, target: 14000, tol: 1e-4 } }, tick); Object.assign(t.p, { holds: g.holds, load: g.load, dir: g.dir, guessed: true }); draw(); }
        await advise(t.p, (_, k) => tick(k)); } catch (e) { if (e.message === 'CANCELLED') return; t.bad = why(e); } working = null; if (!signal.aborted) draw();
    } working = null; if (!signal.aborted) draw();
  }
  const add = files => { for (const f of files) tray.push({ name: f.name.replace(/\.stl$/i, '').slice(0, 60), file: f, ...(/\.stl$/i.test(f.name) ? {} : { bad: 'This is not an STL file.' }) }); draw(); pump(); }; dropZone(root, app, signal, '#own', add); pump();
  const job = p => { const j = { ...plain(p), id: uid('j'), who: '', what: '', due: '', qty: 1, state: 'todo', checks: {}, note: '', made: today(), out: '', ask: '', took: 0 }; delete j.job; return j; };
  root.addEventListener('change', e => { const v = fromUnit(+e.target.value); if (!(v > 0)) return; if (e.target.id === 'all') { all = v; tray.forEach(t => { if (t.p) t.p.want = v; }); } else if (e.target.dataset.w) tray[e.target.dataset.w].p.want = v; else return; draw(); pump(); }, { signal });
  root.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a, i = e.target.closest('.slot')?.dataset.i, t = tray[i]; if (!a) return; const fix = t => { const r = t.p && !t.bad && adviseNow(t.p); if (r?.fix) applyFix(t.p, r.fix); };
    if (a === 'demo') { for (const p of PARTS) tray.push({ name: p.name, p: Object.assign(await fromSample(p.id), { want: all }) }); draw(); } if (a === 'out') { tray.splice(i, 1); draw(); } if (a === 'empty') { tray.length = 0; draw(); } if (a === 'fix') { fix(t); draw(); pump(); } if (a === 'fixall') { tray.forEach(fix); draw(); pump(); }
    if (a === 'bench') { app.use(t.p); app.go('bench'); } if (a === 'jobs') { const l = tray.filter(t => t.p && !t.bad && adviseNow(t.p).call === 'go'); shop.change(plural(l.length, 'new job'), d => l.forEach(t => d.jobs.push(job(t.p)))); toast(`${plural(l.length, 'job')} on the rail`, { undo: true }); app.go('jobs'); }
  }, { signal });
}
