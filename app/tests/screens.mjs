// Pictures of every page: node tests/screens.mjs <folder> [w h] [name,name]. Start the app first; CHROME is the browser to use.
import { chromium } from 'playwright-core';
const [dir = '../docs', w = 1440, h = 900, only] = process.argv.slice(2), url = process.env.URL || 'http://localhost:5112/';
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h }, userAgent: 'crossgrain-test', hasTouch: +w < 760, isMobile: +w < 760 }); p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => { if (m.type() === 'error') console.log('console', m.text().slice(0, 300)); });
const go = async (r, ms = 1500) => { await p.evaluate(r => { if (location.hash === '#/' + r) dispatchEvent(new Event('redraw')); else location.hash = '#/' + r; }, r); await p.waitForTimeout(300); await p.waitForSelector('main[data-ready]', { timeout: 90000 }); await p.waitForTimeout(ms); };
const shot = async (n, full) => { if (only && !only.split(',').includes(n)) return; await p.screenshot({ path: `${dir}/${n}${+w === 1440 ? '' : '-' + w}.png`, fullPage: !!full }); console.log(n); };
const want = n => !only || n.some(x => only.split(',').includes(x) || only.split(',').some(o => o.startsWith(x)));
await p.goto(url); await p.waitForSelector('main[data-ready]', { timeout: 60000 }); await p.waitForTimeout(6000); await shot('home');
if (want(['break'])) { await go('bench', 5000); await p.evaluate(() => { const s = document.querySelector('.live input[type=range], #kg, input[type=range]'); if (s) { s.value = s.max; s.dispatchEvent(new Event('input', { bubbles: true })); } }); await p.waitForTimeout(3500); await shot('break'); }
await go('jobs'); await p.click('#demo'); await p.waitForTimeout(1500); await p.waitForSelector('.lanes'); await p.waitForTimeout(1500); await shot('jobs');
if (want(['today'])) { await go('', 5000); await shot('today'); }
if (want(['job'])) { const id = await p.evaluate(() => __app.shop.doc.jobs[0].id); await go('job?id=' + id, 3500); await shot('job'); await go('job?new=1', 2500); await shot('newjob'); }
if (want(['parts', 'part'])) { await go('parts', 1500); await shot('parts'); const a = p.locator('[data-open]').first(); if (await a.count()) { await a.click(); await p.waitForTimeout(1500); await shot('part'); } }
if (want(['batch'])) { await go('batch', 1500); await shot('batchempty'); const b = p.getByRole('button', { name: /sample|try/i }).first(); if (await b.count()) { await b.click(); await p.waitForTimeout(5000); } await shot('batch'); }
if (want(['fixes'])) { const id = await p.evaluate(() => __app.shop.doc.jobs.find(j => j.sample === 'bracket')?.id || __app.shop.doc.jobs[0].id); await go('fix?job=' + id, 7000); await shot('fixes'); }
if (want(['printers'])) { await p.evaluate(() => [1500, 1600, 1550].forEach((g, i) => __app.shop.doc.strips.push({ id: 's' + i, printer: 'p1', filament: 'f1', grams: g, date: '2026-12-23' }))); await go('printers', 6000); await shot('printers'); }
if (want(['breaks'])) { await go('breaks', 4000); await shot('breaksempty'); await p.evaluate(() => { const s = __app.shop, j = s.doc.jobs; const B = (i, kg, o) => j[i] && s.doc.breaks.push({ id: 'b' + i, date: '2026-12-20', name: j[i].name, printer: 'p1', filament: j[i].filament, kg, predicted: 10, bond: 25, mode: 'layer', how: 'slow', where: 'layers', note: '', setup: JSON.parse(JSON.stringify(j[i])), ...o }); B(0, 7.5, {}); B(2, 9, { predicted: 11.1 }); B(5, 6, { how: 'knock' }); }); await go('breaks', 14000); await shot('breaks'); }
if (want(['manual', 'proof', 'how', 'data'])) { await go('manual'); await shot('manual'); await go('manual?c=proof'); await shot('proof'); await go('manual?c=how', 5000); await shot('how'); await go('manual?c=data'); await shot('data'); }
if (want(['trace'])) { await go('trace', 2500); await shot('trace'); }
await b.close();
