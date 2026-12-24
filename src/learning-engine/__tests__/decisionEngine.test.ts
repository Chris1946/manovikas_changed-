import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DECISION_PRIORITY_BANDS,
  DECISION_PRIORITY_ORDER,
  DECISION_RULE_IDS,
  DEFAULT_DECISION_RULE_CONFIG,
  DEFAULT_PRESENTATION_SETTINGS,
  DecisionEngine,
  RULE_PRIORITIES,
  RULE_VERSION,
  compareDecisionPriority,
  getRulePriorityDescriptor,
  resolveDecisionRuleConfig,
  type AccessibilitySettingsOverrides,
  type ActivityTrial,
  type AdaptationVariables,
  type DecisionEvaluation,
  type DecisionInput,
  type DecisionInteractionEvent,
  type DecisionInteractionType,
  type DecisionRecord,
  type DecisionRuleConfigOverrides,
  type LearningSession,
  type PerformanceOutcome,
  type PerformanceRecord,
  type PresentationSettings,
  type StudentLearningPreferences,
  type TeacherOverride,
  type TrialHistoryEntry,
} from '../index';

const BASE_TIME = '2026-01-01T00:00:00.000Z';
const BASE_MS = Date.parse(BASE_TIME);
const STUDENT_ID = 'TEST-STUDENT-A';
const SESSION_ID = 'sess-decision-test';
const TRIAL_ID = 'trial-decision-test';
const OBJECTIVE_ID = 'TEST-OBJ-01';

function at(ms: number): string {
  return new Date(BASE_MS + ms).toISOString();
}

const basePreferences: StudentLearningPreferences = {
  instructionLanguage: 'ml',
  narrationEnabled: true,
  narrationLanguage: null,
  musicPreference: 'UNSPECIFIED',
  soundPreference: 'UNSPECIFIED',
  motionPreference: 'UNSPECIFIED',
  prefersTimerHidden: false,
  preferredColours: [],
  preferredSounds: [],
  preferredPictures: [],
  preferredReinforcers: [],
  promptSupports: {
    repeatInstructions: false,
    visualDemonstration: false,
  },
  inputSupports: {
    largeTargets: false,
    singleTapAlternative: false,
    extendedResponseTime: false,
  },
};

function createPreferences(
  overrides: Partial<StudentLearningPreferences> = {},
): StudentLearningPreferences {
  return {
    ...basePreferences,
    ...overrides,
    promptSupports: {
      ...basePreferences.promptSupports,
      ...(overrides.promptSupports ?? {}),
    },
    inputSupports: {
      ...basePreferences.inputSupports,
      ...(overrides.inputSupports ?? {}),
    },
  };
}

function createSession(overrides: Partial<LearningSession> = {}): LearningSession {
  const base: LearningSession = {
    id: SESSION_ID,
    config: {
      studentId: STUDENT_ID,
      learningObjectiveIds: [OBJECTIVE_ID],
      mode: 'FORMAL_ASSESSMENT',
    },
    state: 'ACTIVE',
    currentTrialId: TRIAL_ID,
    trialIds: [TRIAL_ID],
    createdAt: BASE_TIME,
    startedAt: BASE_TIME,
    pausedAt: null,
    endedAt: null,
  };
  return {
    ...base,
    ...overrides,
    config: overrides.config ?? base.config,
  };
}

function createTrial(overrides: Partial<ActivityTrial> = {}): ActivityTrial {
  const base: ActivityTrial = {
    id: TRIAL_ID,
    sessionId: SESSION_ID,
    studentId: STUDENT_ID,
    activityId: 'activity-test-1',
    objectiveId: OBJECTIVE_ID,
    phase: 'INDEPENDENT_PRACTICE',
    status: 'IN_PROGRESS',
    assistanceType: 'NONE',
    outcome: null,
    startedAt: BASE_TIME,
    pausedAt: null,
    endedAt: null,
  };
  return { ...base, ...overrides };
}

let eventSequence = 0;
function makeEvent(
  interactionType: DecisionInteractionType,
  timestamp: string,
  overrides: Partial<DecisionInteractionEvent> = {},
): DecisionInteractionEvent {
  return {
    eventId: `evt-${++eventSequence}`,
    studentId: STUDENT_ID,
    sessionId: SESSION_ID,
    trialId: TRIAL_ID,
    activityId: 'activity-test-1',
    objectiveId: OBJECTIVE_ID,
    timestamp,
    interactionType,
    ...overrides,
  };
}

let performanceSequence = 0;
function makePerformance(
  outcome: PerformanceOutcome,
  recordedAt: string,
  overrides: Partial<PerformanceRecord> = {},
): PerformanceRecord {
  return {
    id: `perf-${++performanceSequence}`,
    studentId: STUDENT_ID,
    sessionId: SESSION_ID,
    trialId: TRIAL_ID,
    objectiveId: OBJECTIVE_ID,
    outcome,
    assistanceType: 'NONE',
    attemptNumber: 1,
    isFirstAttempt: true,
    assistanceRequested: false,
    adaptationDecisionIds: [],
    recordedAt,
    ...overrides,
  };
}

function makeTrialEntry(
  trialId: string,
  outcome: PerformanceOutcome,
  overrides: Partial<TrialHistoryEntry> = {},
): TrialHistoryEntry {
  return {
    trialId,
    sessionId: SESSION_ID,
    objectiveId: OBJECTIVE_ID,
    activityId: `activity-${trialId}`,
    exampleId: `example-${trialId}`,
    phase: 'INDEPENDENT_PRACTICE',
    outcome,
    assistanceType: 'NONE',
    firstAttemptCorrect: outcome === 'CORRECT',
    ...overrides,
  };
}

function makeInput(overrides: Partial<DecisionInput> = {}): DecisionInput {
  return {
    session: createSession(),
    currentTrial: createTrial(),
    studentPreferences: createPreferences(),
    presentationSettings: { ...DEFAULT_PRESENTATION_SETTINGS },
    recentInteractions: [],
    performanceHistory: [],
    trialHistory: [],
    teacherOverrides: [],
    now: BASE_TIME,
    ...overrides,
  };
}

function createEngine(config?: DecisionRuleConfigOverrides): DecisionEngine {
  let sequence = 0;
  return new DecisionEngine({
    ...(config ? { config } : {}),
    dependencies: {
      utcNow: () => BASE_TIME,
      generateDecisionId: () => `dec-${++sequence}`,
      generateResolutionId: () => `res-${++sequence}`,
    },
  });
}

function withConfig(
  patch: Partial<PresentationSettings>,
): PresentationSettings {
  return { ...DEFAULT_PRESENTATION_SETTINGS, ...patch };
}

function decisionRules(result: DecisionEvaluation): string[] {
  return result.decisions.map((decision) => decision.ruleId);
}

function onlyPrimaryOfRule(
  result: DecisionEvaluation,
  ruleId: DecisionRecord['ruleId'],
): DecisionRecord {
  assert.equal(result.primaryDecision.ruleId, ruleId);
  return result.primaryDecision;
}

// ---------------------------------------------------------------------------
// Output shape, priority and NO_ACTION
// ---------------------------------------------------------------------------

test('decision output contains all required fields and priority order matches specification', () => {
  assert.deepEqual([...DECISION_PRIORITY_ORDER], [
    'STUDENT_CONTROL',
    'PRIVACY_AND_SENSORY_PREFERENCES',
    'TEACHER_OVERRIDE',
    'ACCESSIBILITY',
    'ASSISTANCE',
    'LEARNING_DIFFICULTY',
    'PROGRESSION',
  ]);
  const bandValues = DECISION_PRIORITY_ORDER.map(
    (band) => DECISION_PRIORITY_BANDS[band],
  );
  for (let index = 1; index < bandValues.length; index += 1) {
    assert.ok((bandValues[index - 1] ?? 0) > (bandValues[index] ?? 0));
  }
  assert.equal(getRulePriorityDescriptor('R001').rank, 1);
  assert.equal(getRulePriorityDescriptor('R008').rank, 7);
  assert.equal(compareDecisionPriority(
    { priority: RULE_PRIORITIES.R001, ruleId: 'R001' },
    { priority: RULE_PRIORITIES.R008, ruleId: 'R008' },
  ) < 0, true);

  const engine = createEngine();
  const result = engine.evaluate(
    makeInput({
      recentInteractions: [
        makeEvent('BREAK_REQUESTED', at(0), { eventId: 'evt-break-shape' }),
      ],
      now: at(10),
    }),
  );
  const decision = onlyPrimaryOfRule(result, 'R001');
  const requiredKeys = [
    'decisionId',
    'ruleId',
    'ruleVersion',
    'sessionId',
    'trialId',
    'timestamp',
    'priority',
    'recommendedAction',
    'reason',
    'evidence',
    'previousConfiguration',
    'proposedConfiguration',
    'requiresTeacherApproval',
    'decisionStatus',
  ] as const;
  for (const key of requiredKeys) {
    assert.ok(key in decision, `missing required field ${key}`);
  }
  assert.equal(decision.ruleVersion, RULE_VERSION);
  assert.equal(decision.sessionId, SESSION_ID);
  assert.equal(decision.trialId, TRIAL_ID);
  assert.equal(decision.studentId, STUDENT_ID);
  assert.equal(decision.objectiveId, OBJECTIVE_ID);
  assert.equal(decision.timestamp, at(10));
  assert.equal(decision.recommendedAction, 'PAUSE_SESSION_FOR_BREAK');
  assert.equal(decision.decisionStatus, 'APPLIED');
  assert.equal(decision.requiresTeacherApproval, false);
  assert.deepEqual(decision.previousConfiguration, DEFAULT_PRESENTATION_SETTINGS);
  assert.deepEqual(decision.proposedConfiguration, DEFAULT_PRESENTATION_SETTINGS);
  assert.deepEqual(decision.changedVariables, []);
  assert.match(decision.reason, /break/i);
  assert.equal(decision.evidence.breakRequestEventId, 'evt-break-shape');
});

test('NO_ACTION is returned and logged when no rule applies or data is insufficient', () => {
  const engine = createEngine();
  const result = engine.evaluate(makeInput({ now: at(10) }));
  const decision = onlyPrimaryOfRule(result, 'NO_ACTION');
  assert.equal(decision.decisionStatus, 'NO_ACTION');
  assert.equal(decision.recommendedAction, 'NO_ACTION');
  assert.equal(decision.priority, 0);
  assert.equal(decision.requiresTeacherApproval, false);
  assert.deepEqual(decision.previousConfiguration, decision.proposedConfiguration);
  assert.deepEqual(decision.changedVariables, []);
  assert.match(decision.reason, /insufficient data/i);
  const insufficient = decision.evidence.insufficientDataRules;
  assert.ok(Array.isArray(insufficient));
  assert.ok(insufficient.includes('R004'));
  assert.ok(insufficient.includes('R007'));
  assert.ok(insufficient.includes('R008'));
  assert.ok(insufficient.includes('R012'));
  assert.equal(result.noActionDecisions.length, 1);
  assert.equal(engine.getHistory().getNoActionDecisions().length, 1);
});

// ---------------------------------------------------------------------------
// R001 / R002 — student controls
// ---------------------------------------------------------------------------

test('R001 break request pauses immediately as the highest-priority control', () => {
  const engine = createEngine();
  const result = engine.evaluate(
    makeInput({
      recentInteractions: [
        makeEvent('BREAK_REQUESTED', at(0), { eventId: 'evt-break-1' }),
      ],
      now: at(10),
    }),
  );
  const decision = onlyPrimaryOfRule(result, 'R001');
  assert.equal(decision.recommendedAction, 'PAUSE_SESSION_FOR_BREAK');
  assert.equal(decision.decisionStatus, 'APPLIED');
  assert.equal(decision.requiresTeacherApproval, false);
  assert.ok(decision.priority > RULE_PRIORITIES.R003);
  assert.equal(decision.evidence.markedIncorrect, false);
  assert.equal(engine.getHistory().getAppliedDecisions().length, 1);
});

test('R002 stop request stops safely and outranks R001 when both arrive together', () => {
  const engine = createEngine();
  const result = engine.evaluate(
    makeInput({
      recentInteractions: [
        makeEvent('BREAK_REQUESTED', at(0), { eventId: 'evt-break-both' }),
        makeEvent('SESSION_STOP_REQUESTED', at(1), {
          eventId: 'evt-stop-both',
        }),
      ],
      now: at(10),
    }),
  );
  const decision = onlyPrimaryOfRule(result, 'R002');
  assert.equal(decision.recommendedAction, 'STOP_SESSION_SAFELY');
  assert.equal(decision.decisionStatus, 'APPLIED');
  assert.ok(decision.priority > RULE_PRIORITIES.R001);
  assert.equal(decision.evidence.markedIncorrect, false);
  const rejectedBreak = result.rejectedDecisions.find(
    (item) => item.ruleId === 'R001',
  );
  assert.ok(rejectedBreak);
  assert.match(rejectedBreak.reason, /Suppressed by higher-priority rule R002/);
});

// ---------------------------------------------------------------------------
// R003 — help
// ---------------------------------------------------------------------------

test('R003 offers a hint, then a demonstration after repeated help or preference', () => {
  const engine = createEngine();
  const help1 = makeEvent('HELP_REQUESTED', at(0), { eventId: 'evt-help-1' });
  const first = engine.evaluate(
    makeInput({ recentInteractions: [help1], now: at(10) }),
  );
  const hint = onlyPrimaryOfRule(first, 'R003');
  assert.equal(hint.recommendedAction, 'OFFER_HINT');
  assert.equal(hint.decisionStatus, 'APPLIED');
  assert.equal(hint.requiresTeacherApproval, false);
  assert.deepEqual(hint.changedVariables, []);
  assert.equal(hint.evidence.supportOffered, 'HINT');

  const help2 = makeEvent('HELP_REQUESTED', at(20), { eventId: 'evt-help-2' });
  const second = engine.evaluate(
    makeInput({ recentInteractions: [help1, help2], now: at(30) }),
  );
  const demo = onlyPrimaryOfRule(second, 'R003');
  assert.equal(demo.recommendedAction, 'OFFER_DEMONSTRATION');
  assert.equal(demo.evidence.supportOffered, 'DEMONSTRATION');
  assert.equal(demo.evidence.helpRequestsInTrial, 2);
  assert.equal(demo.evidence.difficultyChanged, false);

  const preferenceEngine = createEngine();
  const preferenceResult = preferenceEngine.evaluate(
    makeInput({
      studentPreferences: createPreferences({
        promptSupports: {
          repeatInstructions: false,
          visualDemonstration: true,
        },
      }),
      recentInteractions: [help1],
      now: at(10),
    }),
  );
  assert.equal(
    onlyPrimaryOfRule(preferenceResult, 'R003').recommendedAction,
    'OFFER_DEMONSTRATION',
  );
});

// ---------------------------------------------------------------------------
// R004 — target size
// ---------------------------------------------------------------------------

test('R004 increases target size after 3 misses in the last 5 target interactions without changing difficulty', () => {
  const engine = createEngine();
  const events = [
    makeEvent('TARGET_MISSED', at(0)),
    makeEvent('TARGET_MISSED', at(1)),
    makeEvent('TARGET_MISSED', at(2)),
    makeEvent('TARGET_SELECTED', at(3)),
    makeEvent('TARGET_SELECTED', at(4)),
  ];
  const input = makeInput({ recentInteractions: events, now: at(10) });
  const result = engine.evaluate(input);
  const decision = onlyPrimaryOfRule(result, 'R004');
  assert.equal(decision.recommendedAction, 'INCREASE_TARGET_SIZE');
  assert.equal(decision.decisionStatus, 'APPLIED');
  assert.equal(decision.requiresTeacherApproval, false);
  assert.equal(decision.previousConfiguration.targetSize, 'STANDARD');
  assert.equal(decision.proposedConfiguration.targetSize, 'LARGE');
  assert.equal(decision.proposedConfiguration.difficultyLevel, 1);
  assert.deepEqual(decision.changedVariables, ['targetSize']);
  assert.equal(decision.evidence.missCount, 3);
  assert.equal(decision.evidence.academicDifficultyChanged, false);
  assert.equal(result.effectiveConfiguration.targetSize, 'LARGE');
  assert.equal(result.effectiveConfiguration.difficultyLevel, 1);
  assert.ok(decision.priority > RULE_PRIORITIES.R007);
  assert.ok(decision.priority > RULE_PRIORITIES.R008);

  // Same evidence must not fire again.
  const repeated = engine.evaluate(input);
  onlyPrimaryOfRule(repeated, 'NO_ACTION');
  const repeatedR004 = repeated.rejectedDecisions.find(
    (item) => item.ruleId === 'R004',
  );
  assert.ok(repeatedR004);
  assert.match(repeatedR004.reason, /Same evidence already evaluated/);
  assert.equal(
    engine.getHistory().getAppliedDecisions().filter((d) => d.ruleId === 'R004')
      .length,
    1,
  );
});

test('R004 handles insufficient data, below-threshold misses and maximum target size', () => {
  const engine = createEngine();
  const insufficient = engine.evaluate(
    makeInput({
      recentInteractions: [
        makeEvent('TARGET_MISSED', at(0)),
        makeEvent('TARGET_MISSED', at(1)),
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(insufficient, 'NO_ACTION');
  assert.equal(decisionRules(insufficient).includes('R004'), false);
  assert.ok(
    (insufficient.primaryDecision.evidence.insufficientDataRules as readonly string[]).includes(
      'R004',
    ),
  );

  const belowThreshold = engine.evaluate(
    makeInput({
      recentInteractions: [
        makeEvent('TARGET_MISSED', at(0)),
        makeEvent('TARGET_MISSED', at(1)),
        makeEvent('TARGET_SELECTED', at(2)),
        makeEvent('TARGET_SELECTED', at(3)),
        makeEvent('TARGET_SELECTED', at(4)),
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(belowThreshold, 'NO_ACTION');
  assert.equal(belowThreshold.decisions.some((d) => d.ruleId === 'R004'), false);

  const maxEngine = createEngine();
  const maxResult = maxEngine.evaluate(
    makeInput({
      presentationSettings: withConfig({ targetSize: 'EXTRA_LARGE' }),
      recentInteractions: [
        makeEvent('TARGET_MISSED', at(0)),
        makeEvent('TARGET_MISSED', at(1)),
        makeEvent('TARGET_MISSED', at(2)),
        makeEvent('TARGET_SELECTED', at(3)),
        makeEvent('TARGET_SELECTED', at(4)),
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(maxResult, 'NO_ACTION');
  const rejected = maxResult.rejectedDecisions.find((d) => d.ruleId === 'R004');
  assert.ok(rejected);
  assert.match(rejected.reason, /maximum level/i);
  assert.deepEqual(rejected.changedVariables, []);
  assert.equal(maxResult.effectiveConfiguration.targetSize, 'EXTRA_LARGE');
});

// ---------------------------------------------------------------------------
// R005 — drag accessibility
// ---------------------------------------------------------------------------

test('R005 offers tap-to-select after 2 consecutive failed drags and requires teacher approval', () => {
  const engine = createEngine();
  const events = [
    makeEvent('DRAG_STARTED', at(0)),
    makeEvent('DRAG_FAILED', at(1)),
    makeEvent('DRAG_STARTED', at(2)),
    makeEvent('DRAG_FAILED', at(3)),
  ];
  const result = engine.evaluate(
    makeInput({ recentInteractions: events, now: at(10) }),
  );
  const decision = onlyPrimaryOfRule(result, 'R005');
  assert.equal(decision.recommendedAction, 'OFFER_TAP_TO_SELECT');
  assert.equal(decision.decisionStatus, 'PROPOSED');
  assert.equal(decision.requiresTeacherApproval, true);
  assert.equal(decision.proposedConfiguration.dragMode, 'TAP_TO_SELECT');
  assert.equal(decision.proposedConfiguration.difficultyLevel, 1);
  assert.deepEqual(decision.changedVariables, ['dragMode']);
  assert.equal(decision.evidence.learningObjectivePreserved, true);
  assert.equal(decision.evidence.academicDifficultyChanged, false);
  // High-impact change is proposed, never auto-applied.
  assert.equal(result.effectiveConfiguration.dragMode, 'DRAG');
  assert.equal(engine.getHistory().getAppliedDecisions().length, 0);
  assert.equal(engine.getHistory().getProposedDecisions().length, 1);
});

test('R005 requires sufficient data, ignores interrupted failure streaks and rejects when already offered', () => {
  const engine = createEngine();
  const insufficient = engine.evaluate(
    makeInput({
      recentInteractions: [makeEvent('DRAG_FAILED', at(0))],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(insufficient, 'NO_ACTION');
  assert.ok(
    (insufficient.primaryDecision.evidence.insufficientDataRules as readonly string[]).includes(
      'R005',
    ),
  );

  const mixed = engine.evaluate(
    makeInput({
      recentInteractions: [
        makeEvent('DRAG_FAILED', at(0)),
        makeEvent('DRAG_COMPLETED', at(1)),
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(mixed, 'NO_ACTION');
  assert.equal(mixed.decisions.some((d) => d.ruleId === 'R005'), false);

  const already = createEngine();
  const alreadyResult = already.evaluate(
    makeInput({
      presentationSettings: withConfig({ dragMode: 'TAP_TO_SELECT' }),
      recentInteractions: [
        makeEvent('DRAG_FAILED', at(0)),
        makeEvent('DRAG_FAILED', at(1)),
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(alreadyResult, 'NO_ACTION');
  const rejected = alreadyResult.rejectedDecisions.find(
    (d) => d.ruleId === 'R005',
  );
  assert.ok(rejected);
  assert.match(rejected.reason, /already offered/i);
});

// ---------------------------------------------------------------------------
// R006 — instruction support
// ---------------------------------------------------------------------------

test('R006 proposes shorter Malayalam instruction or demonstration after 3 replays in the current trial', () => {
  const engine = createEngine();
  const replays = [
    makeEvent('INSTRUCTION_REPLAYED', at(0)),
    makeEvent('INSTRUCTION_REPLAYED', at(1)),
    makeEvent('INSTRUCTION_REPLAYED', at(2)),
  ];
  const result = engine.evaluate(
    makeInput({ recentInteractions: replays, now: at(10) }),
  );
  const decision = onlyPrimaryOfRule(result, 'R006');
  assert.equal(
    decision.recommendedAction,
    'USE_SHORTER_MALAYALAM_INSTRUCTION',
  );
  assert.equal(decision.decisionStatus, 'PROPOSED');
  assert.equal(decision.requiresTeacherApproval, true);
  assert.equal(decision.proposedConfiguration.instructionSupport, 'SHORTER_MALAYALAM');
  assert.deepEqual(decision.changedVariables, ['instructionSupport']);
  assert.equal(decision.evidence.replayCount, 3);
  assert.equal(decision.evidence.difficultyChanged, false);
  assert.equal(result.effectiveConfiguration.instructionSupport, 'STANDARD');

  const demoEngine = createEngine();
  const demoResult = demoEngine.evaluate(
    makeInput({
      studentPreferences: createPreferences({
        promptSupports: {
          repeatInstructions: false,
          visualDemonstration: true,
        },
      }),
      recentInteractions: replays,
      now: at(10),
    }),
  );
  const demo = onlyPrimaryOfRule(demoResult, 'R006');
  assert.equal(demo.recommendedAction, 'OFFER_DEMONSTRATION');
  assert.equal(demo.proposedConfiguration.instructionSupport, 'DEMONSTRATION');
  assert.equal(demo.requiresTeacherApproval, true);
});

test('R006 counts only replays from the current trial and ignores future or unrelated-trial events', () => {
  const engine = createEngine();
  const result = engine.evaluate(
    makeInput({
      recentInteractions: [
        makeEvent('INSTRUCTION_REPLAYED', at(0)),
        makeEvent('INSTRUCTION_REPLAYED', at(1)),
        makeEvent('INSTRUCTION_REPLAYED', at(2), { trialId: 'other-trial' }),
        makeEvent('INSTRUCTION_REPLAYED', at(3), { trialId: 'other-trial' }),
        makeEvent('INSTRUCTION_REPLAYED', at(4), { trialId: 'other-trial' }),
        makeEvent('INSTRUCTION_REPLAYED', at(5), { trialId: 'other-trial' }),
        makeEvent('INSTRUCTION_REPLAYED', at(5000)), // future relative to now
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(result, 'NO_ACTION');
  assert.equal(result.decisions.some((d) => d.ruleId === 'R006'), false);
  assert.equal(result.effectiveConfiguration.instructionSupport, 'STANDARD');
});

// ---------------------------------------------------------------------------
// R007 — learning support
// ---------------------------------------------------------------------------

test('R007 proposes guided practice after 2 consecutive countable incorrect answers', () => {
  const engine = createEngine();
  const result = engine.evaluate(
    makeInput({
      performanceHistory: [
        makePerformance('INCORRECT', at(0), { id: 'perf-1' }),
        makePerformance('INCORRECT', at(1), { id: 'perf-2' }),
      ],
      now: at(10),
    }),
  );
  const decision = onlyPrimaryOfRule(result, 'R007');
  assert.equal(decision.recommendedAction, 'START_GUIDED_PRACTICE');
  assert.equal(decision.decisionStatus, 'PROPOSED');
  assert.equal(decision.requiresTeacherApproval, true);
  assert.equal(decision.proposedConfiguration.practiceMode, 'GUIDED_PRACTICE');
  assert.deepEqual(decision.changedVariables, ['practiceMode']);
  assert.equal(decision.evidence.consecutiveIncorrect, 2);
  assert.equal(result.effectiveConfiguration.practiceMode, 'STANDARD');
});

test('R007 excludes missed taps, skipped trials, ungraded outcomes and accessibility failures from incorrect counts', () => {
  const engine = createEngine();
  const result = engine.evaluate(
    makeInput({
      performanceHistory: [
        makePerformance('INCORRECT', at(0), { id: 'perf-count-1' }),
        makePerformance('INCORRECT', at(1), {
          id: 'perf-missed-tap',
          responseClassification: 'MISSED_TAP',
        }),
        makePerformance('SKIPPED', at(2), { id: 'perf-skipped' }),
        makePerformance('INCORRECT', at(3), {
          id: 'perf-access-fail',
          responseClassification: 'ACCESSIBILITY_FAILURE',
        }),
        makePerformance('UNGRADED', at(4), { id: 'perf-ungraded' }),
        makePerformance('INCORRECT', at(5), { id: 'perf-count-2' }),
      ],
      now: at(10),
    }),
  );
  const decision = onlyPrimaryOfRule(result, 'R007');
  assert.equal(decision.decisionStatus, 'PROPOSED');
  assert.equal(decision.evidence.consecutiveIncorrect, 2);
  assert.equal(decision.evidence.excludedMissedTaps, 1);
  assert.equal(decision.evidence.excludedSkippedTrials, 1);
  assert.equal(decision.evidence.excludedUngraded, 1);
  assert.equal(decision.evidence.excludedAccessibilityFailures, 1);
  assert.equal(decision.evidence.countableAttempts, 2);
});

test('R007 does not fire for non-answer failures, non-consecutive answers or other objectives', () => {
  const engine = createEngine();
  const nonAnswers = engine.evaluate(
    makeInput({
      performanceHistory: [
        makePerformance('INCORRECT', at(0), {
          responseClassification: 'MISSED_TAP',
        }),
        makePerformance('INCORRECT', at(1), {
          responseClassification: 'MISSED_TAP',
        }),
        makePerformance('INCORRECT', at(2), {
          responseClassification: 'ACCESSIBILITY_FAILURE',
        }),
        makePerformance('SKIPPED', at(3)),
        makePerformance('UNGRADED', at(4)),
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(nonAnswers, 'NO_ACTION');
  assert.equal(nonAnswers.proposedDecisions.length, 0);
  assert.equal(nonAnswers.decisions.some((d) => d.ruleId === 'R007'), false);
  assert.ok(
    (nonAnswers.primaryDecision.evidence.insufficientDataRules as readonly string[]).includes(
      'R007',
    ),
  );

  const nonConsecutive = engine.evaluate(
    makeInput({
      performanceHistory: [
        makePerformance('INCORRECT', at(0)),
        makePerformance('CORRECT', at(1)),
        makePerformance('INCORRECT', at(2)),
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(nonConsecutive, 'NO_ACTION');
  assert.equal(nonConsecutive.decisions.some((d) => d.ruleId === 'R007'), false);

  const otherObjective = engine.evaluate(
    makeInput({
      performanceHistory: [
        makePerformance('INCORRECT', at(0), { objectiveId: 'OTHER-OBJ' }),
        makePerformance('INCORRECT', at(1), { objectiveId: 'OTHER-OBJ' }),
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(otherObjective, 'NO_ACTION');
  assert.equal(otherObjective.decisions.some((d) => d.ruleId === 'R007'), false);

  const otherTrial = engine.evaluate(
    makeInput({
      performanceHistory: [
        makePerformance('INCORRECT', at(0), { trialId: 'other-trial' }),
        makePerformance('INCORRECT', at(1), { trialId: 'other-trial' }),
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(otherTrial, 'NO_ACTION');
  assert.equal(otherTrial.decisions.some((d) => d.ruleId === 'R007'), false);
});

test('R007 rejects when guided practice is already configured', () => {
  const engine = createEngine();
  const result = engine.evaluate(
    makeInput({
      presentationSettings: withConfig({ practiceMode: 'GUIDED_PRACTICE' }),
      performanceHistory: [
        makePerformance('INCORRECT', at(0)),
        makePerformance('INCORRECT', at(1)),
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(result, 'NO_ACTION');
  const rejected = result.rejectedDecisions.find((d) => d.ruleId === 'R007');
  assert.ok(rejected);
  assert.match(rejected.reason, /already configured/i);
  assert.deepEqual(rejected.changedVariables, []);
});

// ---------------------------------------------------------------------------
// R008 — progression
// ---------------------------------------------------------------------------

function progressionEntries(): readonly TrialHistoryEntry[] {
  return [
    makeTrialEntry('trial-p1', 'CORRECT'),
    makeTrialEntry('trial-p2', 'CORRECT'),
    makeTrialEntry('trial-p3', 'CORRECT'),
    makeTrialEntry('trial-p4', 'CORRECT'),
    makeTrialEntry('trial-p5', 'INCORRECT'),
  ];
}

test('R008 proposes one difficulty step after 4 independent first-response successes across multiple examples and requires teacher approval', () => {
  for (const config of [
    undefined,
    { highImpactRules: [] } as DecisionRuleConfigOverrides,
  ]) {
    const engine = createEngine(config);
    const result = engine.evaluate(
      makeInput({ trialHistory: progressionEntries(), now: at(10) }),
    );
    const decision = onlyPrimaryOfRule(result, 'R008');
    assert.equal(decision.recommendedAction, 'INCREASE_DIFFICULTY_BY_ONE_STEP');
    assert.equal(decision.decisionStatus, 'PROPOSED');
    assert.equal(decision.requiresTeacherApproval, true);
    assert.equal(decision.previousConfiguration.difficultyLevel, 1);
    assert.equal(decision.proposedConfiguration.difficultyLevel, 2);
    assert.deepEqual(decision.changedVariables, ['difficultyLevel']);
    assert.equal(decision.evidence.independentCorrectFirstResponses, 4);
    assert.equal(decision.evidence.requiredIndependentCorrect, 4);
    const distinctExamples = decision.evidence.distinctExamples;
    assert.ok(Array.isArray(distinctExamples));
    assert.equal(distinctExamples.length, 4);
    assert.equal(result.effectiveConfiguration.difficultyLevel, 1);
    assert.ok(decision.priority < RULE_PRIORITIES.R007);
  }
});

test('R008 requires sufficient comparable evidence, multiple examples and an approved ceiling', () => {
  const engine = createEngine();
  const insufficient = engine.evaluate(
    makeInput({
      trialHistory: progressionEntries().slice(0, 4),
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(insufficient, 'NO_ACTION');
  assert.ok(
    (insufficient.primaryDecision.evidence.insufficientDataRules as readonly string[]).includes(
      'R008',
    ),
  );

  const oneExample = engine.evaluate(
    makeInput({
      trialHistory: [
        makeTrialEntry('trial-e1', 'CORRECT', { exampleId: 'same-example' }),
        makeTrialEntry('trial-e2', 'CORRECT', { exampleId: 'same-example' }),
        makeTrialEntry('trial-e3', 'CORRECT', { exampleId: 'same-example' }),
        makeTrialEntry('trial-e4', 'CORRECT', { exampleId: 'same-example' }),
        makeTrialEntry('trial-e5', 'INCORRECT', { exampleId: 'same-example' }),
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(oneExample, 'NO_ACTION');
  assert.equal(oneExample.decisions.some((d) => d.ruleId === 'R008'), false);

  // Assisted, guided-practice, future and other-objective entries are not
  // comparable independent trials.
  const nonComparable = engine.evaluate(
    makeInput({
      trialHistory: [
        ...progressionEntries().map((entry) => ({
          ...entry,
          assistanceType: 'VERBAL_PROMPT' as const,
        })),
        makeTrialEntry('trial-future', 'CORRECT', {
          recordedAt: at(5000),
        }),
        makeTrialEntry('trial-other-obj', 'CORRECT', {
          objectiveId: 'OTHER-OBJ',
        }),
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(nonComparable, 'NO_ACTION');
  assert.ok(
    (nonComparable.primaryDecision.evidence.insufficientDataRules as readonly string[]).includes(
      'R008',
    ),
  );

  const ceilingEngine = createEngine();
  const ceilingResult = ceilingEngine.evaluate(
    makeInput({
      presentationSettings: withConfig({ maxApprovedDifficultyLevel: 1 }),
      trialHistory: progressionEntries(),
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(ceilingResult, 'NO_ACTION');
  const rejected = ceilingResult.rejectedDecisions.find(
    (d) => d.ruleId === 'R008',
  );
  assert.ok(rejected);
  assert.match(rejected.reason, /No approved difficulty step/i);
  assert.equal(ceilingResult.effectiveConfiguration.difficultyLevel, 1);
});

// ---------------------------------------------------------------------------
// R009 — assisted success
// ---------------------------------------------------------------------------

test('R009 continues guided practice, then offers a fresh opportunity with reduced answer cues one variable at a time', () => {
  const engine = createEngine();
  const assisted = makePerformance('CORRECT', at(0), {
    id: 'perf-assisted-1',
    assistanceType: 'VERBAL_PROMPT',
    assistanceRequested: true,
  });
  const first = engine.evaluate(
    makeInput({ performanceHistory: [assisted], now: at(10) }),
  );
  const firstDecision = onlyPrimaryOfRule(first, 'R009');
  assert.equal(firstDecision.recommendedAction, 'CONTINUE_GUIDED_PRACTICE');
  assert.equal(firstDecision.decisionStatus, 'PROPOSED');
  assert.equal(firstDecision.requiresTeacherApproval, true);
  assert.equal(firstDecision.proposedConfiguration.practiceMode, 'GUIDED_PRACTICE');
  assert.equal(firstDecision.proposedConfiguration.answerCues, 'STANDARD');
  assert.deepEqual(firstDecision.changedVariables, ['practiceMode']);
  assert.equal(first.effectiveConfiguration.practiceMode, 'STANDARD');

  const assisted2 = makePerformance('CORRECT', at(60_000), {
    id: 'perf-assisted-2',
    assistanceType: 'VISUAL_PROMPT',
    assistanceRequested: true,
  });
  const second = engine.evaluate(
    makeInput({
      currentTrial: createTrial({ startedAt: at(60_000) }),
      presentationSettings: withConfig({ practiceMode: 'GUIDED_PRACTICE' }),
      performanceHistory: [assisted, assisted2],
      now: at(60_020),
    }),
  );
  const secondDecision = onlyPrimaryOfRule(second, 'R009');
  assert.equal(
    secondDecision.recommendedAction,
    'OFFER_FRESH_OPPORTUNITY_WITH_REDUCED_CUES',
  );
  assert.equal(secondDecision.decisionStatus, 'PROPOSED');
  assert.equal(secondDecision.requiresTeacherApproval, true);
  assert.equal(secondDecision.proposedConfiguration.answerCues, 'REDUCED');
  assert.equal(secondDecision.proposedConfiguration.practiceMode, 'GUIDED_PRACTICE');
  assert.deepEqual(secondDecision.changedVariables, ['answerCues']);
  assert.equal(second.effectiveConfiguration.answerCues, 'STANDARD');

  const assisted3 = makePerformance('CORRECT', at(120_000), {
    id: 'perf-assisted-3',
    assistanceType: 'DEMONSTRATION',
    assistanceRequested: true,
  });
  const third = engine.evaluate(
    makeInput({
      currentTrial: createTrial({ startedAt: at(120_000) }),
      presentationSettings: withConfig({
        practiceMode: 'GUIDED_PRACTICE',
        answerCues: 'REDUCED',
      }),
      performanceHistory: [assisted, assisted2, assisted3],
      now: at(120_040),
    }),
  );
  onlyPrimaryOfRule(third, 'NO_ACTION');
  const rejected = third.rejectedDecisions.find((d) => d.ruleId === 'R009');
  assert.ok(rejected);
  assert.match(rejected.reason, /already configured/i);
});

test('R009 does not fire for unassisted success or unsuccessful latest answers', () => {
  const engine = createEngine();
  const unassisted = engine.evaluate(
    makeInput({
      performanceHistory: [makePerformance('CORRECT', at(0))],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(unassisted, 'NO_ACTION');
  assert.equal(unassisted.decisions.some((d) => d.ruleId === 'R009'), false);

  const wrongAfterAssisted = engine.evaluate(
    makeInput({
      performanceHistory: [
        makePerformance('CORRECT', at(0), {
          assistanceType: 'VERBAL_PROMPT',
          assistanceRequested: true,
        }),
        makePerformance('INCORRECT', at(1), {
          assistanceType: 'VERBAL_PROMPT',
          assistanceRequested: true,
        }),
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(wrongAfterAssisted, 'NO_ACTION');
  assert.equal(
    wrongAfterAssisted.decisions.some((d) => d.ruleId === 'R009'),
    false,
  );
});

// ---------------------------------------------------------------------------
// R010 — inactivity
// ---------------------------------------------------------------------------

test('R010 offers help, more time or a break after the configurable waiting period without marking incorrect', () => {
  const engine = createEngine();
  const before = engine.evaluate(makeInput({ now: at(29_999) }));
  onlyPrimaryOfRule(before, 'NO_ACTION');
  assert.equal(before.decisions.some((d) => d.ruleId === 'R010'), false);

  const result = engine.evaluate(makeInput({ now: at(30_000) }));
  const decision = onlyPrimaryOfRule(result, 'R010');
  assert.equal(decision.recommendedAction, 'OFFER_HELP_MORE_TIME_OR_BREAK');
  assert.equal(decision.decisionStatus, 'APPLIED');
  assert.equal(decision.requiresTeacherApproval, false);
  assert.deepEqual(decision.previousConfiguration, decision.proposedConfiguration);
  assert.deepEqual(decision.changedVariables, []);
  assert.equal(decision.evidence.inactiveMs, 30_000);
  assert.equal(decision.evidence.waitingPeriodMs, 30_000);
  assert.equal(decision.evidence.markedIncorrect, false);
  assert.equal(result.effectiveConfiguration.targetSize, 'STANDARD');

  const repeated = engine.evaluate(makeInput({ now: at(30_000) }));
  onlyPrimaryOfRule(repeated, 'NO_ACTION');
  const rejected = repeated.rejectedDecisions.find((d) => d.ruleId === 'R010');
  assert.ok(rejected);
  assert.match(rejected.reason, /Same evidence already evaluated/);
  assert.equal(
    engine.getHistory().getAppliedDecisions().filter((d) => d.ruleId === 'R010')
      .length,
    1,
  );

  const afterInteraction = engine.evaluate(
    makeInput({
      recentInteractions: [makeEvent('TARGET_SELECTED', at(35_000))],
      now: at(50_000),
    }),
  );
  onlyPrimaryOfRule(afterInteraction, 'NO_ACTION');
  assert.equal(
    afterInteraction.decisions.some((d) => d.ruleId === 'R010'),
    false,
  );

  const paused = engine.evaluate(
    makeInput({
      session: createSession({ state: 'PAUSED', pausedAt: at(0) }),
      now: at(100_000),
    }),
  );
  onlyPrimaryOfRule(paused, 'NO_ACTION');
  assert.equal(paused.decisions.some((d) => d.ruleId === 'R010'), false);

  const configurable = createEngine();
  const custom = configurable.evaluate(
    makeInput({
      thresholds: { inactivity: { waitingPeriodMs: 1000 } },
      now: at(1500),
    }),
  );
  const customDecision = onlyPrimaryOfRule(custom, 'R010');
  assert.equal(customDecision.evidence.inactiveMs, 1500);
  assert.equal(customDecision.evidence.waitingPeriodMs, 1000);
});

// ---------------------------------------------------------------------------
// R011 — audio preference
// ---------------------------------------------------------------------------

test('R011 respects student mute and never unmutes automatically', () => {
  const engine = createEngine();
  const muteEvent = makeEvent('AUDIO_MUTED', at(0), { eventId: 'evt-mute-1' });
  const input = makeInput({
    recentInteractions: [muteEvent],
    now: at(10),
  });
  const result = engine.evaluate(input);
  const decision = onlyPrimaryOfRule(result, 'R011');
  assert.equal(decision.recommendedAction, 'RESPECT_AUDIO_MUTE');
  assert.equal(decision.decisionStatus, 'APPLIED');
  assert.equal(decision.requiresTeacherApproval, false);
  assert.equal(decision.previousConfiguration.audioOutput, 'ENABLED');
  assert.equal(decision.proposedConfiguration.audioOutput, 'MUTED');
  assert.deepEqual(decision.changedVariables, ['audioOutput']);
  assert.equal(decision.evidence.autoUnmute, false);
  assert.equal(decision.evidence.studentAudioMuted, true);
  assert.equal(result.effectiveConfiguration.audioOutput, 'MUTED');
  assert.ok(decision.priority > DECISION_PRIORITY_BANDS.TEACHER_OVERRIDE);

  const repeated = engine.evaluate(input);
  onlyPrimaryOfRule(repeated, 'NO_ACTION');
  const rejected = repeated.rejectedDecisions.find((d) => d.ruleId === 'R011');
  assert.ok(rejected);
  assert.match(rejected.reason, /Same evidence already evaluated/);
  assert.equal(
    engine.getHistory().getAppliedDecisions().filter((d) => d.ruleId === 'R011')
      .length,
    1,
  );

  // Already muted remains muted; no unmute is ever proposed.
  const alreadyMuted = engine.evaluate(
    makeInput({
      presentationSettings: withConfig({ audioOutput: 'MUTED' }),
      recentInteractions: [
        muteEvent,
        makeEvent('AUDIO_MUTED', at(20), { eventId: 'evt-mute-2' }),
      ],
      now: at(30),
    }),
  );
  const already = onlyPrimaryOfRule(alreadyMuted, 'R011');
  assert.deepEqual(already.changedVariables, []);
  assert.equal(already.proposedConfiguration.audioOutput, 'MUTED');
  assert.equal(alreadyMuted.effectiveConfiguration.audioOutput, 'MUTED');

  const unmuted = engine.evaluate(
    makeInput({
      recentInteractions: [
        muteEvent,
        makeEvent('AUDIO_UNMUTED', at(40), { eventId: 'evt-unmute-1' }),
      ],
      now: at(50),
    }),
  );
  onlyPrimaryOfRule(unmuted, 'NO_ACTION');
  assert.equal(unmuted.decisions.some((d) => d.ruleId === 'R011'), false);
});

// ---------------------------------------------------------------------------
// R012 — skipped activities
// ---------------------------------------------------------------------------

test('R012 offers an alternative activity or break after 2 consecutive skipped activities without penalty', () => {
  const engine = createEngine();
  const result = engine.evaluate(
    makeInput({
      trialHistory: [
        makeTrialEntry('trial-skip-1', 'SKIPPED'),
        makeTrialEntry('trial-skip-2', 'SKIPPED'),
      ],
      now: at(10),
    }),
  );
  const decision = onlyPrimaryOfRule(result, 'R012');
  assert.equal(
    decision.recommendedAction,
    'OFFER_ALTERNATIVE_ACTIVITY_OR_BREAK',
  );
  assert.equal(decision.decisionStatus, 'APPLIED');
  assert.equal(decision.requiresTeacherApproval, false);
  assert.deepEqual(decision.changedVariables, []);
  assert.deepEqual(decision.previousConfiguration, decision.proposedConfiguration);
  assert.equal(decision.evidence.consecutiveSkippedActivities, 2);
  assert.equal(decision.evidence.penalized, false);
  assert.equal(decision.evidence.markedIncorrect, false);
});

test('R012 ignores non-consecutive skips, requires sufficient data and supports interaction-event fallback', () => {
  const engine = createEngine();
  const mixed = engine.evaluate(
    makeInput({
      trialHistory: [
        makeTrialEntry('trial-skip-1', 'SKIPPED'),
        makeTrialEntry('trial-done-2', 'CORRECT'),
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(mixed, 'NO_ACTION');
  assert.equal(mixed.decisions.some((d) => d.ruleId === 'R012'), false);

  const insufficient = engine.evaluate(
    makeInput({
      trialHistory: [makeTrialEntry('trial-skip-1', 'SKIPPED')],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(insufficient, 'NO_ACTION');
  assert.ok(
    (insufficient.primaryDecision.evidence.insufficientDataRules as readonly string[]).includes(
      'R012',
    ),
  );

  const fallbackEngine = createEngine();
  const fallback = fallbackEngine.evaluate(
    makeInput({
      trialHistory: [],
      recentInteractions: [
        makeEvent('ACTIVITY_SKIPPED', at(0), {
          trialId: 'trial-skip-a',
          outcome: 'SKIPPED',
        }),
        makeEvent('ACTIVITY_SKIPPED', at(1), {
          trialId: 'trial-skip-b',
          outcome: 'SKIPPED',
        }),
      ],
      now: at(10),
    }),
  );
  const fallbackDecision = onlyPrimaryOfRule(fallback, 'R012');
  assert.equal(
    fallbackDecision.recommendedAction,
    'OFFER_ALTERNATIVE_ACTIVITY_OR_BREAK',
  );
  assert.deepEqual(fallbackDecision.evidence.skippedTrialIds, [
    'trial-skip-a',
    'trial-skip-b',
  ]);
});

// ---------------------------------------------------------------------------
// R013 — sensor observations
// ---------------------------------------------------------------------------

test('R013 records sensor observations only when the optional research setting is enabled and never changes configuration', () => {
  const observation = {
    observationId: 'obs-1',
    sessionId: SESSION_ID,
    trialId: TRIAL_ID,
    objectiveId: OBJECTIVE_ID,
    kind: 'HEAD_POSITION_CHANGE' as const,
    observedAt: at(0),
  };

  const disabled = createEngine();
  const disabledResult = disabled.evaluate(
    makeInput({ sensorObservation: observation, now: at(10) }),
  );
  onlyPrimaryOfRule(disabledResult, 'NO_ACTION');
  assert.equal(disabledResult.decisions.some((d) => d.ruleId === 'R013'), false);
  const serialized = JSON.stringify(disabledResult.decisions);
  assert.equal(serialized.includes('obs-1'), false);
  assert.equal(serialized.includes('HEAD_POSITION_CHANGE'), false);
  assert.equal(disabled.getHistory().getAll().some((d) => d.ruleId === 'R013'), false);

  const enabled = createEngine({ researchObservation: { enabled: true } });
  const enabledInput = makeInput({ sensorObservation: observation, now: at(10) });
  const enabledResult = enabled.evaluate(enabledInput);
  const decision = onlyPrimaryOfRule(enabledResult, 'R013');
  assert.equal(decision.recommendedAction, 'RECORD_SENSOR_OBSERVATION_ONLY');
  assert.equal(decision.decisionStatus, 'APPLIED');
  assert.equal(decision.requiresTeacherApproval, false);
  assert.deepEqual(decision.previousConfiguration, decision.proposedConfiguration);
  assert.deepEqual(decision.changedVariables, []);
  assert.equal(decision.evidence.researchObservationEnabled, true);
  assert.equal(decision.evidence.affectsAssessment, false);
  assert.equal(decision.evidence.affectsDifficulty, false);
  assert.equal(decision.evidence.affectsConfiguration, false);
  assert.equal(decision.evidence.observationId, 'obs-1');
  assert.ok(decision.priority >= DECISION_PRIORITY_BANDS.PRIVACY_AND_SENSORY_PREFERENCES);
  assert.equal(enabledResult.effectiveConfiguration.targetSize, 'STANDARD');

  const repeated = enabled.evaluate(enabledInput);
  onlyPrimaryOfRule(repeated, 'NO_ACTION');
  const rejected = repeated.rejectedDecisions.find((d) => d.ruleId === 'R013');
  assert.ok(rejected);
  assert.match(rejected.reason, /Same evidence already evaluated/);
});

test('R013 observation-only recording is non-blocking and never affects learning decisions', () => {
  const engine = createEngine({
    researchObservation: { enabled: true },
  });
  const result = engine.evaluate(
    makeInput({
      sensorObservation: {
        observationId: 'obs-2',
        sessionId: SESSION_ID,
        trialId: TRIAL_ID,
        objectiveId: OBJECTIVE_ID,
        kind: 'HEAD_MOVEMENT_CHANGE',
        observedAt: at(0),
      },
      performanceHistory: [
        makePerformance('INCORRECT', at(1)),
        makePerformance('INCORRECT', at(2)),
      ],
      now: at(10),
    }),
  );
  const primary = onlyPrimaryOfRule(result, 'R007');
  assert.equal(primary.decisionStatus, 'PROPOSED');
  assert.equal(result.effectiveConfiguration.difficultyLevel, 1);
  const observationDecision = result.decisions.find((d) => d.ruleId === 'R013');
  assert.ok(observationDecision);
  assert.equal(observationDecision.decisionStatus, 'APPLIED');
  assert.deepEqual(observationDecision.changedVariables, []);
  assert.equal(primary.evidence.difficultyChanged, undefined);
});

// ---------------------------------------------------------------------------
// R014 — teacher override
// ---------------------------------------------------------------------------

test('R014 applies an approved teacher override that changes one adaptation variable', () => {
  const engine = createEngine();
  const override: TeacherOverride = {
    overrideId: 'override-1',
    approved: true,
    configuration: { targetSize: 'LARGE' },
    reason: 'Teacher requested larger targets for this activity.',
  };
  const result = engine.evaluate(
    makeInput({ teacherOverrides: [override], now: at(10) }),
  );
  const decision = onlyPrimaryOfRule(result, 'R014');
  assert.equal(decision.recommendedAction, 'APPLY_TEACHER_OVERRIDE');
  assert.equal(decision.decisionStatus, 'APPLIED');
  assert.equal(decision.requiresTeacherApproval, false);
  assert.equal(decision.previousConfiguration.targetSize, 'STANDARD');
  assert.equal(decision.proposedConfiguration.targetSize, 'LARGE');
  assert.deepEqual(decision.changedVariables, ['targetSize']);
  assert.equal(decision.evidence.overrideId, 'override-1');
  assert.equal(decision.evidence.teacherApproved, true);
  assert.equal(result.effectiveConfiguration.targetSize, 'LARGE');
  assert.equal(getRulePriorityDescriptor('R014').band, 'TEACHER_OVERRIDE');
});

test('R014 rejects unapproved, multi-variable, invalid, no-op and out-of-scope overrides', () => {
  const engine = createEngine();
  const rejectedOverride = (
    result: DecisionEvaluation,
  ): DecisionRecord | undefined =>
    result.rejectedDecisions.find((d) => d.ruleId === 'R014');

  const unapproved = engine.evaluate(
    makeInput({
      teacherOverrides: [
        {
          overrideId: 'override-unapproved',
          approved: false,
          configuration: { targetSize: 'LARGE' },
        },
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(unapproved, 'NO_ACTION');
  assert.match(rejectedOverride(unapproved)?.reason ?? '', /not been approved/);
  assert.equal(unapproved.effectiveConfiguration.targetSize, 'STANDARD');

  const multi = engine.evaluate(
    makeInput({
      teacherOverrides: [
        {
          overrideId: 'override-multi',
          approved: true,
          configuration: { targetSize: 'LARGE', dragMode: 'TAP_TO_SELECT' },
        },
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(multi, 'NO_ACTION');
  assert.match(rejectedOverride(multi)?.reason ?? '', /more than one adaptation variable/);
  assert.equal(multi.effectiveConfiguration.targetSize, 'STANDARD');
  assert.equal(multi.effectiveConfiguration.dragMode, 'DRAG');

  const invalidValue = engine.evaluate(
    makeInput({
      teacherOverrides: [
        {
          overrideId: 'override-invalid',
          approved: true,
          configuration: { targetSize: 'GIANT' },
        } as unknown as TeacherOverride,
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(invalidValue, 'NO_ACTION');
  assert.match(rejectedOverride(invalidValue)?.reason ?? '', /invalid value/);

  const unknownField = engine.evaluate(
    makeInput({
      teacherOverrides: [
        {
          overrideId: 'override-unknown',
          approved: true,
          configuration: { unknownVariable: true },
        } as unknown as TeacherOverride,
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(unknownField, 'NO_ACTION');
  assert.match(rejectedOverride(unknownField)?.reason ?? '', /unsupported configuration field/);

  const noOp = engine.evaluate(
    makeInput({
      teacherOverrides: [
        {
          overrideId: 'override-noop',
          approved: true,
          configuration: { targetSize: 'STANDARD' },
        },
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(noOp, 'NO_ACTION');
  assert.match(rejectedOverride(noOp)?.reason ?? '', /does not change/);

  const outOfScope = engine.evaluate(
    makeInput({
      teacherOverrides: [
        {
          overrideId: 'override-other-session',
          approved: true,
          configuration: { targetSize: 'LARGE' },
          sessionId: 'other-session',
        },
        {
          overrideId: 'override-inactive',
          approved: true,
          configuration: { targetSize: 'LARGE' },
          active: false,
        },
        {
          overrideId: 'override-future',
          approved: true,
          configuration: { targetSize: 'LARGE' },
          createdAt: at(5000),
        },
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(outOfScope, 'NO_ACTION');
  assert.equal(outOfScope.decisions.some((d) => d.ruleId === 'R014'), false);
});

test('R014 cannot enable audio while a student mute is active', () => {
  const engine = createEngine();
  const result = engine.evaluate(
    makeInput({
      presentationSettings: withConfig({ audioOutput: 'MUTED' }),
      recentInteractions: [
        makeEvent('AUDIO_MUTED', at(0), { eventId: 'evt-mute-guard' }),
      ],
      teacherOverrides: [
        {
          overrideId: 'override-unmute',
          approved: true,
          configuration: { audioOutput: 'ENABLED' },
        },
      ],
      now: at(10),
    }),
  );
  const primary = onlyPrimaryOfRule(result, 'R011');
  assert.equal(primary.decisionStatus, 'APPLIED');
  assert.equal(result.effectiveConfiguration.audioOutput, 'MUTED');
  const overrideDecision = result.decisions.find((d) => d.ruleId === 'R014');
  assert.ok(overrideDecision);
  assert.equal(overrideDecision.decisionStatus, 'REJECTED');
  assert.equal(overrideDecision.evidence.blockedByStudentMute, true);
  assert.match(overrideDecision.reason, /student mute is active|cannot enable audio/i);
});

// ---------------------------------------------------------------------------
// Simultaneous triggers and one-variable-at-a-time policy
// ---------------------------------------------------------------------------

test('simultaneous triggers resolve by priority and log suppressed rules as rejected', () => {
  const engine = createEngine();
  const result = engine.evaluate(
    makeInput({
      recentInteractions: [
        makeEvent('BREAK_REQUESTED', at(0), { eventId: 'evt-break-prio' }),
        makeEvent('HELP_REQUESTED', at(1), { eventId: 'evt-help-prio' }),
        makeEvent('TARGET_MISSED', at(2)),
        makeEvent('TARGET_MISSED', at(3)),
        makeEvent('TARGET_MISSED', at(4)),
        makeEvent('TARGET_SELECTED', at(5)),
        makeEvent('TARGET_SELECTED', at(6)),
      ],
      now: at(10),
    }),
  );
  const primary = onlyPrimaryOfRule(result, 'R001');
  assert.equal(primary.decisionStatus, 'APPLIED');
  assert.equal(result.effectiveConfiguration.targetSize, 'STANDARD');
  const rejectedRules = result.rejectedDecisions.map((d) => d.ruleId);
  assert.ok(rejectedRules.includes('R003'));
  assert.ok(rejectedRules.includes('R004'));
  const rejectedR004 = result.rejectedDecisions.find(
    (d) => d.ruleId === 'R004',
  );
  assert.ok(rejectedR004);
  assert.match(rejectedR004.reason, /Suppressed by higher-priority rule R001/);
  assert.equal(rejectedR004.evidence.suppressedByRuleId, 'R001');
  assert.equal(rejectedR004.evidence.suppressedByDecisionId, primary.decisionId);
  // Priority ordering in the decision list: student control (R001) before
  // accessibility (R004) before assistance (R003).
  const rules = decisionRules(result);
  assert.ok(rules.indexOf('R001') < rules.indexOf('R004'));
  assert.ok(rules.indexOf('R004') < rules.indexOf('R003'));
});

test('accessibility outranks learning difficulty and only one adaptation variable changes', () => {
  const engine = createEngine();
  const result = engine.evaluate(
    makeInput({
      recentInteractions: [
        makeEvent('TARGET_MISSED', at(0)),
        makeEvent('TARGET_MISSED', at(1)),
        makeEvent('TARGET_MISSED', at(2)),
        makeEvent('TARGET_SELECTED', at(3)),
        makeEvent('TARGET_SELECTED', at(4)),
      ],
      performanceHistory: [
        makePerformance('INCORRECT', at(5)),
        makePerformance('INCORRECT', at(6)),
      ],
      now: at(10),
    }),
  );
  const primary = onlyPrimaryOfRule(result, 'R004');
  assert.equal(primary.decisionStatus, 'APPLIED');
  assert.deepEqual(primary.changedVariables, ['targetSize']);
  assert.equal(result.effectiveConfiguration.targetSize, 'LARGE');
  assert.equal(result.effectiveConfiguration.practiceMode, 'STANDARD');
  assert.equal(result.effectiveConfiguration.difficultyLevel, 1);
  const rejectedR007 = result.rejectedDecisions.find(
    (d) => d.ruleId === 'R007',
  );
  assert.ok(rejectedR007);
  assert.match(rejectedR007.reason, /Suppressed by higher-priority rule R004/);
  assert.equal(result.proposedDecisions.length, 0);
});

test('teacher override outranks accessibility and learning difficulty but loses to student break controls', () => {
  const engine = createEngine();
  const override: TeacherOverride = {
    overrideId: 'override-priority',
    approved: true,
    configuration: { targetSize: 'EXTRA_LARGE' },
  };
  const overrideResult = engine.evaluate(
    makeInput({
      teacherOverrides: [override],
      recentInteractions: [
        makeEvent('TARGET_MISSED', at(0)),
        makeEvent('TARGET_MISSED', at(1)),
        makeEvent('TARGET_MISSED', at(2)),
        makeEvent('TARGET_SELECTED', at(3)),
        makeEvent('TARGET_SELECTED', at(4)),
      ],
      performanceHistory: [
        makePerformance('INCORRECT', at(5)),
        makePerformance('INCORRECT', at(6)),
      ],
      now: at(10),
    }),
  );
  const primaryOverride = onlyPrimaryOfRule(overrideResult, 'R014');
  assert.equal(primaryOverride.decisionStatus, 'APPLIED');
  assert.equal(overrideResult.effectiveConfiguration.targetSize, 'EXTRA_LARGE');
  assert.equal(overrideResult.effectiveConfiguration.practiceMode, 'STANDARD');
  assert.ok(
    overrideResult.rejectedDecisions.some(
      (d) =>
        d.ruleId === 'R004' &&
        d.evidence.suppressedByRuleId === 'R014',
    ),
  );
  assert.ok(
    overrideResult.rejectedDecisions.some(
      (d) =>
        d.ruleId === 'R007' &&
        d.evidence.suppressedByRuleId === 'R014',
    ),
  );

  const breakEngine = createEngine();
  const breakResult = breakEngine.evaluate(
    makeInput({
      teacherOverrides: [override],
      recentInteractions: [
        makeEvent('BREAK_REQUESTED', at(0), { eventId: 'evt-break-override' }),
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(breakResult, 'R001');
  assert.equal(breakResult.effectiveConfiguration.targetSize, 'STANDARD');
  const rejectedOverride = breakResult.rejectedDecisions.find(
    (d) => d.ruleId === 'R014',
  );
  assert.ok(rejectedOverride);
  assert.match(rejectedOverride.reason, /Suppressed by higher-priority rule R001/);
});

// ---------------------------------------------------------------------------
// Configurable thresholds, cooldown, event scope, history and resolutions
// ---------------------------------------------------------------------------

test('thresholds are configurable per evaluation and validated', () => {
  const engine = createEngine();
  const customThresholds = engine.evaluate(
    makeInput({
      thresholds: { targetSize: { windowSize: 3, missThreshold: 2 } },
      recentInteractions: [
        makeEvent('TARGET_MISSED', at(0)),
        makeEvent('TARGET_MISSED', at(1)),
        makeEvent('TARGET_SELECTED', at(2)),
      ],
      now: at(10),
    }),
  );
  const decision = onlyPrimaryOfRule(customThresholds, 'R004');
  assert.equal(decision.evidence.windowSize, 3);
  assert.equal(decision.evidence.missThreshold, 2);
  assert.equal(decision.evidence.missCount, 2);
  assert.equal(decision.decisionStatus, 'APPLIED');

  const configurableEngine = createEngine({
    learningSupport: { consecutiveIncorrectThreshold: 3 },
    targetSize: { windowSize: 2, missThreshold: 2 },
  });
  const noTrigger = configurableEngine.evaluate(
    makeInput({
      performanceHistory: [
        makePerformance('INCORRECT', at(0)),
        makePerformance('INCORRECT', at(1)),
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(noTrigger, 'NO_ACTION');
  assert.equal(noTrigger.decisions.some((d) => d.ruleId === 'R007'), false);
  const trigger = configurableEngine.evaluate(
    makeInput({
      performanceHistory: [
        makePerformance('INCORRECT', at(0)),
        makePerformance('INCORRECT', at(1)),
        makePerformance('INCORRECT', at(2)),
      ],
      now: at(10),
    }),
  );
  assert.equal(onlyPrimaryOfRule(trigger, 'R007').evidence.consecutiveIncorrect, 3);
  assert.equal(DEFAULT_DECISION_RULE_CONFIG.learningSupport.consecutiveIncorrectThreshold, 2);

  assert.throws(
    () => resolveDecisionRuleConfig({ targetSize: { windowSize: 0 } }),
    RangeError,
  );
  assert.throws(
    () =>
      resolveDecisionRuleConfig({
        targetSize: { windowSize: 3, missThreshold: 4 },
      }),
    RangeError,
  );
  assert.throws(
    () => resolveDecisionRuleConfig({ inactivity: { waitingPeriodMs: -1 } }),
    RangeError,
  );
  assert.throws(
    () =>
      resolveDecisionRuleConfig({
        cooldownOverridesMs: { R004: -5 },
      }),
    RangeError,
  );
});

test('cooldown prevents rapid re-firing after new evidence until the configured period elapses', () => {
  const engine = createEngine({ defaultCooldownMs: 1000 });
  const initialEvents = [
    makeEvent('TARGET_MISSED', at(0)),
    makeEvent('TARGET_MISSED', at(1)),
    makeEvent('TARGET_MISSED', at(2)),
    makeEvent('TARGET_SELECTED', at(3)),
    makeEvent('TARGET_SELECTED', at(4)),
  ];
  const first = engine.evaluate(
    makeInput({ recentInteractions: initialEvents, now: at(100) }),
  );
  const firstDecision = onlyPrimaryOfRule(first, 'R004');
  assert.equal(firstDecision.proposedConfiguration.targetSize, 'LARGE');

  const newEvidence = [
    ...initialEvents,
    makeEvent('TARGET_MISSED', at(200)),
  ];
  const duringCooldown = engine.evaluate(
    makeInput({
      presentationSettings: first.effectiveConfiguration,
      recentInteractions: newEvidence,
      now: at(600),
    }),
  );
  onlyPrimaryOfRule(duringCooldown, 'NO_ACTION');
  const cooldownRejected = duringCooldown.rejectedDecisions.find(
    (d) => d.ruleId === 'R004',
  );
  assert.ok(cooldownRejected);
  assert.match(cooldownRejected.reason, /cooldown/i);
  assert.equal(
    typeof cooldownRejected.evidence.cooldownRemainingMs,
    'number',
  );
  assert.equal(duringCooldown.effectiveConfiguration.targetSize, 'LARGE');

  const afterCooldown = engine.evaluate(
    makeInput({
      presentationSettings: first.effectiveConfiguration,
      recentInteractions: newEvidence,
      now: at(1101),
    }),
  );
  const secondDecision = onlyPrimaryOfRule(afterCooldown, 'R004');
  assert.equal(secondDecision.decisionStatus, 'APPLIED');
  assert.equal(secondDecision.proposedConfiguration.targetSize, 'EXTRA_LARGE');
  assert.equal(
    engine.getHistory().getAppliedDecisions().filter((d) => d.ruleId === 'R004')
      .length,
    2,
  );
});

test('future events and events from other sessions, objectives or trials are not processed', () => {
  const engine = createEngine();
  const ignored = engine.evaluate(
    makeInput({
      recentInteractions: [
        makeEvent('BREAK_REQUESTED', at(0), {
          sessionId: 'other-session',
          eventId: 'evt-other-session',
        }),
        makeEvent('BREAK_REQUESTED', at(0), {
          objectiveId: 'OTHER-OBJ',
          eventId: 'evt-other-objective',
        }),
        makeEvent('BREAK_REQUESTED', at(0), {
          trialId: 'other-trial',
          eventId: 'evt-other-trial',
        }),
        makeEvent('BREAK_REQUESTED', at(5000), { eventId: 'evt-future' }),
        makeEvent('TARGET_MISSED', at(0), { trialId: 'other-trial' }),
        makeEvent('TARGET_MISSED', at(1), { trialId: 'other-trial' }),
        makeEvent('TARGET_MISSED', at(2), { trialId: 'other-trial' }),
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(ignored, 'NO_ACTION');
  assert.equal(ignored.decisions.some((d) => d.ruleId === 'R001'), false);
  assert.equal(ignored.decisions.some((d) => d.ruleId === 'R004'), false);

  const valid = engine.evaluate(
    makeInput({
      recentInteractions: [
        makeEvent('BREAK_REQUESTED', at(5), { eventId: 'evt-valid-break' }),
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(valid, 'R001');

  const futurePerformance = engine.evaluate(
    makeInput({
      currentTrial: createTrial({ startedAt: at(6_000) }),
      performanceHistory: [
        makePerformance('INCORRECT', at(7_000)),
        makePerformance('INCORRECT', at(8_000)),
      ],
      now: at(10),
    }),
  );
  onlyPrimaryOfRule(futurePerformance, 'NO_ACTION');
  assert.equal(futurePerformance.decisions.some((d) => d.ruleId === 'R007'), false);
});

test('session-level student controls apply between trials without accepting unrelated objectives', () => {
  const engine = createEngine();
  const result = engine.evaluate(
    makeInput({
      currentTrial: null,
      recentInteractions: [
        makeEvent('BREAK_REQUESTED', at(0), {
          sessionId: 'other-session',
          objectiveId: OBJECTIVE_ID,
          eventId: 'evt-between-other-session',
        }),
        makeEvent('BREAK_REQUESTED', at(1), {
          objectiveId: 'OTHER-OBJ',
          eventId: 'evt-between-other-objective',
        }),
        makeEvent('BREAK_REQUESTED', at(2), {
          objectiveId: OBJECTIVE_ID,
          eventId: 'evt-between-valid',
        }),
      ],
      now: at(10),
    }),
  );
  const decision = onlyPrimaryOfRule(result, 'R001');
  assert.equal(decision.trialId, null);
  assert.equal(decision.objectiveId, null);
  assert.equal(decision.evidence.breakRequestEventId, 'evt-between-valid');
});

test('history logs proposed, applied, rejected and no-action decisions separately', () => {
  const engine = createEngine();
  const noAction = engine.evaluate(makeInput({ now: at(10) }));
  assert.equal(noAction.primaryDecision.decisionStatus, 'NO_ACTION');

  const applied = engine.evaluate(
    makeInput({
      recentInteractions: [
        makeEvent('BREAK_REQUESTED', at(0), { eventId: 'evt-history-break' }),
      ],
      now: at(10),
    }),
  );
  assert.equal(applied.primaryDecision.decisionStatus, 'APPLIED');

  const dragEvents = [
    makeEvent('DRAG_FAILED', at(10), { eventId: 'evt-drag-h1' }),
    makeEvent('DRAG_FAILED', at(11), { eventId: 'evt-drag-h2' }),
  ];
  const proposed = engine.evaluate(
    makeInput({ recentInteractions: dragEvents, now: at(20) }),
  );
  assert.equal(proposed.primaryDecision.decisionStatus, 'PROPOSED');

  const rejected = engine.evaluate(
    makeInput({ recentInteractions: dragEvents, now: at(20) }),
  );
  assert.ok(
    rejected.rejectedDecisions.some(
      (d) =>
        d.ruleId === 'R005' &&
        /Same evidence already evaluated/.test(d.reason),
    ),
  );

  const history = engine.getHistory();
  assert.equal(history.getAppliedDecisions().some((d) => d.ruleId === 'R001'), true);
  assert.equal(history.getProposedDecisions().some((d) => d.ruleId === 'R005'), true);
  assert.equal(history.getRejectedDecisions().some((d) => d.ruleId === 'R005'), true);
  // The repeated-evidence evaluation also yields a NO_ACTION fallback, so
  // there are two NO_ACTION records: the initial one and the fallback.
  assert.equal(history.getNoActionDecisions().length, 2);
  const all = history.getAll();
  assert.equal(
    all.length,
    history.getAppliedDecisions().length +
      history.getProposedDecisions().length +
      history.getRejectedDecisions().length +
      history.getNoActionDecisions().length,
  );
  for (const status of ['APPLIED', 'PROPOSED', 'REJECTED', 'NO_ACTION'] as const) {
    assert.ok(
      all
        .filter((decision) => decision.decisionStatus === status)
        .every((decision) => decision.reason.length > 0),
    );
  }
});

test('teacher approval and rejection resolutions are logged without mutating decisions and rejected rules are not re-proposed', () => {
  const engine = createEngine();
  const dragEvents = [
    makeEvent('DRAG_FAILED', at(0), { eventId: 'evt-drag-r1' }),
    makeEvent('DRAG_FAILED', at(1), { eventId: 'evt-drag-r2' }),
  ];
  const proposed = engine.evaluate(
    makeInput({ recentInteractions: dragEvents, now: at(10) }),
  );
  const proposedDecision = onlyPrimaryOfRule(proposed, 'R005');
  assert.equal(proposedDecision.decisionStatus, 'PROPOSED');

  const resolution = engine.rejectDecision(proposedDecision.decisionId, {
    reason: 'Teacher prefers more drag practice first.',
    approvedBy: 'teacher-test-1',
  });
  assert.ok(resolution);
  assert.equal(resolution.status, 'REJECTED');
  assert.equal(resolution.approvedBy, 'teacher-test-1');
  assert.equal(resolution.reason, 'Teacher prefers more drag practice first.');
  assert.equal(resolution.resolvedAt, BASE_TIME);
  // Original record is append-only and unchanged.
  const stored = engine.getHistory().getDecision(proposedDecision.decisionId);
  assert.ok(stored);
  assert.equal(stored.decisionStatus, 'PROPOSED');
  assert.deepEqual(stored.proposedConfiguration.dragMode, 'TAP_TO_SELECT');
  // Second resolution attempt is rejected.
  assert.equal(
    engine.approveDecision(proposedDecision.decisionId),
    null,
  );

  // Fresh evidence in the same session must not re-propose the rejected rule.
  const fresh = engine.evaluate(
    makeInput({
      recentInteractions: [
        ...dragEvents,
        makeEvent('DRAG_FAILED', at(20), { eventId: 'evt-drag-r3' }),
      ],
      now: at(30),
    }),
  );
  onlyPrimaryOfRule(fresh, 'NO_ACTION');
  const rejectedAgain = fresh.rejectedDecisions.find(
    (d) => d.ruleId === 'R005',
  );
  assert.ok(rejectedAgain);
  assert.match(rejectedAgain.reason, /Teacher rejected R005 for this session/);
  assert.equal(
    engine.getHistory().getProposedDecisions().filter((d) => d.ruleId === 'R005')
      .length,
    1,
  );

  // Approval on a separate proposed decision keeps the original record and
  // exposes the proposed configuration for the caller to apply.
  const progressionEngine = createEngine();
  const progression = progressionEngine.evaluate(
    makeInput({ trialHistory: progressionEntries(), now: at(10) }),
  );
  const r008 = onlyPrimaryOfRule(progression, 'R008');
  const approval = progressionEngine.approveDecision(r008.decisionId, {
    approvedBy: 'teacher-test-2',
  });
  assert.ok(approval);
  assert.equal(approval.status, 'APPROVED');
  assert.equal(progressionEngine.getHistory().getResolutions(r008.decisionId).length, 1);
  assert.equal(approval.resolvedAt, BASE_TIME);
  assert.equal(r008.decisionStatus, 'PROPOSED');
  assert.equal(r008.requiresTeacherApproval, true);
  assert.equal(r008.proposedConfiguration.difficultyLevel, 2);
  assert.equal(progression.effectiveConfiguration.difficultyLevel, 1);
  // Non-PROPOSED / unknown decisions cannot be resolved.
  assert.equal(progressionEngine.approveDecision('missing-id'), null);
});

test('all 14 rule ids are exported and evaluated deterministically', () => {
  assert.deepEqual([...DECISION_RULE_IDS], [
    'R001',
    'R002',
    'R003',
    'R004',
    'R005',
    'R006',
    'R007',
    'R008',
    'R009',
    'R010',
    'R011',
    'R012',
    'R013',
    'R014',
  ]);
  const engineA = createEngine();
  const engineB = createEngine();
  const buildInput = (): DecisionInput =>
    makeInput({
      recentInteractions: [
        makeEvent('TARGET_MISSED', at(0), { eventId: 'fixed-1' }),
        makeEvent('TARGET_MISSED', at(1), { eventId: 'fixed-2' }),
        makeEvent('TARGET_MISSED', at(2), { eventId: 'fixed-3' }),
        makeEvent('TARGET_SELECTED', at(3), { eventId: 'fixed-4' }),
        makeEvent('TARGET_SELECTED', at(4), { eventId: 'fixed-5' }),
      ],
      now: at(10),
    });
  const resultA = engineA.evaluate(buildInput());
  const resultB = engineB.evaluate(buildInput());
  assert.deepEqual(
    {
      ruleId: resultA.primaryDecision.ruleId,
      action: resultA.primaryDecision.recommendedAction,
      proposed: resultA.primaryDecision.proposedConfiguration,
      evidence: resultA.primaryDecision.evidence,
    },
    {
      ruleId: resultB.primaryDecision.ruleId,
      action: resultB.primaryDecision.recommendedAction,
      proposed: resultB.primaryDecision.proposedConfiguration,
      evidence: resultB.primaryDecision.evidence,
    },
  );
});

// Keep imported type used even when individual tests narrow it.
const _accessibilityTypeCheck: AccessibilitySettingsOverrides | undefined = undefined;
const _adaptationTypeCheck: Partial<AdaptationVariables> | undefined = undefined;
void _accessibilityTypeCheck;
void _adaptationTypeCheck;
