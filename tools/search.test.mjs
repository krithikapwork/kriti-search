import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeGroups, findGroups } from '../docs/groups.js';
import { prepare, search } from '../docs/search.js';
const file = new URL('../private/songs.json', import.meta.url);
if (!fs.existsSync(file)) { console.error('Run "npm run build -- <book.pdf>" first.'); process.exit(1); }
const ix = prepare(JSON.parse(fs.readFileSync(file)));
const top = q => search(ix, q).hits[0]?.s;
const cases = { 'enna solli alaithal varuvano kannan': '800', 'என்ன சொல்லி அழைத்தால்': '800', 'kuzhalosaiyil en kuralosai': '800', 'andhi neram nathi theeram': '555', '912': '912' };
for (const [q, id] of Object.entries(cases)) test(q, () => assert.equal(top(q)?.id, id));
test('misspelt', () => assert.match(top('vishnu sahasranamam').title, /sahasranAma/));
test('page', () => assert.ok(search(ix, 'page 1020').hits.every(h => h.s.page === 1020)));
test('ragam beats stray lyrics', () => assert.equal(top('desh').ragam.split(/\W/)[0], 'Desh'));
test('every song finds itself by lower-case title', () => {
  const miss = ix.rows.filter(({ s }) => !search(ix, s.title.toLowerCase()).hits.slice(0, 5).some(h => h.s.id === s.id)).map(r => r.s.title);
  assert.deepEqual(miss, []);
});
const groups = makeGroups(ix.rows.map(r => r.s));
const opens = { 'utsavam kirtanai': 'Utsavam (all)', 'uthsavam': 'Utsavam (all)', 'canto 10 songs': 'Canto 10', '10th canto': 'Canto 10', 'kalayamam songs': 'Kalyanam (all)', 'andal kalyanam': 'Andal Kalyanam', 'nithya utsavam': 'Nithyothsava', 'pancha stuti': 'Pancha Stuthi', 'desh ragam': 'Desh', 'hindi songs': 'Hindi', 'jayadevar songs': 'Sri Jayadevar', 'krishna songs': 'Krishna', 'songs by ranganna': 'Sri Ranganna' };
for (const [q, name] of Object.entries(opens)) test('group: ' + q, () => assert.equal(findGroups(groups, q).open?.name, name));
for (const q of ['govinda', 'krsna', 'enna solli alaithal', 'radha ramana', 'ennai marandum sendriduvan']) test('not a group: ' + q, () => assert.equal(findGroups(groups, q).open, null));

test('songs with a YouTube link are a group of their own', async () => {
  const { makeGroups, findGroups, hasVideo } = await import('../docs/groups.js');
  const mk = (id, video) => ({ id, video, title: id, tags: [], index: '', ragam: 'Kalyani', deity: '', composer: '', language: '' });
  const g = makeGroups([mk('1', 'https://youtu.be/abc'), mk('2', ''), mk('3', 'https://www.youtube.com/watch?v=x'), mk('4', 'javascript:alert(1)'), mk('5')]);
  for (const q of ['youtube', 'youtube songs', 'songs with youtube link', 'videos']) assert.deepEqual([...findGroups(g, q).open.songs], ['1', '3'], q);
  assert.equal(hasVideo({ video: 'https://youtu.be.evil.com/' }), false);
});
