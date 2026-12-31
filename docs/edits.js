// The publisher's edits and notes on the book's own songs.
// An edited song holds the new words, and `was` holds the book's words for each part that was changed.
import { newSongId } from './own.js';
export const PARTS = { title: 'Title', lyrics: 'English', tamil: 'Tamil', sanskrit: 'Sanskrit', ragam: 'Ragam', deity: 'Deity', composer: 'Composer', language: 'Language', video: 'Audio link' };
export const LYRICS = ['lyrics', 'tamil', 'sanskrit'];
export const clean = t => (t || '').replace(/\r/g, '').replace(/[ \t\u00a0]+$/gm, '').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');

// A YouTube address from whatever was pasted, without the parts that track who shared it. '' for nothing, null for anything else.
export function videoLink(text) {
  if (!text.trim()) return '';
  const found = /(?:https?:\/\/)?((?:www\.|m\.|music\.)?youtube\.com|youtu\.be)(\/[^\s<>"]+)/i.exec(text); if (!found) return null;
  if (found.index && /[\w.\/@-]/.test(text[found.index - 1])) return null; // part of some other address
  const u = new URL('https://' + (/be$/i.test(found[1]) ? 'youtu.be' : 'www.youtube.com') + found[2]);
  for (const k of ['si', 'feature', 'pp']) u.searchParams.delete(k);
  return u.pathname === '/' ? null : u.href;
}
// A file in someone's Google Drive: { id, key }, or null. Not folders or Google documents.
export function driveFile(text) {
  const m = /https?:\/\/(?:drive|docs)\.google\.com\/[^\s<>"]+/i.exec(text || ''); if (!m) return null;
  let u; try { u = new URL(m[0]); } catch { return null; }
  const id = /\/file\/(?:u\/\d+\/)?d\/([\w-]{10,})/.exec(u.pathname)?.[1] || (/^\/(open|uc)$/.test(u.pathname) ? u.searchParams.get('id') : '');
  return /^[\w-]{10,}$/.test(id || '') ? { id, key: u.searchParams.get('resourcekey') || '' } : null;
}
// Recordings copied into the group's own folder carry this mark, so the app knows it can play them.
export const audioLink = id => `https://drive.google.com/file/d/${id}/view#audio`;
export const audioId = link => /^https:\/\/drive\.google\.com\/file\/d\/([\w-]{10,})\/view#audio$/.exec(link || '')?.[1] || '';
// Copies each Drive recording in a text with `copy`, which gives the new number, or '' to leave that link as it is.
export async function copyAudio(text, copy) {
  let out = '', at = 0;
  for (const m of text.matchAll(/https?:\/\/(?:drive|docs)\.google\.com\/[^\s<>"]+/gi)) {
    const link = m[0].replace(/[.,;:!?)\]]+$/, ''), file = !audioId(link) && driveFile(link), id = file && await copy(file);
    out += text.slice(at, m.index) + (id ? audioLink(id) : link); at = m.index + link.length;
  }
  return out + text.slice(at);
}
// A note as plain text and links, so each address in it can be tapped. YouTube ones get a short name in place of the address.
export function noteParts(note) {
  const out = []; let at = 0;
  for (const m of note.matchAll(/(?:https?:\/\/|(?:www\.|m\.|music\.)?youtube\.com\/|youtu\.be\/)[^\s<>"]+/gi)) {
    if (/[\w.\/@-]/.test(note[m.index - 1] || '')) continue; // part of some other address
    const text = m[0].replace(/[.,;:!?)\]]+$/, ''), tube = videoLink(text);
    if (!tube && !/^https?:\/\/[^/]*\w/i.test(text)) continue;
    out.push(note.slice(at, m.index), { href: tube || text, text, tube: !!tube, ...(audioId(text) ? { audio: true } : {}) }); at = m.index + text.length;
  }
  out.push(note.slice(at));
  const tubes = out.filter(p => p.tube);
  tubes.forEach((p, i) => { p.text = tubes.length > 1 ? `▶ YouTube link ${i + 1}` : '▶ Listen on YouTube'; });
  for (const p of out) if (p.audio) p.text = '▶ Recording';
  return out.filter(Boolean);
}
// The song as the book has it.
export function plain(s) { const { was, note, ...rest } = s; return { ...rest, ...was }; }
export function edit(s, changes) {
  const out = { ...s }, was = { ...s.was };
  for (const k of Object.keys(PARTS)) {
    if (!(k in changes)) continue;
    const book = was[k] ?? s[k] ?? '', now = LYRICS.includes(k) ? clean(changes[k]) : clean(changes[k]).trim(); // lyrics keep their indents
    if (now === clean(book) || now === book.trim()) { out[k] = book; delete was[k]; } else { out[k] = now; was[k] = book; }
  }
  delete out.was; if (Object.keys(was).length) out.was = was;
  return 'note' in changes ? withNote(out, changes.note) : out;
}
export function withNote(s, note) { const { note: _, ...out } = s; note = clean(note).trim(); return note ? { ...out, note } : out; }

// Puts the edits and notes from the old book onto the songs of a new one. `clashes` need the publisher to choose.
export function carry(fresh, old) {
  const at = new Map(fresh.map((s, i) => [s.id, i])), songs = [...fresh], clashes = [];
  let kept = 0;
  for (const o of old) {
    if (o.kept && !at.has(o.id)) { songs.push(o); continue; }
    if (o.mine) { songs.push(at.has(o.id) ? { ...o, id: newSongId() } : o); continue; }
    if (!o.was && !o.note) continue;
    if (!at.has(o.id)) { clashes.push({ id: o.id, song: o, gone: true, parts: [] }); continue; }
    const i = at.get(o.id), sure = {}, parts = [];
    for (const [k, was] of Object.entries(o.was || {})) {
      const now = songs[i][k] ?? '';
      if (now === was || clean(now) === clean(was)) sure[k] = o[k];
      else if (clean(now) !== clean(o[k])) parts.push({ k, was, mine: o[k], book: now });
    }
    if (Object.keys(sure).length) kept++;
    songs[i] = edit(songs[i], { ...sure, ...(o.note ? { note: o.note } : {}) });
    if (parts.length) clashes.push({ id: o.id, song: o, parts });
  }
  return { songs, clashes, kept };
}
// choices: song number → 'mine', 'book', or { part: text }
export function settle(songs, clashes, choices) {
  let out = songs;
  for (const c of clashes) {
    const pick = choices.get(c.id);
    if (c.gone) { if (pick === 'mine') { const { was, ...s } = c.song; out = [...out, { ...s, mine: true, tags: [], index: '', page: 0, photos: [] }]; } continue; }
    if (pick === 'book') continue;
    out = out.map(s => s.id === c.id ? edit(s, pick === 'mine' ? Object.fromEntries(c.parts.map(p => [p.k, p.mine])) : pick) : s);
  }
  return out;
}

// Line by line: which lines of `a` were replaced by which lines of `b`.
export function diff(a, b) {
  a = a.split('\n'); b = b.split('\n');
  const w = b.length + 1, t = new Uint16Array((a.length + 1) * w);
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i * w + j] = a[i] === b[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
  const out = []; let i = 0, j = 0, h = null;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { h = null; i++; j++; continue; }
    if (!h) out.push(h = { from: i, to: i, cut: [], add: [] });
    if (j >= b.length || (i < a.length && t[(i + 1) * w + j] >= t[i * w + j + 1])) { h.cut.push(a[i++]); h.to = i; } else h.add.push(b[j++]);
  }
  return out;
}
// Both sets of changes together, or null if they touch the same lines.
export function combine(was, mine, book) {
  const all = diff(was, mine), same = (x, y) => x.from === y.from && x.to === y.to && x.add.join('\n') === y.add.join('\n');
  for (const h of diff(was, book)) { if (all.some(x => same(x, h))) continue; if (all.some(x => h.from <= x.to && x.from <= h.to)) return null; all.push(h); }
  const lines = was.split('\n');
  for (const h of all.sort((x, y) => y.from - x.from)) lines.splice(h.from, h.to - h.from, ...h.add);
  return lines.join('\n');
}
