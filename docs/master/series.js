// Songs numbered in their titles, such as "aShTapadi 03 lalitha": Next and Previous go by the number, whatever list the song was opened from.
// The words before the number name the series. A number in brackets, or with nothing before it, doesn't count.
export function numbered(title) {
  const m = /^([^\d(]*?[\p{L}:|.\-])[\s|.\-]*(?<![\p{L}\d])(\d{1,4})(?![\p{L}\d])/u.exec(title || ''); if (!m) return null;
  const name = m[1].replace(/[\s|:.\-]+$/, '').replace(/\s*\|\s*/g, ' | ').trim(), key = name.toLowerCase().replace(/[^\p{L}]/gu, '');
  return key.length > 2 ? { key, name, n: +m[2] } : null;
}
// From each song's id to its series: { name, songs } in the order of their numbers. Two songs with different numbers make one.
export function makeSeries(songs) {
  const by = new Map(), out = new Map();
  for (const s of songs) { const x = numbered(s.title); if (!x) continue; if (!by.has(x.key)) by.set(x.key, { name: x.name, list: [] }); by.get(x.key).list.push({ s, n: x.n }); }
  for (const { name, list } of by.values()) {
    if (new Set(list.map(x => x.n)).size < 2) continue;
    list.sort((a, b) => a.n - b.n || a.s.page - b.s.page); const all = { name, songs: list.map(x => x.s) };
    for (const s of all.songs) out.set(s.id, all);
  }
  return out;
}
