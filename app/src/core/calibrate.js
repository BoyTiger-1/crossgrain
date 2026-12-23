// One printer with one roll of filament: what test strips and real breaks say about its layer bond.
import { MATERIALS } from './strength.js';
import { prior, stripStress, KEEP } from './printer.js';
import { MISS } from './defaults.js';

export const STRIP_NOISE = 0.18;
/** A real part is a weaker witness than a strip: the model itself typically misses by this much on whole parts. */
export const BREAK_NOISE = Math.log(MISS) * 1.4826;
const Z90 = 1.2816;
/** Layer bond a real break points to: the bond used for the prediction, scaled by broke-at / predicted. */
export const impliedBond = b => b.bond * b.kg / b.predicted;
/** Only a slow pull on a known weight that parted the layers says something about the bond. */
export const teaches = b => b.how === 'slow' && b.where === 'layers' && b.mode === 'layer' && b.kg > 0 && b.predicted > 0 && b.bond > 0;
export function bondFrom(mat, strips = [], breaks = []) {
  const p = prior(MATERIALS[mat].z), used = breaks.filter(teaches); let w = 1 / p.sd ** 2, m = p.mu * w;
  for (const g of strips) { const k = 1 / STRIP_NOISE ** 2; w += k; m += Math.log(stripStress(g) * KEEP) * k; }
  for (const b of used) { const k = 1 / BREAK_NOISE ** 2; w += k; m += Math.log(impliedBond(b)) * k; }
  const n = strips.length + used.length, mu = m / w, sd = Math.max(Math.sqrt(1 / w), n ? .12 : 0);
  return { mu, sd, range: [Math.exp(mu - Z90 * sd), Math.exp(mu), Math.exp(mu + Z90 * sd)], strips: strips.length, breaks: used.length, n };
}
