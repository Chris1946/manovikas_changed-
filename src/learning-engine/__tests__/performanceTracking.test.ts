import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EventBuffer,
  InteractionTracker,
  PerformanceTracker,
  toInteractionEvent,
  type TrackingContext,
} from '../index';
import { TestClock } from './helpers/fakeDom';

const context: TrackingContext = {
  studentId: 'TEST-STUDENT-A',
  sessionId: 'sess-test-1',
  trialId: 'trial-test-1',
  activityId: 'builtin-test',
  objectiveId: 'TEST-OBJ-01',
};

const performanceContext = {
  studentId: 'TEST-STUDENT-A',
  sessionId: 'sess-test-1',
  trialId: 'trial-test-1',
  objectiveId: 'TEST-OBJ-01',
};

function createPerformance(clock: TestClock) {
  let sequence = 0;
  return new PerformanceTracker({
    context: performanceContext,
    dependencies: {
      utcNow: clock.utcNow,
      generateRecordId: () => `perf-${++sequence}`,
    },
  });
}

function createTracker(clock: TestClock) {
  let sequence = 0;
  return new InteractionTracker({
    context,
    dependencies: {
      nowMs: clock.nowMs,
      utcNow: clock.utcNow,
      generateEventId: () => `evt-${++sequence}`,
    },
  });
}

test('performance records track attempts and never mark skips as incorrect', () => {
  const clock = new TestClock();
  const performance = createPerformance(clock);

  const first = performance.recordOutcome({ outcome: 'CORRECT' });
  assert.equal(first.id, 'perf-1');
  assert.equal(first.studentId, 'TEST-STUDENT-A');
  assert.equal(first.sessionId, 'sess-test-1');
  assert.equal(first.trialId, 'trial-test-1');
  assert.equal(first.objectiveId, 'TEST-OBJ-01');
  assert.equal(first.outcome, 'CORRECT');
  assert.equal(first.assistanceType, 'NONE');
  assert.equal(first.assistanceRequested, false);
  assert.equal(first.attemptNumber, 1);
  assert.equal(first.isFirstAttempt, true);
  assert.deepEqual(first.adaptationDecisionIds, []);
  assert.match(first.recordedAt, /^\d{4}-\d{2}-\d{2}T.*Z$/);

  const second = performance.recordOutcome({ outcome: 'INCORRECT' });
  assert.equal(second.attemptNumber, 2);
  assert.equal(second.isFirstAttempt, false);
  assert.equal(second.id, 'perf-2');

  const third = performance.recordSkip();
  assert.equal(third.outcome, 'SKIPPED');
  assert.notEqual(third.outcome, 'INCORRECT');
  assert.equal(third.attemptNumber, 3);
  assert.equal(third.isFirstAttempt, false);
  assert.equal(performance.getCurrentAttemptNumber(), 3);

  assert.equal(performance.getRecords().length, 3);
  assert.equal(performance.drainRecords().length, 3);
  assert.equal(performance.getRecords().length, 0);
});

test('beginAttempt resets assistance and supports explicit attempt numbers', () => {
  const clock = new TestClock();
  const performance = createPerformance(clock);

  performance.applyAssistance('DEMONSTRATION');
  performance.markAssistanceRequested();
  assert.equal(performance.beginAttempt(), 1);
  assert.deepEqual(performance.getAssistanceState(), {
    assistanceType: 'NONE',
    assistanceRequested: false,
  });
  assert.equal(performance.beginAttempt(), 2);
  assert.equal(performance.beginAttempt(5), 5);
  const record = performance.recordOutcome({ outcome: 'CORRECT' });
  assert.equal(record.attemptNumber, 5);
  assert.equal(record.isFirstAttempt, false);
  assert.throws(() => performance.beginAttempt(0), RangeError);
});

test('assistance is derived from observed interaction events', () => {
  const clock = new TestClock();
  const tracker = createTracker(clock);
  const performance = createPerformance(clock);
  const unsubscribe = performance.observe(tracker);

  tracker.startActivity();
  performance.beginAttempt();
  tracker.recordHelpRequested();
  tracker.recordHintProvided({ assistanceType: 'VISUAL_PROMPT' });
  clock.advance(150);
  tracker.recordTargetSelected({
    targetId: 'target-red',
    inputMethod: 'TOUCH',
  });

  const record = performance.recordOutcome({ outcome: 'CORRECT' });
  assert.equal(record.attemptNumber, 1);
  assert.equal(record.isFirstAttempt, true);
  assert.equal(record.assistanceType, 'VISUAL_PROMPT');
  assert.equal(record.assistanceRequested, true);

  // A new attempt starts with no assistance.
  performance.beginAttempt();
  const second = performance.recordOutcome({ outcome: 'INCORRECT' });
  assert.equal(second.attemptNumber, 2);
  assert.equal(second.isFirstAttempt, false);
  assert.equal(second.assistanceType, 'NONE');
  assert.equal(second.assistanceRequested, false);

  // Unsubscribing stops deriving assistance from tracker events.
  unsubscribe();
  performance.beginAttempt();
  tracker.recordHelpRequested();
  tracker.recordHintProvided({ assistanceType: 'DIRECT_ASSISTANCE' });
  const third = performance.recordOutcome({ outcome: 'CORRECT' });
  assert.equal(third.assistanceType, 'NONE');
  assert.equal(third.assistanceRequested, false);
  tracker.dispose();
});

test('direct assistance state and per-record overrides are honoured', () => {
  const clock = new TestClock();
  const performance = createPerformance(clock);

  performance.applyAssistance('DEMONSTRATION');
  performance.markAssistanceRequested();
  const first = performance.recordOutcome({
    outcome: 'UNGRADED',
    adaptationDecisionIds: ['decision-1', 'decision-2'],
  });
  assert.equal(first.assistanceType, 'DEMONSTRATION');
  assert.equal(first.assistanceRequested, true);
  assert.equal(first.outcome, 'UNGRADED');
  assert.deepEqual(first.adaptationDecisionIds, ['decision-1', 'decision-2']);

  const second = performance.recordOutcome({
    outcome: 'CORRECT',
    assistanceType: 'VERBAL_PROMPT',
    assistanceRequested: false,
  });
  assert.equal(second.attemptNumber, 2);
  assert.equal(second.assistanceType, 'VERBAL_PROMPT');
  assert.equal(second.assistanceRequested, false);
});

test('response classification is optional and passed through for missed taps and accessibility failures', () => {
  const clock = new TestClock();
  const performance = createPerformance(clock);

  const normal = performance.recordOutcome({ outcome: 'CORRECT' });
  assert.equal('responseClassification' in normal, false);

  const missed = performance.recordOutcome({
    outcome: 'INCORRECT',
    responseClassification: 'MISSED_TAP',
  });
  assert.equal(missed.responseClassification, 'MISSED_TAP');

  const accessibility = performance.recordOutcome({
    outcome: 'INCORRECT',
    responseClassification: 'ACCESSIBILITY_FAILURE',
  });
  assert.equal(accessibility.responseClassification, 'ACCESSIBILITY_FAILURE');
  assert.throws(
    () =>
      performance.recordOutcome({
        outcome: 'INCORRECT',
        responseClassification: 'NOT_A_CLASSIFICATION' as never,
      }),
    RangeError,
  );
  // Classification never changes the recorded outcome or scoring.
  assert.equal(missed.outcome, 'INCORRECT');
  assert.equal(accessibility.outcome, 'INCORRECT');
});

test('tracked events convert to the Task 1 append-only InteractionEvent shape', () => {
  const clock = new TestClock();
  const tracker = createTracker(clock);
  tracker.startActivity();
  clock.advance(50);

  const tracked = tracker.recordTargetSelected({
    targetId: 'target-red',
    targetWidth: 60,
    targetHeight: 40,
    normalizedPointerX: 0.25,
    normalizedPointerY: 0.4,
    distanceFromTarget: 2.5,
    inputMethod: 'TOUCH',
    assistanceType: 'VERBAL_PROMPT',
    outcome: 'CORRECT',
    attemptNumber: 1,
  });
  assert.ok(tracked);

  const legacy = toInteractionEvent(tracked);
  assert.equal(legacy.id, tracked.eventId);
  assert.equal(legacy.type, 'TARGET_SELECTED');
  assert.equal(legacy.studentId, 'TEST-STUDENT-A');
  assert.equal(legacy.sessionId, 'sess-test-1');
  assert.equal(legacy.trialId, 'trial-test-1');
  assert.equal(legacy.objectiveId, 'TEST-OBJ-01');
  assert.equal(legacy.occurredAt, tracked.timestamp);
  assert.equal(legacy.payload.activityId, 'builtin-test');
  assert.equal(legacy.payload.targetId, 'target-red');
  assert.equal(legacy.payload.targetWidth, 60);
  assert.equal(legacy.payload.targetHeight, 40);
  assert.equal(legacy.payload.normalizedPointerX, 0.25);
  assert.equal(legacy.payload.normalizedPointerY, 0.4);
  assert.equal(legacy.payload.distanceFromTarget, 2.5);
  assert.equal(legacy.payload.inputMethod, 'TOUCH');
  assert.equal(legacy.payload.elapsedTimeMs, 50);
  assert.equal(legacy.payload.responseLatencyMs, 50);
  assert.equal(legacy.payload.attemptNumber, 1);
  assert.equal(legacy.payload.assistanceType, 'VERBAL_PROMPT');
  assert.equal(legacy.payload.outcome, 'CORRECT');
  tracker.dispose();
});

test('EventBuffer is a configurable fixed-capacity FIFO buffer', () => {
  const evicted: number[] = [];
  const buffer = new EventBuffer<number>({
    capacity: 2,
    onEvict: (value) => evicted.push(value),
  });
  assert.equal(buffer.push(1), null);
  assert.equal(buffer.push(2), null);
  assert.equal(buffer.isFull, true);
  assert.equal(buffer.push(3), 1);
  assert.equal(buffer.push(4), 2);
  assert.deepEqual(evicted, [1, 2]);
  assert.equal(buffer.evictedCount, 2);
  assert.equal(buffer.peekOldest(), 3);
  assert.deepEqual(buffer.toArray(), [3, 4]);

  const drained = buffer.drain();
  assert.deepEqual(drained, [3, 4]);
  assert.equal(buffer.size, 0);
  assert.equal(buffer.push(5), null);
  buffer.clear();
  assert.equal(buffer.size, 0);
  assert.throws(() => new EventBuffer<number>(0), RangeError);
});
