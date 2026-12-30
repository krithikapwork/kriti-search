// Splits the kirtan PDF into songs. Runs in the browser and in Node.
// Takes an open PDF.js document.
export async function parseBook(doc, onProgress = () => {}) {
const songs = [];
let cur = null, mode = 'body', side = {}, tail = false, edition = '';
const add = (k, v) => { cur[k] = ((cur[k] || '') + ' ' + v).trim(); };
const LABEL = { Composer: 'composer', Deity: 'deity', IndexedLinks: 'index', Language: 'language', Ragam: 'ragam', Tags: 'tags' };

for (let p = 1; p <= doc.numPages; p++) {
  const page = await doc.getPage(p);
  if (p % 25 === 0) onProgress(p / doc.numPages);
  const { items } = await page.getTextContent();
  if (p === 1) edition = items.map(i => i.str).join('').match(/Updated As Of:\s*(\d+-\w+-\d{4})/)?.[1] || '';
  // Group into rows, leaving out the running header and footer.
  const rows = [];
  for (const i of items) {
    const x = i.transform[4], y = i.transform[5];
    if (!i.str.trim() || y > 735 || y < 50) continue;
    let r = rows.find(r => Math.abs(r.y - y) < 4);
    if (!r) rows.push(r = { y, h: 0, items: [] });
    r.items.push({ x, end: x + i.width, s: i.str }); r.h = Math.max(r.h, i.height);
  }
  rows.sort((a, b) => b.y - a.y);
  const links = (await page.getAnnotations()).filter(a => a.url && /youtu/.test(a.url));
  page.cleanup();
  let last = null;
  for (const r of rows) {
    r.items.sort((a, b) => a.x - b.x);
    let text = '', end = null;
    for (const i of r.items) {
      if (end !== null) { const gap = i.x - end; text += gap > 20 ? '    ' : gap > 1.5 && !/\s$/.test(text) && !/^\s/.test(i.s) ? ' ' : ''; }
      text += i.s; end = i.x + (i.end - i.x);
    }
    text = text.trimEnd();
    if (r.h >= 14 && /^\s*Title:/.test(text)) {
      cur = { title: text.replace(/^\s*Title:\s*/, ''), page: p, body: [] };
      songs.push(cur); mode = 'title'; side = {}; tail = false; last = r.y; continue;
    }
    if (!cur) continue;
    if (mode === 'title' && !/^(Composer|Deity|IndexedLinks|Language|Tags|Ragam):/.test(text)) { cur.title += ' ' + text.trim(); last = r.y; continue; }
    // A long tag list can run below the Language row, still in the smaller table type.
    const spill = tail && r.h < 12.5 && r.items.every(i => i.x >= 292);
    if (tail && !spill) tail = false;
    if (mode !== 'body' || spill) {
      if (!spill) mode = 'meta';
      for (const [name, on] of [['l', i => i.x < 292], ['r', i => i.x >= 292]]) {
        let s = r.items.filter(on).map(i => i.s).join(' ').replace(/\s+/g, ' ').replace(/ ,/g, ',').trim();
        if (!s) continue;
        const m = s.match(/^(Composer|Deity|IndexedLinks|Language|Ragam|Tags):\s*/);
        if (m) { side[name] = LABEL[m[1]]; s = s.slice(m[0].length); }
        if (s && side[name]) add(side[name], s);
      }
      for (const a of links) if (a.rect[1] - 4 < r.y && a.rect[3] > r.y) cur.video ||= a.url;
      if (/^Language:/.test(text)) { mode = 'body'; tail = true; }
      last = r.y; continue;
    }
    if (last !== null && last - r.y > 22 && cur.body.length) cur.body.push('');
    const pad = Math.min(8, Math.max(0, Math.round((r.items[0].x - 18) / 6)));
    cur.body.push(' '.repeat(pad) + text.trim());
    last = r.y;
  }
}

return { edition, songs: songs.map(s => {
  const m = s.title.replace(/\s+/g, ' ').match(/^(.*?)\s*\((\d+)\)$/);
  let lines = s.body.filter((l, i, a) => !/^\s*\*{3}\s*$/.test(l));
  // A verse number always starts a new block, even across a page break.
  lines = lines.flatMap((l, i) => /^\s*\d{1,3}\.\s/.test(l) && i && lines[i - 1] !== '' ? ['', l] : [l]);
  lines = lines.flatMap((l, i) => /^\s*(pallavi|anupallavi|charaNam|\(duritha kAlam\))\s*$/i.test(l) && i && lines[i - 1] !== '' ? ['', l] : [l]);
  const lyrics = lines.join('\n').trim();
  return {
    id: m?.[2], title: m ? m[1] : s.title, page: s.page, composer: s.composer || '', deity: s.deity || '',
    ragam: s.ragam || '', language: s.language || '', video: s.video || '',
    tags: (s.tags || '').split(',').map(t => t.trim()).filter(t => t && !/^\d+$/.test(t)),
    index: (s.index || '').split(',').map(t => t.trim()).filter(Boolean), lyrics,
  };
}) };
}
