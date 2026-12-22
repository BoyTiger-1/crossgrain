// When does a layered print let go? One function for the layer bond, one for the plastic itself.

/**
 * Strengths in MPa. `z` is the bond between layers as [low, typical, high].
 * Sources and how the numbers were chosen are listed on the Proof page.
 */
export const MATERIALS = {
  pla: { name: 'PLA', E: 2300, xy: 50.8, z: [20, 25, 37.6], rho: 1.24, soft: 55 },
  petg: { name: 'PETG', E: 1500, xy: 47, z: [15, 21.6, 30], rho: 1.27, soft: 70 },
  asa: { name: 'ASA', E: 2300, xy: 37, z: [7.5, 10.7, 31], rho: 1.07, soft: 95 },
};
export const SHEAR = 0.75;       // layer shear strength / layer tensile strength
export const COMPRESS = 1.46;    // compressive / tensile strength
export const FOAM = 1.5;         // stiffness and strength of infill ~ density^1.5
export const G = 9.80665;

export function strengths(mat, bond = mat.z[1]) { return { xy: mat.xy, z: bond, s: bond * SHEAR, c: mat.xy * COMPRESS }; }

/** Eigenvalues of a symmetric 3x3, largest first. */
export function principal(a, b, c, d, e, f) { // xx yy zz xy yz zx
  const q = (a + b + c) / 3, p1 = d * d + e * e + f * f, p = Math.sqrt(((a - q) ** 2 + (b - q) ** 2 + (c - q) ** 2 + 2 * p1) / 6);
  if (p < 1e-14) return [q, q, q];
  const A = (a - q) / p, B = (b - q) / p, C = (c - q) / p, D = d / p, E = e / p, F = f / p;
  const r = Math.max(-1, Math.min(1, (A * (B * C - E * E) - D * (D * C - E * F) + F * (D * E - B * F)) / 2)), t = Math.acos(r) / 3;
  const l1 = q + 2 * p * Math.cos(t), l3 = q + 2 * p * Math.cos(t + 2 * Math.PI / 3);
  return [l1, 3 * q - l1 - l3, l3];
}

/** Layer index: quadratic mix of peel and shear on the plane between layers. 1 = lets go. */
export function layerIndex(s, n, S) {
  const x = s[0] * n[0] + s[3] * n[1] + s[5] * n[2], y = s[3] * n[0] + s[1] * n[1] + s[4] * n[2], z = s[5] * n[0] + s[4] * n[1] + s[2] * n[2];
  const t = x * n[0] + y * n[1] + z * n[2], q = Math.max(0, x * x + y * y + z * z - t * t), o = Math.max(0, t);
  return Math.sqrt(o * o / (S.z * S.z) + q / (S.s * S.s));
}
export function plasticIndex(s, S) { const [a, , c] = principal(...s); return Math.max(a / S.xy, -c / S.c, 0); }

/** Mix three unit-load stress fields for a load direction. */
export function combine(S18, d, count = S18.length / 18) {
  const out = new Float32Array(count * 6);
  for (let i = 0, a = 0, b = 0; i < count; i++, a += 18, b += 6) for (let k = 0; k < 6; k++) out[b + k] = d[0] * S18[a + k] + d[1] * S18[a + 6 + k] + d[2] * S18[a + 12 + k];
  return out;
}

/** Break load (N) for unit-load stresses `st`, build direction n. */
export function breakLoad(st, n, S, use) {
  let best = 0, at = -1, mode = 'layer'; const s = [0, 0, 0, 0, 0, 0];
  for (let i = 0, k = 0; k < st.length; i++, k += 6) {
    if (use && !use[i]) continue;
    for (let j = 0; j < 6; j++) s[j] = st[k + j];
    const a = layerIndex(s, n, S), b = plasticIndex(s, S);
    if (a > best) { best = a; at = i; mode = 'layer'; } if (b > best) { best = b; at = i; mode = 'plastic'; }
  }
  return { load: best ? 1 / best : Infinity, at, mode };
}

/** Precompute what does not depend on orientation, then test any number of build directions quickly. */
export function sweeper(st, S, use) {
  let plastic = 0, pAt = -1; const m = st.length / 6, ub = new Float32Array(m), order = [], s = [0, 0, 0, 0, 0, 0], lim = Math.min(S.z, S.s);
  for (let i = 0; i < m; i++) {
    if (use && !use[i]) continue;
    for (let j = 0; j < 6; j++) s[j] = st[i * 6 + j];
    const [a, , c] = principal(...s), p = Math.max(a / S.xy, -c / S.c, 0); if (p > plastic) { plastic = p; pAt = i; }
    ub[i] = Math.max(Math.abs(a), Math.abs(c)) / lim; order.push(i);
  }
  order.sort((a, b) => ub[b] - ub[a]);
  return n => {
    let best = 0, at = -1;
    for (const i of order) { if (ub[i] <= best) break; for (let j = 0; j < 6; j++) s[j] = st[i * 6 + j]; const v = layerIndex(s, n, S); if (v > best) { best = v; at = i; } }
    return best >= plastic ? { load: 1 / best, at, mode: 'layer', layer: 1 / best } : { load: 1 / plastic, at: pAt, mode: 'plastic', layer: best ? 1 / best : Infinity };
  };
}

export function sphere(count) {
  const out = [], g = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) { const z = 1 - 2 * (i + .5) / count, r = Math.sqrt(1 - z * z); out.push([r * Math.cos(g * i), r * Math.sin(g * i), z]); }
  return out;
}
