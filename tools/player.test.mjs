import test from 'node:test';
import assert from 'node:assert/strict';
import { videoSpot, tunesOf, grab } from '../docs/player.js';
const ID = 'abcdefghi_-';
test('the video and its starting time are read from every kind of YouTube link', () => {
  for (const [u, start] of [[`https://youtu.be/${ID}`, 0], [`https://www.youtube.com/watch?v=${ID}&t=73s`, 73], [`https://youtu.be/${ID}?t=155`, 155], [`https://www.youtube.com/watch?v=${ID}#t=2m28s`, 148], [`https://www.youtube.com/watch?v=${ID}&t=1h2m3s`, 3723],
    [`https://www.youtube.com/shorts/${ID}`, 0], [`https://www.youtube.com/live/${ID}`, 0], [`https://www.youtube.com/embed/${ID}?si=Ab%3Fstart%3D61&end=90`, 61], [`https://www.youtube.com/watch?v=${ID}&list=PL12&index=2`, 0]]) assert.deepEqual(videoSpot(u), { id: ID, start }, u);
  for (const u of ['', 'nonsense', 'https://www.youtube.com/playlist?list=PL12', 'https://www.youtube.com/@someone', `https://youtu.be.evil.com/${ID}`, 'https://youtu.be/short', `https://youtu.be/${ID}"x`]) assert.equal(videoSpot(u), null, u);
});
test('tunes are the song link, then the links in its note, each once', () => {
  const b = 'BBBBBBBBBBB', t = tunesOf({ video: `https://youtu.be/${ID}`, note: `fast https://youtu.be/${ID}?si=q\nslow youtube.com/watch?v=${b}&t=5s, and https://example.com/x` });
  assert.deepEqual(t.map(x => [x.id, x.start]), [[ID, 0], [b, 5]]);
  assert.deepEqual(tunesOf({}), []);
});
test('a finger takes the nearer end of the part, or the place being played', () => {
  assert.equal(grab(-11, 0, 300), 'start'); assert.equal(grab(311, 0, 300), 'end'); assert.equal(grab(150, 0, 300), 'at');
  assert.equal(grab(12, 0, 300), 'at'); assert.equal(grab(95, 100, 105), 'start'); assert.equal(grab(110, 100, 105), 'end');
});
test('extra characters after the video number are ignored, as YouTube does', () => {
  assert.equal(videoSpot(`https://www.youtube.com/watch?v=${ID}8`).id, ID); assert.equal(tunesOf({ video: `https://www.youtube.com/watch?v=${ID}8` }).length, 1);
});
