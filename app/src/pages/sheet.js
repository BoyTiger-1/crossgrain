// A safe-load sheet opened from a link. The whole sheet is in the link; nothing was uploaded.
import { handSheet, readLink, print } from '../sheets.js';
import { shop } from '../shop.js';
import { sample } from '../engine.js';
import { shoot } from '../stage.js';
export default async function sheet(root, app, signal, current, args) {
  let d; try { d = readLink(args.get('d') || ''); } catch { root.innerHTML = '<section class="desk one"><div class="paper pad"><h1>This link is damaged.</h1><p>Part of it went missing on the way. Ask for it again, or for the printed sheet.</p><div class="row"><a class="btn" href="#/">See what Crossgrain does</a></div></div></section>'; return; }
  const img = sample(d.s) && shoot(d.s, await shop.shape(d.s), { color: d.c, up: d.a }); if (!current()) return;
  root.innerHTML = `<section class="desk one"><h1 class="sr">Safe-load sheet</h1><div class="paper">${handSheet(d, img)}</div><div class="row"><button type="button" class="btn" id="p">Print it</button><a class="btn plain" href="#/">What is Crossgrain?</a></div></section>`; root.querySelector('#p').addEventListener('click', () => print(handSheet(d, img)), { signal });
}
