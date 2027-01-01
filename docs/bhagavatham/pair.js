// Reads the English and the Sanskrit PDF, and puts them together only if every chapter has the same slokas in both.
import { readBook } from './read.js';
const no = friendly => Object.assign(new Error('pair'), { friendly });
export function match(a, b) {
  if (a.script === b.script) throw no(`Both of those are in ${a.script ? 'Sanskrit' : 'English'} letters. Choose one in English letters and one in Sanskrit.`);
  const [en, sa] = a.script ? [b, a] : [a, b], cantos = new Map(), slokas = []; let count = 0;
  const keys = [...new Set([...en.chapters.keys(), ...sa.chapters.keys()])], odd = keys.filter(k => en.chapters.get(k)?.map(v => v.n).join() !== sa.chapters.get(k)?.map(v => v.n).join());
  if (odd.length) throw no(`The two PDFs don’t match in ${odd.length} chapter${odd.length > 1 ? 's' : ''}, such as ${odd[0]}. Nothing has changed.`);
  for (const k of keys) {
    const [c, ch] = k.split('.').map(Number), all = en.chapters.get(k); if (!cantos.has(c)) { cantos.set(c, {}); slokas[c - 1] = []; }
    cantos.get(c)[ch] = all.map((v, i) => [v.n, v.text, sa.chapters.get(k)[i].text]); slokas[c - 1][ch - 1] = Math.max(0, ...all.map(v => v.n)); count += all.filter(v => v.n).length;
  }
  if (cantos.size !== 12 || [...Array(12).keys()].some(i => !slokas[i]?.length || slokas[i].includes(undefined) || slokas[i].length !== Object.keys(cantos.get(i + 1)).length)) throw no('Those PDFs don’t have all 12 cantos. Nothing has changed.');
  return { cantos: [...cantos].sort((x, y) => x[0] - y[0]), about: { slokas, count } };
}
export async function readPair(files, onProgress = () => {}) {
  const pdfjs = await import('../vendor/pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.min.mjs', import.meta.url).href;
  const out = [];
  for (const [i, f] of files.entries()) {
    const task = pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false });
    try { const doc = await task.promise.catch(() => { throw no(`“${f.name}” couldn’t be read as a PDF. Nothing has changed.`); }); out.push(await readBook(doc, pdfjs.OPS, p => onProgress((i + p) / files.length))); } finally { task.destroy(); }
    if (out[i].chapters.size < 300) throw no(`“${f.name}” doesn’t look like the whole Srimad Bhagavatham. Nothing has changed.`);
  }
  return match(out[0], out[1]);
}
