import test from 'node:test';
import assert from 'node:assert/strict';
import { newId } from '../docs/who.js';
import { placeOf, stateName } from '../docs/places.js';
import { fakeGoogle } from './fake-google.mjs';
const P = 'publisher-secret', CODE = 'kirtan2468';
const setUp = () => { const g = fakeGoogle(P), post = b => JSON.parse(g.post(b)); post({ action: 'passcode', pass: P, passcode: CODE }); return { g, use: (who, name, pass = CODE, place, more) => post({ action: 'get', pass, who, name, place, more }) }; };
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
  assert.deepEqual(g.sheet('People').slice(1).sort(), [['Asha', 'Member', '2026-12-30', '2027-01-05', 3, 2, '', '', '', ''], ['Krithika', 'Publisher', '2026-12-30', '2026-12-30', 1, 1, '', '', '', ''], ['Ravi', 'Member', '2027-01-05', '2027-01-05', 1, 1, '', '', '', '']]);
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
test('the hours are in the sheet, with the busiest times of day', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-30T18:05:00Z') });
  const { g, use } = setUp(), a = newId(), b = newId();
  use(a, 'Asha'); use(b, 'Ravi'); t.mock.timers.tick(20 * 60000); use(a, 'Asha'); g.run('makeUsageSheet');
  t.mock.timers.tick(50 * 60000); use(a, 'Asha'); at(t, '2026-12-31'); use(a, 'Asha'); g.run('makeUsageSheet'); g.run('makeUsageSheet');
  assert.deepEqual(g.sheet('Activity').slice(1).map(r => [r[0], r[1], r[4]]), [['2026-12-30', 'Asha', 18], ['2026-12-30', 'Ravi', 18], ['2026-12-30', 'Asha', 19], ['2026-12-31', 'Asha', 10]]);
  assert.deepEqual(g.sheet('Times of day').slice(1), [['10 AM to 11 AM', 1, 1], ['6 PM to 7 PM', 2, 2], ['7 PM to 8 PM', 1, 1]]);
  assert.equal(g.sheet('People')[1][4], 2); assert.equal(g.sheet('Months')[1][3], 3);
  for (let d = 1; d < 6; d++) { at(t, '2027-01-0' + d); use(a, 'Asha'); } assert.equal(Object.keys(JSON.parse(g.props['who:' + a]).h).length, 3);
});
test('a sheet made before hours were kept goes on working', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-31T23:00:00Z') });
  const { g, use } = setUp(), a = newId(), old = d => g.props['who:' + a] = JSON.stringify({ n: 'Asha', p: 0, f: Date.now(), l: Date.now(), d: { '2026-12': 1 << 30 } });
  old(); g.run('makeUsageSheet'); use(a, 'Asha'); g.run('makeUsageSheet');
  assert.deepEqual(g.sheet('Activity').slice(1).map(r => r[4]), ['', 23]); assert.equal(g.sheet('People')[1][4], 1);
  assert.deepEqual(g.sheet('Times of day').slice(1), [['11 PM to 12 AM', 1, 1]]);
});
test('places come from the clock setting', () => {
  for (const [zone, want] of Object.entries({ 'America/New_York': 'USA, Eastern time', 'America/Chicago': 'USA, Central time', 'America/Denver': 'USA, Mountain time', 'America/Los_Angeles': 'USA, Pacific time', 'America/Phoenix': 'USA, Arizona', 'America/Anchorage': 'USA, Alaska', 'Pacific/Honolulu': 'USA, Hawaii', 'America/Indiana/Indianapolis': 'USA, Eastern time', 'Asia/Kolkata': 'India', 'Asia/Calcutta': 'India', 'America/Toronto': 'Canada', 'Europe/London': 'United Kingdom', 'Asia/Singapore': 'Singapore', 'Asia/Dubai': 'United Arab Emirates', 'Australia/Sydney': 'Australia', UTC: '', 'Etc/GMT+5': '', '': '', nonsense: '' })) assert.equal(placeOf(zone), want, zone);
  assert.deepEqual(Intl.supportedValuesOf('timeZone').filter(z => !placeOf(z) && !/^(Etc|UTC)/.test(z)), []);
});
test('the sheet shows places, and the newest one for each person', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-30T18:05:00Z') });
  const { g, use } = setUp(), a = newId(); use(a, 'Asha', CODE, 'USA, Eastern time'); use(newId(), 'Ravi', CODE, 'India'); use(newId(), 'Old app'); use(newId(), 'Bad', CODE, '=IMPORTXML(1)');
  g.run('makeUsageSheet'); at(t, '2026-12-31'); use(a, 'Asha', CODE, 'India'); use(a, 'Asha'); g.run('makeUsageSheet');
  assert.deepEqual(g.sheet('Places').slice(1), [['India', 2, 2], ['IMPORTXML(1)', 1, 1], ['USA, Eastern time', 1, 1]]);
  assert.equal(g.sheet('People').find(r => r[0] === 'Asha')[6], 'India');
});
test('email, phone and state are optional, go only to the sheet, and can be changed or taken out', () => {
  const { g, use } = setUp(), a = newId(), row = () => g.sheet('People').find(r => r[0] === 'Asha').slice(7), set = more => { use(a, 'Asha', CODE, '', more); g.run('makeUsageSheet'); };
  use(a, 'Asha'); g.run('makeUsageSheet'); assert.deepEqual(row(), ['', '', '']);
  set({ email: 'a@x.org', phone: '+1 404 555 0100', state: 'Georgia' }); assert.deepEqual(row(), ['Georgia', 'a@x.org', '1 404 555 0100']); assert.deepEqual(g.sheet('States').slice(1), [['Georgia', 1]]);
  use(a, 'Asha'); g.run('makeUsageSheet'); assert.equal(row()[0], 'Georgia'); // an app that doesn't send them changes nothing
  assert.ok(!g.post({ action: 'who', pass: P }).includes('a@x.org')); assert.ok(!g.post({ action: 'get', pass: CODE }).includes('a@x.org'));
  set({ email: '=A1', phone: '', state: '' }); assert.deepEqual(row(), ['', 'A1', '']); set({ email: '', phone: '', state: '' }); assert.deepEqual(row(), ['', '', '']); assert.equal(g.sheet('States').length, 1);
});
test('one state however it is typed', () => {
  for (const [typed, want] of [['GA', 'Georgia'], [' ga ', 'Georgia'], ['G.A.', 'Georgia'], ['georgia', 'Georgia'], ['new  jersey', 'New Jersey'], ['NewJersey', 'New Jersey'], ['Tamil Nadu', 'Tamil Nadu'], ['NY', 'New York'], ['nyc', 'New York'], ['New York City', 'New York'], ['Washington, DC', 'District of Columbia'], ['Washington', 'Washington'], ['constructor', 'constructor'], ['', ''], [undefined, '']]) assert.equal(stateName(typed), want);
});
