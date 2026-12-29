// Songs the publisher adds by hand. They live in the book beside the PDF's songs, marked `mine`.
export const PHOTOS = 6; // for one song
const ALL = 24e6; // characters of photos in the whole book, so it stays quick to download
export const isMine = s => !!s.mine;
export const newSongId = () => 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
export function makeSong(id, v) {
  const t = k => (v[k] || '').trim();
  return { id, mine: true, title: t('title'), lyrics: (v.lyrics || '').replace(/\r/g, '').replace(/[ \t]+$/gm, '').replace(/^\n+|\n+$/g, ''), photos: v.photos || [],
    ragam: t('ragam'), deity: t('deity'), composer: t('composer'), language: t('language'), tags: [], index: '', video: '', page: 0 };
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
