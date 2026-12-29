import test from 'node:test';
import assert from 'node:assert/strict';
import { sorted, next, receive, combine, asText } from '../docs/lists.js';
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
    assert.equal(ask({ action: 'passcode', pass: P, passcode: 'short' }).error, 'short-code');
    assert.ok(ask({ action: 'passcode', pass: P, passcode: 'Radhe Krishna' }).ok);
    assert.equal(ask({ action: 'book', pass: P, data: { songs: ['கண்ணன்'] } }).version, 1);
    const r = ask({ action: 'get', pass: ' radhekrishna ' });
    assert.equal(r.role, 'user'); assert.deepEqual(r.book, { songs: ['கண்ணன்'] });
    assert.equal(ask({ action: 'get', pass: 'radhe krishna', book: 1 }).book, undefined);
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
  await t.test('refuses to run with the starting password', () => assert.equal(JSON.parse(fakeGoogle('change-me').post({ action: 'get', pass: 'change-me' })).error, 'not-set-up'));
});
