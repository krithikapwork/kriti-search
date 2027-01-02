// Puts the times found by line_up.py into the app: node to-app.mjs [folder of results]
// Only numbers go in: no text and no sound. Chapters already in the app stay, unless there are newer times for them.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TIMES } from '../../docs/bhagavatham/times.js';
const from = path.join(process.argv[2] || fileURLToPath(new URL('../../private/line-up', import.meta.url)), 'times'), to = new URL('../../docs/bhagavatham/times.js', import.meta.url), all = { ...TIMES };
for (const f of fs.readdirSync(from)) if (f.endsWith('.json')) { const r = JSON.parse(fs.readFileSync(path.join(from, f), 'utf8')); all[r.chapter] = { length: Math.round(r.length), slokas: r.slokas.map(s => [s.n, s.from]) }; }
const order = k => { const [c, ch] = k.split('.').map(Number); return c * 1000 + ch; }, keys = Object.keys(all).sort((a, b) => order(a) - order(b));
const head = fs.readFileSync(to, 'utf8').split('export const')[0];
fs.writeFileSync(to, head + 'export const TIMES = {\n' + keys.map(k => `  '${k}': ${JSON.stringify(all[k])},\n`).join('') + '};\n');
console.log(`${keys.length} chapters have times in the app.`);
