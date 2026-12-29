import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorted, next, receive, combine, asText } from '../docs/lists.js';
import { nice, inviteLink, inviteCode, typedCode } from '../docs/group.js';
import { fakeGoogle } from './fake-google.mjs';
const l = (id, more = {}) => ({ id, name: id, date: '', note: '', songs: [{ id: '800', title: 'enna solli' }], rev: 'r1', ...more });

test('next list is the soonest from today', () => {
  const all = [l('old', { date: '2026-12-01' }), l('later', { date: '2027-01-20' }), l('soon', { date: '2026-12-30' }), l('undated')];
  assert.equal(next(all, '2026-12-30').id, 'soon');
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
    assert.equal(ask({ action: 'codes', pass: P, add: { name: 'x', code: 'short' } }).error, 'short-code');
    assert.ok(ask({ action: 'codes', pass: P, add: { name: 'x', code: 'Radhe Krishna' } }).ok);
    assert.equal(ask({ action: 'book', pass: P, data: { songs: ['கண்ணன்'] } }).version, 1);
    const r = ask({ action: 'get', pass: ' radhekrishna ' });
    assert.equal(r.role, 'user'); assert.deepEqual(r.book, { songs: [] }); assert.equal(r.sees, 'lists');
    assert.deepEqual(ask({ action: 'get', pass: P }).book, { songs: ['கண்ணன்'] });
    assert.equal(ask({ action: 'get', pass: 'radhe krishna', book: r.bookVersion }).book, undefined);
  });
  await t.test('members can’t change anything', () => { for (const action of ['book', 'lists', 'codes', 'sees']) assert.equal(ask({ action, pass: 'radhekrishna', base: 0, data: [], add: { name: 'x' } }).error, 'not-allowed'); });
  await t.test('a stale save is refused with the latest lists', () => {
    assert.equal(ask({ action: 'lists', pass: P, base: 0, data: [l('a')] }).version, 1);
    const r = ask({ action: 'lists', pass: P, base: 0, data: [] });
    assert.equal(r.error, 'changed'); assert.equal(r.lists[0].id, 'a');
  });
  await t.test('codes are made, used in any style, and stopped one at a time', () => {
    const a = ask({ action: 'codes', pass: P, add: { name: 'Visitors' } }).codes.at(-1), b = ask({ action: 'codes', pass: P, add: { name: 'Group' } }).codes.at(-1);
    assert.match(a.code, /^[a-z2-9]{8}$/); assert.notEqual(a.code, b.code); assert.equal(a.name, 'Visitors');
    assert.equal(ask({ action: 'codes', pass: P, add: { name: 'again', code: nice(a.code) } }).error, 'same-code');
    assert.equal(ask({ action: 'codes', pass: P, add: { name: 'x', code: P } }).error, 'short-code');
    for (const typed of [a.code, nice(a.code), ` ${a.code.slice(0, 4)} ${a.code.slice(4)} `]) assert.equal(ask({ action: 'get', pass: typed }).role, 'user');
    assert.equal(ask({ action: 'get', pass: a.code }).codes, undefined, 'members never see the codes');
    assert.equal(ask({ action: 'get', pass: P }).codes.length, 3);
    ask({ action: 'codes', pass: P, stop: a.code });
    assert.equal(ask({ action: 'get', pass: a.code }).error, 'wrong-code'); assert.ok(ask({ action: 'get', pass: b.code }).ok); assert.ok(ask({ action: 'get', pass: 'radhekrishna' }).ok);
  });
  await t.test('codes from before the list still work, can be stopped, and do not come back', () => {
    const props = { passcode: 'hare-rama-108', qr: '0123456789abcdef0123' }, g = fakeGoogle(P, undefined, props), ask = b => JSON.parse(g.post(b));
    assert.equal(ask({ action: 'get', pass: P }).codes.length, 2); assert.ok(ask({ action: 'get', pass: 'Hare-Rama-108' }).ok);
    for (const c of ['hare-rama-108', props.qr]) { ask({ action: 'codes', pass: P, stop: c }); assert.equal(ask({ action: 'get', pass: c }).error, 'wrong-code'); }
    assert.deepEqual(ask({ action: 'get', pass: P }).codes, []);
  });
  await t.test('members get only the listed songs', () => {
    const g = fakeGoogle(), ask = b => JSON.parse(g.post(b)), ids = r => r.book?.songs.map(s => s.id), M = 'membercode';
    ask({ action: 'codes', pass: P, add: { name: 'x', code: M } });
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
  assert.equal(read('index.html').match(/version (\d+)/)[1], read('sw.js').match(/kirtan-app-(\d+)/)[1]);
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

test('a code survives being put in a link, and is found in a pasted message', () => {
  for (const c of ['abcd2345', 'jai shri ram!', 'கண்ணன்ராதா']) { const l = inviteLink(c, 'https://x.io/k/'); assert.equal(inviteCode(new URL(l).hash), c); assert.equal(typedCode(`Kirtan songs\n${l}\n\nOr type`), c); }
  assert.equal(typedCode('ABCD-2345'), 'ABCD-2345'); assert.equal(inviteCode('#join=%E0%A4%A'), ''); assert.equal(nice('abcd2345'), 'ABCD-2345'); assert.equal(nice('radhe krishna'), 'radhe krishna');
});
