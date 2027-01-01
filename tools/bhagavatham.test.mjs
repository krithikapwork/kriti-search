// The Srimad Bhagavatham: finding slokas, putting the two PDFs together, what a device keeps, and who the Google script sends it to.
import test from 'node:test';
import assert from 'node:assert/strict';
import { place, names, words, fold } from '../docs/bhagavatham/find.js';
import { match } from '../docs/bhagavatham/pair.js';
import { fits } from '../docs/bhagavatham/keep.js';
import { fakeGoogle } from './fake-google.mjs';
const slokas = Array.from({ length: 12 }, (_, c) => Array(c === 9 ? 90 : 20).fill(25)), about = { slokas };
test('a sloka is found by its number, however it is typed', () => {
  for (const q of ['10.31.5', '10 31 5', '10-31-5', 'canto 10 chapter 31 sloka 5', 'SB 10.31.5']) assert.deepEqual(place(q, about), { c: 10, ch: 31, n: 5 }, q);
  assert.deepEqual(place('chapter 3', about, 10), { c: 10, ch: 3, n: 0 });
  assert.match(place('10.95', about).wrong, /90 chapters/); assert.match(place('13', about).wrong, /12 cantos/); assert.match(place('10.31.40', about).wrong, /25 slokas/);
  assert.equal(place('gopika 3', about), null);
});
test('a well-known part is found by name, in any spelling', () => {
  const at = q => { const x = names(q)[0]; return x && [x.c, x.ch, x.n].join('.'); };
  for (const [q, to] of [['gopika geehtma', '10.31.0'], ['gopi geet 9', '10.31.9'], ['venu geetam', '10.21.0'], ['bhramara githam', '10.47.12'], ['narayana kavacham', '6.8.0'], ['gajendra moksham', '8.2.0'], ['rukmini kalyanam', '10.52.0']]) assert.equal(at(q), to, q);
});
test('words are found across splits, spellings and letters', () => {
  const cantos = new Map([[1, { 1: [[1, 'om namo bhagavathe vaasu dhevaaya', 'x'], [2, 'kRuShNam vandhe jagadh gurum\nthava kaThaamRutham thaptha jeevanam', 'y'], [0, 'shree haraye nama:', 'z']] }]]);
  const got = q => words(q, cantos).hits.map(h => h.n);
  assert.deepEqual(got('namo bhagavate vasudevaya'), [1]); assert.deepEqual(got('krishnam vande'), [2]); assert.deepEqual(got('tava kathamritam'), [2]); assert.deepEqual(got('कृष्णम् वन्दे'), [2]); assert.deepEqual(got('haraye namah'), []);
  assert.equal(fold('kRuShNa'), fold('krishna'));
});
test('the two PDFs are only put together when they match', () => {
  const book = (script, last = 25) => ({ script, chapters: new Map(slokas.flatMap((chs, c) => chs.map((n, i) => [`${c + 1}.${i + 1}`, Array.from({ length: c === 11 && i === 19 ? last : n }, (_, k) => ({ n: k + 1, text: (script ? 'स' : 'a') + k }))]))) });
  const r = match(book(true), book(false)); assert.equal(r.cantos.length, 12); assert.deepEqual(r.cantos[9][1][31][4], [5, 'a4', 'स4']); assert.equal(r.about.slokas[9][30], 25);
  assert.throws(() => match(book(true), book(false, 24)), e => /don’t match in 1 chapter, such as 12\.20/.test(e.friendly)); assert.throws(() => match(book(false), book(false)), e => /both of those/i.test(e.friendly));
});
test('the cantos unused for longest make way', () => {
  const list = [{ n: 1, size: 5 }, { n: 2, size: 4 }, { n: 3, size: 4 }]; assert.deepEqual(fits(list, 10).map(x => x.n), [1, 2]); assert.deepEqual(fits(list, 2).map(x => x.n), [1]);
});
test('the script keeps it apart from the songs, and from members until it is opened to them', () => {
  const g = fakeGoogle('publisher-secret'), ask = (pass, o) => JSON.parse(g.post(JSON.stringify({ pass, ...o }))), P = o => ask('publisher-secret', o), U = o => ask('kirtan4321', o), upload = 'a'.repeat(16);
  P({ action: 'passcode', passcode: 'kirtan4321' });
  const put = (up, from = 1) => { for (let n = from; n <= 12; n++) assert.ok(P({ action: 'bh-put', upload: up, n, data: { 1: [[1, up + n, 'स']] } }).ok); };
  assert.equal(P({ action: 'get' }).bhagavatham, 0); assert.equal(P({ action: 'bh' }).version, 0);
  put(upload, 2); assert.equal(P({ action: 'bh-done', upload, about }).ok, false); // one is missing
  P({ action: 'bh-put', upload, n: 1, data: { 1: [[1, 'first', 'स']] } }); assert.equal(P({ action: 'bh-done', upload, about }).version, 1);
  assert.deepEqual(P({ action: 'bh' }).about, about); assert.equal(P({ action: 'bh-canto', n: 1 }).canto[1][0][1], 'first');
  for (const o of [{ action: 'bh' }, { action: 'bh-canto', n: 1 }, { action: 'bh-see', on: true }, { action: 'bh-put', upload, n: 1, data: {} }, { action: 'bh-done', upload }]) assert.equal(U(o).error, 'not-allowed', o.action);
  assert.equal(U({ action: 'get' }).bhagavatham, 0); assert.equal(U({ action: 'get' }).bhSees, undefined);
  P({ action: 'bh-see', on: true }); assert.equal(U({ action: 'get' }).bhagavatham, 1); assert.ok(U({ action: 'bh-canto', n: 12 }).canto); assert.equal(ask('wrong', { action: 'bh' }).error, 'wrong-code');
  P({ action: 'bh-see', on: false }); assert.equal(U({ action: 'bh' }).error, 'not-allowed');
  put('b'.repeat(16)); assert.ok(P({ action: 'bh-canto', n: 1 }).canto[1][0][1] === 'first'); P({ action: 'bh-done', upload: 'b'.repeat(16), about }); assert.equal(P({ action: 'bh' }).version, 2);
  assert.equal(Object.values(g.files).filter(f => /^canto-/.test(f.name) && !f.trashed).length, 12); assert.deepEqual(Object.values(g.folders).sort(), ['Srimad Bhagavatham']);
});
