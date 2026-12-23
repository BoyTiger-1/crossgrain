// Moving a job along: print it, take it off the bed, hand it over, ask about it later.
import { shop, today, uid } from './shop.js';
import { minutesOf, withMat, scaleOf, callOf } from './engine.js';
import { addDays } from './core/calendar.js';
import { ask, toast, esc } from './ui.js';
import { clock } from './core/estimate.js';
export const NEXT = { fix: ['Fix it'], print: ['Start printing'], printing: ['It is printed'], done: ['Hand it over'], out: null };
export async function step(app, j) {
  if (j.state === 'todo') { if (callOf(j) !== 'go') { toast('This one has not passed yet.', { bad: true }); return false; } shop.change(`${j.name} started printing`, () => { j.state = 'printing'; }); toast(`${j.name} is on ${shop.printer(j.printer).name}`, { undo: true }); return true; }
  if (j.state === 'printing') {
    const est = minutesOf(withMat({ ...j })), a = await ask({ title: 'How long did it take?', yes: 'It is printed', body: `<p>The guess for one was ${clock(est)}. Your real time makes the next guess better. Leave it empty to skip.</p><div class="duo"><label><span>Hours</span><input type="number" name="h" min="0" max="200" inputmode="numeric"></label><label><span>Minutes, for one part</span><input type="number" name="m" min="0" max="59" inputmode="numeric"></label></div>` }); if (!a) return false;
    const took = (+a.h || 0) * 60 + (+a.m || 0), raw = est / scaleOf(j.printer); shop.change(`${j.name} came off the printer`, d => { j.state = 'done'; if (took) { j.took = took; d.times.push({ id: uid('t'), printer: j.printer, est: raw, actual: took, date: today() }); } }); toast(took ? 'Done. Print times will be closer from now on.' : 'Ready to collect', { undo: true }); return true;
  }
  if (j.state === 'done') {
    const a = await ask({ title: 'Hand it over', yes: 'Handed over', body: `<p>${esc(j.who || 'They')} should know the everyday limit and what not to use it for. The safe-load sheet on the job says both.</p><label><span>Ask how it is holding on</span><input type="date" name="ask" value="${addDays(today(), 30)}" min="${today()}"></label>` }); if (!a) return false;
    shop.change(`${j.name} was handed over`, () => { j.state = 'out'; j.out = today(); j.ask = a.ask || ''; }); toast('Out in the world', { undo: true }); return true;
  }
  return false;
}
