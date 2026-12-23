import { Rig } from '../rig.js';
import { STRIP_PART, } from '../core/parts.js';
import { surfaceNets, writeSTL, transform } from '../core/mesh.js';
import { MATERIALS } from '../core/strength.js';
import { learn, stripGrams, stripStress, KEEP } from '../core/printer.js';
import { settings, solve } from '../project.js';
import { plot, tips } from '../charts.js';

let mesh; export const stripMesh = () => mesh ||= surfaceNets(STRIP_PART.sdf, STRIP_PART.lo.map(v => v - 1), STRIP_PART.hi.map(v => v + 1), STRIP_PART.cell);
export default async function printer(root, app, signal, current) {
  let mat = app.project?.mat || 'pla', water = 0; const tests = () => settings.get().tests[mat] || [], put = l => settings.set({ tests: { ...settings.get().tests, [mat]: l } });
  root.innerHTML = `<div class="bench"><div class="live" tabindex="0" role="application" aria-label="The test strip, clamped at one end. Arrow keys turn it."></div><div class="side"><h1>Teach it your printer.</h1>
  <p>Print this strip standing up. Clamp it to a table edge at the raised line, hang a bottle from the hole, and pour water in slowly until the strip breaks. Weigh the bottle. Wear glasses and put a towel under it.</p>
  <label><span class="lab" id="wl"></span><input type="range" id="water" min="0" max="3000" value="0"></label>
  <div id="ridge"></div><p id="read"></p>
  <div class="pair"><label><span class="lab">Plastic</span><select id="mat">${Object.entries(MATERIALS).map(([k, m]) => `<option value="${k}" ${k === mat ? 'selected' : ''}>${m.name}</option>`).join('')}</select></label><form id="add"><label><span class="lab">It broke at (grams)</span><input type="number" id="g" min="50" max="6000" step="1" required placeholder="900"></label></form></div>
  <div class="row"><button form="add">Add this strip</button><button class="line" id="stl">Download the strip</button><span id="list"></span></div><p class="note dim">One strip helps, three are better. Only ${KEEP * 100}% of what a strip holds is counted, because small bending tests flatter the bond. Results stay on this device.</p></div></div>`;
  const $ = s => root.querySelector(s), p = { id: 'strip', name: 'Strip', mesh: stripMesh(), holds: STRIP_PART.holds, load: STRIP_PART.load, dir: STRIP_PART.dir, up: [0, 0, 1], mat, walls: 8, infill: 100 };
  const rig = new Rig(app.stage, $('.live'), p, { look: [.55, -1.2], pitch: .22, zoom: 1.2, tag: false, spot: false, markOn: 1, onKg: k => { water = k * 1000; $('#water').value = water; label(); } }); signal.addEventListener('abort', () => rig.end()); rig.view.stand([0, -1, 0], 0);
  const label = () => { $('#wl').textContent = rig.broken ? `Snapped with ${Math.round(rig.v.kg * 1000)} g hanging` : `Try it here first: ${Math.round(water)} g hanging`; };
  const draw = () => {
    const l = tests(), a = learn(MATERIALS[mat].z, []), b = learn(MATERIALS[mat].z, l), gr = z => stripGrams(z / KEEP), x1 = Math.ceil(gr(Math.max(a.range[2] * 1.35, b.range[2] * 1.2)) / 250) * 250, pdf = (d, g) => { const z = stripStress(g) * KEEP; return Math.exp(-.5 * ((Math.log(z) - d.mu) / d.sd) ** 2) / d.sd; }, top = Math.max(1 / a.sd, 1 / b.sd) * 1.05, step = x1 > 2600 ? 1000 : 500;
    const c = plot({ w: 660, h: 250, x: [0, x1], y: [0, top], xl: 'grams that break a strip', yl: '', xt: Array.from({ length: Math.floor(x1 / step) + 1 }, (_, i) => i * step).filter(v => v < x1 * .72), yt: [], pad: [8, 10, 50, 10] }), N = 110; let s = '';
    for (let i = 1; i < N; i++) { const g = i / N * x1, X = c.X(g); s += `<line x1="${X}" x2="${X}" y1="${c.Y(0)}" y2="${c.Y(pdf(a, g))}" stroke="#fff" stroke-opacity="${l.length ? .4 : .95}" stroke-width="2"/>`; if (l.length) s += `<line x1="${X + 2.6}" x2="${X + 2.6}" y1="${c.Y(0)}" y2="${c.Y(pdf(b, g))}" stroke="#ffd97d" stroke-width="2.6"/>`; }
    for (const t of l) s += `<path d="M${c.X(Math.min(t, x1))} ${c.Y(0) - 1}l-8-15h16z" fill="#fff" stroke="#2b0a24" stroke-width="2"/>`;
    $('#ridge').innerHTML = c.wrap(s, 'How much weight breaks a strip, before and after your tests'); const f = d => `${Math.round(gr(d.range[0]) / 10) * 10} to ${Math.round(gr(d.range[2]) / 10) * 10} g`;
    $('#read').innerHTML = l.length ? `<b>Your strips will likely break between ${f(b)}.</b> Before testing the range was ${f(a)}. Every part you check now uses ${(b.range[1] / a.range[1]).toFixed(2)} times the typical layer bond.` : `<b>Without a test, anything from ${f(a)} is normal.</b> That spread is why the answers come with a wide range.`;
    $('#list').innerHTML = l.map((t, i) => `<button class="text" data-i="${i}" aria-label="Remove the ${t} gram result">${t} g ×</button>`).join(' '); label();
  };
  const on = (s, t, f) => $(s).addEventListener(t, f, { signal }); tips(root, signal);
  on('#water', 'input', e => { water = +e.target.value; rig.set(water / 1000, true); label(); }); on('#mat', 'change', e => { mat = p.mat = e.target.value; draw(); rig.refresh(); }); on('#add', 'submit', e => { e.preventDefault(); const g = +$('#g').value; if (!(g >= 50 && g <= 6000)) return; put([...tests(), Math.round(g)].slice(-8)); $('#g').value = ''; draw(); rig.refresh(); app.say('Added'); }); on('#list', 'click', e => { const i = e.target.dataset.i; if (i === undefined) return; put(tests().filter((_, k) => k !== +i)); draw(); rig.refresh(); });
  on('#stl', 'click', () => { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([writeSTL(transform(stripMesh(), [1, 0, 0, 0, 1, 0, 0, 0, 1]), 'strip')])), download: 'crossgrain-strip.stl' }); a.click(); });
  draw(); const s = await solve(p); if (!current()) return; rig.o.max = 3; rig.give(s); rig.set(.35);
}
