// Songs numbered in their titles, such as "aShTapadi 03 lalitha": Next and Previous go by the number, whatever list the song was opened from.
// The words before the number name the series. A number in brackets, or with nothing before it, doesn't count.
export function numbered(title) {
  const m = /^([^\d(]*?[\p{L}:|.\-])[\s|.\-]*(?<![\p{L}\d])(\d{1,4})(?![\p{L}\d])/u.exec(title || ''); if (!m) return null;
  const name = m[1].replace(/[\s|:.\-]+$/, '').replace(/\s*\|\s*/g, ' | ').trim(), key = name.toLowerCase().replace(/[^\p{L}]/gu, '');
  return key.length > 2 ? { key, name, n: +m[2] } : null;
}
// From each song's id to its series: { key, name, songs } in the order of their numbers. Two songs with different numbers make one.
export function makeSeries(songs) {
  const by = new Map(), out = new Map();
  for (const s of songs) { const x = numbered(s.title); if (!x) continue; if (!by.has(x.key)) by.set(x.key, { name: x.name, list: [] }); by.get(x.key).list.push({ s, n: x.n }); }
  for (const [key, { name, list }] of by) {
    if (new Set(list.map(x => x.n)).size < 2) continue;
    list.sort((a, b) => a.n - b.n || a.s.page - b.s.page); const all = { key: 'series:' + key, name, songs: list.map(x => x.s) };
    for (const s of all.songs) out.set(s.id, all);
  }
  return out;
}
// The song to go to from `s`, forwards (d = 1) or back (-1). `hits` is the list on the screen, used when there is no series (`run`) and past either end of it.
export function beside(run, s, hits, d) {
  const next = run?.songs[run.songs.indexOf(s) + d]; if (next) return next;
  let n = hits.findIndex(h => h.s.id === s.id); if (n < 0) return null;
  do n += d; while (run && hits[n] && run.songs.includes(hits[n].s));
  return hits[n]?.s || null;
}
