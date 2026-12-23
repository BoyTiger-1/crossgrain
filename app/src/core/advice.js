// Go, turn it, thicken it, or do not print it. Works from summaries, and asks for the ones it is missing.
import { rate } from './summary.js';

export const RUNGS = [{ walls: 4 }, { walls: 5 }, { walls: 6 }, { walls: 5, infill: 40 }, { walls: 6, infill: 60 }, { infill: 100 }];
export const canon = up => { const k = up.findIndex(v => Math.abs(v) > 1e-3), s = up[k] < 0 ? -1 : 1; return up.map(v => +(v * s).toFixed(3) + 0); };
export const sameUp = (a, b) => canon(a).every((v, i) => Math.abs(v - canon(b)[i]) < .02);
/**
 * @param p setup with up, walls, infill, mat
 * @param get (setup) => summary or null
 * @returns {{call:'go'|'turn'|'thicken'|'both'|'no'|'never', now, fix?}|{need}} `need` is a setup that has to be solved first
 */
export function decide(p, want, risk, bond, get) {
  if (risk === 'hurt') return { call: 'never' };
  const s = get(p); if (!s) return { need: p };
  const now = rate(s, p.mat, bond); if (want <= now.everyday) return { call: 'go', now };
  let host = p, turned = null;
  if (s.turn && !sameUp(s.turn, p.up)) {
    const q = { ...p, up: s.turn, zoned: null }, t = get(q); if (!t) return { need: q };
    const r = rate(t, p.mat, bond); if (r.kg > now.kg * 1.08) { host = q; turned = r; if (want <= r.everyday) return { call: 'turn', now, fix: { up: q.up, walls: p.walls, infill: p.infill, rate: r } }; }
  }
  const at = o => ({ ...host, zoned: null, walls: Math.max(p.walls, o.walls || 0), infill: Math.max(p.infill, o.infill || 0) });
  const solid = at({ infill: 100 }), ss = get(solid); if (!ss) return { need: solid };
  const top = rate(ss, p.mat, bond); if (want > top.everyday) return { call: 'no', now, turned, top };
  for (const o of RUNGS) {
    const q = at(o); if (q.walls === p.walls && q.infill === p.infill) continue; const t = get(q); if (!t) return { need: q };
    const r = rate(t, p.mat, bond); if (want <= r.everyday) return { call: turned ? 'both' : 'thicken', now, turned, fix: { up: host.up, walls: q.walls, infill: q.infill, rate: r } };
  }
  return { call: 'no', now, turned, top };
}
