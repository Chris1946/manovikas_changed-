import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TRACKING_CONFIG,
  InteractionTracker,
  TRACKING_EVENT_TYPES,
  type TrackedInteractionEvent,
  type TrackingContext,
} from '../index';
import {
  FakeTarget,
  FakeTrackingSurface,
  TestClock,
  tap,
} from './helpers/fakeDom';

const context: TrackingContext = {
  studentId: 'TEST-STUDENT-A',
  sessionId: 'sess-test-1',
  trialId: 'trial-test-1',
  activityId: 'builtin-test',
  objectiveId: 'TEST-OBJ-01',
};

const target = new FakeTarget('target-red', {
  left: 20,
  top: 20,
  width: 60,
  height: 40,
});

function createTracker(
  options: {
    bufferSize?: number;
    onEvent?: (event: TrackedInteractionEvent) => void;
    onBufferEvict?: (event: TrackedInteractionEvent) => void;
  } = {},
): {
  tracker: InteractionTracker;
  clock: TestClock;
  surface: FakeTrackingSurface;
} {
  const clock = new TestClock();
  let sequence = 0;
  const tracker = new InteractionTracker({
    context,
    config: {
      eventBufferSize: options.bufferSize ?? 50,
    },
    dependencies: {
      nowMs: clock.nowMs,
      utcNow: clock.utcNow,
      generateEventId: () => `evt-${++sequence}`,
    },
    ...(options.onEvent ? { onEvent: options.onEvent } : {}),
    ...(options.onBufferEvict
      ? { onBufferEvict: options.onBufferEvict }
      : {}),
  });
  return { tracker, clock, surface: new FakeTrackingSurface() };
}

function types(events: readonly TrackedInteractionEvent[]): string[] {
  return events.map((event) => event.interactionType);
}

test('tracking catalogue includes all Task 2 event types', () => {
  assert.deepEqual([...TRACKING_EVENT_TYPES], [
    'ACTIVITY_STARTED',
    'ACTIVITY_COMPLETED',
    'TARGET_SELECTED',
    'TARGET_MISSED',
    'POINTER_DOWN',
    'POINTER_UP',
    'DRAG_STARTED',
    'DRAG_COMPLETED',
    'DRAG_FAILED',
    'ANSWER_SUBMITTED',
    'INSTRUCTION_REPLAYED',
    'HELP_REQUESTED',
    'HINT_PROVIDED',
    'BREAK_REQUESTED',
    'ACTIVITY_SKIPPED',
    'SESSION_PAUSED',
    'SESSION_RESUMED',
    'TEACHER_INTERVENTION',
  ]);
  assert.equal(DEFAULT_TRACKING_CONFIG.dragThresholdPx, 8);
});

test('correct target selection records geometry, input method and latency', () => {
  const { tracker, clock, surface } = createTracker();
  tracker.attach(surface);

  const started = tracker.startActivity({
    activityId: 'builtin-test',
    objectiveId: 'TEST-OBJ-01',
    trialId: 'trial-test-1',
    attemptNumber: 1,
  });
  assert.equal(started?.interactionType, 'ACTIVITY_STARTED');
  assert.equal(started?.elapsedTimeMs, 0);

  clock.advance(300);
  tap(surface, target, 50, 40, 'mouse');

  const events = tracker.getBufferedEvents();
  assert.deepEqual(types(events), [
    'ACTIVITY_STARTED',
    'POINTER_DOWN',
    'POINTER_UP',
    'TARGET_SELECTED',
  ]);

  const selected = events[events.length - 1];
  assert.ok(selected);
  assert.equal(selected.interactionType, 'TARGET_SELECTED');
  assert.equal(selected.studentId, 'TEST-STUDENT-A');
  assert.equal(selected.sessionId, 'sess-test-1');
  assert.equal(selected.trialId, 'trial-test-1');
  assert.equal(selected.activityId, 'builtin-test');
  assert.equal(selected.objectiveId, 'TEST-OBJ-01');
  assert.equal(selected.targetId, 'target-red');
  assert.equal(selected.targetWidth, 60);
  assert.equal(selected.targetHeight, 40);
  assert.equal(selected.normalizedPointerX, 0.25);
  assert.equal(selected.normalizedPointerY, 0.4);
  assert.equal(selected.distanceFromTarget, 0);
  assert.equal(selected.inputMethod, 'MOUSE');
  assert.equal(selected.elapsedTimeMs, 300);
  assert.equal(selected.responseLatencyMs, 300);
  assert.equal(selected.attemptNumber, 1);
  assert.match(selected.eventId, /^evt-/);
  assert.match(selected.timestamp, /^\d{4}-\d{2}-\d{2}T.*Z$/);

  tracker.dispose();
});

test('mouse, touch and stylus pointer types map to input methods', () => {
  const cases = [
    ['mouse', 'MOUSE'],
    ['touch', 'TOUCH'],
    ['pen', 'STYLUS'],
    ['unknown-device', 'UNKNOWN'],
  ] as const;

  for (const [pointerType, expected] of cases) {
    const { tracker, surface } = createTracker();
    tracker.attach(surface);
    tracker.startActivity();
    tap(surface, target, 50, 40, pointerType);
    const selected = tracker
      .getBufferedEvents()
      .find((event) => event.interactionType === 'TARGET_SELECTED');
    assert.ok(selected);
    assert.equal(selected.inputMethod, expected);
    tracker.dispose();
  }
});

test('missed target: background tap and target-to-background release', () => {
  const { tracker, surface } = createTracker();
  tracker.attach(surface);
  tracker.startActivity();

  tap(surface, null, 150, 80, 'touch');
  let events = tracker.getBufferedEvents();
  let missed = events.find((event) => event.interactionType === 'TARGET_MISSED');
  assert.ok(missed);
  assert.equal(missed.targetId, undefined);
  assert.equal(missed.normalizedPointerX, 0.75);
  assert.equal(missed.normalizedPointerY, 0.8);
  assert.equal(missed.inputMethod, 'TOUCH');
  assert.equal(
    events.some((event) => event.interactionType === 'TARGET_SELECTED'),
    false,
  );

  // Start on a target, release on the background without a drag threshold.
  surface.dispatch('pointerdown', {
    clientX: 50,
    clientY: 40,
    target,
    pointerType: 'mouse',
  });
  surface.elementAtPoint = null;
  surface.dispatch('pointerup', {
    clientX: 180,
    clientY: 90,
    target,
    pointerType: 'mouse',
  });

  events = tracker.getBufferedEvents();
  const misses = events.filter(
    (event) => event.interactionType === 'TARGET_MISSED',
  );
  assert.equal(misses.length, 2);
  assert.equal(misses[1]?.targetId, 'target-red');
  assert.ok((misses[1]?.distanceFromTarget ?? 0) > 0);
  tracker.dispose();
});

test('repeated interactions are recorded as distinct events', () => {
  const { tracker, clock, surface } = createTracker();
  tracker.attach(surface);
  tracker.startActivity();

  for (let index = 0; index < 3; index += 1) {
    clock.advance(100);
    tap(surface, target, 50, 40);
  }
  tracker.recordHelpRequested();
  tracker.recordHelpRequested();

  const events = tracker.getBufferedEvents();
  const selections = events.filter(
    (event) => event.interactionType === 'TARGET_SELECTED',
  );
  assert.equal(selections.length, 3);
  assert.equal(new Set(selections.map((event) => event.eventId)).size, 3);
  assert.deepEqual(
    selections.map((event) => event.responseLatencyMs),
    [100, 200, 300],
  );
  assert.equal(
    events.filter((event) => event.interactionType === 'HELP_REQUESTED')
      .length,
    2,
  );
  tracker.dispose();
});

test('drag failure: one drag-start event, no move trace, failed drop', () => {
  const { tracker, clock, surface } = createTracker();
  tracker.attach(surface);
  tracker.startActivity();
  clock.advance(50);

  surface.dispatch('pointerdown', {
    clientX: 50,
    clientY: 40,
    target,
    pointerType: 'touch',
  });
  clock.advance(100);
  surface.dispatch('pointermove', {
    clientX: 50,
    clientY: 90,
    target,
    pointerType: 'touch',
  });
  clock.advance(50);
  surface.dispatch('pointermove', {
    clientX: 70,
    clientY: 90,
    target,
    pointerType: 'touch',
  });
  clock.advance(100);
  // Touch implicit capture may retarget pointerup to the source; the
  // activity-bounds elementFromPoint result is authoritative for the drop.
  surface.elementAtPoint = null;
  surface.dispatch('pointerup', {
    clientX: 170,
    clientY: 90,
    target,
    pointerType: 'touch',
  });

  const events = tracker.getBufferedEvents();
  assert.deepEqual(types(events), [
    'ACTIVITY_STARTED',
    'POINTER_DOWN',
    'DRAG_STARTED',
    'POINTER_UP',
    'DRAG_FAILED',
  ]);
  const dragStart = events.find(
    (event) => event.interactionType === 'DRAG_STARTED',
  );
  assert.ok(dragStart);
  assert.equal(dragStart.targetId, 'target-red');
  assert.equal(dragStart.inputMethod, 'TOUCH');

  const failed = events.find(
    (event) => event.interactionType === 'DRAG_FAILED',
  );
  assert.ok(failed);
  assert.equal(failed.targetId, 'target-red');
  assert.ok((failed.distanceFromTarget ?? 0) > 0);
  assert.equal(failed.responseLatencyMs, 300);
  assert.equal(
    events.some((event) => event.interactionType === 'TARGET_MISSED'),
    false,
  );
  tracker.dispose();
});

test('drag completion records the drop target', () => {
  const { tracker, surface } = createTracker();
  const dropTarget = new FakeTarget('target-blue', {
    left: 120,
    top: 20,
    width: 60,
    height: 40,
  });
  tracker.attach(surface);
  tracker.startActivity();

  surface.dispatch('pointerdown', {
    clientX: 50,
    clientY: 40,
    target,
    pointerType: 'mouse',
  });
  surface.dispatch('pointermove', {
    clientX: 150,
    clientY: 40,
    target,
    pointerType: 'mouse',
  });
  surface.elementAtPoint = dropTarget;
  surface.dispatch('pointerup', {
    clientX: 150,
    clientY: 40,
    target: dropTarget,
    pointerType: 'mouse',
  });

  const completed = tracker
    .getBufferedEvents()
    .find((event) => event.interactionType === 'DRAG_COMPLETED');
  assert.ok(completed);
  assert.equal(completed.targetId, 'target-blue');
  assert.equal(completed.normalizedPointerX, 0.75);
  tracker.dispose();
});

test('assistance is attached to subsequent interaction events', () => {
  const { tracker, clock, surface } = createTracker();
  tracker.attach(surface);
  tracker.startActivity();

  const help = tracker.recordHelpRequested();
  assert.equal(help?.interactionType, 'HELP_REQUESTED');

  const hint = tracker.recordHintProvided({ assistanceType: 'VISUAL_PROMPT' });
  assert.equal(hint?.assistanceType, 'VISUAL_PROMPT');
  assert.equal(tracker.getAssistanceType(), 'VISUAL_PROMPT');

  clock.advance(200);
  tap(surface, target, 50, 40);
  const selected = tracker
    .getBufferedEvents()
    .find((event) => event.interactionType === 'TARGET_SELECTED');
  assert.ok(selected);
  assert.equal(selected.assistanceType, 'VISUAL_PROMPT');

  const answer = tracker.recordAnswerSubmitted({ outcome: 'CORRECT' });
  assert.equal(answer?.assistanceType, 'VISUAL_PROMPT');
  assert.equal(answer?.outcome, 'CORRECT');

  const intervention = tracker.recordTeacherIntervention({
    assistanceType: 'DIRECT_ASSISTANCE',
  });
  assert.equal(intervention?.assistanceType, 'DIRECT_ASSISTANCE');
  assert.equal(tracker.getAssistanceType(), 'DIRECT_ASSISTANCE');

  tracker.clearAssistance();
  assert.equal(tracker.getAssistanceType(), 'NONE');
  tracker.dispose();
});

test('paused session ignores events and excludes pause time from latency', () => {
  const { tracker, clock, surface } = createTracker();
  tracker.attach(surface);
  tracker.startActivity();
  clock.advance(100);

  const paused = tracker.recordSessionPaused();
  assert.equal(paused?.interactionType, 'SESSION_PAUSED');
  assert.equal(paused?.elapsedTimeMs, 100);
  clock.advance(500);

  const before = tracker.getBufferedEvents().length;
  assert.equal(tracker.getActiveElapsedMs(), 100);
  assert.equal(tracker.recordTargetSelected({ targetId: 'ignored' }), null);
  tap(surface, target, 50, 40);
  assert.equal(tracker.getBufferedEvents().length, before);
  assert.equal(tracker.recordSessionPaused(), null);

  const resumed = tracker.recordSessionResumed();
  assert.equal(resumed?.interactionType, 'SESSION_RESUMED');
  assert.equal(resumed?.elapsedTimeMs, 100);
  clock.advance(50);
  tap(surface, target, 50, 40);

  const selected = tracker
    .getBufferedEvents()
    .find((event) => event.interactionType === 'TARGET_SELECTED');
  assert.ok(selected);
  assert.equal(selected.elapsedTimeMs, 150);
  assert.equal(selected.responseLatencyMs, 150); // 500 ms pause excluded
  assert.equal(tracker.getActiveElapsedMs(), 150);
  assert.equal(tracker.recordSessionResumed(), null);
  tracker.dispose();
});

test('a session paused mid-activity can be ended without counting pause time', () => {
  const { tracker, clock } = createTracker();
  tracker.startActivity();
  clock.advance(120);
  tracker.recordSessionPaused();
  clock.advance(800);
  const completed = tracker.completeActivity({ outcome: 'UNGRADED' });
  assert.equal(completed?.interactionType, 'ACTIVITY_COMPLETED');
  assert.equal(completed?.elapsedTimeMs, 120);
  assert.equal(completed?.responseLatencyMs, undefined);
  assert.equal(tracker.getState(), 'ENDED');
  tracker.dispose();
});

test('duplicate event ids and dedupe keys are suppressed', () => {
  const { tracker, clock, surface } = createTracker();
  tracker.attach(surface);
  tracker.startActivity();

  const first = tracker.track({
    interactionType: 'ANSWER_SUBMITTED',
    eventId: 'fixed-event-id',
    outcome: 'CORRECT',
  });
  assert.ok(first);
  assert.equal(
    tracker.track({
      interactionType: 'ANSWER_SUBMITTED',
      eventId: 'fixed-event-id',
      outcome: 'CORRECT',
    }),
    null,
  );

  assert.ok(
    tracker.track({
      interactionType: 'HELP_REQUESTED',
      dedupeKey: 'help-once',
    }),
  );
  assert.equal(
    tracker.track({
      interactionType: 'HELP_REQUESTED',
      dedupeKey: 'help-once',
    }),
    null,
  );
  clock.advance(DEFAULT_TRACKING_CONFIG.duplicateWindowMs);
  assert.ok(
    tracker.track({
      interactionType: 'HELP_REQUESTED',
      dedupeKey: 'help-once',
    }),
  );

  const events = tracker.getBufferedEvents();
  assert.equal(
    events.filter((event) => event.interactionType === 'ANSWER_SUBMITTED')
      .length,
    1,
  );
  assert.equal(
    events.filter((event) => event.interactionType === 'HELP_REQUESTED')
      .length,
    2,
  );

  // Repeated real taps are not treated as duplicates.
  tap(surface, target, 50, 40);
  tap(surface, target, 50, 40);
  assert.equal(
    tracker
      .getBufferedEvents()
      .filter((event) => event.interactionType === 'TARGET_SELECTED').length,
    2,
  );
  tracker.dispose();
});

test('event buffer enforces its configurable capacity', () => {
  const evicted: TrackedInteractionEvent[] = [];
  const { tracker } = createTracker({
    bufferSize: 3,
    onBufferEvict: (event) => evicted.push(event),
  });
  tracker.startActivity();
  for (let index = 0; index < 4; index += 1) {
    tracker.recordAnswerSubmitted({ outcome: 'UNGRADED' });
  }

  const stats = tracker.getBufferStats();
  assert.deepEqual(stats, { capacity: 3, size: 3, evictedCount: 2 });
  assert.equal(evicted.length, 2);
  assert.equal(evicted[0]?.interactionType, 'ACTIVITY_STARTED');
  assert.deepEqual(
    tracker.getBufferedEvents().map((event) => event.interactionType),
    ['ANSWER_SUBMITTED', 'ANSWER_SUBMITTED', 'ANSWER_SUBMITTED'],
  );
  assert.equal(tracker.drainEvents().length, 3);
  assert.equal(tracker.getBufferedEvents().length, 0);
  tracker.dispose();
});

test('listeners are cleaned up and duplicate attaches are prevented', () => {
  const received: TrackedInteractionEvent[] = [];
  const { tracker, surface } = createTracker({
    onEvent: (event) => received.push(event),
  });
  const unsubscribe = tracker.subscribe((event) => received.push(event));

  tracker.attach(surface);
  tracker.attach(surface);
  assert.equal(surface.listenerCount('pointerdown'), 1);
  assert.equal(surface.listenerCount('pointermove'), 1);
  assert.equal(surface.listenerCount('pointerup'), 1);
  assert.equal(surface.listenerCount('pointercancel'), 1);
  assert.equal(surface.totalListenerCount(), 4);
  assert.equal(tracker.isAttached(), true);

  tracker.startActivity();
  tap(surface, target, 50, 40);
  assert.equal(received.length, 8); // 4 events × (onEvent + subscriber)

  tracker.detach();
  assert.equal(surface.totalListenerCount(), 0);
  const afterDetach = received.length;
  tap(surface, target, 50, 40);
  assert.equal(received.length, afterDetach);

  unsubscribe();
  tracker.dispose();
  assert.equal(tracker.getBufferedEvents().length, 0);
  assert.throws(() => tracker.attach(surface), /disposed/);
});

test('activity completion and skipping are terminal for tracking', () => {
  const { tracker, clock } = createTracker();
  tracker.startActivity();
  clock.advance(250);
  const completed = tracker.completeActivity({ outcome: 'CORRECT' });
  assert.equal(completed?.interactionType, 'ACTIVITY_COMPLETED');
  assert.equal(completed?.elapsedTimeMs, 250);
  assert.equal(completed?.outcome, 'CORRECT');
  assert.equal(tracker.getState(), 'ENDED');
  assert.equal(tracker.recordAnswerSubmitted(), null);
  tracker.dispose();

  const second = createTracker();
  second.tracker.startActivity();
  second.clock.advance(75);
  const skipped = second.tracker.skipActivity();
  assert.equal(skipped?.interactionType, 'ACTIVITY_SKIPPED');
  assert.equal(skipped?.outcome, 'SKIPPED');
  assert.equal(second.tracker.getState(), 'ENDED');
  second.tracker.dispose();
});

test('a tracker can start a new activity after the previous one ends', () => {
  const { tracker, clock } = createTracker();
  tracker.startActivity({ activityId: 'first' });
  clock.advance(100);
  tracker.completeActivity();
  const next = tracker.startActivity({ activityId: 'second' });
  assert.equal(next?.interactionType, 'ACTIVITY_STARTED');
  assert.equal(next?.activityId, 'second');
  assert.equal(next?.elapsedTimeMs, 0);
  tracker.dispose();
});
