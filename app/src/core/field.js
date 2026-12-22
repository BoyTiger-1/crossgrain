// Carry voxel results on to the vertices of the part that is drawn.
export function toVertices(mesh, a) {
  const { nx, ny, nz, h, o, frac } = a.grid, m = mesh.pos.length / 3, S = new Float32Array(m * 18), U = new Float32Array(m * 9);
  const inv = new Int32Array(frac.length).fill(-1); a.cell.forEach((c, i) => { inv[c] = i; });
  const nnx = nx + 1, nny = ny + 1, ni = new Int32Array(nnx * nny * (nz + 1)).fill(-1); a.node.forEach((g, i) => { ni[g] = i; });
  for (let v = 0; v < m; v++) {
    const p = [0, 1, 2].map(k => (mesh.pos[v * 3 + k] - o[k]) / h);
    for (const [src, dst, n, dx, dy, dz, look, off] of [[a.S, S, 18, nx, ny, nz, inv, .5], [a.U, U, 9, nnx, nny, nz + 1, ni, 0]]) {
      const q = p.map(t => t - off), b = q.map(Math.floor); let w = 0;
      for (let rad = 0; rad < 3 && w < 1e-4; rad++) for (let k = -rad; k < 2 + rad; k++) for (let j = -rad; j < 2 + rad; j++) for (let i = -rad; i < 2 + rad; i++) {
        const x = b[0] + i, y = b[1] + j, z = b[2] + k; if (x < 0 || y < 0 || z < 0 || x >= dx || y >= dy || z >= dz) continue;
        const c = look[x + dx * (y + dy * z)]; if (c < 0) continue;
        let t = rad ? 1 / (.1 + (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2) : Math.max(0, 1 - Math.abs(q[0] - x)) * Math.max(0, 1 - Math.abs(q[1] - y)) * Math.max(0, 1 - Math.abs(q[2] - z));
        if (off) t *= frac[a.cell[c]]; if (t <= 0) continue; w += t; for (let e = 0; e < n; e++) dst[v * n + e] += t * src[c * n + e];
      }
      if (w) for (let e = 0; e < n; e++) dst[v * n + e] /= w;
    }
  }
  return { S, U };
}
