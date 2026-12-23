import './css/base.css';
import './css/pages.css';
import './css/print.css';
import { Stage } from './stage.js';
import { shop, today } from './shop.js';
import { cancelAll, callOf, plain, revive, fromSample } from './engine.js';
import { nextUp } from './core/next.js';
import { toast, undoLast, say } from './ui.js';
import bench from './pages/bench.js';

const lazy = f => async (...a) => (await f()).default(...a);
const ROUTES = {
  '': bench, bench, jobs: lazy(() => import('./pages/jobs.js')), job: lazy(() => import('./pages/job.js')), parts: lazy(() => import('./pages/parts.js')), batch: lazy(() => import('./pages/batch.js')), fix: lazy(() => import('./pages/fix.js')),
  printers: lazy(() => import('./pages/printers.js')), breaks: lazy(() => import('./pages/breaks.js')), manual: lazy(() => import('./pages/manual.js')), trace: lazy(() => import('./pages/trace.js')), sheet: lazy(() => import('./pages/sheet.js')),
};
const TITLES = { bench: 'Bench', jobs: 'Jobs', job: 'Job', parts: 'Parts wall', batch: 'Check a batch', fix: 'Compare fixes', printers: 'Printers', breaks: 'Breaks', manual: 'Manual', trace: 'Copy a broken part', sheet: 'Safe-load sheet' };
const DRAWERS = [['bench', 'Bench'], ['jobs', 'Jobs'], ['parts', 'Parts'], ['batch', 'Batch'], ['fix', 'Fixes'], ['printers', 'Printers'], ['breaks', 'Breaks'], ['manual', 'Manual']];
const HOME = { '': 'bench', job: 'jobs', trace: 'parts', sheet: 'jobs' };
const $ = s => document.querySelector(s), view = $('#view'), cabinet = $('#cabinet');
const canvas = Object.assign(document.createElement('canvas'), { id: 'stage' }); canvas.setAttribute('aria-hidden', 'true'); let stage; try { stage = new Stage(canvas); } catch { stage = null; }

export const app = {
  stage, p: null, say, go: h => { location.hash = '#/' + h; }, /* open a page even if it is the one already open */ show: h => { if (location.hash === '#/' + h) route(); else app.go(h); },
  /** The part on the bench. It is remembered between visits. */
  async need() { if (app.p) return app.p; const b = shop.doc.bench; if (b) try { return app.p = await revive(b); } catch { /* its shape is gone */ } return app.use(await fromSample('hook')); },
  use(p) { app.p = p; app.keep(); return p; }, keep() { const p = app.p; if (p) shop.change('', d => { d.bench = plain(p); }); },
};
const LOGO = '<svg viewBox="0 0 27 27" aria-hidden="true" stroke="currentColor" stroke-width="2.6"><path d="M0 3h15M0 9h13M0 15h11M0 21h9M20 1v25M25.500 1v25M14.500 14v12"/></svg>';
function drawers(page) {
  const now = HOME[page] ?? page, due = nextUp(shop.doc.jobs, callOf, today()).length, tag = { jobs: due };
  cabinet.innerHTML = `<div class="ply"><a href="#/" class="brand">${LOGO}Crossgrain</a></div><div class="drawers">${DRAWERS.map(([k, n], i) => `<a href="#/${k}" class="${i > 3 ? 'low' : ''}" ${k === now ? 'aria-current="page"' : ''}><span class="card">${n}</span>${tag[k] ? `<b class="dot" aria-label="${tag[k]} to do">${tag[k]}</b>` : ''}<i></i></a>`).join('')}<button type="button" class="more" aria-expanded="false" ${DRAWERS.slice(4).some(d => d[0] === now) ? 'data-on' : ''}><span class="card">More</span><i></i></button></div>`;
  cabinet.classList.remove('open'); $('.more').addEventListener('click', e => { const o = cabinet.classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', o); });
}
let ctl, turn = 0, last, lastHash;
async function route() {
  const id = ++turn, [path, query] = location.hash.replace(/^#\/?/, '').split('?'), page = ROUTES[path] ? path : ''; ctl?.abort(); cancelAll(); ctl = new AbortController(); const { signal } = ctl, args = new URLSearchParams(query);
  document.body.dataset.page = page || 'home'; drawers(page); document.title = page ? `${TITLES[page]} · Crossgrain` : 'Crossgrain: will the print hold?'; delete view.dataset.ready; $('#printing')?.remove();
  try {
    if (!stage) { view.innerHTML = '<section class="oops"><h1>This browser cannot draw 3D</h1><p>Crossgrain needs WebGL 2. Try a current Chrome, Edge, Firefox or Safari, or turn on hardware acceleration.</p></section>'; return; }
    if (lastHash !== location.hash) scrollTo(0, 0); lastHash = location.hash; await ROUTES[page](view, app, signal, () => id === turn, args); if (id !== turn) return; if (last !== undefined && last !== path) { view.focus({ preventScroll: true }); view.firstElementChild?.classList.add('arrive'); } last = path; view.dataset.ready = page || 'home';
  } catch (e) { if (id !== turn || e.message === 'CANCELLED') return; console.error(e); view.innerHTML = '<section class="oops"><h1>That drawer is stuck.</h1><p>Something did not load. Your jobs and parts are safe. Check the connection, then try again.</p><p><button class="btn" onclick="location.reload()">Try again</button></p></section>'; }
}
addEventListener('redraw', route); addEventListener('hashchange', route);
addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key === 'z' && !e.target.closest('input,textarea,select')) { e.preventDefault(); undoLast(); } if (e.key === 'Escape') cabinet.classList.remove('open'); });
shop.addEventListener('lost', () => toast('This browser will not save your work. Use Manual, then Your data, to keep a copy as a file.', { bad: true }));
document.fonts?.ready.then(() => { stage && (stage.dirty = true); });
await shop.load(); route(); if (/crossgrain-test/.test(navigator.userAgent)) window.__app = Object.assign(app, { shop });
