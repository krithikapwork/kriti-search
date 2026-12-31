import test from 'node:test';
import assert from 'node:assert/strict';
import { newId } from '../docs/who.js';
import { fakeGoogle } from './fake-google.mjs';
const P = 'publisher-secret', CODE = 'kirtan2468';
const setUp = () => { const g = fakeGoogle(P), post = b => JSON.parse(g.post(b)); post({ action: 'passcode', pass: P, passcode: CODE }); return { g, post }; };

test('500 people with the app open for two hours stay far inside the daily limit of 50,000 looks', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-04-20T18:00:00Z') });
  const { g, post } = setUp(), people = Array.from({ length: 500 }, newId); post({ action: 'lists', pass: P, base: 0, data: [] }); g.used.looks = g.used.writes = 0;
  for (let i = 0; i < 24; i++) { for (const who of people) assert.equal(post({ action: 'get', pass: CODE, who, name: 'Asha', book: 0, lists: 0 }).ok, true); t.mock.timers.tick(5 * 60000); }
  console.log(`12,000 requests: ${g.used.looks} looks, ${g.used.writes} writes`);
  assert.ok(g.used.looks + g.used.writes < 5000);
});
test('a new passcode, song list or setting works at once, and the old passcode stops', () => {
  const { post } = setUp(), get = pass => post({ action: 'get', pass });
  assert.equal(get(CODE).listsVersion, 0); post({ action: 'lists', pass: P, base: 0, data: [] }); assert.equal(get(CODE).listsVersion, 1);
  post({ action: 'sees', pass: P, sees: 'all' }); assert.equal(get(CODE).sees, 'all');
  post({ action: 'passcode', pass: P, passcode: 'kirtan1357' }); assert.equal(get(CODE).error, 'wrong-code'); assert.equal(get('kirtan1357').ok, true); assert.equal(get('').error, 'wrong-code');
});
test('an out-of-date copy of the settings does not keep the new passcode out', () => {
  const { g, post } = setUp(); post({ action: 'get', pass: CODE }); g.props.passcode = 'kirtan1357';
  assert.equal(post({ action: 'get', pass: 'kirtan1357' }).ok, true); assert.equal(post({ action: 'get', pass: CODE }).error, 'wrong-code');
});
