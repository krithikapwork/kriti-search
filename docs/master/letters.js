// Makes a small file with a picture of every letter shape the PDF uses for Tamil and Sanskrit, to work out a font the app has no table for.
// Word stores the wrong letter beside many shapes, so only the shape itself can be trusted. A few pages are added as examples.
import { TAMIL } from '../glyphs.js';
import { DEVANAGARI } from './scripts.js';
const SIZE = 48, EXAMPLES = 24;
export async function letterFile(data, onProgress = () => {}, every = false) {
  const pdfjs = await import('../vendor/pdf.min.mjs'), { OPS } = pdfjs;
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.min.mjs', import.meta.url).href;
  const task = pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false });
  const cv = Object.assign(document.createElement('canvas'), { width: SIZE * 2, height: SIZE * 2 }), c = cv.getContext('2d', { willReadFrequently: true });
  const shape = (font, g) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.fillStyle = '#000'; c.font = `${SIZE}px "${font.loadedName}"`; c.textAlign = 'center'; c.fillText(g.fontChar, SIZE, SIZE * 1.3);
    const d = c.getImageData(0, 0, cv.width, cv.height).data; let bits = '', out = '';
    for (let i = 0; i < d.length; i += 4) { bits += d[i] < 128 ? 1 : 0; if (bits.length === 8) { out += String.fromCharCode(parseInt(bits, 2)); bits = ''; } }
    return btoa(out);
  };
  const fonts = new Map(), pages = [];
  try {
    const doc = await task.promise, step = Math.max(1, Math.floor(doc.numPages / EXAMPLES));
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p), { fnArray, argsArray } = await page.getOperatorList(), rows = []; let font = null, f = null;
      for (let i = 0; i < fnArray.length; i++) {
        const a = argsArray[i], fn = fnArray[i];
        if (fn === OPS.setFont) {
          font = page.commonObjs.get(a[0]); const name = font.name.replace(/^[A-Z]{6}\+/, '');
          if (!fonts.has(name)) fonts.set(name, { name, numbered: !!font.composite, uses: 0, letters: {} });
          f = fonts.get(name);
          if (font.composite) await document.fonts.load(`${SIZE}px "${font.loadedName}"`).catch(() => {});
        } else if (fn === OPS.showText && f) {
          f.uses++;
          const known = every ? null : /Latha/.test(f.name) ? TAMIL : /Sanskrit ?Text/.test(f.name) ? DEVANAGARI : null;
          for (const g of a[0]) if (typeof g === 'object' && font.composite && !known?.has(g.originalCharCode)) {
            const l = f.letters[g.originalCharCode] ||= { says: {}, n: 0, width: g.width, shape: shape(font, g) };
            l.n++; if (l.says[g.unicode] || Object.keys(l.says).length < 6) l.says[g.unicode] = (l.says[g.unicode] || 0) + 1;
          }
          rows.push([f.name, a[0].map(g => typeof g === 'number' ? Math.round(g) : font.composite ? [g.originalCharCode] : g.unicode)]);
        } else if (fn === OPS.setTextMatrix) { const m = a[0]?.length ? a[0] : a; rows.push([Math.round(m[4]), Math.round(m[5])]); }
        else if (fn === OPS.moveText) rows.push(['+', Math.round(a[0]), Math.round(a[1])]);
      }
      if (p % step === 0 && pages.length < EXAMPLES) pages.push({ page: p, rows });
      page.cleanup(); if (p % 25 === 0) onProgress(p / doc.numPages);
    }
    return JSON.stringify({ about: 'Kriti Search letter check', size: SIZE * 2, pages: doc.numPages, fonts: [...fonts.values()], examples: pages });
  } finally { task.destroy(); }
}
