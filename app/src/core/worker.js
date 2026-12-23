import { buildGrid, analyse } from './analyse.js';
import { reinforce } from './reinforce.js';
import { toVertices } from './field.js';
import { summarise } from './summary.js';
import { guessSetup, worstPull } from './guess.js';
let G = {};
self.onmessage = ({ data: { id, job, args } }) => {
  const onProgress = p => self.postMessage({ id, progress: p });
  try {
    let out;
    if (job === 'analyse') { const a = analyse(args.mesh, { ...args.opts, onProgress }), v = toVertices(args.mesh, a); G = { key: args.key, grid: a.grid }; out = { a, v, sum: args.dir && summarise(args.mesh, a, { dir: args.dir, up: args.opts.up }) }; }
    else if (job === 'sum') out = summarise(args.mesh, analyse(args.mesh, { ...args.opts, onProgress }), { dir: args.dir, up: args.opts.up });
    else if (job === 'guess') { const g = guessSetup(args.mesh), a = analyse(args.mesh, { ...args.opts, holds: g.holds, load: g.load, onProgress }), w = worstPull(a, g.normal, args.opts.up); out = { ...g, dir: w.dir, sum: summarise(args.mesh, a, { dir: w.dir, up: args.opts.up }) }; }
    else { const g = G.key === args.key ? G.grid : buildGrid(args.mesh, {}); out = reinforce(args.mesh, g, { ...args.opts, onProgress }); out.grid = g; }
    self.postMessage({ id, out });
  } catch (e) { self.postMessage({ id, error: e.message }); }
};
