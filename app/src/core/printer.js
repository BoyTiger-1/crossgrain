// Learn one printer's layer bond from small bend tests. Everything is log-normal, so the update is exact.
import { G } from './strength.js';

export const STRIP = { thick: 4, width: 8, arm: 60, height: 74 };
/** Peak bending stress (MPa) in the strip when `grams` hang from its hole. */
export const stripStress = (grams, s = STRIP) => 6 * (grams / 1000) * G * s.arm / (s.width * s.thick ** 2);
export const stripGrams = (mpa, s = STRIP) => mpa * s.width * s.thick ** 2 / (6 * G * s.arm) * 1000;
/** Bending flatters a small strip, so only this share of the measured value is counted. A safety choice, not a measurement. */
export const KEEP = 0.8;
const Z90 = 1.2816;
export function prior(z) { return { mu: Math.log(z[1]), sd: Math.max(Math.log(z[2] / z[1]), Math.log(z[1] / z[0])) / Z90 }; }
/** @param tests grams that broke each strip */
export function learn(z, tests, noise = 0.18) {
  const p = prior(z); let w = 1 / p.sd ** 2, m = p.mu * w;
  for (const t of tests) { const y = Math.log(stripStress(t) * KEEP), k = 1 / (noise ** 2); w += k; m += y * k; }
  // Strips from one afternoon share the same roll and room: keep a floor on the spread.
  const mu = m / w, sd = Math.max(Math.sqrt(1 / w), tests.length ? 0.12 : 0); return { mu, sd, range: [Math.exp(mu - Z90 * sd), Math.exp(mu), Math.exp(mu + Z90 * sd)] };
}
