// Numbered verses inside a song, so that "thiruppavai 15" or "gita 2-47" goes straight to one.
import { search } from '../search.js';
import { numbered } from '../series.js';
const FRONT = /^\s*\(?(\d{1,3})[.)]\s*\S/; // 15. ellE! iLam kiLiyE
const END = /(?:\|\||॥)\s*(?:SB\s*)?(?:(?:\d{1,3}[.\-:])*(\d{1,3})[.\-:])?(\d{1,3})\s*(?:\|\||॥)?\s*$/i; // || 2-47 ||
// Every verse of a text: its number, its chapter if printed, and its first and last line.
export function verses(text) {
  const L = (text || '').split('\n'), front = [], end = []; let from = 0;
  L.forEach((l, i) => {
    const a = FRONT.exec(l), b = END.exec(l);
    if (!l.trim()) from = i + 1;
    if (a) front.push({ n: +a[1], ch: 0, from: i, to: i });
    if (b) { end.push({ n: +b[2], ch: +b[1] || 0, from, to: i }); from = i + 1; }
  });
  front.forEach((v, k) => { const stop = front[k + 1]?.from ?? L.length; while (v.to + 1 < stop && L[v.to + 1].trim()) v.to++; });
  return front.length >= end.length ? front : end;
}
// What was asked for: a song's name, then a verse, or a chapter and a verse.
export function asked(query) {
  const m = /^(.*?\p{L}.*?)[\s,#]*(?:\b(?:verse|pasuram|paasuram|sloka|shloka|slokam|shlokam|no)\b\.?\s*)?(?<!\d)(\d{1,3})(?:\s*[-.:\s]\s*(\d{1,3}))?$/iu.exec(query.trim());
  if (!m || /^(page|pg|p\.?|song)$/i.test(m[1].trim())) return null;
  return { name: m[1].trim(), ch: m[3] ? +m[2] : 0, n: +(m[3] || m[2]) };
}
// The search, with the verses asked for first. A hit that is a verse has `verse`: which one of those with its number it is.
export function find(ix, query) {
  const a = asked(query), plain = search(ix, query); if (!a) return plain;
  const named = search(ix, a.name), titles = named.hits.filter(h => h.score >= 65);
  const has = (s, n) => numbered(s.title)?.n === n;
  const first = list => { const ids = new Set(list.map(h => h.s.id)); return { ...plain, sounds: plain.hits.length ? plain.sounds : named.sounds, hits: [...list, ...plain.hits.filter(h => !ids.has(h.s.id))] }; };
  const own = a.ch ? [] : titles.filter(h => has(h.s, a.n)); if (own.length) return first(own); // "ashtapadi 03" is a song of its own
  const of = h => verses(h.s.lyrics).filter(v => v.n === a.n && (!a.ch || v.ch === a.ch || has(h.s, a.ch))).map((v, k) => ({ ...h, line: h.s.lyrics.split('\n')[v.from].replace(/^\s*\(?\d{1,3}[.)]\s*/, '').trim(), verse: { n: a.n, ch: a.ch, k } }));
  // The songs whose names fit best. When many do, as with "radhe 3", no one song was meant.
  for (const fits of [h => h.score === 100, h => h.score === 85, h => h.score < 85]) {
    const got = titles.filter(fits).map(of).filter(x => x.length);
    if (got.length > 3) break;
    if (got.length) return { ...first(got.flatMap(x => x.slice(0, 3))), sounds: [], fuzzy: false, verse: true };
  }
  return titles.length && titles.length < 4 || !plain.hits.length ? first(titles) : plain; // no such verse, so just the song
}
// Where that verse is in the letters being read, or null.
export const whereIs = (text, { n, ch, k }) => { const all = verses(text).filter(v => v.n === n && (!ch || !v.ch || v.ch === ch)); return all[k] || all[0] || null; };
export const verseName = v => `Go to verse ${v.ch ? v.ch + '-' : ''}${v.n}: `;
// The verses of a song long enough to need an index: numbered 1, 2, 3 and so on, ten or more, and usually five lines or longer. Otherwise none.
export function indexed(text) {
  const L = text.split('\n'); let all = verses(text).filter(v => !v.ch);
  if (all.length < 10 || all.some((v, i) => v.n !== i + 1)) return [];
  const middle = list => list.map(v => L.slice(v.from, v.to + 1).filter(l => l.trim()).length).sort((a, b) => a - b)[list.length >> 1];
  if (middle(all) < 5) {
    // Some books have stray blank lines inside their verses, so each is taken to go on until the next one. The last ends where it did.
    all = all.map((v, i) => { let to = all[i + 1] ? all[i + 1].from - 1 : v.to; while (to > v.from && !L[to].trim()) to--; return { ...v, to }; });
    if (middle(all) < 5) return [];
  }
  return all.map(v => ({ ...v, line: L[v.from].replace(/^\s*\(?\d{1,3}[.)]\s*/, '').replace(/[\s*]+$/, '') }));
}
