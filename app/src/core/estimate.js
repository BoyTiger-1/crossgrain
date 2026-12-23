// Print time. A rough sum: plastic pushed out at a steady rate, plus a little per layer. Real prints correct it.
export const SUPPORT_FILL = 0.15;
export const FLOW = 8, LAYER = 0.2, PER_LAYER = 4, WARM_UP = 4; // mm3/s, mm, s, min
export function minutes(sum, { flow = FLOW, layer = LAYER } = {}, scale = 1) {
  return (WARM_UP + (sum.vol + sum.support * SUPPORT_FILL) / flow / 60 + sum.height / layer * PER_LAYER / 60) * scale;
}
/** How much longer or shorter this printer really takes. Half weight on the guess until a few prints are in. */
export function timeScale(times) { if (!times.length) return 1; let s = 0; for (const t of times) s += Math.log(t.actual / t.est); return Math.exp(s / (times.length + 1)); }
export const clock = m => m < 90 ? `${Math.round(m)} min` : `${Math.floor(m / 60 + 1 / 120)} h ${String(Math.round(m) % 60).padStart(2, '0')}`;
