import test from 'node:test';
import assert from 'node:assert/strict';
import { goodName, newId, cleanName, daysAgo, when, summary } from '../docs/who.js';
import { fakeGoogle } from './fake-google.mjs';
const P = 'publisher-secret', CODE = 'kirtan2468';
const setUp = () => { const g = fakeGoogle(P), ask = b => JSON.parse(g.post(b)); ask({ action: 'passcode', pass: P, passcode: CODE }); return { g, ask, who: () => ask({ action: 'who', pass: P }).who }; };
test('each member device is counted once, with a name only if given', () => {
  const { ask, who, g } = setUp(), a = newId(), b = newId();
  assert.equal(ask({ action: 'get', pass: CODE, who: a }).counts, 'all');
  ask({ action: 'get', pass: CODE, who: a }); ask({ action: 'get', pass: CODE, who: b, name: 'Asha' });
  assert.deepEqual(who().map(x => x.name), ['', 'Asha']);
  ask({ action: 'get', pass: CODE, who: a, name: 'Ravi' }); ask({ action: 'get', pass: CODE, who: b, name: '' });
  assert.deepEqual(who().map(x => x.name), ['Ravi', '']);
  g.props['who:' + a] = JSON.stringify({ n: 'Ravi', f: 5, l: 5 }); g.kept.clear(); ask({ action: 'get', pass: CODE, who: a, name: 'Ravi' });
  assert.equal(who()[0].first, 5); assert.ok(Date.now() - who()[0].last < 5000);
  assert.deepEqual(Object.keys(who()[0]).sort(), ['first', 'last', 'name', 'publisher']); // the device number stays with the script
});
test('a publisher is counted and marked, also after having been a member', () => {
  const { ask, who } = setUp(), a = newId();
  ask({ action: 'get', pass: CODE, who: a, name: 'Asha' }); assert.equal(who()[0].publisher, false);
  ask({ action: 'get', pass: P, who: a, name: 'Asha' }); assert.deepEqual(who().map(x => [x.name, x.publisher]), [['Asha', true]]);
});
test('wrong passcodes and odd numbers are not counted, and members cannot read the count', () => {
  const { ask, who } = setUp();
  ask({ action: 'get', pass: 'nope', who: newId() });
  for (const w of [undefined, '', 'x', { a: 1 }, 'who:passcode']) assert.equal(ask({ action: 'get', pass: CODE, who: w }).ok, true);
  assert.equal(who().length, 0); assert.equal(ask({ action: 'who', pass: CODE }).error, 'not-allowed');
});
test('the count stops at its limit without stopping the songs', () => {
  const { g, ask, who } = setUp(); for (let i = 0; i < 2000; i++) g.props['who:' + i] = '{"n":"","f":1,"l":1}';
  assert.equal(ask({ action: 'get', pass: CODE, who: newId() }).ok, true); assert.equal(who().length, 2000);
});
test('the publisher reads totals, names by last use, and how many gave none', () => {
  const now = new Date(2026, 11, 31, 9).getTime(), ago = d => now - d * 864e5;
  const s = summary([{ name: 'Asha', last: ago(1), publisher: true }, { name: '', last: ago(0) }, { name: 'Ravi K', last: ago(9) }, { name: 'ravi k.', last: ago(0) }, { name: '', last: ago(40) }, { name: 'KP', last: ago(8) }], now);
  assert.equal(s.total, '3 people so far, 1 of them a publisher. 2 in the last 7 days, 1 today.'); assert.equal(s.rest, '2 devices that haven’t given a name yet');
  assert.deepEqual(s.people.slice(0, 2), [{ name: 'ravi k.', publisher: false, devices: 2, when: 'today' }, { name: 'Asha', publisher: true, devices: 1, when: 'yesterday' }]);
  assert.match(summary([{ name: '', last: ago(0) }], now).total, /^Nobody has given/);
  assert.equal(daysAgo(new Date(2026, 11, 30, 23, 59).getTime(), new Date(2026, 11, 31, 0, 1).getTime()), 1);
  assert.equal(when(ago(3), now), '3 days ago'); assert.match(summary([], now).total, /^Nobody/);
  for (const n of ['KP', 'k.p.', 'Dhanya', 'கீதா', 'गीता']) assert.ok(goodName(n), n); for (const n of ['', ' ', 'K', '12', '..', undefined]) assert.ok(!goodName(n), n);
  assert.equal(cleanName('  A\n<b>  sha ' + 'x'.repeat(50)).length <= 30, true);
});
