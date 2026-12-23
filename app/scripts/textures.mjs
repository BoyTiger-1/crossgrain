// Draws the bench: plywood face, plywood edge and a fine grain. Everything is generated here, no photographs. Needs CHROME.
import { chromium } from 'playwright-core'; import { writeFileSync } from 'node:fs';
const b = await chromium.launch({ executablePath: process.env.CHROME }), p = await b.newPage();
const r = await p.evaluate(async () => {
  const hash = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const noise = (x, y, wx = 1e9, wy = 1e9) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), m = (a, n) => ((a % n) + n) % n, A = hash(m(i, wx), m(j, wy)), B = hash(m(i + 1, wx), m(j, wy)), C = hash(m(i, wx), m(j + 1, wy)), D = hash(m(i + 1, wx), m(j + 1, wy)); return A + (B - A) * s + (C - A) * t + (A - B - C + D) * s * t; };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), cl = v => Math.max(0, Math.min(1, v));
  const make = async (w, h, f, q) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), d = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) d.data.set([...f(i, j), 255], (j * w + i) * 4); x.putImageData(d, 0, 0); const o = await new Promise(r => c.toBlob(r, 'image/webp', q)), u = new Uint8Array(await o.arrayBuffer()); let s = ''; for (const v of u) s += String.fromCharCode(v); return btoa(s); };
  const W = 1536, H = 1024, light = [240, 214, 170], mid = [226, 190, 138], dark = [190, 142, 88];
  const face = await make(W, H, (x, y) => { // rotary-cut birch: long flowing contour lines, tiles in x and y
    const u = x / W, v = y / H, big = noise(u * 3, v * 5, 3, 5) * 1 + noise(u * 6, v * 14, 6, 14) * .32 + noise(u * 14, v * 60, 14, 60) * .07, ring = big * 15, f = ring - Math.floor(ring), line = Math.pow(f, 5) * (1 - Math.pow(f, 40)), band = .5 + .5 * Math.sin(big * 9);
    const pore = noise(u * 60, v * 900, 60, 900), fine = noise(u * 24, v * 340, 24, 340); let c = mix(light, mid, cl(band * .55 + fine * .28)); c = mix(c, dark, cl(line * .42 + Math.max(0, pore - .74) * .9)); return c; }, .86);
  const E = 96, plies = 9, edge = await make(1024, E, (x, y) => { const k = Math.floor(y / E * plies), t = y / E * plies - k, end = k % 2; const n = end ? noise(x / 1024 * 512, y / 2.2, 512) : noise(x / 1024 * 26, y * 1.3 + k * 50, 26); let c = end ? mix([176, 126, 78], [128, 86, 50], n) : mix([238, 208, 160], [212, 172, 118], n); const glue = Math.max(0, 1 - Math.min(t, 1 - t) * 9); return mix(c, [70, 42, 24], glue * .62); }, .86);
  const grain = await make(256, 256, (x, y) => { const n = 128 + (hash(x, y) - .5) * 46 + (noise(x / 8, y / 8, 32, 32) - .5) * 26; return [n, n, n]; }, .7);
  return { birch: face, edge, grain };
});
for (const [k, v] of Object.entries(r)) writeFileSync(new URL(`../public/tex/${k}.webp`, import.meta.url), Buffer.from(v, 'base64')); await b.close();
