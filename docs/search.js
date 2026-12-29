// Spelling-tolerant search for romanised Tamil and Sanskrit.
const TA = { 'க':'k','ங':'n','ச':'s','ஞ':'n','ட':'t','ண':'n','த':'t','ந':'n','ப':'p','ம':'m','ய':'y','ர':'r','ல':'l','வ':'v','ழ':'l','ள':'l','ற':'r','ன':'n','ஜ':'j','ஷ':'sh','ஸ':'s','ஹ':'h','ஶ':'sh' };
const DE = { 'क':'k','ख':'k','ग':'g','घ':'g','ङ':'n','च':'ch','छ':'ch','ज':'j','झ':'j','ञ':'n','ट':'t','ठ':'t','ड':'d','ढ':'d','ण':'n','त':'t','थ':'t','द':'d','ध':'d','न':'n','प':'p','फ':'p','ब':'b','भ':'b','म':'m','य':'y','र':'r','ल':'l','ळ':'l','व':'v','श':'sh','ष':'sh','स':'s','ह':'h' };
const SIGN = { 'ா':'a','ி':'i','ீ':'i','ு':'u','ூ':'u','ெ':'e','ே':'e','ை':'ai','ொ':'o','ோ':'o','ௌ':'au','्':'','்':'','ा':'a','ि':'i','ी':'i','ु':'u','ू':'u','ृ':'ri','े':'e','ै':'ai','ो':'o','ौ':'au','ॆ':'e','ॊ':'o' };
const VOWEL = { 'அ':'a','ஆ':'a','இ':'i','ஈ':'i','உ':'u','ஊ':'u','எ':'e','ஏ':'e','ஐ':'ai','ஒ':'o','ஓ':'o','ஔ':'au','अ':'a','आ':'a','इ':'i','ई':'i','उ':'u','ऊ':'u','ऋ':'ri','ए':'e','ऐ':'ai','ओ':'o','औ':'au','ं':'m','ः':'h','ँ':'m','ऎ':'e','ऒ':'o','ऽ':'' };

export function romanise(s) {
  if (!/[\u0900-\u097f\u0b80-\u0bff]/.test(s)) return s;
  let out = '';
  // ற is said as a t when doubled or after ன, ज्ञ as gn, and க்ரு stands for kri.
  const c = [...s.normalize('NFC').replace(/[₀-₉]/g, '').replace(/ற்ற/g, 'ட்ர').replace(/ன்ற/g, 'ன்ட்ர').replace(/ज्ञ/g, 'ग्न').replace(/([கஹபமவஶ]்)ரு/g, '$1ரி')];
  for (let i = 0; i < c.length; i++) {
    const k = TA[c[i]] || DE[c[i]];
    if (k) { out += k; if (c[i + 1] in SIGN) out += SIGN[c[++i]]; else out += 'a'; }
    else out += VOWEL[c[i]] ?? c[i];
  }
  return out;
}

// Reduce a word to its sound, so different spellings of it come out the same.
const cache = new Map();
export function sound(word) {
  let w = cache.get(word);
  if (w !== undefined) return w;
  w = word.toLowerCase()
    .replace(/zh/g, 'l').replace(/^(gn|jn|gy)/, 'n').replace(/x/g, 'ks')
    .replace(/c?ch+|sh|j|z/g, 's').replace(/[kgq]h?|c/g, 'k').replace(/[td]h*/g, 't').replace(/[pb]h?|f/g, 'p').replace(/w/g, 'v')
    .replace(/(.)\1+/g, (m, c) => c === 'e' ? 'i' : c === 'o' ? 'u' : c)
    .replace(/[ae][iy](?![aeiou])/g, 'e').replace(/au|ow|ou/g, 'o')
    .replace(/^k[iu]?r[iu]?s(?=n|t)/, 'kris').replace(/^vr[iu]?n/, 'prin')
    .replace(/([^aeiou])h/g, '$1').replace(/m(?=[ktsp])/g, 'n')
    .replace(/(.)\1+/g, '$1');
  cache.set(word, w);
  return w;
}
export const words = s => romanise(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[A-Za-z0-9]+/g) || [];
const line = s => words(s).map(sound);

export function near(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      low = Math.min(low, row[j]);
    }
    if (low > max) return false;
    prev = row;
  }
  return prev[b.length] <= max;
}

// Custom songs are spelled in many ways, so every version of them is searched. The book's English spelling is enough for its own songs.
export function prepare(songs) {
  const vocab = new Set();
  const rows = songs.map(s => {
    const t = line(s.title), lines = [s.lyrics, ...(s.mine ? [s.tamil, s.sanskrit] : []), s.note].filter(Boolean).join('\n').split('\n').filter(l => l.trim()).map(raw => ({ raw: raw.trim(), w: line(raw) }));
    for (const l of [{ w: t }, ...lines]) for (const w of l.w) if (w.length > 3) vocab.add(w);
    const title = ' ' + t.join(' ');
    return { s, title, titleRun: t.join(''), lines: lines.map(l => ({ raw: l.raw, text: ' ' + l.w.join(' '), run: l.w.join('') })),
      all: title + lines.map(l => ' ' + l.w.join(' ')).join(''),
      about: ' ' + line([s.deity, s.ragam, s.composer, s.language, ...s.tags].join(' ')).join(' ') };
  });
  return { rows, vocab: [...vocab] };
}

const starts = (text, w) => text.includes(' ' + w);
const has = (text, w) => w.length > 3 ? text.includes(w) : starts(text, w);

function run(rows, sets, joined) {
  const any = (text, set, f) => set.some(w => f(text, w));
  const hits = [];
  for (const r of rows) {
    let score = 0, at = null;
    const long = joined.length > 3;
    if (r.titleRun.startsWith(joined)) score = 100;
    else if (long && r.titleRun.includes(joined)) score = 85;
    else if (sets.every(x => any(r.title, x, starts))) score = 75;
    else if (sets.every(x => any(r.title, x, has))) score = 65;
    if (score < 65) {
      at = long && r.lines.find(l => l.run.includes(joined));
      if (at) score = 55;
      else if (sets.every(x => any(r.about, x, starts))) score = sets.every(x => any(r.about + ' ', x, (t, w) => t.includes(' ' + w + ' '))) ? 52 : 50;
      else if ((at = r.lines.find(l => sets.every(x => any(l.text, x, starts))))) score = 45;
      else if (sets.every(x => any(r.title, x, starts) || any(r.about, x, starts))) score = 38;
      else if (sets.every(x => any(r.all, x, has) || any(r.about, x, starts))) {
        score = 20; at = r.lines.find(l => sets.some(x => any(l.text, x, has)));
      }
    }
    if (score) hits.push({ s: r.s, score, line: at ? at.raw : '', len: r.titleRun.length });
  }
  return hits.sort((a, b) => b.score - a.score || (a.score >= 65 ? a.len - b.len : 0) || (a.s.title.toLowerCase() < b.s.title.toLowerCase() ? -1 : 1));
}

export function search(ix, query) {
  const q = query.trim(), n = q.match(/^#?(?:page|pg|p\.?)?\s*(\d+)$/i);
  if (n) {
    const num = +n[1], hits = [], pageOnly = /^p/i.test(q);
    if (!pageOnly) for (const { s } of ix.rows) if (s.id === n[1]) hits.push({ s, score: 101, line: 'Song number ' + s.id });
    for (const { s } of ix.rows) if (s.page === num && (pageOnly || s.id !== n[1])) hits.push({ s, score: 100, line: 'Starts on page ' + s.page });
    return { hits, sounds: [], fuzzy: false };
  }
  const w = line(q);
  if (!w.length) return { hits: [], sounds: [], fuzzy: false };
  let hits = run(ix.rows, w.map(x => [x]), w.join('')), sets = w.map(x => [x]), fuzzy = false;
  if (!hits.length) {
    sets = w.map(x => x.length < 4 ? [x] : [x, ...ix.vocab.filter(v => near(x, v, x.length > 7 ? 2 : 1))]);
    hits = run(ix.rows, sets, w.join('')); fuzzy = hits.length > 0;
  }
  return { hits, sounds: sets.flat(), fuzzy };
}
// Split text into pieces, marking the words that match.
export function mark(text, sounds) {
  return text.split(/([A-Za-z0-9]+)/).map((t, i) => ({ t, on: i % 2 === 1 && sounds.some(s => { const x = sound(t); return x.startsWith(s) || (s.length > 3 && x.includes(s)); }) }));
}
