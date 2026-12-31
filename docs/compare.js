// What a new PDF would change, for the publisher to choose from before publishing it.
import { PARTS, plain } from './edits.js';
// Spaces don't count: phones and computers can read the gaps in the same PDF differently.
const flat = t => (t || '').normalize('NFC').replace(/[\s\u200b-\u200d\ufeff]+/g, ''), low = t => flat(t).toLowerCase();
const ofBook = s => !s.mine; // the publisher's own custom songs aren't part of the book
const MONTHS = 'janfebmaraprmayjunjulaugsepoctnovdec';
const dateOf = t => { const m = /(\d{1,2})[-\s]([a-z]{3})[a-z]*[-\s](\d{4})/i.exec(t || ''), k = m ? MONTHS.indexOf(m[2].toLowerCase()) : -1; return k < 0 || k % 3 ? 0 : m[3] * 10000 + (k / 3 + 1) * 100 + +m[1]; };
// Is this edition as new as that one? When it can't be told, it counts as older, so nothing is taken from it without being asked for.
export const asNew = (edition, than) => !!dateOf(edition) && dateOf(edition) >= dateOf(than);

// The English PDF alone says nothing about the Tamil and Sanskrit words, so the ones already here stay.
export function fill(old, next) {
  const was = new Map(old.filter(ofBook).map(s => [s.id, plain(s)]));
  return next.map(n => { const o = was.get(n.id); return o && (!n.tamil && o.tamil || !n.sanskrit && o.sanskrit) ? { ...n, tamil: n.tamil || o.tamil, sanskrit: n.sanskrit || o.sanskrit } : n; });
}
export function compare(old, next) {
  const was = new Map(old.filter(ofBook).map(s => [s.id, plain(s)])), pdf = next.filter(ofBook).map(plain), here = new Set(pdf.map(s => s.id));
  const words = new Set(old.map(s => low(s.lyrics))), names = new Set(old.map(s => low(s.title))), theirs = new Set(pdf.map(s => low(s.lyrics)));
  const out = { added: [], changed: [], removed: [], scripts: [], pages: 0, same: 0, others: 0 };
  for (const n of pdf) {
    const o = was.get(n.id);
    // A new number with the very words of a song that is already here is the same song. One with only the same name may be another version.
    if (!o) { if (words.has(low(n.lyrics))) out.same++; else out.added.push({ id: n.id, song: n, namesake: names.has(low(n.title)) }); continue; }
    const parts = Object.keys(PARTS).filter(k => flat(o[k]) !== flat(n[k])), fresh = k => /^(tamil|sanskrit)$/.test(k) && !flat(o[k]);
    if (!parts.length) { if (o.page !== n.page) out.pages++; continue; }
    if (parts.every(fresh)) { out.scripts.push({ id: n.id, song: n, parts: parts.map(k => ({ k, now: n[k] })) }); continue; } // only gained its Tamil or Sanskrit words, as hundreds do at once
    // The numbers stay with a song from one book to the next, so a new name and new words mean this may be some other book.
    if (parts.includes('title') && parts.includes('lyrics') && !alike(o, n)) out.others++;
    out.changed.push({ id: n.id, song: n, parts: parts.map(k => ({ k, was: o[k] || '', now: n[k] || '' })) });
  }
  for (const s of was.values()) if (!here.has(s.id) && !theirs.has(low(s.lyrics))) out.removed.push({ id: s.id, song: s });
  return out;
}
// Do they share at least a third of their words?
function alike(a, b) {
  const w = s => new Set((s.title + ' ' + s.lyrics).toLowerCase().match(/\p{L}{3,}/gu) || []), x = w(a), y = w(b);
  return [...x].filter(t => y.has(t)).length * 3 >= Math.min(x.size, y.size);
}
// The songs of the book after the publisher's choices, still without the publisher's edits. `picks` has a set of song numbers for each of: added, changed, removed, and scripts (those that gain Tamil or Sanskrit words).
// A newer PDF becomes the book, with its pages; from an older one only what was chosen is taken. Songs the book itself doesn't have are marked `kept`, so later books leave them in place.
// The songs printed in a Tamil or Sanskrit PDF ({ id, title, page }) that the book doesn't have.
export function missing(titles, songs) {
  const ids = new Set(songs.map(s => s.id)), names = new Set(songs.map(s => flat(s.title).toLowerCase())), seen = new Set();
  return (titles || []).filter(t => { const name = flat(t.title).toLowerCase(), key = t.id || name; if (!name || seen.has(key) || (t.id ? ids.has(t.id) : names.has(name))) return false; seen.add(key); return true; });
}
// A song picked from a PDF that isn't this book: in English letters, and kept when the next book is published.
export function take(t) {
  const lyrics = t.words.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').replace(/([^\n])\n(?=\d{1,3}\. )/g, '$1\n\n').trim();
  return { id: t.id, title: t.title, page: 0, composer: t.composer || '', deity: t.deity || '', ragam: t.ragam || '', language: t.language || '', video: '', tags: [], index: [], lyrics, kept: true };
}
export function choose(old, next, d, picks, newer) {
  const pdf = new Map(next.filter(ofBook).map(s => [s.id, plain(s)])), gains = new Set(d.scripts.map(x => x.id)), out = [];
  const differs = new Set(d.changed.map(c => c.id)), at = s => ({ page: s.page, tags: s.tags, index: s.index }), aside = s => ({ ...s, kept: true, page: 0 });
  for (const o of old.filter(ofBook).map(plain)) {
    const n = pdf.get(o.id);
    if (!n) { if (!picks.removed.has(o.id)) out.push(newer ? aside(o) : o); }
    else if (differs.has(o.id)) out.push(picks.changed.has(o.id) ? newer ? n : { ...n, ...at(o), ...(o.kept ? { kept: true } : {}) } : { ...o, ...(newer ? at(n) : {}) });
    else { const words = gains.has(o.id) && !picks.scripts.has(o.id) ? o : n; out.push(newer ? { ...n, ...(gains.has(o.id) ? { tamil: words.tamil, sanskrit: words.sanskrit } : {}) } : gains.has(o.id) && words === n ? { ...o, tamil: n.tamil, sanskrit: n.sanskrit } : o); }
  }
  for (const a of d.added) if (picks.added.has(a.id)) out.push(newer ? a.song : aside(a.song));
  return out;
}
