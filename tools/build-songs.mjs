// Converts a book PDF to private/songs.json, which the tests use. That folder is never committed.
// Usage: npm run build -- path/to/book.pdf
import fs from 'node:fs';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { parseBook } from '../docs/parse.js';
const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(process.argv[2])), verbosity: 0 }).promise;
const { edition, songs } = await parseBook(doc);
fs.mkdirSync(new URL('../private/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../private/songs.json', import.meta.url), '[\n' + songs.map(o => JSON.stringify(o)).join(',\n') + '\n]\n');
console.log(edition, songs.length + ' songs', songs.filter(s => !s.id || !s.lyrics).length + ' incomplete');
await doc.destroy();
