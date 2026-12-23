// Browser tests. Needs a server (URL, default the preview on 5112) and Chromium (CHROME=path).
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSTL, writeSTL, volume, openEdges, bounds } from '../src/core/mesh.js';
import { buildPart, PARTS } from '../src/core/parts.js';
const URL = process.env.URL || 'http://localhost:5112/', b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let pass = 0, fail = 0; const errors = [];
const open = async (o = {}) => { const c = await b.newContext({ viewport: { width: 1440, height: 900 }, userAgent: 'crossgrain-test', acceptDownloads: true, ...o }), p = await c.newPage(); p.setDefaultTimeout(60000); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text())); p.on('request', r => { if (!r.url().startsWith(URL) && !/^(data|blob):/.test(r.url())) errors.push('outside request ' + r.url()); }); return p; };
const to = async (p, r) => { await p.goto('about:blank'); await p.goto(URL + '#/' + r); await p.waitForSelector(`main[data-ready="${r || 'home'}"]`); };
const click = async (p, r, s) => { await p.click(s); await p.waitForSelector(`main[data-ready="${r}"]`); };
const kg = async (p, s) => parseFloat((await p.textContent(s)).replace(/[^\d.]/g, ''));
const only = process.argv[2], t = async (n, f) => { if (only && !n.includes(only)) return; try { await f(); pass++; console.log('ok   ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n     ' + e.message.split('\n').slice(0, 4).join('\n     ')); } };

await t('home: the hook snaps, mends, and holds more on its side', async () => {
  const p = await open(); await to(p, ''); await p.waitForFunction(() => /Pulling|Holds/.test(document.querySelector('.out').textContent)); await p.waitForTimeout(1300);
  await p.locator('#kg').fill('1000'); await p.waitForFunction(() => /Snapped at/.test(document.querySelector('.out').textContent)); const back = await kg(p, '.out');
  await p.locator('#kg').fill('0'); await p.locator('[name=pose][value="2"]').check({ force: true }); await p.waitForTimeout(900); await p.locator('#kg').fill('1000'); await p.waitForTimeout(400); const side = await kg(p, '.out'); assert.ok(side > back * 1.5, `${back} ${side}`); await p.context().close();
});
await t('home: dragging the ball with a mouse pulls harder', async () => {
  const p = await open(); await to(p, ''); await p.waitForTimeout(2200); const r = await p.locator('.live .tag').boundingBox(), v = await p.locator('#kg').inputValue(); const x = r.x - 16, y = r.y + r.height / 2;
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, y + 25, { steps: 4 }); await p.waitForTimeout(150); const w = await p.locator('#kg').inputValue(); await p.mouse.up(); assert.ok(+w > +v, `${v} -> ${w}`); await p.context().close();
});
await t('whole flow: pick, turn, fill, take, with files that line up', async () => {
  const p = await open(); await to(p, 'parts'); await click(p, 'load', '[data-id=bracket]'); await p.waitForSelector('.answer'); const a = await kg(p, '.answer'); await click(p, 'turn', 'text=Find a better way up'); await p.waitForSelector('.opts button'); await p.click('.opts button:has-text("Strongest lying flat")'); await p.waitForFunction(() => /Checked/.test(document.querySelector('#note').textContent)); const c = await kg(p, '.turnhead .answer'); assert.ok(c > a * 1.8, `${a} ${c}`);
  await click(p, 'fill', 'text=Use this way up'); const h = await p.textContent('#say h1'); assert.match(h, /times the strength|will not help/); if (/will not/.test(h)) await p.click('[data-i="4"]'); await click(p, 'take', 'text=Take it away >> nth=-1'); await p.waitForSelector('#stl');
  const get = async s => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(s)]); const f = readFileSync(await d.path()); return parseSTL(f.buffer.slice(f.byteOffset, f.byteOffset + f.length)); };
  const part = await get('#stl'), zone = await get('#zone'), P = bounds(part), Z = bounds(zone); assert.ok(Math.abs(P.lo[2]) < .01); assert.ok(openEdges(part) < 80); assert.ok(volume(zone) > 100 && volume(zone) < volume(part)); for (let i = 0; i < 3; i++) assert.ok(Z.lo[i] > P.lo[i] - 3 && Z.hi[i] < P.hi[i] + 3, 'zone sits inside the part');
  assert.match(await p.textContent('.sheet'), /not a guarantee/); await p.context().close();
});
await t('an STL of your own: mark holds and pull, get an answer, keep it, reopen it', async () => {
  const p = await open(); await to(p, 'parts'); await p.setInputFiles('#file', { name: 'my-hook.stl', mimeType: 'model/stl', buffer: Buffer.from(writeSTL(buildPart(PARTS[0], 1.1))) }); await p.waitForSelector('main[data-ready=load]'); assert.match(await p.textContent('#top h1'), /Where is it held/);
  const at = q => p.evaluate(q => { const v = [...window.__app.stage.views][0], r = v.project(q); return [r.x, r.y]; }, q); await p.waitForTimeout(900);
  for (const q of [[5, 5, 9], [5, 5, 63]]) await p.mouse.click(...await at(q)); await p.click('[data-m=push]'); await p.mouse.click(...await at([31, -6.5, 17.5])); await p.waitForSelector('.answer', { timeout: 90000 }); const v = await kg(p, '.answer'); assert.ok(v > 1 && v < 60, String(v));
  await p.click('#save'); await p.waitForFunction(() => /Kept/.test(document.querySelector('#save').textContent)); await click(p, 'shelf', 'header >> text=Shelf'); assert.match(await p.textContent('.item'), /my-hook/); await click(p, 'load', '[data-open="0"]'); await p.waitForSelector('.answer'); await p.context().close();
});
await t('bad files are explained', async () => {
  const p = await open(); await to(p, 'parts'); for (const [n, d, m] of [['a.stl', 'not a model at all', /does not look like an STL/], ['b.json', '{"a":1}', /not a Crossgrain/], ['c.stl', '', /empty/]]) { await p.setInputFiles('#file', { name: n, mimeType: 'x/y', buffer: Buffer.from(d) }); await p.waitForFunction(() => document.querySelector('#msg.err')); assert.match(await p.textContent('#msg'), m); } await p.context().close();
});
await t('trace: heal the crack, use the part, size is right', async () => {
  const p = await open(); await to(p, 'trace'); assert.match(await p.textContent('#size'), /Two pieces/); await p.locator('#gap').fill('14'); await p.waitForFunction(() => /One piece/.test(document.querySelector('#size').textContent)); const s = (await p.textContent('#size')).match(/(\d+) × (\d+) mm.*with (\d)/); assert.ok(Math.abs(s[1] - 68.5) < 1.5 && Math.abs(s[2] - 52.6) < 1.5, s[0]); assert.equal(s[3], '2'); await click(p, 'load', '#use'); assert.match(await p.textContent('#top h1'), /Where is it held/); await p.context().close();
});
await t('printer: strips move the answer and are remembered', async () => {
  const p = await open(); await to(p, 'printer'); for (const g of [1500, 1600, 1550]) { await p.fill('#g', String(g)); await p.click('text=Add this strip'); } assert.match(await p.textContent('#read'), /Your strips will likely break/); await to(p, 'load'); await p.waitForSelector('.answer'); const v = await kg(p, '.answer'); assert.ok(v > 11, String(v)); assert.match(await p.textContent('#bond'), /3 of your own/); await p.context().close();
});
await t('a shared link opens the same part, a broken one is survived', async () => {
  const p = await open(); await to(p, 'load'); const l = await p.evaluate(async () => { const m = window.__app.need(); return btoa(JSON.stringify({ app: 'crossgrain', v: 1, ...m, mesh: null, mat: 'petg', walls: 5 })); }); await p.goto('about:blank'); await p.goto(URL + '#/load?p=' + encodeURIComponent(l)); await p.waitForSelector('.answer', { timeout: 90000 }); assert.equal(await p.inputValue('#mat'), 'petg'); assert.equal(await p.inputValue('#walls'), '5'); await p.goto('about:blank'); await p.goto(URL + '#/load?p=%%%'); await p.waitForSelector('.answer'); await p.context().close();
});
await t('keyboard: options and chart dots work without a mouse', async () => {
  const p = await open(); await to(p, 'turn'); await p.waitForSelector('.opts button'); await p.focus('.opts button >> nth=1'); await p.keyboard.press('Enter'); await p.waitForFunction(() => document.querySelectorAll('.opts button')[1].getAttribute('aria-pressed') === 'true'); await p.focus('#ball'); const a = await kg(p, '.turnhead .answer'); for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowUp'); assert.ok(a !== await kg(p, '.turnhead .answer')); await p.context().close();
});
const ALL = ['', 'parts', 'trace', 'load', 'turn', 'fill', 'take', 'printer', 'shelf', 'proof', 'limits'];
for (const [w, h] of [[1440, 900], [390, 844], [360, 740]]) await t(`no sideways scroll, one h1, named controls at ${w}`, async () => {
  const p = await open({ viewport: { width: w, height: h } }); for (const r of ALL) { await to(p, r); if (r === 'take') await p.waitForSelector('#stl'); await p.waitForTimeout(150); const q = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, h1: document.querySelectorAll('h1').length, bad: [...document.querySelectorAll('button,a,input,select')].filter(e => !(e.textContent.trim() || e.getAttribute('aria-label') || e.labels?.length)).map(e => e.outerHTML.slice(0, 80)), small: [...document.querySelectorAll('main *')].filter(e => e.children.length === 0 && e.textContent.trim() && e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 14).length })); assert.ok(q.over <= 0, `${r} overflows by ${q.over}`); assert.ok(q.h1 >= 1, r + ' has no h1'); assert.deepEqual(q.bad, [], r); assert.equal(q.small, 0, r + ' has tiny text'); } await p.context().close();
});
await t('every sample comes apart when it snaps', async () => { const p = await open({ reducedMotion: 'reduce' }); for (const k of ['hook', 'bracket', 'headphones', 'pull', 'peg']) { await to(p, 'parts'); await p.click(`[data-id=${k}]`); await p.waitForSelector('.answer'); await p.waitForTimeout(400); await p.click('#snap'); await p.waitForSelector('.live.snapped'); assert.ok(await p.evaluate(() => [...__app.stage.views].some(v => v.part.split?.apart)), k); } await p.context().close(); });
await t('reduced motion still reaches every answer', async () => { const p = await open({ reducedMotion: 'reduce' }); await to(p, 'load'); await p.waitForSelector('.answer'); await p.click('#snap'); await p.waitForFunction(() => /Snapped/.test(document.querySelector('#top').textContent)); await p.context().close(); });
await t('no page errors and no outside requests', async () => { assert.deepEqual(errors, []); });
console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
