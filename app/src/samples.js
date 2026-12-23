// A made-up workshop to try things in. The parts and their numbers are real model results; the people and jobs are not real.
import { PARTS } from './core/parts.js';
import { addDays } from './core/calendar.js';
import { shop, uid, today } from './shop.js';
export async function sampleShop() {
  const t = today(), fil = { grey: uid('f'), blue: uid('f') }, S = (id, o) => { const p = PARTS.find(q => q.id === id); return { key: id, sample: id, name: p.name, holds: p.holds, load: p.load, dir: p.dir, up: p.up, walls: 3, infill: 15, zoned: null, want: 2, risk: 'drop', what: '', printer: 'p1', filament: 'f1', ...o }; };
  const J = (id, who, state, due, o) => ({ ...S(id, o), id: uid('j'), who, state, due: due === null ? '' : addDays(t, due), made: addDays(t, -6), note: '', qty: 1, checks: {}, took: 0, out: '', ask: '', ...o });
  await Promise.all(PARTS.map(p => shop.shape(p.id)));
  shop.change('the sample workshop', d => {
    d.prefs.sample = true; d.filaments = [{ id: 'f1', name: 'White PLA', mat: 'pla', color: '#f4f1e8' }, { id: fil.grey, name: 'Red PLA', mat: 'pla', color: '#d5432c' }, { id: fil.blue, name: 'Blue PETG', mat: 'petg', color: '#3d7fc4' }];
    d.jobs = [J('hook', 'Classroom 4', 'todo', 1, { want: 2.5, what: 'Wet coats', qty: 6, name: 'Coat hook' }), J('headphones', 'Library listening desks', 'todo', 3, { want: .4, what: 'One headset', qty: 12, filament: fil.blue }), J('bracket', 'Reading corner', 'todo', 5, { want: 8, what: 'One end of a book shelf', qty: 2 }), J('bracket', 'Stage crew', 'todo', 9, { want: 4, risk: 'hurt', what: 'A light over the stage', name: 'Light bracket' }),
      J('pull', 'Front office', 'printing', 0, { want: 3, what: 'A drawer that sticks', filament: fil.grey, checks: { up: true, set: true } }), J('peg', 'Repair club', 'done', 2, { want: 1.5, what: 'A cordless drill', qty: 4, up: [0, 0, 1], filament: fil.grey }), J('headphones', 'Music room', 'out', null, { want: .3, what: 'One headset', out: addDays(t, -30), ask: t })];
    d.parts = [['hook', fil.grey, 'Screw holes fit a number 8.'], ['bracket', 'f1', 'For the 15 mm shelves.'], ['headphones', fil.blue, 'Two screws under the desk.'], ['pull', fil.grey, '96 mm between screws.'], ['peg', 'f1', '']].map(([id, f, note]) => ({ id: uid('k'), key: id, sample: id, name: PARTS.find(p => p.id === id).name, note, made: t, versions: [{ n: 1, date: t, note: 'First version', setup: S(id, { filament: f }) }, ...(id === 'hook' ? [{ n: 2, date: t, note: 'Printed on its side', setup: S(id, { filament: f, up: [0, 1, 0] }) }] : [])] }));
  });
}
