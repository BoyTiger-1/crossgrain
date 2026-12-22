// Interference colours of a clear plastic between crossed polarisers with a full-wave plate,
// integrated over the visible spectrum (CIE 1931 fit: Wyman, Sloan & Shirley 2013, JCGT 2(2)).
const g = (x, m, a, b) => Math.exp(-0.5 * ((x - m) * (x < m ? a : b)) ** 2);
const X = l => .362 * g(l, 442, .0624, .0374) + 1.056 * g(l, 599.8, .0264, .0323) - .065 * g(l, 501.1, .0490, .0382);
const Y = l => .821 * g(l, 568.8, .0213, .0247) + .286 * g(l, 530.9, .0613, .0322);
const Z = l => 1.217 * g(l, 437, .0845, .0278) + .681 * g(l, 459, .0385, .0725);

/** Linear sRGB for a retardation in nanometres. */
export function interference(R) {
  let x = 0, y = 0, z = 0, a = 0, b = 0, c = 0;
  for (let l = 380; l <= 780; l += 5) { const t = Math.sin(Math.PI * R / l) ** 2, p = X(l), q = Y(l), r = Z(l); x += p * t; y += q * t; z += r * t; a += p; b += q; c += r; }
  x *= .9505 / a; y /= b; z *= 1.089 / c;
  return [3.2406 * x - 1.5372 * y - .4986 * z, -.9689 * x + 1.8758 * y + .0415 * z, .0557 * x - .204 * y + 1.057 * z].map(v => Math.max(0, Math.min(1, v)));
}
export const REST = 517, PULL = 205, SQUASH = 150;
/** s in [-1, 1]: -1 squashed to its limit, 0 at rest, +1 pulled to its limit. */
export const tint = s => interference(REST + (s >= 0 ? s * PULL : s * SQUASH));
export const css = s => '#' + tint(s).map(v => Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055)).toString(16).padStart(2, '0')).join('');
