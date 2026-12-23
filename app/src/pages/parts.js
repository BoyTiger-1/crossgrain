// The parts wall: a shadow board where every part hangs in its painted outline.
import { shop } from '../shop.js';
import { revive, rateOf, withMat, upName, minutesOf } from '../engine.js';
import { shoot } from '../stage.js';
import { setupOf } from '../wall.js';
import { dropZone, exportOne } from '../files.js';
import { esc, picker, plural, limit, toast, day, save, slug } from '../ui.js';
import { PARTS } from '../core/parts.js';
import { clock } from '../core/estimate.js';
let find = '', open = null;
export default async function parts(root, app, signal, current) {
  const D = shop.doc; for (const k of new Set([...D.parts.map(p => p.key), ...(D.parts.length ? [] : PARTS.map(p => p.id))])) await shop.shape(k).catch(() => {}); if (!current()) return;
  const pic = (key, up, color, o) => { const m = shop.shapes.get(key); return m ? shoot(key, m, { up, color, ...o }) : ''; }, color = s => shop.filament(s.filament).color;
  const peg = (inner, img, i, name) => `<div class="peg" style="--i:${i}"><div class="ghost" style="--m:url('${img}')"></div><img src="${img}" alt="">${inner}<span class="hook"></span><span class="sr">${esc(name)}</span></div>`;
  const draw = () => {
    const q = find.toLowerCase(), l = D.parts.filter(p => !q || `${p.name} ${p.note} ${p.versions.map(v => v.note).join(' ')}`.toLowerCase().includes(q)), p = open && shop.part(open);
    const wall = D.parts.length ? l.map((p, i) => { const s = setupOf(p), r = rateOf(withMat({ ...s })), n = p.versions.length; return `<button type="button" data-open="${esc(p.id)}" aria-pressed="${open === p.id}">${peg('', pic(p.key, s.up, color(s)), i, p.name)}<span class="plate"><b>${esc(p.name)}</b><em>${r ? `up to ${limit(r.everyday)}` : 'not checked'}${n > 1 ? `, version ${n}` : ''}</em></span></button>`; }).join('') || '<p class="big">Nothing by that name.</p>'
      : PARTS.map((s, i) => `<button type="button" data-sample="${s.id}">${peg('', pic(s.id, s.up, ['#f4f1e8', '#3d7fc4', '#d5432c', '#f4f1e8', '#2f8f6b'][i]), i, s.name)}<span class="plate"><b>${s.name}</b><em>sample</em></span></button>`).join('');
    root.innerHTML = `<section class="pegwall ${p ? 'split' : ''}"><header><h1>${D.parts.length ? `${plural(D.parts.length, 'part')} on the wall` : 'Nothing of yours is up here yet'}</h1>${D.parts.length ? `<label class="find"><span class="sr">Find a part</span><input type="search" id="find" placeholder="Find a part" value="${esc(find)}"></label>` : ''}${picker('own', 'Open an STL', '.stl,.json', 'btn')}<a class="btn plain" href="#/trace">Copy a broken part</a></header>${D.parts.length ? '' : '<p class="big">Take a sample down to try it, or drop an STL anywhere on this page. Files stay on this device.</p>'}
    <div class="board"><div class="pegs">${wall}</div>${p ? drawer(p) : ''}</div></section>`;
  };
  const drawer = p => `<aside class="paper pad" aria-label="${esc(p.name)}"><label class="name"><span class="sr">Name</span><input id="pname" maxlength="60" value="${esc(p.name)}"></label><label><span>Note</span><textarea id="pnote" maxlength="600" placeholder="Where it is used, what to watch for">${esc(p.note)}</textarea></label><div class="row"><button type="button" class="btn" data-a="job">Make a job</button><button type="button" class="btn plain" data-a="bench" data-n="">Put it on the bench</button></div>
    <h3>${plural(p.versions.length, 'version')}</h3><ol class="vers">${[...p.versions].reverse().map(v => { const s = withMat({ ...setupOf(p, v) }), r = rateOf(s); return `<li><img src="${pic(p.key, s.up, color(s))}" alt=""><div><b>Version ${v.n}</b> <span>${day(v.date)}</span><p>${esc(v.note || 'No note')}</p><p class="hint">${esc(upName(s))}, ${s.walls} walls, ${s.infill}%${s.zoned ? ', solid zone' : ''}${r ? `. Up to ${limit(r.everyday)}, ${r.grams.toFixed(0)} g, ${clock(minutesOf(s))}` : ''}</p><button type="button" class="link" data-a="bench" data-n="${v.n}">Open version ${v.n}</button></div></li>`; }).join('')}</ol>
    <div class="row small"><button type="button" class="link" data-a="file">Save as a file</button><button type="button" class="link" data-a="drop">Take it down</button><button type="button" class="link" data-a="close">Close</button></div></aside>`;
  draw(); dropZone(root, app, signal, '#own');
  root.addEventListener('input', e => { const { id, value } = e.target; if (id === 'find') { find = value; const at = e.target.selectionStart; draw(); const f = root.querySelector('#find'); f.focus(); f.setSelectionRange(at, at); } const p = open && shop.part(open); if (id === 'pnote') shop.change('', () => { p.note = value; }); if (id === 'pname' && value.trim()) { shop.change('', () => { p.name = value.trim(); }); root.querySelector(`[data-open="${open}"] .plate b`).textContent = p.name; } }, { signal });
  root.addEventListener('click', async e => {
    const o = e.target.closest('[data-open]'), s = e.target.closest('[data-sample]'), b = e.target.closest('[data-a]');
    if (o) { open = open === o.dataset.open ? null : o.dataset.open; draw(); root.querySelector(open ? 'aside .btn' : `[data-open="${o.dataset.open}"]`)?.focus({ preventScroll: innerWidth > 760 }); if (open && innerWidth < 900) root.querySelector('aside').scrollIntoView({ block: 'start' }); return; }
    if (s) { const { fromSample } = await import('../engine.js'); app.use(await fromSample(s.dataset.sample)); return app.go('bench'); } if (!b) return; const p = shop.part(open), a = b.dataset.a;
    if (a === 'close') { open = null; draw(); } if (a === 'bench' || a === 'job') { app.use(await revive(setupOf(p, p.versions.find(v => v.n === +b.dataset.n)))); app.go(a === 'job' ? 'job?new=1' : 'bench'); } if (a === 'file') save(await exportOne('part', p), slug(p.name) + '.crossgrain.json', 'application/json');
    if (a === 'drop') { shop.change(`${p.name}, taken down`, d => { d.parts = d.parts.filter(x => x.id !== p.id); }); open = null; toast(`${p.name} taken down`, { undo: true }); dispatchEvent(new Event('redraw')); }
  }, { signal });
}
