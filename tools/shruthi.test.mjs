import test from 'node:test';
import assert from 'node:assert/strict';
import { drone, hertz, PITCHES, RATE } from '../docs/shruthi.js';
const strength = (x, f) => { let a = 0, b = 0; for (let i = 0; i < x.length; i++) { const w = 2 * Math.PI * f * i / RATE; a += x[i] * Math.cos(w); b += x[i] * Math.sin(w); } return Math.hypot(a, b) / x.length; };
test('the pitches are in tune', () => { assert.equal(hertz(PITCHES.indexOf('A')), 220); assert.ok(Math.abs(hertz(0) - 130.81) < .01); assert.ok(Math.abs(hertz(2) - 146.83) < .01); });
test('the drone holds Sa and Pa, or Sa and Ma, and goes round without a click', () => {
  for (const i of [0, 2, 11]) for (const first of ['Pa', 'Ma']) {
    const sa = hertz(i), x = drone(sa, first), pa = sa * 3 / 4, ma = sa * 2 / 3, off = strength(x, sa * 2 ** (1 / 12));
    assert.ok(strength(x, sa) > off * 8, 'Sa'); assert.ok(strength(x, first === 'Pa' ? pa : ma) > 4 * strength(x, first === 'Pa' ? ma : pa), first);
    let step = 0; for (let n = 1; n < x.length; n++) step = Math.max(step, Math.abs(x[n] - x[n - 1])); assert.ok(Math.abs(x[0] - x.at(-1)) <= step);
    assert.ok(Math.max(...Array.from({ length: 52 }, (_, k) => 1 / Math.hypot(...x.slice(k * 2400, k * 2400 + 2400)))) < .2, 'never falls silent');
  }
});
