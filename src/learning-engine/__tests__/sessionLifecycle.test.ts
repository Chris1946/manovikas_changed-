import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVITY_PHASES,
  ASSISTANCE_TYPES,
  DEFAULT_ENGINE_CONFIG,
  DEFAULT_RULE_CONFIG,
  LearningEngine,
  SESSION_STATES,
  SESSION_STATE_TRANSITIONS,
  SessionLifecycleError,
  isValidSessionTransition,
  type SessionConfig,
} from '../index';

const syntheticSessionConfig: SessionConfig = {
  studentId: 'TEST-STUDENT-A',
  learningObjectiveIds: ['MATH-COUNT-01'],
  mode: 'FORMAL_ASSESSMENT',
};

function createEngine(): LearningEngine {
  return new LearningEngine();
}

function assertLifecycleError(
  operation: () => unknown,
  code: SessionLifecycleError['code'],
): void {
  assert.throws(operation, (error: unknown) => {
    assert.ok(error instanceof SessionLifecycleError);
    assert.equal(error.code, code);
    return true;
  });
}

test('required enum-like values are supported', () => {
  assert.deepEqual([...SESSION_STATES], [
    'IDLE',
    'STARTING',
    'ACTIVE',
    'PAUSED',
    'COMPLETED',
    'CANCELLED',
  ]);
  assert.deepEqual([...ACTIVITY_PHASES], [
    'DEMONSTRATION',
    'GUIDED_PRACTICE',
    'INDEPENDENT_PRACTICE',
    'REAL_WORLD_OBSERVATION',
  ]);
  assert.deepEqual([...ASSISTANCE_TYPES], [
    'NONE',
    'VERBAL_PROMPT',
    'VISUAL_PROMPT',
    'DEMONSTRATION',
    'DIRECT_ASSISTANCE',
  ]);
  assert.equal(DEFAULT_ENGINE_CONFIG.defaultPhase, 'INDEPENDENT_PRACTICE');
  assert.equal(DEFAULT_RULE_CONFIG.baseline.windowSize, 5);
});

test('session state transitions allow only the documented paths', () => {
  assert.equal(isValidSessionTransition('IDLE', 'STARTING'), true);
  assert.equal(isValidSessionTransition('IDLE', 'ACTIVE'), false);
  assert.equal(isValidSessionTransition('IDLE', 'COMPLETED'), false);

  assert.equal(isValidSessionTransition('STARTING', 'ACTIVE'), true);
  assert.equal(isValidSessionTransition('STARTING', 'CANCELLED'), true);
  assert.equal(isValidSessionTransition('STARTING', 'PAUSED'), false);

  assert.equal(isValidSessionTransition('ACTIVE', 'PAUSED'), true);
  assert.equal(isValidSessionTransition('ACTIVE', 'COMPLETED'), true);
  assert.equal(isValidSessionTransition('ACTIVE', 'CANCELLED'), true);
  assert.equal(isValidSessionTransition('ACTIVE', 'STARTING'), false);
  assert.equal(isValidSessionTransition('ACTIVE', 'IDLE'), false);

  assert.equal(isValidSessionTransition('PAUSED', 'ACTIVE'), true);
  assert.equal(isValidSessionTransition('PAUSED', 'COMPLETED'), true);
  assert.equal(isValidSessionTransition('PAUSED', 'CANCELLED'), true);
  assert.equal(isValidSessionTransition('PAUSED', 'STARTING'), false);

  assert.deepEqual([...SESSION_STATE_TRANSITIONS.COMPLETED], []);
  assert.deepEqual([...SESSION_STATE_TRANSITIONS.CANCELLED], []);
});

test('startSession creates an active session with a unique identifier and config', () => {
  const engine = createEngine();
  const session = engine.startSession(syntheticSessionConfig);

  assert.equal(session.state, 'ACTIVE');
  assert.match(session.id, /^sess_[0-9a-f-]{36}$/);
  assert.equal(session.config.studentId, 'TEST-STUDENT-A');
  assert.deepEqual([...session.config.learningObjectiveIds], [
    'MATH-COUNT-01',
  ]);
  assert.equal(session.currentTrialId, null);
  assert.deepEqual([...session.trialIds], []);
  assert.notEqual(session.startedAt, null);
  assert.equal(session.pausedAt, null);
  assert.equal(session.endedAt, null);
  assert.deepEqual(engine.getSession(), session);

  const otherEngine = createEngine();
  const otherSession = otherEngine.startSession(syntheticSessionConfig);
  assert.notEqual(otherSession.id, session.id);
});

test('startSession cannot be called twice on the same engine', () => {
  const engine = createEngine();
  engine.startSession(syntheticSessionConfig);
  assertLifecycleError(
    () => engine.startSession(syntheticSessionConfig),
    'SESSION_ALREADY_EXISTS',
  );
});

test('lifecycle operations before startSession are rejected', () => {
  const engine = createEngine();

  assertLifecycleError(() => engine.startTrial(), 'SESSION_NOT_STARTED');
  assertLifecycleError(() => engine.completeTrial(), 'SESSION_NOT_STARTED');
  assertLifecycleError(() => engine.pauseSession(), 'SESSION_NOT_STARTED');
  assertLifecycleError(() => engine.resumeSession(), 'SESSION_NOT_STARTED');
  assertLifecycleError(() => engine.endSession(), 'SESSION_NOT_STARTED');
  assertLifecycleError(() => engine.cancelSession(), 'SESSION_NOT_STARTED');
  assert.equal(engine.getSession(), null);
  assert.deepEqual(engine.listTrials(), []);
});

test('trial lifecycle: start, complete and start another trial with unique ids', () => {
  const engine = createEngine();
  engine.startSession(syntheticSessionConfig);

  const firstTrial = engine.startTrial({
    phase: 'DEMONSTRATION',
    activityId: 'builtin-demo',
    objectiveId: 'MATH-COUNT-01',
  });

  assert.match(firstTrial.id, /^trial_[0-9a-f-]{36}$/);
  assert.equal(firstTrial.sessionId, engine.getSession()?.id);
  assert.equal(firstTrial.studentId, 'TEST-STUDENT-A');
  assert.equal(firstTrial.phase, 'DEMONSTRATION');
  assert.equal(firstTrial.status, 'IN_PROGRESS');
  assert.equal(firstTrial.assistanceType, 'NONE');
  assert.equal(firstTrial.outcome, null);
  assert.equal(firstTrial.endedAt, null);

  const activeSession = engine.getSession();
  assert.equal(activeSession?.currentTrialId, firstTrial.id);
  assert.deepEqual(activeSession?.trialIds, [firstTrial.id]);

  // A second concurrent trial is rejected.
  assertLifecycleError(
    () => engine.startTrial({ phase: 'GUIDED_PRACTICE' }),
    'ACTIVE_TRIAL_EXISTS',
  );

  const completedTrial = engine.completeTrial({
    assistanceType: 'VISUAL_PROMPT',
    outcome: 'CORRECT',
  });
  assert.equal(completedTrial.id, firstTrial.id);
  assert.equal(completedTrial.status, 'COMPLETED');
  assert.equal(completedTrial.assistanceType, 'VISUAL_PROMPT');
  assert.equal(completedTrial.outcome, 'CORRECT');
  assert.notEqual(completedTrial.endedAt, null);
  assert.equal(engine.getSession()?.currentTrialId, null);

  // Completing again without starting a new trial is rejected.
  assertLifecycleError(() => engine.completeTrial(), 'NO_ACTIVE_TRIAL');

  const secondTrial = engine.startTrial();
  assert.notEqual(secondTrial.id, firstTrial.id);
  assert.equal(secondTrial.phase, DEFAULT_ENGINE_CONFIG.defaultPhase);

  const trials = engine.listTrials();
  assert.equal(trials.length, 2);
  assert.equal(trials[0]?.status, 'COMPLETED');
  assert.equal(trials[1]?.status, 'IN_PROGRESS');
  assert.equal(engine.getTrial(firstTrial.id)?.status, 'COMPLETED');
  assert.equal(engine.getCurrentTrial()?.id, secondTrial.id);
});

test('all four activity phases can be used for trials', () => {
  const engine = createEngine();
  engine.startSession(syntheticSessionConfig);

  for (const phase of ACTIVITY_PHASES) {
    const trial = engine.startTrial({ phase });
    assert.equal(trial.phase, phase);
    engine.completeTrial();
  }
  assert.equal(engine.listTrials().length, ACTIVITY_PHASES.length);
});

test('pause and resume synchronise session and open trial state', () => {
  const engine = createEngine();
  engine.startSession(syntheticSessionConfig);
  const trial = engine.startTrial({ phase: 'GUIDED_PRACTICE' });

  const paused = engine.pauseSession();
  assert.equal(paused.state, 'PAUSED');
  assert.notEqual(paused.pausedAt, null);
  assert.equal(paused.endedAt, null);
  assert.equal(paused.currentTrialId, trial.id);
  assert.equal(engine.getTrial(trial.id)?.status, 'PAUSED');
  assert.notEqual(engine.getTrial(trial.id)?.pausedAt, null);

  // Invalid operations while paused.
  assertLifecycleError(() => engine.pauseSession(), 'INVALID_SESSION_STATE');
  assertLifecycleError(
    () => engine.startTrial({ phase: 'INDEPENDENT_PRACTICE' }),
    'INVALID_SESSION_STATE',
  );
  assertLifecycleError(() => engine.completeTrial(), 'INVALID_SESSION_STATE');

  const resumed = engine.resumeSession();
  assert.equal(resumed.state, 'ACTIVE');
  assert.equal(resumed.pausedAt, null);
  assert.equal(engine.getTrial(trial.id)?.status, 'IN_PROGRESS');
  assert.equal(engine.getTrial(trial.id)?.pausedAt, null);

  const completed = engine.completeTrial({ outcome: 'UNGRADED' });
  assert.equal(completed.status, 'COMPLETED');
  assert.equal(completed.outcome, 'UNGRADED');
});

test('resume, pause and trial operations reject invalid session states', () => {
  const engine = createEngine();
  engine.startSession(syntheticSessionConfig);

  assertLifecycleError(() => engine.resumeSession(), 'INVALID_SESSION_STATE');
  assertLifecycleError(() => engine.completeTrial(), 'NO_ACTIVE_TRIAL');

  engine.pauseSession();
  assert.equal(engine.getSession()?.state, 'PAUSED');
  assertLifecycleError(() => engine.pauseSession(), 'INVALID_SESSION_STATE');

  engine.resumeSession();
  assert.equal(engine.getSession()?.state, 'ACTIVE');
  assertLifecycleError(() => engine.resumeSession(), 'INVALID_SESSION_STATE');
});

test('pause and resume work without an open trial', () => {
  const engine = createEngine();
  engine.startSession(syntheticSessionConfig);
  engine.pauseSession();
  assert.equal(engine.getSession()?.state, 'PAUSED');
  engine.resumeSession();
  assert.equal(engine.getSession()?.state, 'ACTIVE');
  assert.equal(engine.getSession()?.currentTrialId, null);
});

test('endSession completes the session and cancels any open trial', () => {
  const engine = createEngine();
  engine.startSession(syntheticSessionConfig);
  const trial = engine.startTrial();

  const ended = engine.endSession();
  assert.equal(ended.state, 'COMPLETED');
  assert.notEqual(ended.endedAt, null);
  assert.equal(ended.pausedAt, null);
  assert.equal(ended.currentTrialId, null);
  assert.equal(engine.getTrial(trial.id)?.status, 'CANCELLED');
  assert.notEqual(engine.getTrial(trial.id)?.endedAt, null);

  // Terminal state rejects every lifecycle mutation.
  assertLifecycleError(() => engine.pauseSession(), 'INVALID_SESSION_STATE');
  assertLifecycleError(() => engine.resumeSession(), 'INVALID_SESSION_STATE');
  assertLifecycleError(() => engine.endSession(), 'INVALID_SESSION_STATE');
  assertLifecycleError(() => engine.cancelSession(), 'INVALID_SESSION_STATE');
  assertLifecycleError(() => engine.startTrial(), 'INVALID_SESSION_STATE');
  assertLifecycleError(
    () => engine.startSession(syntheticSessionConfig),
    'SESSION_ALREADY_EXISTS',
  );
});

test('endSession is allowed from PAUSED and closes a paused trial', () => {
  const engine = createEngine();
  engine.startSession(syntheticSessionConfig);
  const trial = engine.startTrial({ phase: 'REAL_WORLD_OBSERVATION' });
  engine.pauseSession();

  const ended = engine.endSession();
  assert.equal(ended.state, 'COMPLETED');
  assert.equal(ended.pausedAt, null);
  assert.equal(engine.getTrial(trial.id)?.status, 'CANCELLED');
});

test('endSession without an open trial completes cleanly', () => {
  const engine = createEngine();
  engine.startSession(syntheticSessionConfig);
  const ended = engine.endSession();
  assert.equal(ended.state, 'COMPLETED');
  assert.equal(ended.currentTrialId, null);
  assert.equal(ended.endedAt === null, false);
});

test('cancelSession cancels the session and open trial, then is terminal', () => {
  const engine = createEngine();
  engine.startSession(syntheticSessionConfig);
  const trial = engine.startTrial({ phase: 'DEMONSTRATION' });

  const cancelled = engine.cancelSession();
  assert.equal(cancelled.state, 'CANCELLED');
  assert.notEqual(cancelled.endedAt, null);
  assert.equal(cancelled.currentTrialId, null);
  assert.equal(engine.getTrial(trial.id)?.status, 'CANCELLED');

  assertLifecycleError(() => engine.startTrial(), 'INVALID_SESSION_STATE');
  assertLifecycleError(() => engine.pauseSession(), 'INVALID_SESSION_STATE');
  assertLifecycleError(() => engine.resumeSession(), 'INVALID_SESSION_STATE');
  assertLifecycleError(() => engine.endSession(), 'INVALID_SESSION_STATE');
  assertLifecycleError(() => engine.cancelSession(), 'INVALID_SESSION_STATE');
});

test('cancelSession is allowed from PAUSED and closes a paused trial', () => {
  const engine = createEngine();
  engine.startSession(syntheticSessionConfig);
  const trial = engine.startTrial();
  engine.pauseSession();

  const cancelled = engine.cancelSession();
  assert.equal(cancelled.state, 'CANCELLED');
  assert.equal(cancelled.pausedAt, null);
  assert.equal(engine.getTrial(trial.id)?.status, 'CANCELLED');
});

test('custom engine config and injected dependencies are honoured', () => {
  let tick = 0;
  let idCounter = 0;
  const engine = new LearningEngine(
    {
      ...DEFAULT_ENGINE_CONFIG,
      sessionIdPrefix: 'test-session',
      trialIdPrefix: 'test-trial',
      defaultPhase: 'GUIDED_PRACTICE',
    },
    {
      now: () => `2026-01-01T00:00:0${tick++}.000Z`,
      generateId: (kind) => `${kind}-${++idCounter}`,
    },
  );

  const session = engine.startSession(syntheticSessionConfig);
  assert.equal(session.id, 'session-1');
  assert.equal(session.createdAt, '2026-01-01T00:00:00.000Z');
  assert.equal(session.startedAt, '2026-01-01T00:00:00.000Z');

  const trial = engine.startTrial();
  assert.equal(trial.id, 'trial-2');
  assert.equal(trial.startedAt, '2026-01-01T00:00:01.000Z');
  assert.equal(trial.phase, 'GUIDED_PRACTICE');

  const completed = engine.completeTrial();
  assert.equal(completed.endedAt, '2026-01-01T00:00:02.000Z');
});
