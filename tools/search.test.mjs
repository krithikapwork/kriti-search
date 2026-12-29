import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { prepare, search } from '../docs/search.js';
const file = new URL('../private/songs.json', import.meta.url);
if (!fs.existsSync(file)) { console.error('Run "npm run build -- <book.pdf>" first.'); process.exit(1); }
const ix = prepare(JSON.parse(fs.readFileSync(file)));
const top = q => search(ix, q).hits[0]?.s;
const cases = { 'enna solli alaithal varuvano kannan': '800', 'என்ன சொல்லி அழைத்தால்': '800', 'kuzhalosaiyil en kuralosai': '800', 'andhi neram nathi theeram': '555', '912': '912' };
for (const [q, id] of Object.entries(cases)) test(q, () => assert.equal(top(q)?.id, id));
test('misspelt', () => assert.match(top('vishnu sahasranamam').title, /sahasranAma/));
test('page', () => assert.ok(search(ix, 'page 1020').hits.every(h => h.s.page === 1020)));
test('ragam beats stray lyrics', () => assert.equal(top('desh').ragam.split(/\W/)[0], 'Desh'));
test('every song finds itself by lower-case title', () => {
  const miss = ix.rows.filter(({ s }) => !search(ix, s.title.toLowerCase()).hits.slice(0, 5).some(h => h.s.id === s.id)).map(r => r.s.title);
  assert.deepEqual(miss, []);
});
