// One solved part boiled down to a few numbers, so a new printer calibration can be applied without solving again.
import { combine, layerIndex, plasticIndex, sweeper, strengths, MATERIALS, SHEAR, COMPRESS, G } from './strength.js';
import { flatDirections, bedStats } from './mesh.js';
import { EVERYDAY, MISS } from './defaults.js';

const UNIT = { z: 1, s: SHEAR, xy: 1, c: COMPRESS };
/** Within about 1.5 degrees of an axis, use the axis: rounded meshes have slightly tilted facets. */
export const square = n => { const k = n.findIndex(v => Math.abs(v) > .9995); return n.map((v, i) => k < 0 ? +v.toFixed(4) + 0 : i === k ? Math.sign(v) : 0); };
/** Flat ways to lay the part down, best first: strongest within 5 %, then least support. */
export function bestFlat(mesh, st, use) {
  const f = sweeper(st, strengths(MATERIALS.pla), use), flats = flatDirections(mesh), big = Math.max(0, ...flats.map(q => q.contact));
  const ok = flats.filter(q => q.contact > Math.max(40, big * .12)).map(q => ({ ...q, load: f(q.n).load })); if (!ok.length) return null;
  const top = Math.max(...ok.map(q => q.load)); return square(ok.filter(q => q.load > top * .95).sort((a, b) => a.support - b.support)[0].n);
}
/**
 * L: newtons that part the layers per MPa of layer bond. P: newtons that break the plastic per MPa of its strength.
 * min(L * bond, P * xy) equals breakLoad() exactly, because both rules scale with one strength each.
 */
export function summarise(mesh, a, { dir, up }) {
  const st = combine(a.S, dir), s = [0, 0, 0, 0, 0, 0]; let l = 0, p = 0;
  for (let i = 0; i < a.use.length; i++) { if (!a.use[i]) continue; for (let j = 0; j < 6; j++) s[j] = st[i * 6 + j]; l = Math.max(l, layerIndex(s, up, UNIT)); p = Math.max(p, plasticIndex(s, UNIT)); }
  const b = bedStats(mesh, up); return { L: l ? 1 / l : 1e9, P: p ? 1 / p : 1e9, vol: a.plastic, height: b.height, support: b.support, contact: b.contact, turn: bestFlat(mesh, st, a.use) };
}
/** Breaking weight and limits in kg. `bond` is [low, typical, high] in MPa. */
export function rate(sum, mat, bond) {
  const M = MATERIALS[mat], at = z => Math.min(sum.L * z, sum.P * M.xy, sum.cap ?? Infinity) / G, kg = at(bond[1]);
  return { kg, low: at(bond[0]) / MISS, high: at(bond[2]) * MISS, everyday: kg * EVERYDAY, mode: sum.L * bond[1] <= sum.P * M.xy ? 'layer' : 'plastic', grams: sum.vol * M.rho / 1000 };
}
