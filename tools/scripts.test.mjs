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
