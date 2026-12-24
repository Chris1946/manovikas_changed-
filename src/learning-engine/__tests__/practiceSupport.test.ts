import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  recommend,
  retrySupport,
  replaySpeed,
  type Outcome,
} from '../adaptations/practiceSupport';
function trial(override: Partial<Outcome> = {}): Outcome {
  return {
    step: 'Question 1',
    result: 'Correct',
    choices: 2,
    replays: 2,
    supports: ['two'],
    ms: 2000,
    ...override,
  };
}
function session(...entries: Outcome[]) {
  return {
    studentId: 'A',
    activityIds: ['X'],
    mode: 'HANDBOOK_PRACTICE',
    state: 'COMPLETED',
    startedAt: '2026-01-02',
    resumeState: { version: 2, entries },
  };
}
const s = session(trial());
test('A single lesson, other students, previews and cancelled sessions cannot trigger a recommendation', () => {
  for (const row of [
    { ...s, studentId: 'B' },
    { ...s, activityIds: ['Y'] },
    { ...s, state: 'CANCELLED' },
    { ...s, mode: 'PREVIEW' },
    { ...s, resumeState: null },
  ]) {
    const r = recommend([s, row], 'A', 'X');
    assert.equal(r.sessions, 1);
    assert.equal(r.choices, undefined);
    assert.equal(r.slow, false);
  }
});
test('Two completed lessons can suggest supports. Response time does not change these rules', () => {
  const r = recommend([s, session(trial({ ms: 60000 }))], 'A', 'X');
  assert.equal(r.choices, 2);
  assert.equal(r.slow, true);
  assert.equal(r.medianMs, 31000);
});
test('Modelled responses, skips and teacher entries cannot justify narrowing options', () => {
  for (const e of [
    trial({ supports: ['two', 'clue'] }),
    trial({ result: 'Skipped' }),
    trial({ step: 'M01A01-001' }),
  ])
    assert.equal(recommend([s, session(e)], 'A', 'X').choices, undefined);
});
test('Two first-try rounds can suggest three choices', () => {
  const row = session(
    trial({ supports: [] }),
    trial({ step: 'Question 2', supports: [] }),
  );
  assert.equal(recommend([row, row], 'A', 'X').choices, 3);
});
test('Retry steps and pace changes are bounded', () => {
  assert.equal(retrySupport(1, 3, false), 'two');
  assert.equal(retrySupport(1, 2, false), undefined);
  assert.equal(retrySupport(2, 2, false), 'clue');
  assert.equal(retrySupport(3, 2, true), undefined);
  assert.equal(replaySpeed(2, false, false), 0.9);
  assert.equal(replaySpeed(2, true, false), 0.75);
  assert.equal(replaySpeed(1, false, true), 0.75);
});
