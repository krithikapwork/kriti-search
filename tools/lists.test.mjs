import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorted, receive, combine, asText } from '../docs/lists.js';
import { scanLink, inviteCode, shown, newPasscode, typedCode, appLink } from '../docs/group.js';
import { fakeGoogle } from './fake-google.mjs';
const l = (id, more = {}) => ({ id, name: id, date: '', note: '', songs: [{ id: '800', title: 'enna solli' }], rev: 'r1', ...more });

test('folders with a coming date are first, then those without one, then past ones', () => {
  const all = [l('old', { date: '2026-12-01' }), l('later', { date: '2027-01-20' }), l('soon', { date: '2026-12-30' }), l('undated')];
  assert.deepEqual(sorted(all, '2026-12-30').coming.map(x => x.id), ['soon', 'later', 'undated']);
  assert.deepEqual(sorted(all, '2026-12-30').past.map(x => x.id), ['old']);
});
test('receiving keeps unpublished changes and drops withdrawn lists', () => {
  const got = receive([l('a', { name: 'mine', dirty: true }), l('gone')], [{ id: 'b', rev: 'r1' }], [l('a'), l('b'), l('c')]);
  assert.deepEqual(got.map(x => x.name).sort(), ['c', 'mine']);
});
test('publishing adds, changes and deletes', () => {
  const { lists, copies } = combine([l('a', { name: 'new name', dirty: true }), l('n', { rev: '', dirty: true })], [{ id: 'b', rev: 'r1' }], [l('a'), l('b'), l('c')]);
  assert.deepEqual(lists.map(x => x.name).sort(), ['c', 'n', 'new name']); assert.equal(copies, 0);
  assert.ok(lists.every(x => !('dirty' in x) && x.rev));
});
test('two publishers changing one list keeps both', () => {
  const { lists, copies } = combine([l('a', { name: 'mine', dirty: true })], [], [l('a', { name: 'theirs', rev: 'r2' })]);
  assert.equal(copies, 1); assert.deepEqual(lists.map(x => x.name).sort(), ['mine', 'theirs (other copy)']);
});
test('message', () => assert.equal(asText({ name: 'Wed', date: '', note: '', songs: [{ title: 'x', page: 6 }] }, 'http://a'), '*Wed*\n\n1. x (p. 6)\n\nhttp://a'));

test('script', async t => {
  const g = fakeGoogle(), ask = b => JSON.parse(g.post(b)), P = 'publisher-secret';
  await t.test('gives nothing without the right code', () => {
    for (const pass of ['', 'nope', undefined, null]) assert.deepEqual(ask({ action: 'get', pass }), { ok: false, error: 'wrong-code' });
    assert.equal(ask('not json').error, 'bad-request');
  });
  await t.test('publish and read', () => {
    assert.equal(ask({ action: 'passcode', pass: P, passcode: 'short' }).error, 'short-code');
    assert.ok(ask({ action: 'passcode', pass: P, passcode: 'Radhe Krishna' }).ok);
    assert.equal(ask({ action: 'book', pass: P, data: { songs: ['கண்ணன்'] } }).version, 1);
    const r = ask({ action: 'get', pass: ' radhekrishna ' });
    assert.equal(r.role, 'user'); assert.deepEqual(r.book, { songs: [] }); assert.equal(r.sees, 'lists');
    assert.deepEqual(ask({ action: 'get', pass: P }).book, { songs: ['கண்ணன்'] });
    assert.equal(ask({ action: 'get', pass: 'radhe krishna', book: r.bookVersion }).book, undefined);
  });
  await t.test('members can’t change anything', () => { for (const action of ['book', 'lists', 'passcode']) assert.equal(ask({ action, pass: 'radhekrishna', base: 0, data: [], passcode: 'longenough' }).error, 'not-allowed'); });
  await t.test('a stale save is refused with the latest lists', () => {
    assert.equal(ask({ action: 'lists', pass: P, base: 0, data: [l('a')] }).version, 1);
    const r = ask({ action: 'lists', pass: P, base: 0, data: [] });
    assert.equal(r.error, 'changed'); assert.equal(r.lists[0].id, 'a');
  });
  await t.test('changing the passcode shuts out the old one', () => { ask({ action: 'passcode', pass: P, passcode: 'newpasscode' }); assert.equal(ask({ action: 'get', pass: 'radhekrishna' }).error, 'wrong-code'); });
  await t.test('the QR code works until a new one is made', () => {
    assert.equal(ask({ action: 'qr', pass: 'newpasscode' }).error, 'not-allowed');
    const a = ask({ action: 'qr', pass: P }).code;
    assert.equal(ask({ action: 'qr', pass: P }).code, a);
    const r = ask({ action: 'get', pass: a }); assert.equal(r.role, 'user'); assert.equal(r.guest, true);
    assert.equal(ask({ action: 'lists', pass: a, base: 1, data: [] }).error, 'not-allowed');
    const b = ask({ action: 'qr', pass: P, fresh: true }).code;
    assert.equal(ask({ action: 'get', pass: a }).error, 'wrong-code');
    assert.ok(ask({ action: 'get', pass: b }).ok); assert.equal(ask({ action: 'get', pass: 'newpasscode' }).guest, false);
    ask({ action: 'passcode', pass: P, passcode: 'anotherone' }); assert.equal(ask({ action: 'get', pass: b }).error, 'wrong-code');
  });
  await t.test('members get only the listed songs', () => {
    const g = fakeGoogle(), ask = b => JSON.parse(g.post(b)), ids = r => r.book?.songs.map(s => s.id), M = 'membercode';
    ask({ action: 'passcode', pass: P, passcode: M });
    ask({ action: 'book', pass: P, data: { edition: 'x', songs: [{ id: '1', lyrics: 'secret one' }, { id: '2', lyrics: 'two' }, { id: '3', lyrics: 'three' }] } });
    assert.ok(!g.post({ action: 'get', pass: M }).includes('secret'));
    ask({ action: 'lists', pass: P, base: 0, data: [l('a', { songs: [{ id: '2' }] })] });
    const r = ask({ action: 'get', pass: M }); assert.deepEqual(ids(r), ['2']);
    const have = { book: r.bookVersion, lists: r.listsVersion };
    assert.equal(ask({ action: 'get', pass: M, ...have }).book, undefined);
    ask({ action: 'lists', pass: P, base: 1, data: [l('a', { songs: [{ id: '3' }] }), l('b', { songs: [{ id: '2' }, { id: '9' }] })] });
    assert.deepEqual(ids(ask({ action: 'get', pass: M, ...have })), ['2', '3']);
    assert.equal(ask({ action: 'sees', pass: M, sees: 'all' }).error, 'not-allowed');
    ask({ action: 'sees', pass: P, sees: 'all' }); assert.equal(ids(ask({ action: 'get', pass: M, ...have })).length, 3);
    ask({ action: 'sees', pass: P, sees: 'lists' }); assert.equal(ids(ask({ action: 'get', pass: M, book: 1 })).length, 2);
  });
  await t.test('refuses to run with the starting password', () => assert.equal(JSON.parse(fakeGoogle('change-me').post({ action: 'get', pass: 'change-me' })).error, 'not-set-up'));
});

test('the version people see matches the saved copy', () => {
  const read = f => fs.readFileSync(new URL('../docs/' + f, import.meta.url), 'utf8');
  assert.equal(read('index.html').match(/version (\d+)/)[1], read('sw.js').match(/kriti-app-(\d+)/)[1]);
});

test('changes made while publishing are kept, without a duplicate', async () => {
  const { published, combine } = await import('../docs/lists.js');
  const a = { id: 'a', name: 'Old', songs: [], rev: '1', dirty: true }, b = { id: 'b', name: 'B', songs: [], rev: '1', dirty: true };
  const out = combine([a, b], [], [{ ...a, dirty: undefined }]).lists;
  const r = published([{ ...a, name: 'Hanumath Jayanthi' }, b], [], [a, b], [], out);
  assert.deepEqual(r.lists.map(l => [l.name, !!l.dirty]), [['B', false], ['Hanumath Jayanthi', true]]);
  const again = combine(r.lists, r.removed, out); assert.equal(again.copies, 0); assert.equal(again.lists.length, 2);
  const d = published([b], [{ id: 'a', rev: '1' }], [a, b], [], out); assert.deepEqual(d.lists.map(l => l.id), ['b']);
  assert.deepEqual(combine(d.lists, d.removed, out).lists.map(l => l.id), ['b'], 'an event deleted meanwhile stays deleted');
});

test('passcodes are four digits, and found in a pasted message', () => {
  const seen = new Set(Array.from({ length: 3000 }, () => newPasscode('4827'))); assert.ok(seen.size > 2000);
  for (const p of seen) { assert.match(p, /^\d{4}$/); assert.ok(!['4827', '1234', '0000', '7777'].includes(p)); assert.equal(shown(typedCode(scanLink('https://x.io/k/', p))), p); assert.equal(typedCode(`Passcode: ${p}`), p); }
  assert.equal(typedCode('Passcode: K7MP 4XRD'), 'K7MP 4XRD', 'one made by the version before still works');
  assert.equal(typedCode('radhe krishna'), 'radhe krishna'); assert.equal(appLink(new URL('https://x.io/k/index.html?a#song-1')), 'https://x.io/k/');
});

test('the QR code carries the passcode, and the plain link does not', () => {
  const code = link => inviteCode(new URL(link).hash);
  assert.equal(scanLink('https://x.io/k/', '4827'), 'https://x.io/k/#join=4827'); assert.equal(scanLink('https://x.io/k/', 'kirtan4827'), 'https://x.io/k/#join=4827'); assert.equal(code('https://x.io/k/#join=4827'), '4827'); assert.equal(code('https://x.io/k/#join=kirtan4827'), 'kirtan4827');
  assert.equal(code(scanLink('https://x.io/k/', 'Radhe Krishna & 1%')), 'radhekrishna&1%'); assert.equal(scanLink('https://x.io/k/', ''), 'https://x.io/k/');
  for (const h of ['', '#song-800', '#join=', '#join=short', '#join=%%%%%%%%%']) assert.equal(inviteCode(h), '');
});

test('every publisher device is told the passcode, and members never are', () => {
  const g = fakeGoogle(), ask = b => JSON.parse(g.post(b)), P = 'publisher-secret';
  assert.equal(ask({ action: 'get', pass: P }).passcode, '');
  ask({ action: 'passcode', pass: P, passcode: 'kirtan4827' });
  assert.equal(shown(ask({ action: 'get', pass: P }).passcode), '4827');
  assert.ok(!('passcode' in ask({ action: 'get', pass: 'kirtan4827' })));
  assert.equal(shown('radhekrishna'), 'radhekrishna'); assert.equal(shown(crypto.randomUUID()), '');
});

test('an unpublished change here does not hold back a new name from someone else', async () => {
  const { receive, combine, merge, before } = await import('../docs/lists.js');
  const s = (...n) => n.map(id => ({ id, title: id })), old = { id: 'a', name: 'Hanumath Jayanthi', date: '2027-01-07', note: '', songs: s('1', '2', '3'), rev: 'r1' };
  const now = { ...old, name: 'Hanumath Jayanthi 2027 Satsang', songs: s('1', '2', '3', '4'), rev: 'r2' };
  const mine = { ...old, songs: s('1', '3', '9'), dirty: true, was: before(old) };
  const [got] = receive([mine], [], [now]);
  assert.equal(got.name, now.name); assert.equal(got.rev, 'r2'); assert.ok(got.dirty); assert.deepEqual(got.songs.map(x => x.id), ['1', '3', '4', '9']);
  const out = combine([got], [], [now]); assert.equal(out.copies, 0); assert.deepEqual(Object.keys(out.lists[0]).sort(), ['date', 'id', 'name', 'note', 'rev', 'songs']);
  assert.equal(combine([mine], [], [now]).copies, 0);
  // From a version that didn't note how the event looked before: its songs are kept.
  const [plain] = receive([{ ...old, songs: s('1', '9'), dirty: true }], [], [now]); assert.equal(plain.name, now.name); assert.deepEqual(plain.songs.map(x => x.id), ['1', '2', '3', '4', '9']);
  assert.ok(!receive([{ ...old, dirty: true }], [], [now])[0].dirty); // nothing of its own left
  assert.equal(merge({ ...mine, name: 'Mine' }, now), null); // both renamed it: both are kept when published
  assert.deepEqual(merge({ ...old, songs: s('3', '1', '2'), dirty: true, was: before(old) }, { ...old, name: 'New', rev: 'r2' }).songs.map(x => x.id), ['3', '1', '2']);
});
test('members are never sent a hidden folder, or the songs that are only in it', () => {
  const g = fakeGoogle('publisher-secret'), ask = b => JSON.parse(g.post(JSON.stringify(b))), P = 'publisher-secret', M = 'radhekrishna';
  ask({ action: 'passcode', pass: P, passcode: M });
  ask({ action: 'book', pass: P, data: { edition: 'x', songs: [{ id: '1', title: 'one' }, { id: '2', title: 'two' }, { id: '3', title: 'three' }] } });
  const open = l('open', { songs: [{ id: '1' }, { id: '2' }] }), secret = l('secret', { songs: [{ id: '2' }, { id: '3' }], hidden: true });
  const v = ask({ action: 'lists', pass: P, base: 0, data: [open, secret] }).version, all = JSON.stringify(ask({ action: 'get', pass: M }));
  let r = ask({ action: 'get', pass: M });
  assert.deepEqual(r.lists.map(x => x.id), ['open']); assert.deepEqual(r.book.songs.map(s => s.id), ['1', '2']); assert.ok(!all.includes('secret'));
  assert.deepEqual(ask({ action: 'get', pass: P }).lists.map(x => x.id), ['open', 'secret']);
  ask({ action: 'sees', pass: P, sees: 'all' }); r = ask({ action: 'get', pass: M });
  assert.deepEqual(r.lists.map(x => x.id), ['open']); assert.equal(r.book.songs.length, 3);
  ask({ action: 'sees', pass: P, sees: 'lists' }); ask({ action: 'lists', pass: P, base: v, data: [open, { ...secret, hidden: '' }] });
  assert.deepEqual(ask({ action: 'get', pass: M, book: r.bookVersion, lists: r.listsVersion }).book.songs.length, 3);
});
test('hiding a folder keeps what another publisher changed in it, also when it was begun in an older version of the app', () => {
  const was = { name: 'a', date: '', note: '', songs: [{ id: '800', title: 'enna solli' }] }, theirs = l('a', { rev: 'r2', note: 'Bring water' });
  const { lists } = combine([l('a', { hidden: true, dirty: true, was })], [], [theirs]);
  assert.equal(lists.length, 1); assert.equal(lists[0].note, 'Bring water'); assert.equal(lists[0].hidden, true);
  assert.equal(combine([l('a', { name: 'b', dirty: true, was })], [], [{ ...theirs, hidden: true }]).lists[0].hidden, true);
});

test('the publishers’ link is the same app, with its own page and storage', async () => {
  const read = f => fs.readFileSync(new URL('../docs/' + f, import.meta.url), 'utf8');
  const { page, worker } = await import('./publisher-page.mjs'), { appLink } = await import('../docs/group.js');
  assert.equal(read('publisher/index.html'), page(), 'Run: node tools/publisher-page.mjs'); assert.equal(read('publisher/sw.js'), worker(), 'Run: node tools/publisher-page.mjs');
  assert.equal(appLink(new URL('https://x.io/k/publisher/')), 'https://x.io/k/'); // members are never sent the publishers' link
});

test('a dragged song lands where its middle is', async () => {
  const { landing } = await import('../docs/drag.js'), tops = [0, 60, 120, 200], heights = [60, 60, 80, 60];
  assert.deepEqual([[0, 0], [0, 40], [0, 70], [0, 999], [3, -80], [3, -999], [1, 0]].map(([from, dy]) => landing(tops, heights, from, dy)), [0, 0, 1, 3, 2, 0, 1]);
});
