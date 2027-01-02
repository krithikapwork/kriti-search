// Writes the slokas of SBM-English.pdf as JSON, read the same way as on the Srimad Bhagavatham page.
// node text.mjs SBM-English.pdf slokas.json
import fs from 'node:fs';
import { readBook } from '../../docs/bhagavatham/read.js';
console.warn = console.log = () => {}; // pdf.js warns about drawing, which isn’t needed here
const lib = new URL('../../docs/vendor/', import.meta.url), pdf = await import(new URL('pdf.min.mjs', lib));
pdf.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', lib).href;
const doc = await pdf.getDocument({ data: new Uint8Array(fs.readFileSync(process.argv[2])), verbosity: 0 }).promise, { script, chapters } = await readBook(doc, pdf.OPS);
if (script || chapters.size < 300) { console.error('That isn’t the English PDF.'); process.exit(1); }
fs.writeFileSync(process.argv[3], JSON.stringify(Object.fromEntries(chapters)));
process.exit(0);
