import test from 'node:test';
import assert from 'node:assert/strict';
import { tamil, devanagari } from '../docs/scripts.js';
import { TAMIL, DEVANAGARI } from '../docs/glyphs.js';
import { addScripts } from '../docs/book.js';
import { romanise, sound, words } from '../docs/search.js';

test('mislabelled letters are put right', () => {
  assert.equal([79, 93, 94, 95].map(g => TAMIL.get(g)).join(' '), 'ர ெ ே ை');
  assert.equal([524, 531, 960, 1023].map(g => DEVANAGARI.get(g)).join(' '), 'द भ द्व न्न');
});
test('Tamil vowel signs go after their letter', () => {
  for (const [drawn, right] of [['ைக', 'கை'], ['ெபாருள்', 'பொருள்'], ['ேகாவிந்த', 'கோவிந்த'], ['ெகௌரி', 'கௌரி'], ['ேகா₃பால', 'கோ₃பால']]) assert.equal(tamil(drawn).normalize('NFC'), right.normalize('NFC'));
});
test('Devanagari i goes after its letters and the r hook before', () => {
  assert.equal(devanagari('गोिवन्द'), 'गोविन्द');
  assert.equal(devanagari('भिक्त'), 'भक्ति');
  assert.equal(devanagari('कीत\ue000न'), 'कीर्तन');
});
test('Tamil and Devanagari letters find the English spelling', () => {
  const same = (a, b) => assert.equal(words(romanise(a)).map(sound).join(' '), words(b).map(sound).join(' '), a);
  same('கண்ணன்', 'kaNNan'); same('என்று', 'enDru'); same('போற்றி', 'pOTri'); same('கேஶவ', 'kEshava'); same('ப்ருந்தாவன', 'brindAvana');
  same('गोविन्द', 'gOvinda'); same('कृष्ण', 'kriShNa'); same('வருகின்றான்', 'varuginDrAn');
});
test('second book is matched by song number', () => {
  const b = addScripts({ edition: 'x', songs: [{ id: '1', lyrics: 'a' }, { id: '2', lyrics: 'b' }] }, new Map([['2', { tamil: 'த', sanskrit: '' }], ['9', { tamil: 'ப', sanskrit: '' }]]), '18-Jun-2026');
  assert.equal(b.scripts, '18-Jun-2026'); assert.equal(b.songs[0].tamil, undefined); assert.equal(b.songs[1].tamil, 'த');
});

test('English beside Tamil keeps its own lines, and gets the verse arrows', async () => {
  // Pages laid out like the master PDF's: two columns whose lines are not level with each other, and a few verses a page.
  const { parseScripts } = await import('../docs/master/scripts.js'), { collection } = await import('../docs/master/book.js'), { indexed } = await import('../docs/verses.js');
  const names = ['beginText', 'setFont', 'setTextMatrix', 'showText', 'save', 'restore', 'transform', 'moveText', 'setLeading', 'setLeadingMoveText', 'nextLine', 'setCharSpacing', 'setWordSpacing', 'setHScale'], OPS = Object.fromEntries(names.map((n, i) => [n, i + 1]));
  const page = first => { const fn = [], args = [], put = (font, size, x, y, glyphs) => { fn.push(OPS.beginText, OPS.setFont, OPS.setTextMatrix, OPS.showText); args.push([], [font, size], [[1, 0, 0, 1, x, y]], [glyphs]); }, say = t => [...t].map(c => ({ unicode: c, originalCharCode: 0, width: 400, isSpace: c === ' ' }));
    let top = 700; if (first === 1) { put('bold', 16, 14, 720, say('Title: long song (77)')); put('bold', 11, 14, 704, say('Language: Tamil')); top = 680; }
    for (let v = 0; v < 3; v++) for (let l = 0; l < 8; l++) { const n = l ? '' : `${first + v}. `; put('Latha', 11, 15, top - (v * 9 + l) * 15.7, [...say(n), { unicode: '?', originalCharCode: 66, width: 900 }]); put('plain', 11, 366, top - (v * 9 + l) * 14.3, say(`${n}line of words`)); }
    return { getOperatorList: async () => ({ fnArray: fn, argsArray: args }), getAnnotations: async () => [], cleanup() {}, commonObjs: { get: k => ({ name: k === 'Latha' ? 'ABCDEE+Latha' : 'ABCDEE+Calibri', composite: k === 'Latha' }) } }; };
  const { titles } = await parseScripts({ numPages: 4, getPage: async p => page(p * 3 - 2) }, OPS), [song] = collection(titles);
  for (const k of ['lyrics', 'tamil']) { const got = indexed(song[k]); assert.equal(got.length, 12, k); assert.ok(got.every(v => v.to - v.from === 7), k); }
});

test('Sanskrit Text is known by either spelling of its name', async () => {
  const { DEVANAGARI } = await import('../docs/master/scripts.js'), src = (await import('node:fs')).readFileSync(new URL('../docs/master/scripts.js', import.meta.url), 'utf8');
  assert.match(src, /Sanskrit \?Text/); assert.equal(DEVANAGARI.get(555), 'ि'); assert.equal(DEVANAGARI.get(1562), 'ग्ग'); assert.equal(DEVANAGARI.get(1330), 'ळ्');
});
