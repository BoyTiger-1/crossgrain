// The job rail: one ticket per job, hung under what has to happen to it.
import { shop, today } from '../shop.js';
import { callOf, withMat } from '../engine.js';
import { shoot } from '../stage.js';
import { lane, nextUp, daysTo } from '../core/next.js';
import { esc, fmt, stamp, toast, plural, save, day, ask } from '../ui.js';
import { calendar } from '../core/calendar.js';
import { step, NEXT } from '../jobs.js';

export const LANES = [['fix', 'Sort out first'], ['print', 'Ready to print'], ['printing', 'On the printer'], ['done', 'Ready to collect'], ['out', 'Out in the world']];
let find = '';
export default async function jobs(root, app, signal, current) {
  const D = shop.doc, all = D.jobs;
  if (!all.length) { root.innerHTML = `<section class="rail empty"><div class="bar"></div><div class="ticket blank"><h1>No jobs yet</h1><p>A job is one thing for one person: what it is, who wants it, what it has to hold and by when.</p><div class="row"><a class="btn" href="#/job?new=1">Write the first one</a></div><button type="button" class="link" id="demo">Fill it with a made-up workshop</button></div></section>`; root.querySelector('#demo').addEventListener('click', async () => { const { sampleShop } = await import('../samples.js'); await sampleShop(); dispatchEvent(new Event('redraw')); }, { signal }); return; }
  for (const k of new Set(all.map(j => j.key))) await shop.shape(k).catch(() => {}); if (!current()) return;
  const t = today(), pic = j => { const m = shop.shapes.get(j.key); return m ? `<img src="${shoot(j.key, m, { color: shop.filament(j.filament).color, up: j.up })}" alt="">` : ''; };
  const ticket = (j, i) => { const c = callOf(j), d = daysTo(j.due, t), live = j.state !== 'out' && j.state !== 'broke', due = j.state === 'out' ? `Out since ${day(j.out)}` : j.state === 'broke' ? 'It broke' : d === null ? 'No date' : d < 0 ? `${plural(-d, 'day')} late` : d === 0 ? 'Due today' : d === 1 ? 'Due tomorrow' : `Due ${day(j.due)}`, next = NEXT[lane(j, c)];
    return `<article class="ticket" style="--r:${[-.9, .7, -.4, 1, -.7][i % 5]}deg"><a href="#/job?id=${esc(j.id)}" aria-label="Open the job: ${esc(j.name)}${j.who ? ` for ${esc(j.who)}` : ''}">${pic(j)}<h3>${esc(j.name)}${j.qty > 1 ? ` <small>× ${j.qty}</small>` : ''}</h3><p>${esc(j.who || 'No name yet')}</p><p class="${live && d !== null && d < 0 ? 'late' : ''}">${esc(due)}</p><div class="foot"><b>${fmt(j.want)}</b>${j.state === 'todo' ? stamp(c) : ''}</div></a>${next ? c === 'never' || c === 'no' ? '' : `<button type="button" class="btn ${lane(j, c) === 'fix' ? '' : 'green'}" data-go="${esc(j.id)}">${lane(j, c) === 'fix' ? 'Fix it' : next[0]}</button>` : ''}</article>`; };
  const draw = () => {
    const q = find.toLowerCase(), list = all.filter(j => !q || `${j.name} ${j.who} ${j.what} ${j.note}`.toLowerCase().includes(q)).sort((a, b) => (a.due || '9') < (b.due || '9') ? -1 : 1), due = nextUp(all, callOf, t).filter(x => x.rank < 2).length;
    root.innerHTML = `<section class="rail"><header><h1>${due ? `${plural(due, 'job')} due now` : plural(all.filter(j => j.state !== 'out' && j.state !== 'broke').length, 'job') + ' on the go'}</h1><label class="find"><span class="sr">Find a job</span><input type="search" id="find" placeholder="Find a job" value="${esc(find)}"></label><a class="btn plain" href="#/job?new=1">New job</a><button type="button" class="link" id="ics">Put the dates in my calendar</button></header>
    ${D.prefs.sample ? '<p class="made">This workshop is made up, so you can try things. <button type="button" class="link" id="clear">Clear it and start mine</button></p>' : ''}<div class="lanes">${LANES.map(([k, n]) => { const l = list.filter(j => (lane(j, callOf(j)) === 'broke' ? 'out' : lane(j, callOf(j))) === k); return `<section class="lane" aria-label="${n}"><h2>${n}<span>${l.length || ''}</span></h2><div class="bar"></div><div class="hung">${l.map(ticket).join('') || '<p class="none">Nothing here</p>'}</div></section>`; }).join('')}</div></section>`;
  }; draw();
  root.addEventListener('input', e => { if (e.target.id !== 'find') return; find = e.target.value; const at = e.target.selectionStart; draw(); const f = root.querySelector('#find'); f.focus(); f.setSelectionRange(at, at); }, { signal });
  root.addEventListener('click', async e => {
    const g = e.target.closest('[data-go]'); if (g) { const j = shop.job(g.dataset.go); if (lane(j, callOf(withMat({ ...j }))) === 'fix') return app.go('bench?job=' + j.id); if (await step(app, j)) dispatchEvent(new Event('redraw')); }
    if (e.target.id === 'ics') { const ev = all.flatMap(j => [j.due && ['todo', 'printing', 'done'].includes(j.state) && { id: j.id, date: j.due, title: `${j.name}${j.who ? ' for ' + j.who : ''} is due`, text: `Must hold ${fmt(j.want)}. ${j.qty} to print.` }, j.ask && j.state === 'out' && { id: j.id + '-ask', date: j.ask, title: `Ask how the ${j.name.toLowerCase()} is holding`, text: j.who }].filter(Boolean)); if (!ev.length) return toast('No job has a date yet.'); save(calendar(ev), 'crossgrain-jobs.ics', 'text/calendar'); toast(`${plural(ev.length, 'date')} saved. Open the file to add ${ev.length === 1 ? 'it' : 'them'} to your calendar.`); }
    if (e.target.id === 'clear' && await ask({ title: 'Clear the made-up workshop?', body: '<p>Its jobs, parts and filaments go. You can undo it.</p>', yes: 'Clear it', danger: true })) { shop.change('the sample workshop', d => { const f = shop.fresh(); for (const k of ['jobs', 'parts', 'filaments', 'printers', 'strips', 'breaks', 'times']) d[k] = f[k]; d.prefs = { ...f.prefs, unit: d.prefs.unit }; d.bench = null; }); app.p = null; find = ''; toast('Cleared', { undo: true }); dispatchEvent(new Event('redraw')); }
  }, { signal });
}
