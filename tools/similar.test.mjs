import test from 'node:test';
import assert from 'node:assert/strict';
import { closest, SAME, CLOSE } from '../docs/similar.js';
const book = [{ id: '1', title: 'one', lyrics: 'gopala gopala nanda bala sundara vadana\n\n01. brindavana sanchari muralidhari mukunda murari' }, { id: '2', title: 'two', lyrics: 'rama raghava ranadhira sita manohara\n\n01. dasharatha nandana danava bhanjana kodanda pani' }];
const part = async words => (await closest([{ words }], book))[0];
test('the same song is found with its verses moved, respaced and spelled another way', async () => {
  const c = await part('01. brindAvana sanjchAri muraLIdhAri mukundha murAri\n\ngOpAlagOpAla nandha bAla sundhara vadhana'); assert.equal(c.song.id, '1'); assert.ok(c.part >= SAME, String(c.part));
});
test('a different song is not', async () => {
  const c = await part('ambikE jagadambikE karuNAkari shankari pAhi mAm rakSha mAm'); assert.ok(!c || c.part < CLOSE, String(c?.part)); assert.equal(await part(''), null);
});
