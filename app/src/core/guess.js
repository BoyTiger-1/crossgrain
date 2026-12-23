// A quick stand-in for marking a part by hand: held by its largest flat face, pulled at the far end, whichever way is worst.
import { flatDirections, triNormal, bounds } from './mesh.js';
import { combine, breakLoad, strengths, MATERIALS } from './strength.js';

export function guessSetup(mesh) {
  const flat = flatDirections(mesh)[0]; if (!flat) throw new Error('NO_FLAT');
  const n = flat.n, p = mesh.pos, t = mesh.idx, size = Math.hypot(...bounds(mesh).size), h = i => p[i] * n[0] + p[i + 1] * n[1] + p[i + 2] * n[2]; let lo = 1e9, hi = -1e9;
  for (let i = 0; i < p.length; i += 3) { const d = h(i); lo = Math.min(lo, d); hi = Math.max(hi, d); }
  const pts = [], mid = [0, 0, 0]; let area = 0;
  for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3], m = triNormal(p, a, b, c), q = [0, 1, 2].map(k => (p[a + k] + p[b + k] + p[c + k]) / 3); if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > -.95 || q[0] * n[0] + q[1] * n[1] + q[2] * n[2] > lo + .4) continue; pts.push(q); for (let k = 0; k < 3; k++) mid[k] += q[k]; area++; }
  if (!area) throw new Error('NO_FLAT'); for (let k = 0; k < 3; k++) mid[k] /= area;
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), r = +Math.max(2.5, size * .055).toFixed(1), chosen = []; const gap = pts.map(q => far(q, mid));
  const take = i => { chosen.push(pts[i]); pts.forEach((q, k) => { gap[k] = Math.min(chosen.length === 1 ? 1e9 : gap[k], far(q, pts[i])); }); };
  take(gap.indexOf(Math.max(...gap))); while (chosen.length < 6) { let b = 0; for (let i = 1; i < gap.length; i++) if (gap[i] > gap[b]) b = i; if (gap[b] < r) break; take(b); }
  let tip = -1, best = -1; for (let i = 0; i < p.length; i += 3) { const d = h(i); if (d < hi - size * .03) continue; const u = far([p[i], p[i + 1], p[i + 2]], mid); if (u > best) { best = u; tip = i; } }
  return { holds: chosen.map(q => ({ p: q.map(v => +v.toFixed(3)), r })), load: { p: [p[tip], p[tip + 1], p[tip + 2]].map(v => +v.toFixed(3)), r }, normal: n, guessed: true };
}
/** The weakest of five pulls: straight off the face and four ways along it. */
export function worstPull(a, n, up) {
  const S = strengths(MATERIALS.pla), k = Math.abs(n[2]) < .9 ? [0, 0, 1] : [1, 0, 0]; let u = [n[1] * k[2] - n[2] * k[1], n[2] * k[0] - n[0] * k[2], n[0] * k[1] - n[1] * k[0]]; const l = Math.hypot(...u); u = u.map(v => v / l); const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  return [n, u, u.map(x => -x), v, v.map(x => -x)].map(d => ({ dir: d.map(x => +x.toFixed(4) + 0), load: breakLoad(combine(a.S, d), up, S, a.use).load })).sort((x, y) => x.load - y.load)[0];
}
