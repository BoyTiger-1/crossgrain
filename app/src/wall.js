// Keeping a part: the first time it gets a name, after that each save is a new version with a note.
import { shop, uid, today } from './shop.js';
import { plain } from './engine.js';
import { ask, esc, toast } from './ui.js';
export async function hang(p) {
  const old = p.part && shop.part(p.part), n = old ? old.versions.at(-1).n + 1 : 1;
  const a = await ask({ title: old ? `Save version ${n} of ${old.name}` : 'Hang it on the parts wall', yes: old ? 'Save this version' : 'Hang it up', body: `${old ? '' : `<label><span>Name</span><input name="name" required maxlength="60" value="${esc(p.name)}"></label>`}<label><span>${old ? 'What changed?' : 'Note, if you want one'}</span><textarea name="note" maxlength="300" placeholder="${old ? 'Thicker arm after the first one cracked' : 'Fits the 18 mm rail in the store room'}"></textarea></label>` }); if (!a) return false;
  const { job, part, name, ...setup } = plain(p); void job; void part; const v = { n, date: today(), note: a.note.trim(), setup: { ...setup, name: old?.name || name } };
  shop.change(old ? `version ${n} of ${old.name}` : a.name, d => { if (old) old.versions.push(v); else { p.name = a.name.trim() || p.name; v.setup.name = p.name; p.part = uid('k'); d.parts.push({ id: p.part, key: p.key, ...(p.sample ? { sample: p.sample } : {}), name: p.name, note: '', made: today(), versions: [v] }); } }); toast(old ? `Version ${n} saved` : 'It is on the wall', { undo: true }); return true;
}
/** A version of a part, ready for the bench or a job. */
export const setupOf = (part, v = part.versions.at(-1)) => ({ ...v.setup, key: part.key, sample: part.sample, name: part.name, part: part.id });
