// Compact file for a solved part: 16-bit numbers with one scale per component.
export function pack(a) {
  const { nx, ny, nz, h, o, frac } = a.grid, n = a.cell.length, m = a.node.length, scale = [], q = [];
  for (const [arr, k] of [[a.S, 18], [a.U, 9]]) { const mx = new Float32Array(k); arr.forEach((v, i) => { const x = Math.abs(v); if (x > mx[i % k]) mx[i % k] = x; }); scale.push(...mx); q.push(Int16Array.from(arr, (v, i) => mx[i % k] ? Math.round(v / mx[i % k] * 32767) : 0)); }
  const head = new Float32Array([nx, ny, nz, h, ...o, n, m, a.push.length, a.plastic, ...scale]);
  const parts = [head, a.cell, a.node, a.push, Uint8Array.from(a.cell, c => Math.round(frac[c] * 255)), a.use, ...q]; let len = 0; const pad = v => (v + 3) & ~3;
  for (const p of parts) len += pad(p.byteLength); const out = new Uint8Array(len); let at = 0;
  for (const p of parts) { out.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), at); at += pad(p.byteLength); } return out;
}
export function unpack(buf) {
  let at = 0; const get = (T, n) => { const v = new T(buf, at, n); at += (v.byteLength + 3) & ~3; return v; }, H = get(Float32Array, 38), [nx, ny, nz, h, ox, oy, oz, n, m, k, plastic] = H;
  const cell = get(Int32Array, n), node = get(Int32Array, m), push = get(Int32Array, k), fr = get(Uint8Array, n), use = get(Uint8Array, n), s = get(Int16Array, n * 18), u = get(Int16Array, m * 9), frac = new Float32Array(nx * ny * nz);
  cell.forEach((c, i) => { frac[c] = fr[i] / 255; }); return { grid: { nx, ny, nz, h, o: [ox, oy, oz], frac }, cell, node, push, use, plastic, info: [], S: Float32Array.from(s, (v, i) => v / 32767 * H[11 + i % 18]), U: Float32Array.from(u, (v, i) => v / 32767 * H[29 + i % 9]) };
}
