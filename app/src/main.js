import './style.css';
import { Stage } from './stage.js';
import { fromSample, fromFile, cancelAll, settings } from './project.js';
import home from './pages/home.js';

const lazy = f => async (...a) => (await f()).default(...a);
const ROUTES = {
  '': home, parts: lazy(() => import('./pages/parts.js')), trace: lazy(() => import('./pages/trace.js')), load: lazy(() => import('./pages/load.js')), turn: lazy(() => import('./pages/turn.js')),
  fill: lazy(() => import('./pages/fill.js')), take: lazy(() => import('./pages/take.js')), printer: lazy(() => import('./pages/printer.js')), shelf: lazy(() => import('./pages/shelf.js')), proof: lazy(() => import('./pages/proof.js')), limits: lazy(() => import('./pages/limits.js')),
};
const TITLES = { parts: 'Choose a part', trace: 'Trace a broken part', load: 'Pull on it', turn: 'Which way up', fill: 'Where the plastic goes', take: 'Take it away', printer: 'Your printer', shelf: 'Your shelf', proof: 'Proof', limits: 'Limits' };
const FLOW = [['load', 'Pull on it'], ['turn', 'Turn it'], ['fill', 'Fill it'], ['take', 'Take it away']];
const view = document.querySelector('#view'), top = document.querySelector('#bar'), live = document.querySelector('#live');
let stage; try { stage = new Stage(document.querySelector('#stage')); } catch { stage = null; }

export const app = {
  stage, project: null, from: null,
  say: t => { live.textContent = t; }, go: h => { location.hash = '#/' + h; },
  use(p) { app.project = p; }, need() { return app.project ||= fromSample('hook'); },
  steps(now) { return `<nav class="steps" aria-label="Steps">${FLOW.map(([k, n]) => `<a href="#/${k}" ${k === now ? 'aria-current="page"' : ''}>${n}</a>`).join('')}<span class="who"></span></nav>`; },
  foot: `<footer><p>Crossgrain gives estimates for small household prints. Never use it for anything that holds a person, hangs overhead, or would hurt someone if it broke. <a href="#/limits">What it is not for</a></p><a href="#/proof">How it was checked</a><a href="#/printer">Your printer</a></footer>`,
};
const LOGO = `<svg viewBox="0 0 27 27" aria-hidden="true" stroke="currentColor" stroke-width="2.4"><path d="M0 3h15M0 9h13M0 15h11M0 21h9M20 1v25M25.500 1v25M14.500 14v12"/></svg>`;
let ctl, turn = 0;
async function route() {
  const id = ++turn, [path, query] = location.hash.replace(/^#\/?/, '').split('?'), page = ROUTES[path] ? path : '';
  ctl?.abort(); cancelAll(); ctl = new AbortController(); const { signal } = ctl;
  if (query) { const code = new URLSearchParams(query).get('p'); if (code) try { app.project = fromFile(atob(code)); history.replaceState(null, '', '#/' + path); } catch { live.textContent = 'That link is damaged, so the coat hook is shown instead.'; } }
  top.innerHTML = `<a class="logo" href="#/">${LOGO}Crossgrain</a><nav aria-label="Main">${[['parts', 'Check<i> a part</i>'], ['trace', 'Trace<i> a broken one</i>'], ['printer', '<i>Your </i>printer'], ['shelf', 'Shelf'], ['proof', 'Proof']].map(([k, n]) => `<a href="#/${k}" ${k === page || (k === 'parts' && FLOW.some(f => f[0] === page)) ? 'aria-current="page"' : ''}>${n}</a>`).join('')}</nav>`;
  document.title = page ? `${TITLES[page]} · Crossgrain` : 'Crossgrain: see where a 3D print snaps before you print it';
  if (!stage) { view.innerHTML = '<section class="band"><h1>This browser cannot draw 3D</h1><p>Crossgrain needs WebGL 2. Try a current version of Chrome, Edge, Firefox or Safari, or turn on hardware acceleration.</p></section>'; return; }
  try { scrollTo(0, 0); await ROUTES[page](view, app, signal, () => id === turn); if (id !== turn) return; if (route.ran) view.focus({ preventScroll: true }); route.ran = true; view.dataset.ready = page || 'home'; }
  catch (e) { if (id !== turn || e.message === 'CANCELLED') return; console.error(e); view.innerHTML = `<section class="band"><h1>That did not load</h1><p>Check your connection, then try again.</p><p class="row" style="margin-top:24px"><button onclick="location.reload()">Reload</button></p></section>`; }
}
addEventListener('hashchange', route); route();
if (/crossgrain-test/.test(navigator.userAgent)) window.__app = app;
void settings;
