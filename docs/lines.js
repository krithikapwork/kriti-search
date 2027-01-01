// Finds the line of a song in other letters, so that switching between English, Tamil and Sanskrit stays at the same place.
import { words, sound } from './search.js';
import { verses } from './verses.js';
// The letters are never spelled quite alike, so lines are compared by the consonants they share.
const bones = l => words(l).map(sound).join('').replace(/[aeiouhmn]/g, '');
const pairs = s => { const out = new Set(); for (let i = 0; i + 1 < s.length; i++) out.add(s.slice(i, i + 2)); return out; };
function alike(a, b) { const x = pairs(a), y = pairs(b); if (!x.size || !y.size) return a && a === b ? 1 : 0; let n = 0; for (const p of x) if (y.has(p)) n++; return 2 * n / (x.size + y.size); }
const filled = (L, from = 0, to = L.length - 1) => { const out = []; for (let i = from; i <= to; i++) if (L[i]?.trim()) out.push(i); return out; };
// `i` is a line of `from`; the answer is a line of `to`.
export function sameLine(from, to, i) {
  const A = from.split('\n'), B = to.split('\n'); let a = filled(A), b = filled(B); if (!b.length) return 0;
  const num = L => verses(L).filter(v => !v.ch), mine = num(from).findLast(v => v.from <= i && i <= v.to);
  if (mine) { const same = num(to).filter(v => v.n === mine.n); if (same.length === 1) { a = filled(A, mine.from, mine.to); b = filled(B, same[0].from, same[0].to); } } // inside the verse of the same number
  const k = Math.max(0, a.findLastIndex(x => x <= i)), guess = a.length === b.length ? k : Math.round(k * (b.length - 1) / Math.max(1, a.length - 1)), me = bones(A[a[k]] || '');
  if (me.length < 3) return b[guess];
  const reach = Math.abs(a.length - b.length) + 3; let best = guess, top = alike(me, bones(B[b[guess]])) + .15;
  for (let j = Math.max(0, guess - reach); j <= Math.min(b.length - 1, guess + reach); j++) { const s = alike(me, bones(B[b[j]])) - Math.abs(j - guess) * .01; if (s > top) { top = s; best = j; } }
  return b[best];
}
