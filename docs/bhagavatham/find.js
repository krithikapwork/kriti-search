// Finds slokas by number, by the name of a well-known part, or by their words.
import { romanise, near } from '../search.js';
import { NAMES } from './names.js';
export { NAMES };

// Words reduced to their sound, with no spaces: the PDFs split words for learners, and everyone spells them differently.
const word = w => w.replace(/zh/g, 'l').replace(/jn|gn|gy/g, 'n').replace(/x/g, 'ks').replace(/c?ch+|c|sh|j|z/g, 's').replace(/[kgq]h?/g, 'k').replace(/[td]h*/g, 't').replace(/[pb]h?|f/g, 'p').replace(/w/g, 'v')
  .replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/a[iy](?![aeiou])/g, 'e').replace(/au|ow|ou/g, 'o').replace(/h(?![aeiou])/g, '').replace(/([^aeiou])h/g, '$1');
const join = ws => ws.map(word).join('').replace(/r[iu]/g, 'r').replace(/m(?=[ktsp])/g, 'n').replace(/(.)\1+/g, '$1');
const pieces = s => romanise(s.replace(/\[a\]/gi, '').replace(/ॄ/g, 'ृ').replace(/ॠ/g, 'ऋ')).normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().match(/[a-z]+/g) || [];
export const fold = s => join(pieces(s));

// "10.31.5", "10-31", "canto 10 chapter 31 sloka 5". `about.slokas` has the last sloka's number for each chapter of each canto.
const NUMBERED = /^(?:(?:srimad|shrimad|sreemad|bhagavath?am|bhagavad?ham|sb|s\.b|canto|skandh?am?|skandh?a|chapter|ch|adh?y[aā]+yam?|verse|sloka|slokam|shloka|shlokam|no)\b\.?|th\b|st\b|nd\b|rd\b|\d+|[\s.,:\-/#])+$/i;
export function place(q, about, canto) {
  const ns = q.match(/\d+/g)?.map(Number); if (!ns || ns.length > 3 || !NUMBERED.test(q.trim())) return null;
  if (canto && ns.length < 3 && /^\W*(chapter|ch|adh?y\w+)\b/i.test(q)) ns.unshift(canto); // "chapter 31" while a canto is open
  const [c, ch = 0, n = 0] = ns, all = about.slokas[c - 1];
  if (!all) return { wrong: `There are ${about.slokas.length} cantos.` };
  if (ns.length > 1 && !all[ch - 1]) return { wrong: `Canto ${c} has ${all.length} chapters.` };
  if (ns.length > 2 && !(n > 0 && n <= all[ch - 1])) return { c, ch, n: 0, wrong: `Chapter ${c}.${ch} has ${all[ch - 1]} slokas.` };
  return { c, ch, n };
}
const named = NAMES.flatMap((x, i) => [x.name, ...x.also].map(a => ({ i, f: fold(a), ws: pieces(a).map(w => join([w])) })));
export function names(q) {
  const m = /^(.*?\D)\s*(\d{1,3})$/.exec(q.trim()), f = fold(m ? m[1] : q), ws = pieces(m ? m[1] : q).map(w => join([w])).filter(w => w.length > 1); if (f.length < 3) return [];
  const best = new Map(), put = (i, s) => { if (s > (best.get(i) || 0)) best.set(i, s); };
  const like = (a, b) => b.startsWith(a) || a.length > 3 && near(a, b, a.length > 6 ? 2 : 1), starts = (a, b) => b.startsWith(a);
  for (const a of named) {
    if (a.f === f) put(a.i, 100);
    else if (a.f.startsWith(f)) put(a.i, 90);
    else if (f.length > 5 && near(f, a.f, Math.max(1, Math.floor(f.length / 4)))) { let d = 1; while (!near(f, a.f, d)) d++; put(a.i, Math.max(75, 80 - d)); } // the closest first
    else if (ws.length && ws.every(w => a.ws.some(b => starts(w, b)))) put(a.i, 70);
    else if (ws.length && ws.every(w => a.ws.some(b => like(w, b)))) put(a.i, 60);
  }
  const top = Math.max(0, ...best.values());
  return [...best].filter(([, s]) => s >= (top < 70 ? 0 : top < 90 || ws.length === 1 ? 70 : 90)).sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([i, score]) => ({ ...NAMES[i], n: m ? +m[2] : NAMES[i].n, score }));
}

// `cantos`: Map of canto number → { chapter: [[number, English, Sanskrit], ...] }.
const made = new WeakMap();
function rows(c, canto) {
  if (!made.has(canto)) made.set(canto, Object.entries(canto).flatMap(([ch, all]) => all.filter(v => v[0]).map(v => ({ c, ch: +ch, n: v[0], v, f: fold(v[1]) }))));
  return made.get(canto);
}
// An m at the end of a word turns into an n before some letters, so the last one doesn't count.
const open = w => w.length > 3 ? w.replace(/[mn]$/, '') : w;
export function words(q, cantos) {
  const ps = pieces(q).map(w => open(join([w]))), f = open(fold(q)), ws = ps.filter(w => w.length > 1); if (f.length < 3) return { hits: [] };
  const all = [...cantos].sort((a, b) => a[0] - b[0]).flatMap(([c, x]) => rows(c, x));
  let hits = all.filter(r => r.f.includes(f)).map(r => ({ ...r, score: r.f.startsWith(f) ? 100 : 95 }));
  const has = (r, w) => r.f.includes(w) || w.length > 4 && w[0] === 'a' && r.f.includes(w.slice(1)); // adhikam is printed as [a]dhikam after te
  if (ws.length > 1) { const ids = new Set(hits.map(h => h.v)); hits.push(...all.filter(r => !ids.has(r.v) && ws.every(w => has(r, w))).map(r => ({ ...r, score: 80 }))); }
  let close = false;
  if (!hits.length && f.length > 6) { // spelled some other way: the slokas that share most of its sounds
    const bits = [...new Set(Array.from({ length: f.length - 2 }, (_, i) => f.slice(i, i + 3)))];
    hits = all.map(r => ({ ...r, score: bits.reduce((n, b) => n + r.f.includes(b), 0) / bits.length * 70 })).filter(h => h.score >= 42); close = true;
    const top = Math.max(0, ...hits.map(h => h.score)); hits = hits.filter(h => h.score > top - 12);
  }
  hits.sort((a, b) => b.score - a.score || a.c - b.c || a.ch - b.ch || a.n - b.n);
  return { hits, close, line: h => { const L = h.v[1].split('\n'), hit = L.map(l => { const x = fold(l); return (x.includes(f) ? 99 : 0) + ws.filter(w => x.includes(w)).length; }); return L[hit.indexOf(Math.max(...hit))]; } };
}
