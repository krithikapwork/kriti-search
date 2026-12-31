import test from 'node:test';import assert from 'node:assert/strict';
import { compare, choose, asNew, fill, missing, take } from '../docs/compare.js';
import { mixed } from '../docs/scripts.js';import { carry, edit } from '../docs/edits.js';
const s = (id, title, lyrics, more) => ({ id, title, lyrics, page: 1, ragam: '', ...more });
const ids = a => a.map(x => x.id), pick = (added = [], changed = [], removed = [], scripts = []) => ({ scripts: new Set(scripts), added: new Set(added), changed: new Set(changed), removed: new Set(removed) });
test('new, changed and left-out songs', () => {
  const old = [s('1', 'A', 'one two'), s('2', 'B', 'three'), s('3', 'C', 'four'), s('4', 'D', 'five'), s('5', 'E', 'six'), s('m', 'Mine', 'x', { mine: true })];
  const d = compare(old, [s('1', 'A', 'one  two\n'), s('2', 'B', 'three x', { ragam: 'mOhanam' }), s('4', 'D', 'five', { page: 9 }), s('5', 'E', 'six', { tamil: 'ஆறு' }), s('7', 'G', 'new')]);
  assert.deepEqual([ids(d.added), d.changed.map(c => [c.id, c.parts.map(p => p.k)]), ids(d.removed), d.pages, ids(d.scripts), d.others], [['7'], [['2', ['lyrics', 'ragam']]], ['3'], 1, ['5'], 0]);
});
test('the publisher’s own edits aren’t shown as changes in the book', () => {
  const mine = edit(s('1', 'A', 'one'), { lyrics: 'ONE' }); assert.equal(mine.was.lyrics, 'one'); assert.equal(compare([mine], [s('1', 'A', 'one')]).changed.length, 0);
});
test('a different book is noticed', () => {
  assert.equal(compare([s('1', 'rAma nAma', 'alpha beta gamma')], [s('1', 'krishNa gIta', 'delta epsilon zeta')]).others, 1);
  assert.equal(compare([s('1', 'rAma nAma', 'alpha beta gamma')], [s('1', 'rAma nAmam', 'alpha beta gamma delta')]).others, 0);
});
test('the same words under another number aren’t new, and the old number stays', () => {
  const old = [s('1', 'A', 'one two'), s('2', 'B', 'x')], next = [s('8', 'A', 'One  two'), s('9', 'a', 'other words')], d = compare(old, next);
  assert.deepEqual([d.same, ids(d.added), d.added[0].namesake, ids(d.removed)], [1, ['9'], true, ['2']]);
  assert.deepEqual(ids(choose(old, next, d, pick(['9']), true)), ['1', '2', '9']);
});
test('dates of editions', () => {
  for (const [a, b, want] of [['18-Jun-2026', '18-Jun-2026', true], ['2-Jul-2026', '18-Jun-2026', true], ['18-Jun-2025', '1-Jan-2026', false], ['31-Dec-2025', '1-Jan-2026', false], ['', '1-Jan-2026', false], ['1 January 2027', '31-Dec-2026', true]]) assert.equal(asNew(a, b), want, a + ' ' + b);
});
const OLD = [s('1', 'A', 'one'), s('2', 'B', 'two'), s('3', 'C', 'three'), s('4', 'D', 'four')], PDF = [s('1', 'A', 'one', { page: 11 }), s('2', 'B', 'two!', { page: 12 }), s('3', 'C', 'three!', { page: 13 }), s('5', 'E', 'five', { page: 15 }), s('6', 'F', 'six', { page: 16 })];
const brief = a => a.map(x => [x.id, x.lyrics, x.page, !!x.kept]);
test('from an older PDF, only what is ticked is taken', () => {
  const d = compare(OLD, PDF);
  assert.deepEqual(brief(choose(OLD, PDF, d, pick(['5'], ['3']), false)), [['1', 'one', 1, false], ['2', 'two', 1, false], ['3', 'three!', 1, false], ['4', 'four', 1, false], ['5', 'five', 0, true]]);
  assert.deepEqual(choose(OLD, PDF, d, pick(), false), OLD);
});
test('a newer PDF becomes the book, except what isn’t ticked', () => {
  const d = compare(OLD, PDF);
  assert.deepEqual(brief(choose(OLD, PDF, d, pick(['5'], ['3']), true)), [['1', 'one', 11, false], ['2', 'two', 12, false], ['3', 'three!', 13, false], ['4', 'four', 0, true], ['5', 'five', 15, false]]);
  assert.deepEqual(ids(choose(OLD, PDF, d, pick([], [], ['4']), true)), ['1', '2', '3']);
});
test('edits come along; a question only comes where an update touches the same part', () => {
  const mine = [OLD[0], edit(OLD[1], { lyrics: 'TWO' }), { ...edit(OLD[3], { lyrics: 'FOUR' }), note: 'slow' }, s('m', 'Mine', 'x', { mine: true })], d = compare(mine, PDF);
  const no = carry(choose(mine, PDF, d, pick(), true), mine); assert.equal(no.clashes.length, 0); assert.deepEqual(no.songs.map(x => [x.id, x.lyrics, x.note]), [['1', 'one', undefined], ['2', 'TWO', undefined], ['4', 'FOUR', 'slow'], ['m', 'x', undefined]]);
  assert.deepEqual(ids(carry(choose(mine, PDF, d, pick([], ['2']), true), mine).clashes), ['2']);
});
test('a kept song is still there after later books, and a book that has it takes over', () => {
  const kept = { ...s('9', 'K', 'nine', { page: 0 }), kept: true, note: 'slow' }, d = compare([kept], [s('1', 'A', 'one')]);
  assert.deepEqual(ids(carry(choose([kept], [s('1', 'A', 'one')], d, pick(['1']), true), [kept]).songs), ['9', '1']);
  const has = [s('9', 'K', 'nine', { page: 5 })], got = carry(choose([kept], has, compare([kept], has), pick(), true), [kept]).songs[0]; assert.deepEqual([got.page, got.kept, got.note], [5, undefined, 'slow']);
});
test('an English PDF doesn’t take away Tamil or Sanskrit words', () => {
  const old = [s('1', 'A', 'one', { tamil: 'ஒன்று' })]; assert.equal(fill(old, [s('1', 'A', 'one')])[0].tamil, 'ஒன்று'); assert.equal(compare(old, fill(old, [s('1', 'A', 'one')])).changed.length, 0);
  assert.equal(fill(old, [s('1', 'A', 'one', { tamil: 'புதிது' })])[0].tamil, 'புதிது');
});
test('spaces alone aren’t a change', () => {
  const d = compare([s('1', 'nI dAnE', 'a b\n\n c', { tamil: 'நீ தானே' })], [s('1', 'nIdAnE', 'ab c', { tamil: 'நீதானே' })]); assert.deepEqual([d.changed.length, d.added.length, d.removed.length], [0, 0, 0]);
});
test('a Tamil PDF is dated against the last Tamil PDF', () => { assert.equal(asNew('22-May-2026', '18-Jun-2026'), false); assert.equal(asNew('22-May-2026', ''), true); assert.equal(asNew('', ''), false); });
test('Tamil and Sanskrit words are only added to the songs that are ticked', () => {
  const old = [s('1', 'A', 'one'), s('2', 'B', 'two', { tamil: 'இரண்டு', sanskrit: '' })], next = [s('1', 'A', 'one', { tamil: 'ஒன்று' }), s('2', 'B', 'two', { tamil: 'இரண்டு', sanskrit: 'द्वे' })], d = compare(old, next);
  assert.deepEqual(ids(d.scripts), ['1', '2']); assert.deepEqual(choose(old, next, d, pick(), false), old);
  for (const newer of [true, false]) assert.deepEqual(choose(old, next, d, pick([], [], [], ['1']), newer).map(x => [x.tamil || '', x.sanskrit || '']), [['ஒன்று', ''], ['இரண்டு', '']]);
});
test('songs in a Tamil PDF that the book lacks are listed once, by number or by name', () => {
  const have = [s('1', 'rAma rAma', 'x'), s('2', 'B', 'y')];
  assert.deepEqual(missing([{ id: '1', title: 'renamed' }, { id: '9', title: 'New' }, { id: '9', title: 'New' }, { id: '', title: 'RAma  rAma' }, { id: '', title: 'Other' }, { id: '', title: '' }], have).map(x => x.title), ['New', 'Other']);
  assert.deepEqual(missing(undefined, have), []);
});
test('a book with English beside the Tamil is not taken for the Tamil and Sanskrit one', () => {
  const book = f => new Map([1, 2, 3].map(i => [String(i), f])), ta = 'ராம ராம';
  assert.equal(mixed(book({ tamil: ta, sanskrit: 'राम राम' })), false); assert.equal(mixed(book({ tamil: ta, sanskrit: 'rAma rAma' })), true); assert.equal(mixed(book({ tamil: ta + ' rAma rAma', sanskrit: '' })), true);
});
test('a song picked from another collection stays when the next book is published', () => {
  const p = take({ id: '9', title: 'New', page: 1895, language: 'Kannada', words: 'rAgam: x\n\n\n a  b \n01. c\n d' });
  assert.equal(p.lyrics, 'rAgam: x\n\na b\n\n01. c\nd'); assert.deepEqual([p.page, p.kept, p.language], [0, true, 'Kannada']);
  const old = [s('1', 'A', 'one'), p], next = [s('1', 'A', 'one')], d = compare(old, next);
  assert.deepEqual(choose(old, next, d, pick(), true).map(x => x.id), ['1', '9']);
});
