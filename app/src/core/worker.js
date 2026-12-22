import { buildGrid, analyse } from './analyse.js';
import { reinforce } from './reinforce.js';
import { toVertices } from './field.js';
let G = {};
self.onmessage = ({ data: { id, job, args } }) => {
  const onProgress = p => self.postMessage({ id, progress: p });
  try {
    let out;
    if (job === 'analyse') { const a = analyse(args.mesh, { ...args.opts, onProgress }), v = toVertices(args.mesh, a); G = { key: args.key, grid: a.grid }; out = { a, v }; }
    else { const g = G.key === args.key ? G.grid : buildGrid(args.mesh, {}); out = reinforce(args.mesh, g, { ...args.opts, onProgress }); out.grid = g; }
    self.postMessage({ id, out });
  } catch (e) { self.postMessage({ id, error: e.message }); }
};
