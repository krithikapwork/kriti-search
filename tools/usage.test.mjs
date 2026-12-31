import test from 'node:test';
import assert from 'node:assert/strict';
import { newId } from '../docs/who.js';
import { fakeGoogle } from './fake-google.mjs';
const P = 'publisher-secret', CODE = 'kirtan2468';
const setUp = () => { const g = fakeGoogle(P), post = b => JSON.parse(g.post(b)); post({ action: 'passcode', pass: P, passcode: CODE }); return { g, use: (who, name, pass = CODE) => post({ action: 'get', pass, who, name }) }; };
const at = (t, day) => t.mock.timers.setTime(Date.parse(day + 'T10:00:00Z'));

test('the usage sheet has every day, each person and each month', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-30T10:00:00Z') });
  const { g, use } = setUp(), a = newId(), a2 = newId(), b = newId();
  use(a, 'Asha'); use(b, 'Krithika', P); at(t, '2026-12-31'); use(a, 'Asha'); use(a2, 'asha'); use(a, 'Asha');
  g.run('makeUsageSheet');
  assert.deepEqual(g.sheet('Activity').map(r => r.slice(0, 3)), [['Date', 'Name', 'Role'], ['2026-12-30', 'Asha', 'Member'], ['2026-12-30', 'Krithika', 'Publisher'], ['2026-12-31', 'Asha', 'Member'], ['2026-12-31', 'asha', 'Member']]);
  at(t, '2027-01-05'); use(a, 'Asha'); use(newId(), 'Ravi');
  g.run('makeUsageSheet'); g.run('makeUsageSheet');
  assert.equal(g.sheet('Activity').length, 7); assert.equal(g.triggers.length, 1);
  assert.deepEqual(g.sheet('People').slice(1).sort(), [['Asha', 'Member', '2026-12-30', '2027-01-05', 3, 2], ['Krithika', 'Publisher', '2026-12-30', '2026-12-30', 1, 1], ['Ravi', 'Member', '2027-01-05', '2027-01-05', 1, 1]]);
  assert.deepEqual(g.sheet('Months').slice(1), [['2027-01-01', 2, 1, 2], ['2026-12-01', 2, 2, 3]]);
  const file = g.files[g.props.usageFile]; assert.equal(file.name, 'Kriti Search usage'); assert.equal(file.folder, g.props.folder);
});
test('the past stays in the sheet, and only recent months stay in the script', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-01-31T10:00:00Z') });
  const { g, use } = setUp(), a = newId();
  for (const d of ['2026-01-31', '2026-02-28', '2026-03-01', '2026-04-01', '2026-05-01', '2026-06-01']) { at(t, d); use(a, 'Asha'); g.run('makeUsageSheet'); }
  assert.equal(g.sheet('Activity').length, 7); assert.deepEqual(Object.keys(JSON.parse(g.props['who:' + a]).d), ['2026-03', '2026-04', '2026-05', '2026-06']);
  delete g.props['who:' + a]; g.run('makeUsageSheet'); assert.equal(g.sheet('People')[1][4], 6);
});
test('devices counted by the last script are carried over, and a day that turns within the hour counts', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-31T23:50:00Z') });
  const { g, use } = setUp(), a = newId();
  g.props['who:' + a] = JSON.stringify({ n: 'Asha', p: 0, f: Date.parse('2026-12-29T10:00:00Z'), l: Date.now() });
  t.mock.timers.tick(20 * 60000); use(a, 'Asha'); g.run('makeUsageSheet');
  assert.deepEqual(g.sheet('Activity').slice(1).map(r => r[0]), ['2026-12-29', '2026-12-31', '2027-01-01']);
});
test('a name cannot be a formula, and a sheet in the bin is replaced', t => {
  const { g, use } = setUp(); use(newId(), '=HYPERLINK("x")'); use(newId(), '+Asha'); use(newId(), ''); use(newId(), 'கீதா'); g.run('makeUsageSheet');
  assert.deepEqual(g.sheet('Activity').slice(1).map(r => r[1]).sort(), ['(no name)', 'Asha', 'HYPERLINK("x")', 'கீதா']);
  const old = g.props.usageFile; g.files[old].trashed = true; g.run('makeUsageSheet'); assert.notEqual(g.props.usageFile, old); assert.equal(g.sheet('Activity').length, 5);
});
test('a folder and sheet with the old name get the new one, but a name you chose stays', () => {
  const { g } = setUp(), renames = g.folders; g.run('makeUsageSheet'); const id = g.props.folder;
  renames[id] = 'Kirtan App'; g.files[g.props.usageFile].name = 'Kirtan App usage'; g.run('makeUsageSheet');
  assert.equal(renames[id], 'Kriti Search App'); assert.equal(g.files[g.props.usageFile].name, 'Kriti Search usage');
  renames[id] = 'Mine'; g.run('makeUsageSheet'); assert.equal(renames[id], 'Mine');
});
