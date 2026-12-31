// Finds songs that are the same under another number, name, order or spelling, by the words they share.
import { sound } from './search.js';
// Runs of five letters, with the spaces left out: the order of the verses and the gaps between words don't matter.
const N = 5;
export function runs(text) {
  const s = sound((text || '').replace(/\|\|.*?\|\|/g, ' ').replace(/[^a-zA-Z\s]/g, ' ')).replace(/[^a-z]/g, ''), out = new Set();
  for (let i = 0; i + N <= s.length; i++) out.add(s.slice(i, i + N));
  return out;
}
// For each of `songs` ({ title, words }), the closest song in the book: { song, part }, where part is how much of the two is shared, 0 to 1.
export async function closest(songs, book, onProgress = () => {}) {
  const own = book.filter(s => s.lyrics).map(song => ({ song, runs: runs(song.lyrics) })).filter(o => o.runs.size), at = new Map();
  own.forEach((o, i) => { for (const r of o.runs) at.has(r) ? at.get(r).push(i) : at.set(r, [i]); });
  const out = [];
  for (const [k, s] of songs.entries()) {
    if (k % 100 === 0) { onProgress(k / songs.length); await new Promise(ok => setTimeout(ok)); } // lets the screen keep up
    const mine = runs(s.words), hits = new Map(); let best = null;
    for (const r of mine) for (const i of at.get(r) || []) hits.set(i, (hits.get(i) || 0) + 1);
    for (const [i, n] of hits) { const part = 2 * n / (mine.size + own[i].runs.size); if (!best || part > best.part) best = { song: own[i].song, part }; }
    out.push(best);
  }
  return out;
}
// Tested on two older books: a song's own twin scores .8 or more, and different songs nearly always less than .55.
export const SAME = .8, CLOSE = .55;
