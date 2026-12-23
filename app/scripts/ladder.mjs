// Summaries for the sample parts at every setting the advice can ask for. Run: node scripts/ladder.mjs [part], or with no name to do all.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { PARTS, buildPart } from '../src/core/parts.js';
import { analyse } from '../src/core/analyse.js';
import { summarise } from '../src/core/summary.js';
import { canon, RUNGS } from '../src/core/advice.js';
import { shellOf } from '../src/core/defaults.js';
const out = new URL('../src/data/ladder.json', import.meta.url), only = process.argv[2], own = only ? new URL(`../src/data/ladder-${only}.json`, import.meta.url) : out, D = {};
for (const p of PARTS) {
  if (only && p.id !== only) continue; const mesh = buildPart(p), solid = {}; const ups = p.poses.map(q => q[1]);
  for (let i = 0; i < ups.length; i++) for (const o of [{}, ...RUNGS, { infill: 50 }]) {
    const walls = o.walls || 3, infill = o.infill || 15, up = ups[i], key = [p.id, canon(up), walls, infill].join('|'); if (D[key]) continue;
    const a = infill === 100 && solid.a ? solid.a : analyse(mesh, { holds: p.holds, load: p.load, up, shell: shellOf(walls, infill), target: 14000, tol: 1e-4 }); if (infill === 100) solid.a = a;
    const s = summarise(mesh, a, { dir: p.dir, up }); for (const k of ['L', 'P', 'vol', 'height', 'support', 'contact']) s[k] = +s[k].toPrecision(6); D[key] = s; if (s.turn && !ups.some(u => String(canon(u)) === String(canon(s.turn)))) ups.push(s.turn);
  }
  console.log(p.id, Object.keys(D).length);
}
writeFileSync(own, JSON.stringify(D)); void readFileSync; void existsSync;
