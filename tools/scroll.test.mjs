import test from 'node:test';
import assert from 'node:assert/strict';
import { linesAMinute, clock, LEVELS } from '../docs/scroll.js';
test('auto scroll speeds rise in even steps, and the time is easy to read', () => {
  assert.equal(linesAMinute(1), 4); assert.ok(linesAMinute(12) > 30 && linesAMinute(12) < 40); assert.ok(linesAMinute(LEVELS) > 150);
  assert.deepEqual([0, 5, 65, 599.6, -3].map(clock), ['0:00', '0:05', '1:05', '10:00', '0:00']);
});
