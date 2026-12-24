import test from 'node:test';
import assert from 'node:assert/strict';
import { stimulusEventToRef, stimulusEventsToRefs } from '../vision/stimulusSync';
import type { StimulusEvent } from '../types/StimulusEvent';

function event(overrides: Partial<StimulusEvent>): StimulusEvent {
  return {
    id: 'stim-1',
    studentId: 'S-1',
    sessionId: 'sess-1',
    type: 'NARRATION',
    language: 'ml',
    content: {},
    presentedAt: '2026-12-21T09:00:01.000Z',
    ...overrides,
  };
}

test('stimulusEventToRef converts ISO presentedAt to epoch ms and preserves ids/type', () => {
  const ref = stimulusEventToRef(event({ id: 'st-9', type: 'COLOUR', presentedAt: '2026-12-21T09:00:01.000Z' }));
  assert.ok(ref);
  assert.equal(ref.stimulusId, 'st-9');
  assert.equal(ref.stimulusType, 'COLOUR');
  assert.equal(ref.timestamp, Date.parse('2026-12-21T09:00:01.000Z'));
});

test('stimulusEventsToRefs skips events with unparseable timestamps and sorts refs by timestamp', () => {
  const refs = stimulusEventsToRefs([
    event({ id: 'b', presentedAt: '2026-12-21T09:00:02.000Z' }),
    event({ id: 'a', presentedAt: '2026-12-21T09:00:01.000Z' }),
    event({ id: 'bad', presentedAt: 'not-a-date' }),
  ]);
  assert.equal(refs.length, 2);
  assert.deepEqual(refs.map((r) => r.stimulusId), ['a', 'b']);
});

test('unknown stimulus type maps to UNKNOWN_STIMULUS', () => {
  const ref = stimulusEventToRef(event({ type: 'UNKNOWN' as never }));
  assert.ok(ref);
  assert.equal(ref.stimulusType, 'UNKNOWN_STIMULUS');
});
