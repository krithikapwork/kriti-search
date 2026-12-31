import test from 'node:test';
import assert from 'node:assert/strict';
import { getPatiently } from '../docs/group.js';
const answers = list => { let n = 0; globalThis.fetch = async () => ({ json: async () => { const a = list[Math.min(n++, list.length - 1)]; if (!a) throw new Error('a web page, not JSON'); return a; } }); return () => n; };
const none = async () => {};

test('signing in asks again when Google is busy', async () => {
  const asked = answers([null, { ok: false, error: 'script-failed' }, { ok: true, role: 'user' }]);
  assert.equal((await getPatiently('1234', {}, none)).role, 'user'); assert.equal(asked(), 3);
});
test('a wrong passcode is not tried again', async () => {
  const asked = answers([{ ok: false, error: 'wrong-code' }]);
  await assert.rejects(getPatiently('1234', {}, none), { code: 'wrong-code' }); assert.equal(asked(), 1);
});
test('it gives up in the end', async () => {
  const asked = answers([null]);
  await assert.rejects(getPatiently('1234', {}, none), { code: 'offline' }); assert.equal(asked(), 6);
});
