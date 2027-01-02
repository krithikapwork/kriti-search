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
  const cantos = new Map([[1, { 1: [[1, 'om namo bhagavathe vaasu dhevaaya', 'x'], [2, 'kRuShNam vandhe jagadh gurum\nthava geetha maaDhuryam pibaama', 'y'], [0, 'shree haraye nama:', 'z']] }]]);
  const got = q => words(q, cantos).hits.map(h => h.n);
  assert.deepEqual(got('namo bhagavate vasudevaya'), [1]); assert.deepEqual(got('krishnam vande'), [2]); assert.deepEqual(got('tava gita madhuryam'), [2]); assert.deepEqual(got('कृष्णम् वन्दे'), [2]); assert.deepEqual(got('haraye namah'), []);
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
test('recordings of the chapters are found by their names, and only publishers get them', () => {
  const g = fakeGoogle('publisher-secret'), ask = (pass, o) => JSON.parse(g.post(JSON.stringify({ pass, ...o }))), P = o => ask('publisher-secret', o), U = o => ask('kirtan4321', o), upload = 'c'.repeat(16), root = 'shared-recordings', link = { action: 'bh-folder', id: root, key: 'key-1' };
  P({ action: 'passcode', passcode: 'kirtan4321' }); assert.equal(P(link).error, 'bad-request'); // the text comes first
  for (let n = 1; n <= 12; n++) P({ action: 'bh-put', upload, n, data: { 1: [[1, 'a', 'b']] } }); P({ action: 'bh-done', upload, about }); P({ action: 'bh-see', on: true });
  const put = (id, name, size, folder = root, mime = 'audio/mpeg') => { g.files[id] = { name, mime, folder, bytes: Buffer.alloc(size, id) }; }; g.inside['d-small'] = root;
  assert.equal(P(link).error, 'no-sounds');
  put('a', '157 SBM SK 08 AD 03.mp3', 900); put('b', '205 SBM SK 10  AD 03.mp3', 900); put('c', '003_SBM_SK_10__AD_03.mp3', 90, 'd-small'); put('d', 'SBM SK 13 AD 01.mp3', 9); put('e', 'SBM SK 08 AD 04.pdf', 9, root, 'application/pdf'); put('f', 'SBM SK 01 AD 02.mp3', 17e6); put('g', 'SBM SK 01 AD 03.mp3', 45e6 + 1); put('h', 'other.mp3', 9);
  const r = P(link); assert.deepEqual(r.sounds, { '8.3': 900, '10.3': 90, '1.2': 17e6 }); assert.equal(r.big, 1); assert.equal(P({ action: 'bh' }).sounds, 1); assert.deepEqual(P({ action: 'bh-sounds' }).sounds, r.sounds);
  assert.equal(Buffer.from(P({ action: 'bh-sound', chapter: '10.3' }).data, 'base64').toString(), 'c'.repeat(90));
  assert.deepEqual([0, 1, 2].map(part => { const x = P({ action: 'bh-sound', chapter: '1.2', part }); return [x.parts, Buffer.from(x.data, 'base64').length]; }), [[3, 8e6], [3, 8e6], [3, 1e6]]);
  assert.equal(P({ action: 'bh-sound', chapter: '9.9' }).error, 'no-audio');
  // Members read the text, and learn nothing of the recordings.
  const m = U({ action: 'bh' }); assert.ok(m.ok); assert.ok(!('sounds' in m)); assert.ok(!/recording|sound/i.test(JSON.stringify(U({ action: 'get' }))));
  for (const o of [link, { action: 'bh-sounds' }, { action: 'bh-sound', chapter: '10.3' }]) assert.equal(U(o).error, 'not-allowed'); assert.equal(U({ action: 'audio', id: 'c' }).error, 'no-audio');
  assert.equal(P({ ...link, key: 'wrong' }).error, 'no-folder'); assert.equal(P({ action: 'bh' }).sounds, 1); assert.equal(P(link).version, 2); assert.equal(Object.values(g.files).filter(f => f.name === 'recordings.json' && !f.trashed).length, 1);
});

test('a recording that doesn’t say its length gets a true one, and its sound stays as it was', async () => {
  const { steadied, steady } = await import('../docs/bhagavatham/steady.js');
  const one = new Uint8Array(208); one.set([0xFF, 0xE3, 0x40, 0xC0]); const all = new Uint8Array(208 * 200); for (let i = 0; i < 200; i++) all.set(one, i * 208); // 32 kb/s, 11025 Hz, mono
  const tag = new Uint8Array(10 + 50); tag.set([73, 68, 51, 3, 0, 0, 0, 0, 0, 50]);
  const r = steadied(new Uint8Array([...tag, ...all])), head = r.parts[0], view = new DataView(head.buffer);
  assert.ok(Math.abs(r.length - 200 * 576 / 11025) < 1e-9); assert.deepEqual([...r.parts[1]], [...all]);
  assert.equal(String.fromCharCode(...head.subarray(13, 17)), 'Info'); assert.equal(view.getUint32(21), 200); assert.equal(view.getUint32(25), head.length + all.length);
  const whole = new Uint8Array([...head, ...all]); assert.equal(steadied(whole), null); // not twice
  const other = new Blob([new Uint8Array(5000).fill(7)], { type: 'audio/mp4' }); assert.equal(await steady(other), other); // anything else is left alone
  all.fill(0, 9000, 20000); assert.equal(steadied(all), null);
});

test('of two names that are nearly right, the closer one comes first', () => { assert.deepEqual([names('gopika geethama')[0].c, names('gopika geethama')[0].ch], [10, 31]); });

test('publishers put right where a sloka starts, for each other and never for members', async () => {
  const g = fakeGoogle('publisher-secret'), ask = (pass, o) => JSON.parse(g.post(JSON.stringify({ pass, ...o }))), P = o => ask('publisher-secret', o), U = o => ask('kirtan4321', o), upload = 'd'.repeat(16), fix = (chapter, n, at, length = 442.25) => P({ action: 'bh-fix', chapter, n, at, length });
  P({ action: 'passcode', passcode: 'kirtan4321' }); assert.equal(fix('10.3', 1, 5).error, 'bad-request');
  for (let n = 1; n <= 12; n++) P({ action: 'bh-put', upload, n, data: { 1: [[1, 'a', 'b']] } }); P({ action: 'bh-done', upload, about }); P({ action: 'bh-see', on: true });
  assert.equal(P({ action: 'bh' }).fixes, 0); assert.deepEqual(P({ action: 'bh-fixes' }).fixes, {});
  assert.deepEqual(fix('10.3', 1, 5.123).fixes, { '10.3': { length: 442.25, t: { 1: 5.12 } } }); assert.equal(fix('10.3', 0, 400).version, 2); assert.equal(P({ action: 'bh' }).fixes, 2);
  assert.deepEqual(fix('10.3', 1, null).fixes, { '10.3': { length: 442.25, t: { 0: 400 } } });
  assert.deepEqual(fix('10.3', 1, 7, 500).fixes, { '10.3': { length: 500, t: { 1: 7 } } }); // another recording
  assert.deepEqual(fix('10.3', 1, null, 500).fixes, {});
  for (const bad of [['99.1', 1, 5], ['10.3', 1.5, 5], ['10.3', 9999, 5], ['10.3', 1, -1], ['10.3', 1, 443], ['10.3', 1, '5'], ['__proto__', 1, 5], ['10.3', 1, 5, 1e9]]) assert.equal(fix(...bad).error, 'bad-request');
  for (const o of [{ action: 'bh-fixes' }, { action: 'bh-fix', chapter: '10.3', n: 1, at: 5, length: 442 }]) assert.equal(U(o).error, 'not-allowed'); assert.ok(!('fixes' in U({ action: 'bh' })));
});
