// Converts a book PDF and keeps the result on this device.
import { parseBook } from './parse.js';
const db = () => new Promise((ok, no) => {
  const r = indexedDB.open('kirtan-search', 1);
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
export async function saveBook(book) {
  try { await tx('readwrite', s => s.put(book, 'english')); navigator.storage?.persist?.().catch(() => {}); return true; }
  catch { return false; }
}
export async function convert(data, name, onProgress) {
  const pdfjs = await import('./vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.mjs', import.meta.url).href;
  const task = pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false });
  let result;
  try { result = await parseBook(await task.promise, onProgress); }
  catch (e) { throw Object.assign(e, { friendly: 'That file couldn’t be read as a PDF. Your saved book is unchanged.' }); }
  finally { task.destroy(); }
  const good = result.songs.filter(s => s.id && s.lyrics);
  // Never replace a good book with a file that isn't one.
  if (good.length < 100 || good.length < result.songs.length * 0.9) throw Object.assign(new Error('Not a songbook'), { friendly: 'That PDF doesn’t look like the English songbook. Your saved book is unchanged.' });
  return { ...result, name };
}
