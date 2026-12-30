// Songs the publisher adds by hand. They live in the book beside the PDF's songs, marked `mine`.
export const PHOTOS = 6; // for one song
const ALL = 24e6; // characters of photos in the whole book, so it stays quick to download
export const isMine = s => !!s.mine;
export const newSongId = () => 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const KINDS = [['tamil', /[\u0b80-\u0bff]/g], ['sanskrit', /[\u0900-\u097f]/g], ['lyrics', /[A-Za-z\u00c0-\u024f\u1e00-\u1eff]/g]];
// Lyrics pasted in two or three alphabets, one whole version after another, become separate versions.
// Anything mixed line by line is left just as it was typed.
export function split(text) {
  const runs = [];
  for (const line of text.split('\n')) {
    const [k, n] = KINDS.map(([k, re]) => [k, (line.match(re) || []).length]).sort((a, b) => b[1] - a[1])[0];
    if (n && runs.at(-1)?.k !== k) runs.push({ k, lines: [], n: 0 });
    if (!runs.length) continue;
    runs.at(-1).lines.push(line); if (n) runs.at(-1).n++;
  }
  if (runs.length < 2 || new Set(runs.map(r => r.k)).size < runs.length || runs.some(r => r.n < 3)) return { lyrics: text };
  const out = Object.fromEntries(runs.map(r => [r.k, r.lines.join('\n').trim()]));
  return out.lyrics ? out : { lyrics: text }; // search reads `lyrics`, the English letters
}
// The whole text again, for editing.
export const joined = s => !s ? '' : [s.lyrics, s.tamil, s.sanskrit].filter(Boolean).join('\n\n');
const clean = t => (t || '').replace(/\r/g, '').replace(/[ \t\u00a0]+$/gm, '').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
export function makeSong(id, v) {
  const t = k => (v[k] || '').trim();
  return { id, mine: true, title: t('title'), ...split(clean(v.lyrics)), photos: v.photos || [],
    ...(t('note') ? { note: t('note') } : {}),
    ragam: t('ragam'), deity: t('deity'), composer: t('composer'), language: t('language'), tags: [], index: '', video: t('video'), page: 0 };
}
export const put = (songs, s) => songs.some(x => x.id === s.id) ? songs.map(x => x.id === s.id ? s : x) : [...songs, s];
// The PDF's songs from one book with the hand-added songs from another.
export const keepMine = (songs, from) => [...songs.filter(s => !s.mine), ...(from || []).filter(isMine)];
export const tooMany = songs => songs.reduce((n, s) => n + (s.photos || []).reduce((m, p) => m + p.length, 0), 0) > ALL;
export const isPhoto = p => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p);

// Shrinks a photo to a size that is still easy to read, about 0.3 MB at most.
export async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    let side = 1600, out = '';
    for (const quality of [.8, .65, .5, .5, .5]) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      out = c.toDataURL('image/jpeg', quality);
      if (out.length < 4e5) break;
      if (quality === .5) side *= .8;
    }
    if (!isPhoto(out)) throw new Error('No picture');
    return out;
  } catch (e) { throw Object.assign(e, { friendly: `“${file.name}” couldn’t be read as a photo. Try a JPG or a screenshot.` }); }
  finally { URL.revokeObjectURL(url); }
}
