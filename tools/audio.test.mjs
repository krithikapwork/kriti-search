import test from 'node:test';
import assert from 'node:assert/strict';
import { driveFile, audioId, audioLink, copyAudio, noteParts, videoLink } from '../docs/edits.js';
import { tunesOf } from '../docs/player.js';
import { withAudio } from '../docs/groups.js';
import { fakeGoogle } from './fake-google.mjs';
const ID = '1AbC_dEf-GhIjKlMnOp';
test('a Drive file is known from each kind of link, and folders and documents are not files', () => {
  for (const u of [`https://drive.google.com/file/d/${ID}/view?usp=sharing`, `https://drive.google.com/open?id=${ID}&usp=drive_fs`, `https://drive.google.com/uc?export=download&id=${ID}`, `https://drive.google.com/file/u/1/d/${ID}/edit`]) assert.deepEqual(driveFile(u), { id: ID, key: '' }, u);
  assert.equal(driveFile(`https://drive.google.com/file/d/${ID}/view?resourcekey=0-xyz&usp=x`).key, '0-xyz');
  for (const u of ['', `https://drive.google.com/drive/folders/${ID}`, `https://docs.google.com/document/d/${ID}/edit`, `https://drive.google.com.evil.com/file/d/${ID}/view`]) assert.equal(driveFile(u), null, u);
  assert.equal(audioId(audioLink(ID)), ID); assert.equal(audioId(`https://drive.google.com/file/d/${ID}/view`), ''); assert.equal(videoLink(audioLink(ID)), null);
});
test('recordings in a note are copied once and play beside YouTube ones; other Drive links stay links', async () => {
  const other = 'zzzzzzzzzzzz', asked = [];
  const note = await copyAudio(`Slow https://drive.google.com/file/d/${ID}/view?usp=sharing, words https://drive.google.com/file/d/${other}/view and https://youtu.be/abcdefghi_-`, async f => { asked.push(f.id); return f.id === ID ? 'copy-1234567' : ''; });
  assert.deepEqual(asked, [ID, other]); assert.ok(note.startsWith(`Slow ${audioLink('copy-1234567')}, words https://drive.google.com/file/d/${other}/view and`));
  assert.deepEqual(tunesOf({ note }).map(t => [t.id, !!t.sound]), [['copy-1234567', true], ['abcdefghi_-', false]]);
  assert.deepEqual(noteParts(note).filter(p => p.href).map(p => !!p.audio), [true, false, false]);
  asked.length = 0; assert.equal(await copyAudio(audioLink('copy-1234567'), async f => { asked.push(f); }), audioLink('copy-1234567')); assert.equal(asked.length, 0);
  assert.ok(withAudio({ video: audioLink(ID) })); assert.ok(withAudio({ note })); assert.ok(!withAudio({ note: `https://drive.google.com/file/d/${ID}/view` }));
});
test('the script copies a recording for the publisher and sends out only its own copies', () => {
  const g = fakeGoogle(), ask = b => JSON.parse(g.post(b)), P = 'publisher-secret', M = 'kirtan1234', bytes = Buffer.alloc(9e6, 7);
  ask({ action: 'passcode', pass: P, passcode: M });
  const f = (id, x) => { g.files[id] = { name: 'Tune.m4a', mime: 'audio/x-m4a', bytes, ...x }; };
  f('recording-1'); f('private-file', { locked: true }); f('a-pdf-file', { name: 'x.pdf', mime: 'application/pdf' }); f('a-video-file', { name: 'x.mp4', mime: 'video/mp4' }); f('a-big-file', { bytes: { length: 26e6 } }); f('unnamed-kind', { name: 'a.MP3', mime: 'application/octet-stream' });
  const add = (id, pass = P) => ask({ action: 'audio-add', pass, id });
  assert.equal(add('recording-1', M).error, 'not-allowed'); assert.equal(add('recording-1', 'nonsense').error, 'wrong-code');
  assert.equal(add('private-file').error, 'no-file'); assert.equal(add('no-such-file').error, 'no-file'); assert.equal(add('a-pdf-file').error, 'not-audio'); assert.equal(add('a-video-file').error, 'not-audio'); assert.equal(add('a-big-file').error, 'big-audio'); assert.ok(add('unnamed-kind').ok);
  const { id } = add('recording-1'); assert.notEqual(id, 'recording-1'); assert.equal(add('recording-1').id, id); assert.equal(add(id).id, id);
  const get = (id, part, pass = M) => ask({ action: 'audio', pass, id, part });
  const a = get(id, 0), b = get(id, 1); assert.equal(a.parts, 2); assert.equal(a.type, 'audio/mp4'); assert.ok(Buffer.concat([Buffer.from(a.data, 'base64'), Buffer.from(b.data, 'base64')]).equals(bytes));
  // Never any other file in the account, not even the songbook or the original.
  for (const x of ['recording-1', 'private-file', 'toString', '', g.props.listsFile]) assert.equal(get(x, 0).error, 'no-audio');
  assert.equal(get(id, 0, 'nonsense').error, 'wrong-code');
  g.files[id].trashed = true; assert.equal(get(id, 0).error, 'no-audio'); const again = add('recording-1').id; assert.notEqual(again, id); assert.ok(get(again, 0).ok);
});
