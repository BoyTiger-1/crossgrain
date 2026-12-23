// Take every page at three sizes into docs/. Same settings as e2e.mjs.
import { chromium } from 'playwright-core'; import { mkdirSync } from 'node:fs';
const URL = process.env.URL || 'http://localhost:5112/', out = new globalThis.URL('../../docs/', import.meta.url).pathname; mkdirSync(out, { recursive: true }); const only = process.argv[2];
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const [w, h] of [[1440, 900], [1920, 1080], [390, 844]]) {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, userAgent: 'crossgrain-test' })).newPage(); p.setDefaultTimeout(60000);
  const go = async (r, ms = 1500) => { await p.evaluate(r => { location.hash = '#/' + r; }, r).catch(() => {}); await p.waitForSelector(`main[data-ready="${r || 'home'}"]`); await p.waitForTimeout(ms); }, shot = async (n, full) => { if (!only || n.includes(only)) await p.screenshot({ path: `${out}${n}-${w}.png`, fullPage: !!full }); };
  await p.goto(URL); await p.waitForSelector('main[data-ready=home]'); await p.waitForTimeout(2600); await shot('home');
  for (const [i, k] of [[1, .4], [2, .85]]) { await p.evaluate(k => { const s = document.querySelector('.story'); scrollTo(0, (s.offsetHeight - innerHeight) * k); }, k); await p.waitForTimeout(3000); await shot('home-scene' + i); }
  await p.evaluate(() => scrollTo(0, document.querySelector('.deep').offsetTop)); await p.waitForTimeout(500); await shot('home-five');
  await go('parts', 2500); await shot('parts'); await p.click('[data-id=bracket]'); await p.waitForSelector('.answer'); await p.waitForTimeout(1200); await shot('pull'); await p.click('#snap'); await p.waitForTimeout(2500); await shot('pull-snapped');
  await go('turn', 2500); await p.click('.opts button:has-text("Strongest lying flat")'); await p.waitForFunction(() => /Checked/.test(document.querySelector('#note').textContent)); await p.waitForTimeout(1200); await shot('turn'); if (w < 700) { await p.evaluate(() => document.querySelector('.ball').scrollIntoView()); await p.waitForTimeout(400); await shot('turn-lower'); }
  await go('load', 500); await p.click('.rack a, .logo'); await p.waitForSelector('main[data-ready=home]'); await go('parts', 300); await p.click('[data-id=hook]'); await p.waitForSelector('.answer'); await go('fill', 1800); await shot('fill'); if (w < 700) { await p.evaluate(() => document.querySelector('.side').scrollIntoView()); await p.waitForTimeout(400); await shot('fill-lower'); }
  await go('take', 1500); await p.waitForSelector('#stl'); await shot('take', true); await go('trace'); await p.locator('#gap').fill('14'); await p.waitForTimeout(700); await shot('trace', w < 700);
  await go('printer', 2500); for (const g of [1500, 1600, 1550]) { await p.fill('#g', String(g)); await p.click('text=Add this strip'); } await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(700); await shot('printer', w < 700); await p.evaluate(() => localStorage.clear());
  await go('shelf'); await shot('shelf-empty'); await p.click('#ex'); await p.waitForSelector('.item'); await p.waitForTimeout(700); await shot('shelf'); await go('proof', 2200); await shot('proof'); await shot('proof-full', true); await go('limits', 2600); await shot('limits');
  await p.context().close();
}
await b.close();
