// Converts the master PDF, and keeps the collection on this device.
import { parseScripts } from './scripts.js';
import { parseBook } from '../parse.js';
import { videoLink } from '../edits.js';
// Every app at this web address shares one browser store, so this name must differ from the everyday app's.
const db = () => new Promise((ok, no) => {
  const r = indexedDB.open('kriti-master', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('book');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function tx(mode, f) {
  const d = await db();
  try { return await new Promise((ok, no) => { const t = d.transaction('book', mode), r = f(t.objectStore('book')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); }
  finally { d.close(); }
}
export const load = key => tx('readonly', s => s.get(key)).catch(() => null);
export const save = (key, v) => tx('readwrite', s => s.put(v, key)).then(() => { navigator.storage?.persist?.().catch(() => {}); return true; }, () => false);
export const clearAll = () => tx('readwrite', s => s.clear()).catch(() => {});

const say = (code, friendly) => Object.assign(new Error(code), { friendly });
export async function convert(data, name, onProgress) {
  const pdfjs = await import('../vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.min.mjs', import.meta.url).href;
  const task = pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false });
  try {
    const doc = await task.promise.catch(() => { throw say('pdf', 'That file couldn’t be read as a PDF. Nothing has changed.'); });
    let songs, edition;
    if (await inScripts(doc)) {
      const r = await parseScripts(doc, pdfjs.OPS, onProgress);
      if (r.songs.size >= 100 && !r.mixed) throw say('scripts', 'That’s a Tamil and Sanskrit book without English. Choose the master PDF, which has the English words too.');
      songs = collection(r.titles); edition = r.edition;
    } else { const r = await parseBook(doc, onProgress); songs = r.songs.filter(s => s.id && s.lyrics); edition = r.edition; }
    if (songs.length < 100) throw say('not a book', 'That PDF doesn’t look like the songbook. Nothing has changed.');
    return { songs, edition, name };
  } finally { task.destroy(); }
}
async function inScripts(doc) {
  for (const at of [.4, .5, .6]) {
    const { items } = await (await doc.getPage(Math.max(1, Math.round(doc.numPages * at)))).getTextContent();
    if (items.some(i => i.transform[5] < 735 && /[\u0900-\u097f\u0b80-\u0bff]/.test(i.str))) return true;
  }
  return false;
}
// Songs as the PDF reader gives them, made into a book. One printed without a number gets one from its name and words, so it is the same in the next PDF.
export function collection(titles) {
  const seen = new Set(), list = t => (t || '').split(',').map(x => x.trim()).filter(x => x && !/^\d+$/.test(x)), out = [];
  for (const t of titles) {
    if (!t.title) continue;
    const lyrics = (t.words || '').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').replace(/([^\n])\n(?=\d{1,3}\. )/g, '$1\n\n').trim();
    const id = t.id || 'x' + hash(t.title + '\n' + lyrics); if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, title: t.title, page: t.page || 0, composer: t.composer || '', deity: t.deity || '', ragam: t.ragam || '', language: t.language || '', tags: list(t.tags), index: list(t.indexedlinks), video: videoLink(t.video || '') || '', lyrics, ...(t.tamil && { tamil: t.tamil }), ...(t.sanskrit && { sanskrit: t.sanskrit }) });
  }
  return out;
}
function hash(text) { let h = 5381; for (const c of text.toLowerCase().replace(/\s+/g, '')) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h.toString(36); }
