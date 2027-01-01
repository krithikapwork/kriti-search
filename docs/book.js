// Converts a book PDF and keeps the result on this device.
import { parseBook } from './parse.js';
import { parseScripts } from './scripts.js';
import { STORE } from './where.js';
const db = () => new Promise((ok, no) => {
  const r = indexedDB.open(STORE, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('book');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function tx(mode, f) {
  const d = await db();
  try { return await new Promise((ok, no) => { const t = d.transaction('book', mode), r = f(t.objectStore('book')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); }
  finally { d.close(); }
}
export const loadBook = () => tx('readonly', s => s.get('english')).catch(() => null);
export const dropBook = () => tx('readwrite', s => s.delete('english')).catch(() => {});
export const loadState = () => tx('readonly', s => s.get('state')).catch(() => null);
export const saveState = state => tx('readwrite', s => s.put(JSON.parse(JSON.stringify(state)), 'state')).catch(() => {});
// Recordings are kept once played, the least used making way for new ones. `audios` lists what is here: { id, size, used }.
const ROOM = 200e6;
const listAudio = () => tx('readonly', s => s.get('audios')).then(l => l || []);
export async function loadAudio(id) {
  try {
    const a = await tx('readonly', s => s.get('audio:' + id)); if (!a) return null;
    const all = await listAudio(); for (const x of all) if (x.id === id) x.used = Date.now();
    tx('readwrite', s => s.put(all, 'audios')).catch(() => {});
    return new Blob([a.bytes], { type: a.type });
  } catch { return null; }
}
export async function saveAudio(id, type, bytes) {
  try {
    const all = (await listAudio()).filter(x => x.id !== id).sort((a, b) => b.used - a.used), gone = []; let sum = bytes.byteLength;
    const keep = all.filter(x => (sum += x.size) <= ROOM || !gone.push(x));
    await tx('readwrite', s => { for (const x of gone) s.delete('audio:' + x.id); s.put({ type, bytes }, 'audio:' + id); return s.put([{ id, size: bytes.byteLength, used: Date.now() }, ...keep], 'audios'); });
  } catch {} // no room: it still plays, and is fetched again next time
}
export async function dropAudio() {
  try { const all = await listAudio(); await tx('readwrite', s => { for (const x of all) s.delete('audio:' + x.id); return s.delete('audios'); }); } catch {}
}
export async function saveBook(book) {
  try { await tx('readwrite', s => s.put(book, 'english')); navigator.storage?.persist?.().catch(() => {}); return true; }
  catch { return false; }
}
export async function convert(data, name, onProgress) {
  const pdfjs = await import('./vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.mjs', import.meta.url).href;
  const task = pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false });
  try {
    const doc = await task.promise.catch(e => { throw Object.assign(e, { friendly: 'That file couldn’t be read as a PDF. Your saved book is unchanged.' }); });
    if (await inScripts(doc)) {
      const r = await parseScripts(doc, pdfjs.OPS, onProgress);
      if (r.songs.size < 100) throw notBook();
      return { scripts: r.songs, titles: r.titles, fonts: r.fonts, mixed: r.mixed, edition: r.edition, name };
    }
    const result = await parseBook(doc, onProgress);
    const good = result.songs.filter(s => s.id && s.lyrics);
    // Never replace a good book with a file that isn't one.
    if (good.length < 100 || good.length < result.songs.length * 0.9) throw notBook();
    return { ...result, name };
  } finally { task.destroy(); }
}
const notBook = () => Object.assign(new Error('Not a songbook'), { friendly: 'That PDF doesn’t look like the kirtan songbook. Your saved book is unchanged.' });
// The second book has the same songs in Tamil and Devanagari letters.
async function inScripts(doc) {
  for (const at of [.4, .5, .6]) {
    const { items } = await (await doc.getPage(Math.max(1, Math.round(doc.numPages * at)))).getTextContent();
    if (items.some(i => i.transform[5] < 735 && /[\u0900-\u097f\u0b80-\u0bff]/.test(i.str))) return true;
  }
  return false;
}
// Puts the Tamil and Sanskrit lyrics beside the English ones. Song numbers are the same in both books.
export function addScripts(book, scripts, edition) {
  let n = 0;
  const songs = book.songs.map(s => { const t = scripts.get(s.id); if (!t || !(t.tamil || t.sanskrit)) return s; n++; return { ...s, tamil: t.tamil, sanskrit: t.sanskrit }; });
  return { ...book, songs, scripts: n ? edition || 'yes' : '' };
}
