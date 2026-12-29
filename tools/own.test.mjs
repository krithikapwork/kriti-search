import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSong, put, keepMine, newSongId, isPhoto, tooMany } from '../docs/own.js';
import { prepare, search } from '../docs/search.js';
import { makeGroups } from '../docs/groups.js';
const pdf = { id: '1', title: 'enna solli', lyrics: 'enna solli', ragam: '', deity: '', composer: '', language: '', tags: [], index: '', page: 5 };
test('an added song can be searched, in any letters, and has its own group', () => {
  const s = makeSong(newSongId(), { title: ' Test keerthanai ', lyrics: '\nகண்ணன் வருகின்றான்  \r\n\n' });
  assert.equal(s.title, 'Test keerthanai'); assert.equal(s.lyrics, 'கண்ணன் வருகின்றான்');
  const songs = put([pdf], s);
  assert.equal(search(prepare(songs), 'kaNNan varuginDrAn').hits[0].s.id, s.id);
  assert.deepEqual([...makeGroups(songs).all.find(g => g.name === 'Custom songs').songs], [s.id]);
});
test('a photo-only song is found by its title', () => {
  assert.equal(search(prepare([pdf, makeSong('n1', { title: 'mangalam', photos: ['x'] })]), 'mangalam').hits[0].s.id, 'n1');
});
test('saving again replaces, and a new PDF keeps added songs', () => {
  const a = makeSong('n1', { title: 'a', lyrics: 'a' }), b = makeSong('n1', { title: 'b', lyrics: 'b' });
  assert.deepEqual(put(put([pdf], a), b).map(s => s.title), ['enna solli', 'b']);
  assert.deepEqual(keepMine([{ ...pdf, title: 'newer' }], [pdf, a]).map(s => s.title), ['newer', 'a']);
  assert.deepEqual(keepMine([pdf, a], [pdf]).map(s => s.id), ['1'], 'one deleted elsewhere stays deleted');
});
test('only real pictures are shown, and the book has a photo limit', () => {
  assert.ok(isPhoto('data:image/jpeg;base64,AAAA')); assert.ok(!isPhoto('https://example.com/x.jpg'));
  assert.ok(tooMany([{ photos: ['x'.repeat(25e6)] }])); assert.ok(!tooMany([pdf]));
});
