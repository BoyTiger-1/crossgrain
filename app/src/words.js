// The reason behind an answer, in one or two plain sentences.
import { fmt, limit, num, unit } from './ui.js';
import { upName, bondOf } from './engine.js';
export function reason(p, r) {
  const n = r.now, w = fmt(p.want), settings = f => f.infill >= 100 ? 'print it solid' : [f.walls > p.walls && `use ${f.walls} walls`, f.infill > p.infill && `${f.infill}% infill`].filter(Boolean).join(' and ');
  if (r.call === 'never') return 'You said a break could hurt someone. Printed plastic is the wrong material for that, however strong the number looks. Buy a rated part.';
  const start = `${n.mode === 'layer' ? 'Printed this way up, the layers peel apart' : 'The plastic itself gives'} at about ${fmt(n.kg)}, so its everyday limit is ${limit(n.everyday)}.`;
  if (r.call === 'go') return `${w} is inside its everyday limit of ${limit(n.everyday)}. It should break at about ${fmt(n.kg)}.`;
  if (r.call === 'turn') return `${start} Printed ${upName(p, r.fix.up)} the layers run along the load and the limit rises to ${limit(r.fix.rate.everyday)}.`;
  if (r.call === 'thicken') return `${start} It is already the best way up, so ${settings(r.fix)}. That lifts the limit to ${limit(r.fix.rate.everyday)}.`;
  if (r.call === 'both') return `${start} Print it ${upName(p, r.fix.up)} and ${settings(r.fix)}. Together that lifts the limit to ${limit(r.fix.rate.everyday)}.`;
  return `Even solid and turned its best way, the everyday limit is ${limit(r.top.everyday)}. The shape has to change: make the part that goes first thicker, or use metal.`;
}
export const fixLabel = (p, r) => ({ turn: 'Turn it', thicken: 'Thicken it', both: 'Turn and thicken it' }[r.call]);
export const range = r => `${num(r.low)} to ${num(r.high)} ${unit()}`;
export function basis(p) { const b = bondOf(p); return b.n ? `Uses ${[b.strips && `${b.strips} test ${b.strips === 1 ? 'strip' : 'strips'}`, b.breaks && `${b.breaks} real ${b.breaks === 1 ? 'break' : 'breaks'}`].filter(Boolean).join(' and ')} from this printer.` : 'Uses a typical layer strength. Nothing has been measured on this printer yet.'; }
