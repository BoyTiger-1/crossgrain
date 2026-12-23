import { Rig } from '../rig.js';
import { fromSample, solve, fmt } from '../project.js';
import everyday from '../data/everyday.json';

const hook = everyday[0].poses, times = (a, b) => (b / a).toFixed(1);
export default async function home(root, app, signal, current) {
  const max = Math.max(...everyday.flatMap(p => p.poses.map(q => q.kg)));
  root.innerHTML = `
  <section class="story"><div class="pin">
    <div class="live" tabindex="0" role="application" aria-label="A 3D-printed coat hook. Arrow keys turn it."></div>
    <div class="say" data-s="0"><h1>See where it snaps before you print it.</h1><p>The colours are calculated stress, not decoration. Drag the white ball and pull until it lets go.</p></div>
    <div class="say" data-s="1" hidden><h2>Prints split between layers.</h2><p>Printed on its back, this hook lets go at about ${fmt(hook[0].kg)}. The arm peels away from the plate along one layer.</p></div>
    <div class="say" data-s="2" hidden><h2>Turn it over. Same plastic.</h2><p>On its side the layers run along the arm. Now it takes about ${fmt(hook[2].kg)}, ${times(hook[0].kg, hook[2].kg)} times as much. It weighs ${hook[2].grams} g instead of ${hook[0].grams} g.</p></div>
    <div class="dock"><fieldset class="pick"><legend>Printed</legend>${hook.map((q, i) => `<label><input type="radio" name="pose" value="${i}" ${i ? '' : 'checked'}><span>${q.name}</span><b>${fmt(q.kg)}</b></label>`).join('')}</fieldset>
      <div><p class="out" aria-live="off"></p><label><span class="sr">Weight pulling on the hook</span><input type="range" min="0" max="1000" value="0" id="kg"></label></div><span></span><a class="btn" href="#/parts">Check your part</a></div>
  </div></section>
  <section class="band deep"><div class="two"><h2>Five things people print. Five ways to get it wrong.</h2><div><p>Each part was solved in every sensible position with the same settings: PLA, three walls, 15% infill. Striped across is the weakest way up. Striped along is the strongest.</p></div></div>
    <div class="strands">${everyday.map(p => { const s = [...p.poses].sort((a, b) => a.kg - b.kg), a = s[0], b = s.at(-1); return `<div class="strand"><h3>${p.name}<br><span class="dim">${times(a.kg, b.kg)} times stronger</span></h3><div><div class="bar" style="--k:${a.kg / max}"><i class="across"></i><b>${fmt(a.kg)}</b><span>${a.name.toLowerCase()}</span></div><div class="bar" style="--k:${b.kg / max}"><i class="along"></i><b>${fmt(b.kg)}</b><span>${b.name.toLowerCase()}</span></div></div></div>`; }).join('')}</div></section>
  <section class="band"><div class="cols"><h2 style="grid-column:1/8">A lab broke 80 printed pegs. We predicted them without tuning to them.</h2><div style="grid-column:8/13"><p>All 16 builds landed within a factor of two. The typical miss was 1.37 times, and half the time the guess was too high. That is why Crossgrain tells you to use a fifth of the breaking weight.</p><p class="row" style="margin-top:24px"><a class="btn line" href="#/proof">See every miss</a><a class="btn line" href="#/trace">Trace a broken part</a></p></div></div></section>${app.foot}`;
  root.querySelectorAll('.cols > *').forEach(e => { if (innerWidth < 760) e.style.gridColumn = 'auto'; });
  const $ = s => root.querySelector(s), says = root.querySelectorAll('.say'), out = $('.out'), range = $('#kg'), p = fromSample('hook'), poses = [[1, 0, 0], [0, 0, 1], [0, 1, 0]], small = innerWidth < 760; p.up = poses[0];
  const TOP = 22, rig = new Rig(app.stage, $('.live'), p, { look: [.62, -1.2], pitch: .3, zoom: small ? 1 : .98, shift: small ? 0 : -.03, bleed: small ? 0 : 160, max: TOP, markOn: 0, marks: true, onKg: k => { range.value = k / TOP * 1000; text(); }, onVerdict: () => text(), onSnap: v => { text(); app.say(`Snapped at ${fmt(v.kg)}`); }, onMend: () => text() });
  signal.addEventListener('abort', () => { app.from = rig.end(); });
  const text = () => { const v = rig.v; if (!v) return; out.textContent = rig.broken ? `Snapped at ${fmt(v.kg)}` : rig.kg < .05 ? `Holds until about ${fmt(v.kg)}` : `Pulling with ${fmt(rig.kg)}`; range.setAttribute('aria-valuetext', out.textContent); };
  let pose = 0; const setPose = async i => { pose = i; p.up = poses[i]; root.querySelector(`[name=pose][value="${i}"]`).checked = true; const s = await solve(p); if (pose !== i || signal.aborted) return; const kg = rig.kg; rig.kg = 0; rig.give(s); rig.kg = kg; if (rig.v.kg <= kg) rig.snap(); else rig.apply(); text(); };
  root.querySelectorAll('[name=pose]').forEach(r => r.addEventListener('change', () => setPose(+r.value), { signal }));
  range.addEventListener('input', () => rig.set(range.value / 1000 * TOP, true) || text(), { signal });
  let step = 0; const ramp = to => { stop?.(); const a = rig.kg; stop = app.stage.tween(900, t => { rig.set(a + (to - a) * t); }); }; let stop;
  const scroll = () => { const s = $('.story'), k = Math.max(0, -s.getBoundingClientRect().top) / (s.offsetHeight - innerHeight), n = k < .22 ? 0 : k < .62 ? 1 : 2; if (n === step) return; step = n; says.forEach((e, i) => { e.hidden = i !== n; }); (async () => { if (n === 1) { await setPose(0); ramp(12.5); } if (n === 2) { stop?.(); rig.mend(true); rig.kg = 0; await setPose(2); rig.view.look(-1.1, .42); ramp(12.5); } if (n === 0) { stop?.(); rig.mend(true); await setPose(0); ramp(3.5); } })(); };
  addEventListener('scroll', scroll, { signal, passive: true });
  await setPose(0); if (!current()) return; ramp(6);
}
