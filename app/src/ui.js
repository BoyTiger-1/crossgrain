// Small things every page uses: words, numbers, buttons that answer, messages with undo.
import { shop } from './shop.js';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LB = 2.20462, lb = () => shop.doc.prefs.unit === 'lb';
export const unit = () => shop.doc.prefs.unit;
export const toUnit = kg => +(lb() ? kg * LB : kg).toFixed(2), fromUnit = v => lb() ? v / LB : v;
export const num = kg => { if (!Number.isFinite(kg)) return '–'; const v = lb() ? kg * LB : kg; return v >= 100 ? String(Math.round(v)) : v >= 1 ? v.toFixed(1) : v.toFixed(2); };
/** Limits are always rounded down, so the number shown is never above the number used. */
export const limit = kg => { const v = lb() ? kg * LB : kg, k = v >= 100 ? 1 : v >= 1 ? 10 : 100; return `${(Math.floor(v * k + 1e-9) / k).toFixed(v >= 100 ? 0 : v >= 1 ? 1 : 2)} ${unit()}`; };
export const fmt = kg => `${num(kg)} ${unit()}`;
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const day = d => d ? new Date(d + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) : '';
export const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'part';
export function save(data, name, type = 'application/octet-stream') { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([data], { type })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 8000); }
export async function copy(text, b) { try { await navigator.clipboard.writeText(text); flash(b, 'Copied'); } catch { window.prompt('Copy this link', text); } }
export function flash(b, t) { const was = b.dataset.was ||= b.textContent; b.textContent = t; clearTimeout(b.timer); b.timer = setTimeout(() => { b.textContent = was; }, 1800); }
export const say = t => { document.querySelector('#live').textContent = t; };

/** A message at the edge of the bench. With `undo` it can put things back. */
export function toast(text, { undo, bad } = {}) {
  const box = document.querySelector('#toast'); box.innerHTML = `<p>${esc(text)}</p>${undo ? '<button type="button">Undo</button>' : ''}`; box.className = bad ? 'on bad' : 'on'; box.querySelector('button')?.addEventListener('click', undoLast); clearTimeout(toast.timer); toast.timer = setTimeout(() => { box.className = ''; }, undo ? 7000 : 4200);
}
export function undoLast() { const n = shop.undo(); toast(n ? `Put back: ${n}` : 'Nothing to undo'); if (n) dispatchEvent(new Event('redraw')); }

/** A question on a card. Resolves with the form's values, or null. */
export function ask({ title, body = '', yes = 'Save', no = 'Cancel', danger }) {
  const d = document.createElement('dialog'); d.className = 'ask'; d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2>${body}<div class="row"><button value="yes" class="${danger ? 'btn red' : 'btn'}">${esc(yes)}</button><button value="" formnovalidate class="btn plain">${esc(no)}</button></div></form>`; document.body.append(d); d.showModal();
  return new Promise(r => d.addEventListener('close', () => { r(d.returnValue === 'yes' ? Object.fromEntries(new FormData(d.querySelector('form'))) : null); d.remove(); }));
}
export const options = (list, now) => list.map(o => `<option value="${esc(o.id)}" ${o.id === now ? 'selected' : ''}>${esc(o.name)}</option>`).join('');
export const picker = (id, text, accept, cls = 'btn plain', multi) => `<label class="${cls} pick" tabindex="0" role="button">${text}<input type="file" id="${id}" accept="${accept}" ${multi ? 'multiple' : ''} tabindex="-1" class="sr"></label>`;
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.pick')) { e.preventDefault(); e.target.querySelector('input').click(); } });

export const CALL = { go: ['Good', 'to go.'], turn: ['Turn', 'it.'], thicken: ['Thicken', 'it.'], both: ['Turn it,', 'thicken it.'], no: ['Don’t', 'print it.'], never: ['Not', 'for this.'], unchecked: ['Will it', 'hold?'] };
export const STAMP = { go: 'Good to go', turn: 'Turn it', thicken: 'Thicken it', both: 'Turn and thicken', no: 'Don’t print it', never: 'Not for this', unchecked: 'Not checked yet' };
export const stamp = c => `<span class="stamp ${c}">${STAMP[c]}</span>`;
export const WHY = { NOT_HELD: 'It is not held firmly enough. Mark where it is screwed, clamped or glued, on the same piece as the pull.', NOT_LOADED: 'The pull has to land on the part. Click a spot on its surface.', NO_FLAT: 'It has no flat face to hold it by, so it needs marking by hand.' };
export const why = e => WHY[e.message] || e.message || 'Something went wrong.';
export const SAFETY = 'Never use a printed part to hold a person, hang over heads, or do any job where a break would hurt someone.';
