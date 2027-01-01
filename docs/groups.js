// Groups songs by category, ragam, deity, composer, language and album, and recognises searches such as "utsavam kirtanai" or "canto 10".
import { sound, words, near } from './search.js';
import { noteParts, audioId } from './edits.js';
import { makeSeries } from './series.js';
const keyOf = s => words(s).map(sound).join('');
const SKIP = /^(youtube|audiolinks?|namavali|\d*|byaltsongtitle)$/i;

// "02 - Vasantha Kelika", "Oonjal - ByAltSongTitle" and "Dolotsavam - M" are the book's variants of one tag.
export function cleanTag(t) {
  const c = t.replace(/^\d\d\s*-\s*/, '').replace(/\s*-\s*ByAltSongTitle$/i, '').replace(/\s*-\s*[A-Z]?$/, '').trim();
  return SKIP.test(c) ? '' : c;
}
// Groups that gather several tags, or that people ask for by another name.
const FAMILIES = [
  { name: 'Utsavam (all)', test: /ut?sav|ots?av|oths?av/i, says: ['utsavam', 'utsava', 'utsav', 'festival', 'festivals'] },
  { name: 'Kalyanam (all)', test: /kalyana/i, says: ['kalyanam', 'kalyana', 'wedding'] },
  { name: 'Canto 10', test: /^tenth canto/i, says: ['tenth canto', 'canto ten', 'tenth skandam', 'dashama skandam', 'dasama skandham', 'pathaam skandam'] },
];
const NOISE = new Set(['song', 'songs', 'kirtan', 'kirtans', 'kirtanai', 'kirtanam', 'kirtanams', 'kirthanai', 'kirthanam', 'keerthanai', 'keertanai', 'keerthanam', 'keerthanaigal', 'kriti', 'krithi', 'kritis', 'paattu', 'padal', 'padalgal', 'bhajan', 'bhajans', 'ragam', 'raga', 'ragas', 'language', 'composer', 'composed', 'by', 'in', 'on', 'all', 'list', 'of', 'the', 'for', 'from', 'with', 'has', 'have'].map(sound));

export const FACETS = { category: 'Category', ragam: 'Ragam', deity: 'Deity', composer: 'Composer', language: 'Language', album: 'Album', series: 'Numbered series' };
const HONORIFIC = /\b(H\s?H|Sri|Shri|Smt|Srimad|Shrimad|Ji|Mami|Swamigal)\b\.?/gi;

export const hasVideo = s => /^https:\/\/(www\.youtube\.com|youtu\.be)\//.test(s.video || '');
// With a link of its own, or one in its note.
export const hasAudio = s => hasVideo(s) || !!audioId(s.video);
export const withAudio = s => hasAudio(s) || noteParts(s.note || '').some(p => p.tube || p.audio);
export function makeGroups(songs) {
  const by = new Map();
  const add = (facet, name, s) => {
    name = name.trim(); const k = keyOf(name); if (!k) return;
    const key = facet + ':' + k;
    if (!by.has(key)) by.set(key, { key, facet, songs: new Set(), spell: {} });
    const g = by.get(key); g.songs.add(s.id); g.spell[name] = (g.spell[name] || 0) + 1;
  };
  for (const s of songs) {
    // The book's index line has one group that is missing from the tags.
    for (const t of [...s.tags, ...(s.index.includes('VasanthOtsavam') ? ['Vasanthotsavam'] : [])]) {
      const name = cleanTag(t); if (name) add(/^Vol \d|HHMuralidharaSwamiji -/.test(name) ? 'album' : 'category', name, s);
    }
    for (const r of s.ragam.split(',')) add('ragam', r, s);
    for (const f of ['deity', 'composer', 'language']) add(f, s[f], s);
  }
  const list = [...by.values()].map(({ spell, ...g }) => {
    // Show the most used spelling, and also answer to the name without "Sri", "Ji" and so on.
    const name = Object.entries(spell).sort((a, b) => b[1] - a[1])[0][0];
    return { ...g, name, says: [keyOf(name), keyOf(name.replace(HONORIFIC, ' ')), ...name.split(' / ').map(keyOf)] };
  }).sort((a, b) => a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1);
  const main = FAMILIES.map(f => {
    const parts = list.filter(g => g.facet === 'category' && f.test.test(g.name));
    return { key: 'main:' + keyOf(f.name), facet: 'category', name: f.name, says: f.says.map(keyOf), parts, main: true, songs: new Set(parts.flatMap(g => [...g.songs])) };
  }).filter(g => g.songs.size);
  // Songs added by hand, kept apart from the book's own.
  const custom = { key: 'main:custom', facet: 'category', name: 'Custom songs', says: ['custom', 'my own', 'own'].map(keyOf), parts: [], main: true, songs: new Set(songs.filter(s => s.mine).map(s => s.id)) };
  const tube = { key: 'main:youtube', facet: 'video', // its own kind, so it combines with a ragam or category
    name: 'Songs with audio', says: ['audio', 'audio link', 'audio links', 'recording', 'recordings', 'listen', 'youtube', 'you tube', 'youtube video', 'youtube videos', 'youtube link', 'youtube links', 'video', 'videos'].map(keyOf), parts: [], main: true, songs: new Set(songs.filter(withAudio).map(s => s.id)) };
  // Only the publisher is offered this one.
  const edited = { key: 'main:edited', facet: 'category', name: 'Songs with edits', says: ['my edits', 'my edits and notes', 'edits', 'edited', 'my notes', 'notes', 'edits and notes'].map(keyOf), parts: [], main: true, songs: new Set(songs.filter(s => s.was || s.note).map(s => s.id)) };
  // Their songs stay in the order of their numbers.
  const numbers = [...new Set(makeSeries(songs).values())].map(x => ({ key: x.key, facet: 'series', name: x.name, says: [keyOf(x.name)], songs: new Set(x.songs.map(s => s.id)) })).sort((a, b) => a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1);
  const all = [...(custom.songs.size ? [custom] : []), ...(tube.songs.size ? [tube] : []), ...(edited.songs.size ? [edited] : []), ...main, ...list, ...numbers];
  return { all, byKey: new Map(all.map(g => [g.key, g])) };
}

// A search doesn't look at the numbered series, whose names are often a category's too.
const ORDER = ['language', 'deity', 'ragam', 'composer', 'category', 'album'];
const near2 = (a, b) => a.length > 7 && b.length > 7 && near(a.replace(/m$/, ''), b.replace(/m$/, ''), a.length > 8 ? 2 : 1);
// `open` is the group a search clearly asks for; `also` are groups worth offering beside the results.
export function findGroups({ all }, query) {
  const q = query.toLowerCase().replace(/\b(10(th)?|x)\b(?=\s*(canto|skan))/g, 'tenth').replace(/\b(canto|skand?h?am?)\s*(10|x|ten)\b/g, 'tenth canto');
  const typed = words(q).map(sound), kept = typed.filter(w => !NOISE.has(w)), asked = kept.length < typed.length, joined = kept.join('');
  if (joined.length < 3) return { open: null, also: [] };
  const rank = g => g.main ? -1 : ORDER.indexOf(g.facet), sorted = all.filter(g => g.facet !== 'series').sort((a, b) => rank(a) - rank(b));
  let open = sorted.find(g => g.says.includes(joined)) || sorted.find(g => g.facet !== 'album' && g.says.some(s => near2(joined, s)));
  const also = sorted.filter(g => g !== open && kept.every(w => words(g.name).some(x => sound(x).startsWith(w))));
  // One plain word, like "govinda", is more likely a title, so its group is offered but not opened.
  if (open && !open.main && !asked && kept.length < 2 && !all.some(m => m.main && m.parts.includes(open))) { also.unshift(open); open = null; }
  const parts = open?.parts?.length > 1 ? open.parts : [];
  return { open: open || null, also: [...parts, ...also.filter(g => !parts.includes(g) && !open?.parts?.includes(g))].slice(0, 8) };
}
// With a numbered series chosen, its songs are listed by number.
export function inOrder(hits, inside) {
  const run = inside.find(g => g.facet === 'series'); if (!run) return hits;
  const at = new Map([...run.songs].map((id, n) => [id, n])); return [...hits].sort((a, b) => at.get(a.s.id) - at.get(b.s.id));
}
