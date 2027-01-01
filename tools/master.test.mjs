import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeGoogle as google } from './fake-google.mjs';
import { cut } from '../docs/master/google.js';
import { collection } from '../docs/master/book.js';
import { plan, add, undo, putFolder, takeFolder, folderThere, toCustom, extra } from '../docs/master/copy.js';
import { makeSeries } from '../docs/series.js';
const fakeGoogle = pass => google(pass, new URL('../google/master/Code.gs', import.meta.url));
import { makeGroups, findGroups, inOrder } from '../docs/groups.js';
import * as F from '../docs/master/shelf.js';
const P = 'master-secret-1', up = 'a'.repeat(16), up2 = 'b'.repeat(16);
const send = g => o => JSON.parse(g.post(typeof o === 'string' ? o : JSON.stringify(o)));
const words = (seed, n = 60) => Array.from({ length: n }, (_, i) => ['rama', 'krishna', 'govinda', 'madhava', 'keshava', 'narayana', 'mukunda', 'damodara', 'vittala', 'panduranga', 'gopala', 'achyuta', 'sridhara'][(i * seed + i * i * (seed % 7) + seed) % 13] + (i % 6 === 5 ? '\n' : ' ')).join('');
const song = (id, seed = +id, more = {}) => ({ id, title: 'song ' + id, page: 3, composer: 'Purandara Dasa', deity: '', ragam: '', language: 'Kannada', tags: ['x'], index: [], lyrics: words(seed), ...more });

test('only the master password opens anything', () => {
  const g = fakeGoogle(P), ask = send(g);
  for (const action of ['open', 'piece', 'put', 'finish', 'get', 'book', 'who']) for (const pass of ['', undefined, 'publisher-secret', 'kirtan1234', 'master-secret'])
    assert.deepEqual(ask({ action, pass, upload: up, n: 0, text: 'x', pieces: 1, version: 0 }), { ok: false, error: 'wrong-code' });
  assert.equal(Object.keys(g.files).length, 0);
  assert.equal(ask({ action: 'open', pass: ' Master-Secret-1 ' }).ok, true);
  assert.equal(ask('junk').error, 'bad-request');
  assert.equal(send(fakeGoogle('change-me'))({ action: 'open', pass: 'change-me' }).error, 'not-set-up');
});
test('a collection arrives whole, and replaces the last one only when complete', () => {
  const g = fakeGoogle(P), ask = send(g), a = o => ask({ pass: P, ...o });
  assert.deepEqual(a({ action: 'open' }), { ok: true, version: 0, pieces: 0 });
  const one = ['{"songs":', '["ௐ😀"]}']; one.forEach((text, n) => a({ action: 'put', upload: up, n, text }));
  assert.equal(a({ action: 'open' }).version, 0);
  assert.equal(a({ action: 'finish', upload: up, pieces: 3 }).error, 'missing-piece');
  assert.equal(a({ action: 'finish', upload: up, pieces: 2 }).version, 1);
  const read = v => one.map((_, n) => a({ action: 'piece', version: v, n }).text).join('');
  assert.equal(read(1), one.join(''));
  a({ action: 'put', upload: up, n: 0, text: 'half' }); assert.equal(read(1), one.join('')); // one that was stopped
  a({ action: 'put', upload: up2, n: 0, text: '{}' }); assert.equal(a({ action: 'finish', upload: up2, pieces: 1 }).version, 2);
  assert.equal(a({ action: 'piece', version: 1, n: 0 }).error, 'changed');
  assert.equal(a({ action: 'piece', version: 2, n: 0 }).text, '{}');
  assert.equal(Object.values(g.files).filter(f => !f.trashed).length, 1);
  assert.deepEqual(Object.keys(g.props).filter(k => k.startsWith('new:')), []);
});
test('pieces never split a letter', () => { const t = 'ab😀cd😀'; for (const n of [1, 2, 3, 4]) { const c = cut(t, n); assert.equal(c.join(''), t); for (const x of c) assert.equal(Buffer.from(x).toString(), x); } });
test('songs without a number keep the same one', () => {
  const t = { id: '', title: 'A b', words: 'one  two\n\n\n\nthree', tags: 'Krishna, 12', page: 9 };
  const [a, b] = collection([t, { ...t, title: 'C' }, t, { title: '' }]), [c] = collection([{ ...t, page: 20 }]);
  assert.equal(a.id, c.id); assert.notEqual(a.id, b.id); assert.equal(a.lyrics, 'one two\n\nthree'); assert.deepEqual(a.tags, ['Krishna']);
});
test('a copy adds only what is missing, as custom songs', async () => {
  const everyday = [song('1'), song('900', 2, { title: 'another name' }), { ...toCustom(song('5')), title: 'edited since' }];
  const p = await plan([song('1'), song('2'), song('3'), song('5')], everyday);
  assert.deepEqual(p.fresh.map(x => x.song.id), ['3']); assert.deepEqual(p.had.map(x => x.song.id).sort(), ['1', '2', '5']);
  const out = add(everyday, [song('3'), song('5')]);
  assert.equal(out.songs.length, 4); assert.deepEqual(out.songs.slice(0, 3), everyday);
  assert.equal(out.songs[3].id, 'm3'); assert.equal(out.songs[3].mine, true); assert.equal(out.songs[3].composer, 'Purandara Dasa');
});
test('undoing leaves edited songs, songs in folders and everything else', () => {
  const before = [song('1')], { songs, stamps } = add(before, ['3', '4', '6'].map(x => song(x)));
  const now = songs.map(s => s.id === 'm4' ? { ...s, note: 'hello' } : s), out = undo(now, stamps, [{ songs: [{ id: 'm6' }] }]);
  assert.deepEqual(out.songs.map(s => s.id), ['1', 'm4', 'm6']); assert.equal(out.removed, 1); assert.equal(out.kept, 2);
  assert.deepEqual(undo(songs, stamps, []).songs, before);
});
test('finds the categories and composers the everyday app lacks', () => {
  const g = l => makeGroups(l).all, m = [song('1', 1, { tags: ['Dasavatara', 'Krishna Leela'], composer: 'Sri Purandara Dasar' }), song('2', 2, { tags: ['krishnaleela'], composer: 'Kanaka Dasa' })];
  const out = extra(g(m), g([song('9', 9, { tags: ['Krishna Leela'] })])), by = Object.fromEntries(g(m).filter(x => out.has(x.key) && x.facet !== 'series').map(x => [x.name, out.get(x.key)]));
  assert.deepEqual(by, { Dasavatara: '', 'Kanaka Dasa': '', 'Sri Purandara Dasar': 'Purandara Dasa' });
});
test('folders from two devices come together, and the newest change wins', () => {
  const g = fakeGoogle(P), sync = changes => send(g)({ action: 'shelf', pass: P, changes }).shelf, s = [{ id: '1', title: 'One' }, { id: 'x2', title: 'Two' }];
  let a = {}, b = {}; const on = (x, c) => F.merge(x, c);
  a = on(a, F.name(a, 'd1', 'Abhangs')); a = on(a, F.set(a, 'd1', s, true)); a = on(a, F.set(a, F.MARKS, [s[0]], true));
  b = on(b, F.name(b, 'd2', 'Dasar')); b = on(b, F.set(b, F.MARKS, [s[1]], true));
  sync(a); b = on(b, sync(b)); a = on(a, sync({}));
  assert.deepEqual(a, b); assert.deepEqual(F.folders(a).map(f => [f.name, f.songs.map(x => x.id).sort()]), [['Bookmarks', ['1', 'x2']], ['Abhangs', ['1', 'x2']], ['Dasar', []]]);
  const old = a; b = on(b, F.set(b, 'd1', [s[0]], false)); b = on(b, F.drop(b, 'd2')); sync(b); a = on(a, sync(old)); // old news doesn't bring anything back
  assert.deepEqual(F.folders(a).map(f => [f.name, f.songs.length]), [['Bookmarks', 2], ['Abhangs', 1]]);
  assert.equal(send(g)({ action: 'shelf', pass: 'nope', changes: {} }).error, 'wrong-code');
  const n = Object.keys(a).length; assert.equal(Object.keys(sync({ 'bad key': [1, 'x'], 'f:z': 'x', 'f:y': [9e15, 5] })).length, n);
  assert.equal(Object.values(g.files).length, 1);
});
test('a folder is sent hidden, sent again without losing what publishers did, and taken back out', () => {
  const f = { id: 'd1', name: 'Dasar' }, book = [song('1')], { songs, stamps } = add(book, [song('3'), song('4')]), mine = { id: 'x', name: 'Mine', songs: [{ id: '1' }], rev: 'r' };
  let { lists, added } = putFolder([mine], f, [{ id: '1', title: 'a' }, { id: 'm3', title: 'b' }, { id: 'm4', title: 'c' }, { id: '1', title: 'a' }], stamps, 'r1');
  const there = folderThere(lists, f); assert.equal(added, 3); assert.equal(there.hidden, true); assert.deepEqual(there.songs.map(s => s.id), ['1', 'm3', 'm4']); assert.equal(lists[0], mine);
  lists = [mine, { ...there, name: 'Renamed', hidden: '', songs: [...there.songs.slice(1), { id: '9' }] }];
  const again = putFolder(lists, f, [{ id: 'm3' }, { id: 'm5' }], { m5: 1 }, 'r2'), l = folderThere(again.lists, f);
  assert.equal(again.added, 1); assert.equal(l.name, 'Renamed'); assert.equal(l.hidden, ''); assert.equal(l.rev, 'r2'); assert.deepEqual(Object.keys(l.brought), ['m3', 'm4', 'm5']); assert.deepEqual(l.songs.map(s => s.id), ['m3', 'm4', '9', 'm5']);
  const out = takeFolder(songs, [{ ...mine, songs: [{ id: 'm4' }] }, l], f);
  assert.deepEqual(out.songs.map(s => s.id), ['1', 'm4']); assert.equal(out.kept, 1); assert.deepEqual(out.lists.map(l => l.id), ['x']);
  assert.deepEqual(takeFolder(songs, [mine], f).songs, songs);
});
test('numbered titles make a series, in the order of their numbers', () => {
  const s = (id, title) => ({ id, title, page: 1 }), m = makeSeries([s('a', 'aShTapadi 10 ten'), s('b', 'Ashtapadi 02 two'), s('c', 'ashtapadi 1'), s('d', 'guru jay (3 guru)'), s('e', 'guru jay (4 guru)'), s('f', 'kELikA 001 | pAhi'), s('g', '01 alone'), s('h', '02 alone'), s('i', 'thODaya| Sri Swamiji| 01 x'), s('j', 'thODaya| 01 x'), s('k', 'thODaya| 02 y')]);
  assert.deepEqual(m.get('a').songs.map(x => x.id), ['c', 'b', 'a']); assert.deepEqual(m.get('j').songs.map(x => x.id), ['j', 'k']);
  for (const id of 'defghi') assert.equal(m.get(id), undefined, id);
});
test('a numbered series can be browsed in order, and leaves searches alone', () => {
  const s = (id, title, tags = []) => ({ ...song(id, 1, { tags }), id, title, composer: '', deity: '', ragam: '', language: '' }), g = makeGroups([s('a', 'aShTapadi 10 x', ['Ashtapadi']), s('b', 'aShTapadi 02 y', ['Ashtapadi'])]), run = g.all.filter(x => x.facet === 'series');
  assert.deepEqual(run.map(x => x.name), ['aShTapadi']); assert.deepEqual(inOrder([{ s: { id: 'a' } }, { s: { id: 'b' } }], run).map(h => h.s.id), ['b', 'a']);
  const r = findGroups(g, 'ashtapadi songs'); assert.equal(r.open.facet, 'category'); assert.ok(!r.also.some(x => x.facet === 'series'));
});
test('Tamil and Sanskrit letters are kept beside the English, and go along when a song is copied', async () => {
  const { mixed } = await import('../docs/master/scripts.js'), { toCustom } = await import('../docs/master/copy.js');
  const [s, plain] = collection([{ id: '7', title: 'a', words: 'krishna', tamil: 'கண்ணன்', sanskrit: 'कृष्ण' }, { id: '8', title: 'b', words: 'rama' }]);
  assert.equal(s.tamil, 'கண்ணன்'); assert.equal(toCustom(s).sanskrit, 'कृष्ण'); assert.ok(!('tamil' in plain) && !('tamil' in toCustom(plain)));
  assert.equal(mixed([{ words: 'x'.repeat(90) }]), true); assert.equal(mixed([{ words: 'SB 1.08.42' }]), false);
});
