// Small SVG charts. Every mark can be hovered or reached by keyboard, and each chart has a table beside it.
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function plot({ w = 640, h = 420, x, y, xl, yl, xt, yt, pad = [18, 20, 50, 62], fx = v => v, fy = v => v }) {
  if (innerWidth < 760) { w = Math.min(w, Math.max(300, innerWidth - 40)); h = Math.min(h, w); pad = [pad[0], 12, pad[2], Math.min(pad[3], 46)]; if (xt.length > 5) xt = xt.filter((_, i) => i % 2 === 0); } // draw at true size so the labels stay readable
  const [t, r, b, l] = pad, X = v => l + (v - x[0]) / (x[1] - x[0]) * (w - l - r), Y = v => h - b - (v - y[0]) / (y[1] - y[0]) * (h - t - b);
  const base = xt.map(v => `<text x="${X(v)}" y="${h - b + 23}" text-anchor="middle">${fx(v)}</text>`).join('') + yt.map(v => `<line class="ax" x1="${l}" x2="${w - r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${l - 10}" y="${Y(v) + 5}" text-anchor="end">${fy(v)}</text>`).join('') + `<text x="${w - r}" y="${h - 4}" text-anchor="end">${esc(xl)}</text><text x="${l}" y="${t - 6}">${esc(yl)}</text>`;
  return { X, Y, wrap: (body, label) => `<svg class="chart" viewBox="0 0 ${w} ${h}" role="group" aria-label="${esc(label)}">${base}${body}</svg>` };
}
export const line = (X, Y, pts, a = '') => `<path d="M${pts.map(p => X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('L')}" fill="none" stroke="#fff" stroke-width="2" ${a}/>`;
export const dot = (x, y, tip, { fill = '#fff', stroke = 'none', r = 7, id = '', on } = {}) => `<g class="hot" tabindex="0" role="${on !== undefined ? 'button' : 'img'}" aria-label="${esc(tip)}" data-tip="${esc(tip)}" ${id !== '' ? `data-i="${id}"` : ''} ${on !== undefined ? `aria-pressed="${on}"` : ''}><circle cx="${x}" cy="${y}" r="17" fill="transparent"/><circle class="ring" cx="${x}" cy="${y}" r="${r + 5}" fill="none" stroke="#fff" stroke-width="2" stroke-opacity="${on ? 1 : 0}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/></g>`;
let tip;
export function tips(root, signal) {
  const show = (g, x, y) => { tip ||= document.body.appendChild(Object.assign(document.createElement('div'), { className: 'tip' })); tip.hidden = false; tip.textContent = g.dataset.tip; const r = tip.getBoundingClientRect(); tip.style.left = Math.min(innerWidth - r.width - 8, x + 14) + 'px'; tip.style.top = Math.max(8, y - r.height - 12) + 'px'; }, hide = () => { if (tip) tip.hidden = true; };
  root.addEventListener('pointermove', e => { const g = e.target.closest?.('[data-tip]'); g ? show(g, e.clientX, e.clientY) : hide(); }, { signal }); root.addEventListener('focusin', e => { const g = e.target.closest?.('[data-tip]'); if (g) { const r = g.getBoundingClientRect(); show(g, r.right, r.top); } }, { signal }); for (const t of ['pointerleave', 'focusout']) root.addEventListener(t, hide, { signal }); signal.addEventListener('abort', hide);
}
