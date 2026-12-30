import test from 'node:test';
import assert from 'node:assert/strict';
import { plain, edit, withNote, carry, settle, diff, combine, videoLink, noteParts } from '../docs/edits.js';
const a = { id: '1', title: 'one', lyrics: 'l1\nl2\nl3\nl4\nl5', tamil: 'அ', tags: [], page: 3 }, b = { id: '2', title: 'two', lyrics: 'x', tags: [] };
test('an edit remembers the book, and undoing it leaves nothing behind', () => {
  const e = edit(a, { lyrics: 'l1\nL2\nl3\nl4\nl5', note: ' slow ' });
  assert.equal(e.note, 'slow'); assert.deepEqual(e.was, { lyrics: a.lyrics }); assert.deepEqual(plain(e), a);
  assert.deepEqual(withNote(edit(e, { lyrics: a.lyrics + '  \n' }), ''), a);
  assert.deepEqual(edit(edit(a, { title: 'x' }), { title: 'y' }).was, { title: 'one' }, 'the first original is kept');
});
test('a new book that left the song alone keeps the edit and note, and takes other changes', () => {
  const e = edit(a, { lyrics: 'mine', note: 'n' }), r = carry([{ ...a, tamil: 'ஆ', page: 9 }, b], [e, b]);
  assert.equal(r.clashes.length, 0); assert.equal(r.kept, 1);
  assert.deepEqual([r.songs[0].lyrics, r.songs[0].tamil, r.songs[0].page, r.songs[0].note], ['mine', 'ஆ', 9, 'n']);
});
test('an edit the book has now made itself is dropped', () => {
  const r = carry([{ ...a, title: 'fixed' }], [edit(a, { title: 'fixed' })]);
  assert.equal(r.clashes.length, 0); assert.equal(r.songs[0].was, undefined);
});
test('when both changed the same song the publisher chooses', () => {
  const newer = { ...a, lyrics: 'l1\nl2\nl3\nl4\nL5' }, r = carry([newer], [edit(a, { lyrics: 'L1\nl2\nl3\nl4\nl5', note: 'n' })]);
  assert.equal(r.clashes.length, 1); assert.equal(r.songs[0].note, 'n');
  const pick = c => settle(r.songs, r.clashes, new Map([['1', c]]))[0];
  assert.equal(pick('book').lyrics, newer.lyrics); assert.equal(pick('book').was, undefined);
  assert.equal(pick('mine').lyrics, 'L1\nl2\nl3\nl4\nl5'); assert.equal(pick('mine').was.lyrics, newer.lyrics);
  const p = r.clashes[0].parts[0], both = combine(p.was, p.mine, p.book);
  assert.equal(both, 'L1\nl2\nl3\nl4\nL5'); assert.equal(pick({ lyrics: both }).lyrics, both);
  assert.equal(carry([newer], [pick('mine')]).clashes.length, 0, 'the same question is not asked twice');
});
test('changes to the same line cannot be combined for you', () => {
  assert.equal(combine('a\nb\nc', 'a\nB\nc', 'a\nBB\nc'), null); assert.equal(combine('a\nb', 'a\nB', 'a\nB'), 'a\nB');
  assert.deepEqual(diff('a\nb\nc', 'a\nX\nc'), [{ from: 1, to: 2, cut: ['b'], add: ['X'] }]);
});
test('a song missing from the new book can be kept as a custom song; custom songs carry over', () => {
  const r = carry([b], [edit(a, { title: 'z' }), { id: 'n1', mine: true, title: 'own' }]);
  assert.ok(r.clashes[0].gone); assert.deepEqual(r.songs.map(s => s.id), ['2', 'n1']);
  const s = settle(r.songs, r.clashes, new Map([['1', 'mine']])).at(-1); assert.ok(s.mine); assert.equal(s.title, 'z'); assert.equal(s.was, undefined);
  assert.equal(settle(r.songs, r.clashes, new Map([['1', 'book']])).length, 2);
});
test('a YouTube link is tidied, added to a song, and carried into the next book', () => {
  for (const [a, b] of [['https://youtu.be/abc123?si=XyZ', 'https://youtu.be/abc123'], ['https://m.youtube.com/watch?v=abc123&feature=share', 'https://www.youtube.com/watch?v=abc123'], ['youtube.com/watch?v=a&t=90s', 'https://www.youtube.com/watch?v=a&t=90s'],
    ['Watch this: https://www.youtube.com/live/q1?si=2 nice', 'https://www.youtube.com/live/q1'], ['  ', ''], ['hello', null], ['https://evil.com/youtube.com/watch', null], ['https://notyoutube.com/watch?v=1', null], ['https://youtu.be/', null], ['javascript:alert(1)', null]]) assert.equal(videoLink(a), b, a);
  const v = { ...a, video: '' }, e = edit(v, { video: 'https://youtu.be/x' });
  assert.deepEqual(e.was, { video: '' }); assert.deepEqual(plain(e), v);
  assert.equal(carry([{ ...v, lyrics: 'new' }], [e]).songs[0].video, 'https://youtu.be/x');
  assert.equal(carry([{ ...v, video: 'https://youtu.be/y' }], [e]).clashes.length, 1, 'the new book has a different link');
  assert.deepEqual(edit(e, { video: '' }), v, 'taking it away leaves nothing behind');
});
test('links in a note can be tapped, and nothing else is changed', () => {
  const p = noteParts('Two tunes:\nfast https://youtu.be/a1?si=x\nslow (youtube.com/watch?v=b2), ok?');
  assert.deepEqual(p.map(x => x.href || x), ['Two tunes:\nfast ', 'https://youtu.be/a1', '\nslow (', 'https://www.youtube.com/watch?v=b2', '), ok?']);
  assert.deepEqual(p.filter(x => x.href).map(x => x.text), ['▶ YouTube link 1', '▶ YouTube link 2']);
  assert.equal(noteParts('https://youtu.be/a1')[0].text, '▶ Listen on YouTube');
  assert.deepEqual(noteParts('See https://example.com/x.')[1], { href: 'https://example.com/x', text: 'https://example.com/x', tube: false });
  for (const s of ['plain words', 'javascript:alert(1)', 'a@youtube.com/x', 'notyoutube.com/x', 'https://']) assert.deepEqual(noteParts(s), [s]);
});
