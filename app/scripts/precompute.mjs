// Solve the built-in parts once so the site opens with real answers. Run: npm run precompute
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { PARTS, buildPart } from '../src/core/parts.js';
import { analyse } from '../src/core/analyse.js';
import { combine, breakLoad, strengths, MATERIALS, G } from '../src/core/strength.js';
import { pack } from '../src/core/pack.js';
import { SHELL } from '../src/core/defaults.js';
const dir = new URL('../public/solved/', import.meta.url); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
const S = strengths(MATERIALS.pla), list = [];
for (const p of PARTS) {
  const m = buildPart(p), row = { id: p.id, name: p.name, poses: [] };
  for (const [name, up] of p.poses) {
    const a = analyse(m, { holds: p.holds, load: p.load, up, shell: SHELL, target: 14000 }), b = breakLoad(combine(a.S, p.dir), up, S, a.use), i = row.poses.length;
    row.poses.push({ name, kg: +(b.load / G).toFixed(1), grams: +(a.plastic * 1.24e-3).toFixed(1), mode: b.mode });
    if (p.id === 'hook' || String(up) === String(p.up)) writeFileSync(new URL(`${p.id}-${i}.bin`, dir), Buffer.from(pack(a)));
  }
  list.push(row); console.log(JSON.stringify(row));
}
writeFileSync(new URL('../src/data/everyday.json', import.meta.url), JSON.stringify(list, null, 1));
