// Dev helper: node tests/shot.mjs <route> <name> [width height] [full]
import { chromium } from 'playwright-core';
const [route, name, w = 1440, h = 900, full] = process.argv.slice(2), b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h }, userAgent: 'crossgrain-test' }); p.on('console', m => !['log','debug'].includes(m.type()) && !/GPU stall/.test(m.text()) && console.log(m.type(), m.text().slice(0, 400))); p.on('pageerror', e => console.log('ERR', e.message));
await p.goto((process.env.URL || 'http://localhost:5112/') + '#/' + route); await p.waitForSelector('main[data-ready]', { timeout: 60000 }); await p.waitForTimeout(+process.env.WAIT || 2500);
if (process.env.JS) { console.log(JSON.stringify(await p.evaluate(process.env.JS))); await p.waitForTimeout(+process.env.WAIT2 || 2500); }
await p.screenshot({ path: name, fullPage: !!full }); await b.close();
