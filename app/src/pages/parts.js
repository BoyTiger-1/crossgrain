import { Part } from '../stage.js';
import { PARTS } from '../core/parts.js';
import { parseSTL, bounds, openEdges, volume } from '../core/mesh.js';
import { fromSample, fromMesh, fromFile, sampleMesh, fmt } from '../project.js';
import everyday from '../data/everyday.json';

export default async function parts(root, app, signal, current) {
  root.innerHTML = `<div class="head"><h1>What are you printing?</h1><div class="row"><label class="btn line" tabindex="0" id="filelab">Open your own file<input type="file" id="file" accept=".stl,.json" class="sr" tabindex="-1"></label><a class="btn line" href="#/trace">Trace a broken part</a></div></div>
  <div class="rack">${PARTS.map(p => { const kg = everyday.find(e => e.id === p.id).poses.map(q => q.kg); return `<a href="#/load" data-id="${p.id}"><div class="see"></div><h3>${p.name}<span>${p.blurb} ${Math.min(...kg)} to ${fmt(Math.max(...kg))}, depending on which way up.</span></h3></a>`; }).join('')}</div>
  <div class="head" style="padding-top:22px;align-items:start"><p>Pick one to try, or drop an STL anywhere on this page. Files stay on your computer; nothing is uploaded.</p><p id="msg" role="alert"></p></div>${app.foot}`;
  const views = []; signal.addEventListener('abort', () => views.forEach(v => { v.remove(); v.part.dispose(); }));
  root.querySelectorAll('.rack a').forEach(a => a.addEventListener('click', () => app.use(fromSample(a.dataset.id)), { signal }));
  const msg = root.querySelector('#msg'), open = async f => {
    if (!f) return; msg.className = ''; msg.textContent = `Reading ${f.name}…`;
    try {
      if (f.size > 40e6) throw new Error('That file is over 40 MB. Simplify the model first.');
      if (/\.json$/i.test(f.name)) { app.use(fromFile(await f.text())); return app.go('load'); }
      const m = parseSTL(await f.arrayBuffer()), s = bounds(m).size, bad = openEdges(m); if (volume(m) < 0) for (let i = 0; i < m.idx.length; i += 3) [m.idx[i + 1], m.idx[i + 2]] = [m.idx[i + 2], m.idx[i + 1]];
      if (Math.max(...s) < 5) throw new Error(`This part is only ${Math.max(...s).toFixed(2)} mm long. Was it saved in inches or metres? Export it in millimetres.`);
      if (bad > m.idx.length * .02) throw new Error('This model has holes in its surface, so inside and outside cannot be told apart. Repair it in your slicer and try again.');
      app.use(fromMesh(m, f.name.replace(/\.stl$/i, '').slice(0, 60))); app.go('load');
    } catch (e) { msg.className = 'err'; msg.textContent = e.message; }
  };
  const file = root.querySelector('#file'); file.addEventListener('change', () => open(file.files[0]), { signal }); root.querySelector('#filelab').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } }, { signal });
  addEventListener('dragover', e => { e.preventDefault(); root.classList.add('drop'); }, { signal }); addEventListener('dragleave', () => root.classList.remove('drop'), { signal }); addEventListener('drop', e => { e.preventDefault(); root.classList.remove('drop'); open(e.dataTransfer.files[0]); }, { signal });
  for (const [i, el] of [...root.querySelectorAll('.see')].entries()) {
    if (!current()) return; const p = PARTS[i], part = new Part(sampleMesh(p.id)), v = app.stage.view({ el, part, yaw: Math.atan2(p.view[1], p.view[0]), pitch: .36, zoom: 1.12 }); part.up(p.up); views.push(v);
    const a = el.parentElement, y = v.yaw; for (const [t, d] of [['pointerenter', .5], ['focus', .5], ['pointerleave', 0], ['blur', 0]]) a.addEventListener(t, () => v.look(y + d, d ? .5 : .36, 900), { signal });
    await new Promise(r => setTimeout(r));
  }
}
