import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PITCHES, LENGTH, loopFor } from '../docs/shruthi.js';
test('every pitch has its loop, shifted by a semitone at most, and is in tune', () => {
  const base = { cs: 1, e: 4, g: 7, as: 10 };
  PITCHES.forEach((p, i) => { for (const first of ['Pa', 'Ma']) {
    const { name, speed } = loopFor(i, first), [f, b] = name.split('-'); assert.equal(f, first.toLowerCase()); assert.ok(LENGTH[name] > 20);
    assert.ok(Math.abs(base[b] + 12 * Math.log2(speed) - i) < 1e-9); assert.ok(Math.abs(base[b] - i) <= 1);
    assert.ok(fs.statSync(new URL(`../docs/tambura/${name}.mp3`, import.meta.url)).size > 1e5);
  } });
});
