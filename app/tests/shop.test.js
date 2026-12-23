import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PARTS, buildPart } from '../src/core/parts.js';
import { analyse } from '../src/core/analyse.js';
import { combine, breakLoad, strengths, MATERIALS, G } from '../src/core/strength.js';
import { summarise, rate } from '../src/core/summary.js';
import { bondFrom, teaches, impliedBond } from '../src/core/calibrate.js';
import { learn } from '../src/core/printer.js';
import { decide, canon, sameUp } from '../src/core/advice.js';
import { minutes, timeScale, clock } from '../src/core/estimate.js';
import { guessSetup, worstPull } from '../src/core/guess.js';
import { calendar, addDays } from '../src/core/calendar.js';
import { nextUp, lane } from '../src/core/next.js';
import { checklist } from '../src/core/checklist.js';
import { heatRGB } from '../src/core/heat.js';

const near = (a, b, t, m = '') => assert.ok(Math.abs(a - b) <= t, `${m} ${a} vs ${b} (±${t})`);
const LADDER = JSON.parse(readFileSync(new URL('../src/data/ladder.json', import.meta.url))), PLA = MATERIALS.pla.z;
const hook = PARTS[0], mesh = buildPart(hook), a = analyse(mesh, { holds: hook.holds, load: hook.load, up: hook.up, shell: { wall: 1.2, skin: 1, infill: .15 }, target: 14000, tol: 1e-4 });
const get = p => LADDER[[p.key, canon(p.up), p.walls, p.infill].join('|')] || null, part = (k, o) => ({ key: k, mat: 'pla', walls: 3, infill: 15, up: PARTS.find(p => p.id === k).up, ...o });

test('a summary gives the same breaking weight as the full solution, for any bond and plastic', () => {
  for (const up of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) { const s = summarise(mesh, a, { dir: hook.dir, up }); for (const mat of ['pla', 'petg', 'asa']) for (const z of [8, 25, 48]) near(rate(s, mat, [z, z, z]).kg / (breakLoad(combine(a.S, hook.dir), up, strengths(MATERIALS[mat], z), a.use).load / G), 1, 1e-5, mat + z); }
});
test('the saved ladder matches a fresh solve and finds the side of the hook', () => { const s = summarise(mesh, a, { dir: hook.dir, up: hook.up }), l = get(part('hook')); near(l.L / s.L, 1, 1e-3); near(l.P / s.P, 1, 1e-3); assert.ok(sameUp(l.turn, [0, 1, 0])); });
test('advice: go, turn, both, no, never, in that order as the weight rises', () => {
  const call = (w, o, r = 'drop') => decide(part('hook', o), w, r, PLA, get).call;
  assert.equal(call(1), 'go'); assert.equal(call(3), 'turn'); assert.equal(call(5), 'both'); assert.equal(call(40), 'no'); assert.equal(call(.1, {}, 'hurt'), 'never'); assert.equal(call(5, { up: [0, 1, 0] }), 'thicken');
});
test('advice never passes a part above its everyday limit, and every fix really covers the weight', () => {
  for (const q of PARTS) for (const w of [.2, .5, 1, 2, 3, 4, 6, 9, 15]) { const r = decide(part(q.id), w, 'drop', PLA, get); assert.ok(!r.need, `${q.id} ${w} needs ${JSON.stringify(r.need)?.slice(0, 90)}`); if (r.call === 'go') assert.ok(w <= r.now.everyday); if (r.fix) assert.ok(w <= r.fix.rate.everyday && r.now.everyday < w); }
});
test('advice asks for the solves it is missing', () => { const r = decide(part('hook'), 3, 'drop', PLA, () => null); assert.equal(r.need.key, 'hook'); });
test('calibration without breaks is exactly the published strip rule', () => { for (const t of [[], [1500], [1500, 1600, 1550]]) assert.deepEqual(bondFrom('pla', t).range, learn(PLA, t).range); });
const brk = o => ({ how: 'slow', where: 'layers', mode: 'layer', kg: 6, predicted: 10, bond: 25, ...o });
test('a real break moves the bond toward what happened, less than a strip would', () => {
  const none = bondFrom('pla').range, low = bondFrom('pla', [], [brk()]), high = bondFrom('pla', [], [brk({ kg: 15 })]); near(impliedBond(brk()), 15, 1e-9);
  assert.ok(low.range[1] < none[1] && low.range[1] > 15); assert.ok(high.range[1] > none[1] && high.range[1] < 37.5); assert.ok(low.sd < bondFrom('pla').sd); assert.equal(low.breaks, 1);
});
test('breaks that say nothing about the bond are kept out', () => { for (const o of [{ how: 'time' }, { how: 'knock' }, { where: 'across' }, { mode: 'plastic' }, { kg: 0 }]) { assert.equal(teaches(brk(o)), false); assert.deepEqual(bondFrom('pla', [], [brk(o)]).range, bondFrom('pla').range); } });
test('print time grows with plastic and height, and real prints correct it gently', () => { const s = { vol: 9000, support: 0, height: 20 }; assert.ok(minutes({ ...s, vol: 18000 }) > minutes(s)); assert.ok(minutes({ ...s, height: 60 }) > minutes(s)); near(timeScale([{ est: 60, actual: 120 }]), Math.SQRT2, 1e-9); assert.equal(timeScale([]), 1); assert.equal(clock(125), '2 h 05'); assert.equal(clock(119.8), '2 h 00'); });
test('the quick guess holds a part by its flat back and pulls at the far end', () => {
  const g = guessSetup(mesh); assert.ok(g.holds.length >= 3); assert.ok(g.load.p[0] > 30, 'the pull is out on the arm'); for (const h of g.holds) near(h.p[0], 0, .6);
  const b = analyse(mesh, { holds: g.holds, load: g.load, up: [0, 0, 1], shell: { wall: 1.2, skin: 1, infill: .15 }, target: 6000, tol: 1e-4 }), w = worstPull(b, g.normal, [0, 0, 1]), kg = w.load / G; assert.ok(kg > 2 && kg < 14, String(kg)); near(Math.hypot(...w.dir), 1, 1e-3);
});
test('every sample part can be guessed', () => { for (const p of PARTS) assert.ok(guessSetup(buildPart(p)).holds.length >= 2, p.id); });
test('calendar file: valid lines, escaped text, all-day dates', () => { const c = calendar([{ id: 'j1', date: '2026-12-31', title: 'Print hook, two; for desk', text: 'a\nb '.repeat(30) }], new Date('2026-12-25T00:00:00Z')); assert.ok(c.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75)); assert.match(c, /DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101/); assert.match(c, /SUMMARY:Print hook\\, two\\; for desk/); assert.equal(addDays('2028-02-28', 1), '2028-02-29'); });
test('what to do next: late first, then due, and nothing unsafe reaches the printer', () => {
  const J = (id, state, due, o) => ({ id, state, due, name: id, who: '', ...o }), l = nextUp([J('a', 'todo', '2027-01-20'), J('b', 'done', ''), J('c', 'todo', '2026-12-20'), J('d', 'out', '', { ask: '2026-12-01' }), J('e', 'out', '')], j => j.id === 'a' ? 'turn' : 'go', '2026-12-24');
  assert.deepEqual(l.map(x => x.id), ['c', 'b', 'a', 'd']); assert.equal(l[0].when, '4 days late'); assert.equal(l[2].verb, 'Turn'); for (const c of ['turn', 'thicken', 'both', 'no', 'never', 'unchecked']) assert.equal(lane({ state: 'todo' }, c), 'fix'); assert.equal(lane({ state: 'todo' }, 'go'), 'print');
});
test('the checklist follows the job', () => { const ids = o => checklist({ walls: 4, infill: 20, ...o }).map(i => i.id); assert.ok(ids({ zoned: {} }).includes('zone')); assert.ok(!ids({}).includes('zone')); assert.ok(ids({ sum: { support: 1, contact: 20 } }).includes('brim')); assert.match(checklist({ walls: 4, infill: 20, sum: { support: 9000, contact: 900 } }).find(i => i.id === 'sup').text, /on/); });
test('picture colours: pale at rest, red when pulled, blue when squashed', () => { const [r, , b] = heatRGB(1), [r2, , b2] = heatRGB(-1); assert.ok(r > b * 2 && b2 > r2 * 2); assert.ok(Math.min(...heatRGB(0)) > .8); });
