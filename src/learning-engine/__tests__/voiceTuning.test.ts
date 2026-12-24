import test from 'node:test';
import assert from 'node:assert/strict';
import { tuning, level } from '../../lib/voiceTuning';
test('Profile changes generated pitch and cadence without removing slow replay', () => {
  const m = tuning('meera', 1, 1, 0.9),
    a = tuning('arjun', 1, 1, 0.9);
  assert(m.pitch > a.pitch && m.wpm > a.wpm);
  assert(tuning('meera', 0.9, 0.9, 0.75).wpm < m.wpm);
  assert.equal(tuning('arjun', 1, 1, 0.75).rate, 0.75);
  assert.equal(tuning('meera', NaN, Infinity, 0.9).pitch, 1);
});
test('Offline reader limits peak gain and rejects silent or invalid output', () => {
  const x = new Float32Array(100);
  x[0] = 1;
  level(x, 0.3);
  assert(x[0] <= 0.881);
  assert.throws(() => level(new Float32Array(2), 0.1));
  assert.throws(() => level(new Float32Array([NaN]), 0.1));
});
