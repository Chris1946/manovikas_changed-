import type { ActivityTrial } from '../types/ActivityTrial';
import type { LearningSession } from '../types/LearningSession';
import type { PerformanceRecord } from '../types/PerformanceRecord';
import type { StudentLearningPreferences } from '../types/StudentLearningProfile';
import {
  isHighImpactRule,
  type DecisionRuleConfig,
  type DecisionRuleConfigOverrides,
} from './DecisionRuleConfig';
import { RULE_PRIORITIES } from './DecisionPriority';
import {
  ADAPTATION_VARIABLES,
  RULE_VERSION,
  applyConfigurationChange,
  getChangedVariables,
  validateConfigurationChange,
  validatePresentationSettings,
  type AccessibilitySettings,
  type AccessibilitySettingsOverrides,
  type AdaptationVariable,
  type ConfigurationChange,
  type DecisionEvidence,
  type DecisionInteractionEvent,
  type DecisionInteractionType,
  type DecisionRuleId,
  type PresentationSettings,
  type RecommendedActionType,
  type SensorObservationInput,
  type TeacherOverride,
  type TrialHistoryEntry,
} from './DecisionTypes';

// ---------------------------------------------------------------------------
// Input shape
// ---------------------------------------------------------------------------

/**
 * Complete deterministic snapshot supplied to one decision evaluation.
 *
 * The engine never reads the clock, database, DOM or React state directly.
 * `now` (or the engine-injected clock) defines the evaluation timestamp;
 * events/records after `now`, from another session/student/objective or from
 * another trial are ignored by the relevant rules.
 */
export interface DecisionInput {
  readonly session: LearningSession;
  readonly currentTrial: ActivityTrial | null;
  readonly studentPreferences: StudentLearningPreferences;
  /** Optional explicit accessibility settings; merged over preference defaults. */
  readonly accessibilitySettings?: AccessibilitySettingsOverrides;
  /** Current presentation/adaptation configuration snapshot. */
  readonly presentationSettings: PresentationSettings;
  /** Recent interaction events (Task 2 events plus decision-only controls). */
  readonly recentInteractions: readonly DecisionInteractionEvent[];
  /** Objective-level performance records (Task 1 shape). */
  readonly performanceHistory: readonly PerformanceRecord[];
  /** Completed-trial summaries used by R008 and R012. */
  readonly trialHistory?: readonly TrialHistoryEntry[];
  readonly teacherOverrides?: readonly TeacherOverride[];
  /** Optional research sensor observation (opt-in only, R013). */
  readonly sensorObservation?: SensorObservationInput;
  /** Per-evaluation threshold overrides (deep-merged over engine config). */
  readonly thresholds?: DecisionRuleConfigOverrides;
  /** Optional UTC ISO-8601 evaluation timestamp (overrides injected clock). */
  readonly now?: string;
}

// ---------------------------------------------------------------------------
// Pure rule evaluation result
// ---------------------------------------------------------------------------

export const RULE_EVALUATION_STATUSES = [
  'NOT_APPLICABLE',
  'INSUFFICIENT_DATA',
  'REJECTED',
  'CANDIDATE',
  'PASSIVE',
] as const;

export type RuleEvaluationStatus = (typeof RULE_EVALUATION_STATUSES)[number];

export interface RuleEvaluation {
  readonly ruleId: DecisionRuleId;
  readonly ruleVersion: string;
  readonly priority: number;
  readonly status: RuleEvaluationStatus;
  readonly recommendedAction: RecommendedActionType;
  readonly reason: string;
  readonly evidence: DecisionEvidence;
  readonly changes: readonly ConfigurationChange[];
  readonly evidenceKey: string | null;
  readonly requiresTeacherApproval: boolean;
}

export interface RuleEvaluationContext {
  readonly input: DecisionInput;
  readonly config: DecisionRuleConfig;
  readonly now: string;
  readonly nowMs: number;
  readonly accessibility: AccessibilitySettings;
  readonly presentationSettings: PresentationSettings;
  readonly currentTrial: ActivityTrial | null;
  /** Same session/student/objective, not future, sorted chronologically. */
  readonly sessionEvents: readonly DecisionInteractionEvent[];
  /** Current trial + objective, not future, sorted chronologically. */
  readonly currentScopeEvents: readonly DecisionInteractionEvent[];
}

// ---------------------------------------------------------------------------
// Accessibility defaults and timestamp helpers
// ---------------------------------------------------------------------------

export const DEFAULT_ACCESSIBILITY_SETTINGS: AccessibilitySettings = {
  malayalamFirst: true,
  largeTargets: false,
  singleTapAlternative: false,
  visualDemonstration: false,
  repeatedInstructions: false,
  reducedMotion: false,
  calmMode: false,
  noTimer: false,
  iconSupport: false,
  extendedResponseTime: false,
};

/**
 * Derives accessibility settings from teacher-maintained preferences, then
 * applies explicit overrides. Never infers from age, speech or ability.
 */
export function resolveAccessibilitySettings(
  preferences: StudentLearningPreferences,
  overrides: AccessibilitySettingsOverrides = {},
): AccessibilitySettings {
  const derived: AccessibilitySettings = {
    malayalamFirst: preferences.instructionLanguage !== 'en',
    largeTargets: preferences.inputSupports.largeTargets,
    singleTapAlternative: preferences.inputSupports.singleTapAlternative,
    visualDemonstration: preferences.promptSupports.visualDemonstration,
    repeatedInstructions: preferences.promptSupports.repeatInstructions,
    reducedMotion: preferences.motionPreference === 'REDUCED',
    calmMode: false,
    noTimer: preferences.prefersTimerHidden,
    iconSupport: false,
    extendedResponseTime: preferences.inputSupports.extendedResponseTime,
  };
  return { ...derived, ...overrides };
}

/** Parses an ISO-8601 timestamp into epoch milliseconds, or null if invalid. */
export function parseTimestampMs(value: string): number | null {
  if (typeof value !== 'string' || value.trim().length === 0) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function isEventInSession(
  event: DecisionInteractionEvent,
  input: DecisionInput,
  nowMs: number,
): boolean {
  const ms = parseTimestampMs(event.timestamp);
  if (ms === null || ms > nowMs) return false;
  if (event.sessionId !== input.session.id) return false;
  if (event.studentId !== input.session.config.studentId) return false;
  const trialObjective = input.currentTrial?.objectiveId ?? null;
  if (event.objectiveId !== undefined) {
    if (trialObjective !== null) {
      if (event.objectiveId !== trialObjective) return false;
    } else if (
      !input.session.config.learningObjectiveIds.includes(event.objectiveId)
    ) {
      // Between trials, only objectives that belong to this session are
      // considered in scope (session-level control events such as R001/R011).
      return false;
    }
  }
  return true;
}

function sortEventsChronologically(
  events: readonly DecisionInteractionEvent[],
): DecisionInteractionEvent[] {
  return events
    .map((event, index) => ({
      event,
      index,
      ms: parseTimestampMs(event.timestamp),
    }))
    .filter(
      (item): item is { event: DecisionInteractionEvent; index: number; ms: number } =>
        item.ms !== null,
    )
    .sort((a, b) => a.ms - b.ms || a.index - b.index)
    .map((item) => item.event);
}

export function createRuleEvaluationContext(
  input: DecisionInput,
  config: DecisionRuleConfig,
  now: string,
): RuleEvaluationContext {
  const nowMs = parseTimestampMs(now);
  if (nowMs === null) {
    throw new RangeError(`Invalid decision timestamp: ${String(now)}`);
  }
  const presentationSettings = validatePresentationSettings(
    input.presentationSettings,
  );
  const accessibility = resolveAccessibilitySettings(
    input.studentPreferences,
    input.accessibilitySettings ?? {},
  );
  const sessionEvents = sortEventsChronologically(
    input.recentInteractions.filter((event) =>
      isEventInSession(event, input, nowMs),
    ),
  );
  const currentTrial = input.currentTrial;
  const currentScopeEvents = currentTrial
    ? sessionEvents.filter((event) => event.trialId === currentTrial.id)
    : [];
  return {
    input,
    config,
    now,
    nowMs,
    accessibility,
    presentationSettings,
    currentTrial,
    sessionEvents,
    currentScopeEvents,
  };
}

// ---------------------------------------------------------------------------
// Small pure helpers
// ---------------------------------------------------------------------------

interface EvaluationFields {
  readonly status: RuleEvaluationStatus;
  readonly recommendedAction: RecommendedActionType;
  readonly reason: string;
  readonly evidence?: DecisionEvidence;
  readonly changes?: readonly ConfigurationChange[];
  readonly evidenceKey?: string | null;
}

function makeEvaluation(
  context: RuleEvaluationContext,
  ruleId: DecisionRuleId,
  fields: EvaluationFields,
): RuleEvaluation {
  return {
    ruleId,
    ruleVersion: RULE_VERSION,
    priority: RULE_PRIORITIES[ruleId],
    status: fields.status,
    recommendedAction: fields.recommendedAction,
    reason: fields.reason,
    evidence: fields.evidence ?? {},
    changes: fields.changes ?? [],
    evidenceKey: fields.evidenceKey ?? null,
    requiresTeacherApproval: isHighImpactRule(context.config, ruleId),
  };
}

function notApplicable(
  context: RuleEvaluationContext,
  ruleId: DecisionRuleId,
  reason: string,
): RuleEvaluation {
  return makeEvaluation(context, ruleId, {
    status: 'NOT_APPLICABLE',
    recommendedAction: 'NO_ACTION',
    reason,
  });
}

function insufficientData(
  context: RuleEvaluationContext,
  ruleId: DecisionRuleId,
  reason: string,
  evidence: DecisionEvidence,
): RuleEvaluation {
  return makeEvaluation(context, ruleId, {
    status: 'INSUFFICIENT_DATA',
    recommendedAction: 'NO_ACTION',
    reason,
    evidence,
  });
}

function rejected(
  context: RuleEvaluationContext,
  ruleId: DecisionRuleId,
  recommendedAction: RecommendedActionType,
  reason: string,
  evidence: DecisionEvidence = {},
  evidenceKey: string | null = null,
): RuleEvaluation {
  return makeEvaluation(context, ruleId, {
    status: 'REJECTED',
    recommendedAction,
    reason,
    evidence,
    evidenceKey,
  });
}

function candidate(
  context: RuleEvaluationContext,
  ruleId: DecisionRuleId,
  fields: Omit<EvaluationFields, 'status'>,
): RuleEvaluation {
  return makeEvaluation(context, ruleId, { ...fields, status: 'CANDIDATE' });
}

function passive(
  context: RuleEvaluationContext,
  ruleId: DecisionRuleId,
  fields: Omit<EvaluationFields, 'status'>,
): RuleEvaluation {
  return makeEvaluation(context, ruleId, { ...fields, status: 'PASSIVE' });
}

function isActiveSession(context: RuleEvaluationContext): boolean {
  return context.input.session.state === 'ACTIVE';
}

function hasRunningTrial(context: RuleEvaluationContext): boolean {
  return (
    isActiveSession(context) &&
    context.currentTrial !== null &&
    context.currentTrial.status === 'IN_PROGRESS'
  );
}

function isControlState(context: RuleEvaluationContext): boolean {
  const state = context.input.session.state;
  return state === 'ACTIVE' || state === 'PAUSED';
}

function latestEventOfType(
  events: readonly DecisionInteractionEvent[],
  type: DecisionInteractionType,
): DecisionInteractionEvent | null {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event && event.interactionType === type) return event;
  }
  return null;
}

function eventsOfType(
  events: readonly DecisionInteractionEvent[],
  types: readonly DecisionInteractionType[],
): readonly DecisionInteractionEvent[] {
  return events.filter((event) => types.includes(event.interactionType));
}

/**
 * Session-level preference/control events are limited to the current trial
 * (or untracked session events) so unrelated trials cannot trigger actions.
 */
function currentSessionLevelEvents(
  context: RuleEvaluationContext,
): readonly DecisionInteractionEvent[] {
  const trialId = context.currentTrial?.id;
  if (!trialId) return context.sessionEvents;
  return context.sessionEvents.filter(
    (event) => event.trialId === undefined || event.trialId === trialId,
  );
}

function isStudentMuteActive(context: RuleEvaluationContext): boolean {
  const preferenceEvents = currentSessionLevelEvents(context).filter(
    (event) =>
      event.interactionType === 'AUDIO_MUTED' ||
      event.interactionType === 'AUDIO_UNMUTED',
  );
  const latest = preferenceEvents[preferenceEvents.length - 1];
  return latest?.interactionType === 'AUDIO_MUTED';
}

function performanceRecordMs(record: PerformanceRecord): number | null {
  return parseTimestampMs(record.recordedAt);
}

/**
 * Objective-and-trial scoped countable performance records, sorted by
 * recordedAt. Missed taps, accessibility failures, skips and ungraded
 * outcomes are reported separately and never counted as incorrect answers.
 */
interface ScopedPerformance {
  readonly countable: readonly PerformanceRecord[];
  readonly skipped: number;
  readonly ungraded: number;
  readonly missedTaps: number;
  readonly accessibilityFailures: number;
}

function getScopedPerformance(
  context: RuleEvaluationContext,
): ScopedPerformance {
  const trial = context.currentTrial;
  const objectiveId = trial?.objectiveId ?? null;
  if (!trial || objectiveId === null) {
    return {
      countable: [],
      skipped: 0,
      ungraded: 0,
      missedTaps: 0,
      accessibilityFailures: 0,
    };
  }
  const candidates = context.input.performanceHistory
    .map((record, index) => ({
      record,
      index,
      ms: performanceRecordMs(record),
    }))
    .filter(
      (item): item is { record: PerformanceRecord; index: number; ms: number } =>
        item.ms !== null &&
        item.ms <= context.nowMs &&
        item.record.studentId === context.input.session.config.studentId &&
        item.record.sessionId === context.input.session.id &&
        item.record.trialId === trial.id &&
        item.record.objectiveId === objectiveId,
    )
    .sort((a, b) => a.ms - b.ms || a.index - b.index)
    .map((item) => item.record);

  let skipped = 0;
  let ungraded = 0;
  let missedTaps = 0;
  let accessibilityFailures = 0;
  const countable: PerformanceRecord[] = [];
  for (const record of candidates) {
    if (record.outcome === 'SKIPPED') {
      skipped += 1;
      continue;
    }
    if (record.outcome === 'UNGRADED') {
      ungraded += 1;
      continue;
    }
    if (record.responseClassification === 'MISSED_TAP') {
      missedTaps += 1;
      continue;
    }
    if (record.responseClassification === 'ACCESSIBILITY_FAILURE') {
      accessibilityFailures += 1;
      continue;
    }
    if (record.outcome === 'CORRECT' || record.outcome === 'INCORRECT') {
      countable.push(record);
    }
  }
  return { countable, skipped, ungraded, missedTaps, accessibilityFailures };
}

function isAssisted(record: PerformanceRecord): boolean {
  return record.assistanceType !== 'NONE' || record.assistanceRequested;
}

// ---------------------------------------------------------------------------
// R001 — BREAK REQUEST (student control, highest priority)
// ---------------------------------------------------------------------------

export function evaluateBreakRequest(
  context: RuleEvaluationContext,
): RuleEvaluation {
  const ruleId = 'R001' as const;
  if (!isControlState(context)) {
    return notApplicable(context, ruleId, 'Session is not active or paused.');
  }
  const event = latestEventOfType(
    currentSessionLevelEvents(context),
    'BREAK_REQUESTED',
  );
  if (!event) {
    return notApplicable(context, ruleId, 'No break request recorded.');
  }
  return candidate(context, ruleId, {
    recommendedAction: 'PAUSE_SESSION_FOR_BREAK',
    reason:
      'Student requested a break; pause the session immediately and preserve the current trial state.',
    evidence: {
      breakRequestEventId: event.eventId,
      sessionStateBefore: context.input.session.state,
      trialId: context.currentTrial?.id ?? null,
      markedIncorrect: false,
    },
    changes: [],
    evidenceKey: `R001:${event.eventId}`,
  });
}

// ---------------------------------------------------------------------------
// R002 — STOP REQUEST (student control, highest priority)
// ---------------------------------------------------------------------------

export function evaluateStopRequest(
  context: RuleEvaluationContext,
): RuleEvaluation {
  const ruleId = 'R002' as const;
  if (!isControlState(context)) {
    return notApplicable(context, ruleId, 'Session is not active or paused.');
  }
  const event = latestEventOfType(
    currentSessionLevelEvents(context),
    'SESSION_STOP_REQUESTED',
  );
  if (!event) {
    return notApplicable(context, ruleId, 'No stop request recorded.');
  }
  return candidate(context, ruleId, {
    recommendedAction: 'STOP_SESSION_SAFELY',
    reason:
      'Student requested to stop; end the session safely without marking work incorrect or applying further adaptations.',
    evidence: {
      stopRequestEventId: event.eventId,
      sessionStateBefore: context.input.session.state,
      trialId: context.currentTrial?.id ?? null,
      markedIncorrect: false,
    },
    changes: [],
    evidenceKey: `R002:${event.eventId}`,
  });
}

// ---------------------------------------------------------------------------
// R003 — HELP REQUEST
// ---------------------------------------------------------------------------

export function evaluateHelpRequest(
  context: RuleEvaluationContext,
): RuleEvaluation {
  const ruleId = 'R003' as const;
  if (!hasRunningTrial(context)) {
    return notApplicable(context, ruleId, 'No running trial.');
  }
  const helpEvents = eventsOfType(context.currentScopeEvents, [
    'HELP_REQUESTED',
  ]);
  const latest = helpEvents[helpEvents.length - 1];
  if (!latest) {
    return notApplicable(context, ruleId, 'No help request recorded.');
  }
  const helpRequestsInTrial = helpEvents.length;
  const demonstrationPreferred =
    context.accessibility.visualDemonstration ||
    context.input.studentPreferences.promptSupports.visualDemonstration;
  const offerDemonstration =
    demonstrationPreferred ||
    helpRequestsInTrial >= context.config.help.demonstrationAfterRequests;
  const recommendedAction: RecommendedActionType = offerDemonstration
    ? 'OFFER_DEMONSTRATION'
    : 'OFFER_HINT';
  return candidate(context, ruleId, {
    recommendedAction,
    reason: offerDemonstration
      ? `Student requested help (${helpRequestsInTrial} request(s) in this trial); offer a demonstration without changing scoring or difficulty.`
      : `Student requested help; offer an appropriate hint without changing scoring or difficulty.`,
    evidence: {
      helpRequestEventId: latest.eventId,
      helpRequestsInTrial,
      supportOffered: offerDemonstration ? 'DEMONSTRATION' : 'HINT',
      demonstrationPreferred,
      markedIncorrect: false,
      difficultyChanged: false,
    },
    changes: [],
    evidenceKey: `R003:${latest.eventId}`,
  });
}

// ---------------------------------------------------------------------------
// R004 — TARGET SIZE (accessibility, never academic difficulty)
// ---------------------------------------------------------------------------

export function evaluateTargetSize(
  context: RuleEvaluationContext,
): RuleEvaluation {
  const ruleId = 'R004' as const;
  if (!hasRunningTrial(context)) {
    return notApplicable(context, ruleId, 'No running trial.');
  }
  const { windowSize, missThreshold } = context.config.targetSize;
  const targetEvents = eventsOfType(context.currentScopeEvents, [
    'TARGET_SELECTED',
    'TARGET_MISSED',
  ]);
  if (targetEvents.length < windowSize) {
    return insufficientData(
      context,
      ruleId,
      `At least ${windowSize} eligible target interactions are needed; ${targetEvents.length} recorded.`,
      {
        eligibleInteractions: targetEvents.length,
        requiredInteractions: windowSize,
        missThreshold,
      },
    );
  }
  const windowEvents = targetEvents.slice(-windowSize);
  const misses = windowEvents.filter(
    (event) => event.interactionType === 'TARGET_MISSED',
  );
  if (misses.length < missThreshold) {
    return notApplicable(
      context,
      ruleId,
      'Fewer target misses than the configured threshold.',
    );
  }

  const current = context.presentationSettings.targetSize;
  const proposed =
    current === 'STANDARD' ? 'LARGE' : current === 'LARGE' ? 'EXTRA_LARGE' : null;
  const lastEvent = windowEvents[windowEvents.length - 1];
  const evidence: DecisionEvidence = {
    eligibleInteractionsConsidered: windowEvents.length,
    missCount: misses.length,
    missThreshold,
    windowSize,
    currentTargetSize: current,
    proposedTargetSize: proposed,
    academicDifficultyChanged: false,
  };
  if (proposed === null) {
    return rejected(
      context,
      ruleId,
      'INCREASE_TARGET_SIZE',
      'Target size is already at the maximum level; academic difficulty is unchanged.',
      evidence,
    );
  }
  return candidate(context, ruleId, {
    recommendedAction: 'INCREASE_TARGET_SIZE',
    reason: `${misses.length} of the last ${windowSize} eligible target interactions missed; increase target size/spacing without reducing academic difficulty.`,
    evidence: { ...evidence, lastTargetEventId: lastEvent?.eventId ?? null },
    changes: [{ variable: 'targetSize', value: proposed }],
    evidenceKey: `R004:${context.currentTrial?.id ?? 'none'}:${windowEvents
      .map((event) => event.eventId)
      .join('|')}:${misses.length}`,
  });
}

// ---------------------------------------------------------------------------
// R005 — DRAG ACCESSIBILITY (preserve the same learning objective)
// ---------------------------------------------------------------------------

export function evaluateDragAccessibility(
  context: RuleEvaluationContext,
): RuleEvaluation {
  const ruleId = 'R005' as const;
  if (!hasRunningTrial(context)) {
    return notApplicable(context, ruleId, 'No running trial.');
  }
  const threshold = context.config.dragAccessibility.consecutiveFailuresThreshold;
  const dragOutcomes = eventsOfType(context.currentScopeEvents, [
    'DRAG_COMPLETED',
    'DRAG_FAILED',
  ]);
  if (dragOutcomes.length < threshold) {
    return insufficientData(
      context,
      ruleId,
      `At least ${threshold} drag attempts are needed; ${dragOutcomes.length} recorded.`,
      { dragAttempts: dragOutcomes.length, requiredAttempts: threshold },
    );
  }
  const lastAttempts = dragOutcomes.slice(-threshold);
  const failures = lastAttempts.filter(
    (event) => event.interactionType === 'DRAG_FAILED',
  );
  if (failures.length < threshold) {
    return notApplicable(
      context,
      ruleId,
      'Fewer consecutive unsuccessful drag attempts than the configured threshold.',
    );
  }
  const lastEvent = lastAttempts[lastAttempts.length - 1];
  const evidence: DecisionEvidence = {
    consecutiveUnsuccessfulDrags: failures.length,
    threshold,
    lastDragEventId: lastEvent?.eventId ?? null,
    learningObjectivePreserved: true,
    academicDifficultyChanged: false,
  };
  if (context.presentationSettings.dragMode === 'TAP_TO_SELECT') {
    return rejected(
      context,
      ruleId,
      'OFFER_TAP_TO_SELECT',
      'Tap-to-select is already offered; the learning objective and scoring are unchanged.',
      evidence,
    );
  }
  return candidate(context, ruleId, {
    recommendedAction: 'OFFER_TAP_TO_SELECT',
    reason: `${failures.length} consecutive drag attempts were unsuccessful; offer tap-to-select while preserving the same learning objective and scoring.`,
    evidence,
    changes: [{ variable: 'dragMode', value: 'TAP_TO_SELECT' }],
    evidenceKey: `R005:${context.currentTrial?.id ?? 'none'}:${lastAttempts
      .map((event) => event.eventId)
      .join('|')}`,
  });
}

// ---------------------------------------------------------------------------
// R006 — INSTRUCTION SUPPORT (within the current trial)
// ---------------------------------------------------------------------------

export function evaluateInstructionSupport(
  context: RuleEvaluationContext,
): RuleEvaluation {
  const ruleId = 'R006' as const;
  if (!hasRunningTrial(context)) {
    return notApplicable(context, ruleId, 'No running trial.');
  }
  const threshold = context.config.instructionSupport.replayThreshold;
  const replays = eventsOfType(context.currentScopeEvents, [
    'INSTRUCTION_REPLAYED',
  ]);
  if (replays.length < threshold) {
    return notApplicable(
      context,
      ruleId,
      'Fewer instruction replays than the configured threshold.',
    );
  }
  const lastReplay = replays[replays.length - 1];
  const demonstrationPreferred =
    context.accessibility.visualDemonstration ||
    context.input.studentPreferences.promptSupports.visualDemonstration;
  const proposed: 'SHORTER_MALAYALAM' | 'DEMONSTRATION' = demonstrationPreferred
    ? 'DEMONSTRATION'
    : 'SHORTER_MALAYALAM';
  const recommendedAction: RecommendedActionType = demonstrationPreferred
    ? 'OFFER_DEMONSTRATION'
    : 'USE_SHORTER_MALAYALAM_INSTRUCTION';
  const current = context.presentationSettings.instructionSupport;
  const evidence: DecisionEvidence = {
    replayCount: replays.length,
    replayThreshold: threshold,
    trialId: context.currentTrial?.id ?? null,
    currentInstructionSupport: current,
    proposedInstructionSupport: proposed,
    demonstrationPreferred,
    difficultyChanged: false,
  };
  if (current === proposed || current === 'DEMONSTRATION') {
    return rejected(
      context,
      ruleId,
      recommendedAction,
      'Instruction support is already at or above the proposed level; academic difficulty is unchanged.',
      evidence,
    );
  }
  return candidate(context, ruleId, {
    recommendedAction,
    reason: `${replays.length} instruction replays within this trial; ${
      demonstrationPreferred
        ? 'offer a demonstration'
        : 'use a shorter Malayalam instruction'
    } on the next presentation.`,
    evidence: {
      ...evidence,
      lastReplayEventId: lastReplay?.eventId ?? null,
    },
    changes: [{ variable: 'instructionSupport', value: proposed }],
    evidenceKey: `R006:${context.currentTrial?.id ?? 'none'}:${
      lastReplay?.eventId ?? 'none'
    }:${replays.length}`,
  });
}

// ---------------------------------------------------------------------------
// R007 — LEARNING SUPPORT (guided practice, non-answer outcomes excluded)
// ---------------------------------------------------------------------------

export function evaluateLearningSupport(
  context: RuleEvaluationContext,
): RuleEvaluation {
  const ruleId = 'R007' as const;
  if (!hasRunningTrial(context)) {
    return notApplicable(context, ruleId, 'No running trial.');
  }
  const threshold =
    context.config.learningSupport.consecutiveIncorrectThreshold;
  const scoped = getScopedPerformance(context);
  const baseEvidence: DecisionEvidence = {
    countableAttempts: scoped.countable.length,
    consecutiveIncorrectThreshold: threshold,
    excludedMissedTaps: scoped.missedTaps,
    excludedSkippedTrials: scoped.skipped,
    excludedUngraded: scoped.ungraded,
    excludedAccessibilityFailures: scoped.accessibilityFailures,
  };
  if (scoped.countable.length < threshold) {
    return insufficientData(
      context,
      ruleId,
      `At least ${threshold} countable graded answers are needed; ${scoped.countable.length} recorded.`,
      baseEvidence,
    );
  }
  let consecutiveIncorrect = 0;
  for (let index = scoped.countable.length - 1; index >= 0; index -= 1) {
    const record = scoped.countable[index];
    if (record?.outcome === 'INCORRECT') consecutiveIncorrect += 1;
    else break;
  }
  if (consecutiveIncorrect < threshold) {
    return notApplicable(
      context,
      ruleId,
      'Fewer consecutive incorrect answers than the configured threshold.',
    );
  }
  const lastRecord = scoped.countable[scoped.countable.length - 1];
  const evidence: DecisionEvidence = {
    ...baseEvidence,
    consecutiveIncorrect,
    lastPerformanceRecordId: lastRecord?.id ?? null,
    currentPracticeMode: context.presentationSettings.practiceMode,
    proposedPracticeMode: 'GUIDED_PRACTICE',
  };
  if (context.presentationSettings.practiceMode === 'GUIDED_PRACTICE') {
    return rejected(
      context,
      ruleId,
      'START_GUIDED_PRACTICE',
      'Guided practice is already configured; no further scaffold is proposed.',
      evidence,
    );
  }
  return candidate(context, ruleId, {
    recommendedAction: 'START_GUIDED_PRACTICE',
    reason: `${consecutiveIncorrect} consecutive incorrect answers (missed taps, skipped trials and accessibility failures excluded); propose guided practice for teacher approval.`,
    evidence,
    changes: [{ variable: 'practiceMode', value: 'GUIDED_PRACTICE' }],
    evidenceKey: `R007:${context.currentTrial?.id ?? 'none'}:${
      lastRecord?.id ?? 'none'
    }:${consecutiveIncorrect}`,
  });
}

// ---------------------------------------------------------------------------
// R008 — PROGRESSION (comparable independent trials, multiple examples)
// ---------------------------------------------------------------------------

export function evaluateProgression(
  context: RuleEvaluationContext,
): RuleEvaluation {
  const ruleId = 'R008' as const;
  if (!hasRunningTrial(context)) {
    return notApplicable(context, ruleId, 'No running trial.');
  }
  const objectiveId = context.currentTrial?.objectiveId ?? null;
  if (objectiveId === null) {
    return notApplicable(
      context,
      ruleId,
      'No learning objective is attached to the current trial.',
    );
  }
  const {
    windowSize,
    requiredIndependentCorrect,
    minDistinctExamples,
    difficultyStep,
  } = context.config.progression;
  const comparable = (context.input.trialHistory ?? []).filter((entry) => {
    if (entry.sessionId !== context.input.session.id) return false;
    if (entry.objectiveId !== objectiveId) return false;
    if (entry.trialId === context.currentTrial?.id) return false;
    if (entry.phase !== 'INDEPENDENT_PRACTICE') return false;
    if (entry.assistanceType !== 'NONE') return false;
    if (entry.outcome !== 'CORRECT' && entry.outcome !== 'INCORRECT') {
      return false;
    }
    if (entry.recordedAt !== undefined) {
      const ms = parseTimestampMs(entry.recordedAt);
      if (ms === null || ms > context.nowMs) return false;
    }
    return true;
  });
  if (comparable.length < windowSize) {
    return insufficientData(
      context,
      ruleId,
      `At least ${windowSize} comparable independent trials are needed; ${comparable.length} recorded.`,
      {
        comparableTrials: comparable.length,
        requiredTrials: windowSize,
        objectiveId,
      },
    );
  }
  const windowEntries = comparable.slice(-windowSize);
  const independentCorrect = windowEntries.filter(
    (entry) =>
      entry.outcome === 'CORRECT' &&
      entry.firstAttemptCorrect === true &&
      entry.assistanceType === 'NONE',
  );
  const distinctExamples = [
    ...new Set(
      independentCorrect.map(
        (entry) => entry.exampleId ?? entry.activityId ?? entry.trialId,
      ),
    ),
  ];
  if (
    independentCorrect.length < requiredIndependentCorrect ||
    distinctExamples.length < minDistinctExamples
  ) {
    return notApplicable(
      context,
      ruleId,
      'Progression evidence threshold is not met.',
    );
  }
  const current = context.presentationSettings.difficultyLevel;
  const proposedLevel = current + difficultyStep;
  const evidence: DecisionEvidence = {
    objectiveId,
    windowSize,
    independentCorrectFirstResponses: independentCorrect.length,
    requiredIndependentCorrect,
    distinctExamples,
    minDistinctExamples,
    currentDifficultyLevel: current,
    proposedDifficultyLevel: proposedLevel,
    difficultyStep,
    comparableTrialIds: windowEntries.map((entry) => entry.trialId),
    maxApprovedDifficultyLevel:
      context.presentationSettings.maxApprovedDifficultyLevel ?? null,
  };
  const ceiling = context.presentationSettings.maxApprovedDifficultyLevel;
  if (ceiling !== undefined && proposedLevel > ceiling) {
    return rejected(
      context,
      ruleId,
      'INCREASE_DIFFICULTY_BY_ONE_STEP',
      'No approved difficulty step is available above the current level.',
      evidence,
    );
  }
  return candidate(context, ruleId, {
    recommendedAction: 'INCREASE_DIFFICULTY_BY_ONE_STEP',
    reason: `${independentCorrect.length} of the last ${windowSize} comparable independent trials were correct on the first response across ${distinctExamples.length} different examples; propose increasing difficulty by ${difficultyStep} step for teacher approval.`,
    evidence,
    changes: [{ variable: 'difficultyLevel', value: proposedLevel }],
    evidenceKey: `R008:${objectiveId}:${windowEntries
      .map((entry) => entry.trialId)
      .join('|')}:${independentCorrect.length}:${
      distinctExamples.length
    }`,
  });
}

// ---------------------------------------------------------------------------
// R009 — ASSISTED SUCCESS
// ---------------------------------------------------------------------------

export function evaluateAssistedSuccess(
  context: RuleEvaluationContext,
): RuleEvaluation {
  const ruleId = 'R009' as const;
  if (!hasRunningTrial(context)) {
    return notApplicable(context, ruleId, 'No running trial.');
  }
  const scoped = getScopedPerformance(context);
  const latest = scoped.countable[scoped.countable.length - 1];
  if (!latest) {
    return notApplicable(
      context,
      ruleId,
      'No countable graded performance record is available.',
    );
  }
  if (latest.outcome !== 'CORRECT' || !isAssisted(latest)) {
    return notApplicable(
      context,
      ruleId,
      'Latest graded answer was not a success with assistance.',
    );
  }
  const evidence: DecisionEvidence = {
    performanceRecordId: latest.id,
    outcome: latest.outcome,
    assistanceType: latest.assistanceType,
    assistanceRequested: latest.assistanceRequested,
    currentPracticeMode: context.presentationSettings.practiceMode,
    currentAnswerCues: context.presentationSettings.answerCues,
  };
  if (context.presentationSettings.practiceMode !== 'GUIDED_PRACTICE') {
    return candidate(context, ruleId, {
      recommendedAction: 'CONTINUE_GUIDED_PRACTICE',
      reason:
        'Success with assistance; propose continuing with guided practice and a fresh opportunity for the same objective.',
      evidence: {
        ...evidence,
        changedVariable: 'practiceMode',
        proposedPracticeMode: 'GUIDED_PRACTICE',
      },
      changes: [{ variable: 'practiceMode', value: 'GUIDED_PRACTICE' }],
      evidenceKey: `R009:${context.currentTrial?.id ?? 'none'}:${latest.id}:GUIDED_PRACTICE`,
    });
  }
  if (context.presentationSettings.answerCues !== 'REDUCED') {
    return candidate(context, ruleId, {
      recommendedAction: 'OFFER_FRESH_OPPORTUNITY_WITH_REDUCED_CUES',
      reason:
        'Success with assistance while guided practice is active; offer a fresh opportunity with reduced answer cues.',
      evidence: {
        ...evidence,
        changedVariable: 'answerCues',
        proposedAnswerCues: 'REDUCED',
      },
      changes: [{ variable: 'answerCues', value: 'REDUCED' }],
      evidenceKey: `R009:${context.currentTrial?.id ?? 'none'}:${latest.id}:REDUCED_CUES`,
    });
  }
  return rejected(
    context,
    ruleId,
    'OFFER_FRESH_OPPORTUNITY_WITH_REDUCED_CUES',
    'Guided practice with reduced answer cues is already configured; offer a fresh opportunity without changing another variable.',
    evidence,
  );
}

// ---------------------------------------------------------------------------
// R010 — INACTIVITY (offer support, never mark incorrect)
// ---------------------------------------------------------------------------

export function evaluateInactivity(
  context: RuleEvaluationContext,
): RuleEvaluation {
  const ruleId = 'R010' as const;
  if (!hasRunningTrial(context)) {
    return notApplicable(context, ruleId, 'No running trial.');
  }
  const trial = context.currentTrial;
  if (!trial) return notApplicable(context, ruleId, 'No running trial.');
  const scopeEvents = context.currentScopeEvents;
  const latest = scopeEvents[scopeEvents.length - 1];
  const baselineIso = latest?.timestamp ?? trial.startedAt;
  const baselineMs = parseTimestampMs(baselineIso);
  if (baselineMs === null) {
    return notApplicable(context, ruleId, 'Trial start time is unavailable.');
  }
  const inactiveMs = context.nowMs - baselineMs;
  const waitingPeriodMs = context.config.inactivity.waitingPeriodMs;
  if (inactiveMs < waitingPeriodMs) {
    return notApplicable(
      context,
      ruleId,
      'Waiting period has not elapsed since the last interaction.',
    );
  }
  return candidate(context, ruleId, {
    recommendedAction: 'OFFER_HELP_MORE_TIME_OR_BREAK',
    reason: `No interaction for ${inactiveMs} ms (waiting period ${waitingPeriodMs} ms); offer help, more time, or a break without marking the trial incorrect.`,
    evidence: {
      inactiveMs,
      waitingPeriodMs,
      baselineAt: baselineIso,
      interactionCount: scopeEvents.length,
      trialId: trial.id,
      markedIncorrect: false,
    },
    changes: [],
    evidenceKey: `R010:${trial.id}:${baselineIso}`,
  });
}

// ---------------------------------------------------------------------------
// R011 — AUDIO PREFERENCE (student mute always respected)
// ---------------------------------------------------------------------------

export function evaluateAudioPreference(
  context: RuleEvaluationContext,
): RuleEvaluation {
  const ruleId = 'R011' as const;
  if (!isControlState(context)) {
    return notApplicable(context, ruleId, 'Session is not active or paused.');
  }
  const preferenceEvents = currentSessionLevelEvents(context).filter(
    (event) =>
      event.interactionType === 'AUDIO_MUTED' ||
      event.interactionType === 'AUDIO_UNMUTED',
  );
  const latest = preferenceEvents[preferenceEvents.length - 1];
  if (!latest) {
    return notApplicable(context, ruleId, 'No audio preference event recorded.');
  }
  if (latest.interactionType === 'AUDIO_UNMUTED') {
    return notApplicable(
      context,
      ruleId,
      'Student audio state is not muted.',
    );
  }
  const current = context.presentationSettings.audioOutput;
  const evidence: DecisionEvidence = {
    muteEventId: latest.eventId,
    studentAudioMuted: true,
    currentAudioOutput: current,
    proposedAudioOutput: 'MUTED',
    autoUnmute: false,
  };
  const changes: readonly ConfigurationChange[] =
    current === 'ENABLED'
      ? [{ variable: 'audioOutput', value: 'MUTED' }]
      : [];
  return candidate(context, ruleId, {
    recommendedAction: 'RESPECT_AUDIO_MUTE',
    reason:
      'Student muted audio; keep audio muted and never unmute automatically. This preference does not affect assessment or difficulty.',
    evidence,
    changes,
    evidenceKey: `R011:${latest.eventId}`,
  });
}

// ---------------------------------------------------------------------------
// R012 — SKIPPED ACTIVITIES (offer alternative or break, never penalize)
// ---------------------------------------------------------------------------

interface TrialOutcomeSummary {
  readonly trialId: string;
  readonly outcome: 'SKIPPED' | 'COMPLETED';
}

function deriveTrialOutcomesFromEvents(
  context: RuleEvaluationContext,
  objectiveId: string,
): readonly TrialOutcomeSummary[] {
  const relevant = context.sessionEvents.filter((event) => {
    if (
      event.interactionType !== 'ACTIVITY_SKIPPED' &&
      event.interactionType !== 'ACTIVITY_COMPLETED'
    ) {
      return false;
    }
    if (event.objectiveId !== undefined && event.objectiveId !== objectiveId) {
      return false;
    }
    return event.trialId !== undefined;
  });
  const order: string[] = [];
  const outcomeByTrial = new Map<string, 'SKIPPED' | 'COMPLETED'>();
  const firstSeenMs = new Map<string, number>();
  for (const event of relevant) {
    const trialId = event.trialId;
    if (!trialId) continue;
    if (!outcomeByTrial.has(trialId)) {
      order.push(trialId);
      firstSeenMs.set(trialId, parseTimestampMs(event.timestamp) ?? 0);
    }
    if (event.interactionType === 'ACTIVITY_SKIPPED') {
      outcomeByTrial.set(trialId, 'SKIPPED');
    } else if (outcomeByTrial.get(trialId) !== 'SKIPPED') {
      outcomeByTrial.set(trialId, 'COMPLETED');
    }
  }
  order.sort((a, b) => (firstSeenMs.get(a) ?? 0) - (firstSeenMs.get(b) ?? 0));
  const result: TrialOutcomeSummary[] = [];
  for (const trialId of order) {
    const outcome = outcomeByTrial.get(trialId);
    if (outcome) result.push({ trialId, outcome });
  }
  return result;
}

function getOrderedTrialOutcomes(
  context: RuleEvaluationContext,
  objectiveId: string,
): readonly TrialOutcomeSummary[] {
  const history = context.input.trialHistory;
  if (history && history.length > 0) {
    return history
      .filter((entry) => {
        if (entry.sessionId !== context.input.session.id) return false;
        if (entry.objectiveId !== objectiveId) return false;
        if (entry.trialId === context.currentTrial?.id) return false;
        if (entry.recordedAt !== undefined) {
          const ms = parseTimestampMs(entry.recordedAt);
          if (ms === null || ms > context.nowMs) return false;
        }
        return true;
      })
      .map((entry) => ({
        trialId: entry.trialId,
        outcome:
          entry.outcome === 'SKIPPED'
            ? ('SKIPPED' as const)
            : ('COMPLETED' as const),
      }));
  }
  return deriveTrialOutcomesFromEvents(context, objectiveId);
}

export function evaluateSkippedActivities(
  context: RuleEvaluationContext,
): RuleEvaluation {
  const ruleId = 'R012' as const;
  if (!hasRunningTrial(context)) {
    return notApplicable(context, ruleId, 'No running trial.');
  }
  const objectiveId = context.currentTrial?.objectiveId ?? null;
  if (objectiveId === null) {
    return notApplicable(
      context,
      ruleId,
      'No learning objective is attached to the current trial.',
    );
  }
  const threshold = context.config.skippedActivities.consecutiveSkipsThreshold;
  const outcomes = getOrderedTrialOutcomes(context, objectiveId);
  if (outcomes.length < threshold) {
    return insufficientData(
      context,
      ruleId,
      `At least ${threshold} activity outcomes are needed; ${outcomes.length} recorded.`,
      { activityOutcomes: outcomes.length, requiredOutcomes: threshold },
    );
  }
  const lastOutcomes = outcomes.slice(-threshold);
  if (lastOutcomes.some((entry) => entry.outcome !== 'SKIPPED')) {
    return notApplicable(
      context,
      ruleId,
      'Fewer consecutive skipped activities than the configured threshold.',
    );
  }
  const skippedTrialIds = lastOutcomes.map((entry) => entry.trialId);
  return candidate(context, ruleId, {
    recommendedAction: 'OFFER_ALTERNATIVE_ACTIVITY_OR_BREAK',
    reason: `${threshold} consecutive activities were skipped; offer an alternative activity or a break without penalty. Skipped activities are never counted as incorrect.`,
    evidence: {
      consecutiveSkippedActivities: threshold,
      skippedTrialIds,
      objectiveId,
      penalized: false,
      markedIncorrect: false,
    },
    changes: [],
    evidenceKey: `R012:${objectiveId}:${skippedTrialIds.join('|')}`,
  });
}

// ---------------------------------------------------------------------------
// R013 — SENSOR OBSERVATIONS (research-only, opt-in, non-blocking)
// ---------------------------------------------------------------------------

export function evaluateSensorObservation(
  context: RuleEvaluationContext,
): RuleEvaluation {
  const ruleId = 'R013' as const;
  if (!isActiveSession(context)) {
    return notApplicable(context, ruleId, 'Session is not active.');
  }
  const observation = context.input.sensorObservation;
  if (!observation) {
    return notApplicable(context, ruleId, 'No sensor observation supplied.');
  }
  if (!context.config.researchObservation.enabled) {
    // Privacy: when research observation is disabled, the sensor observation
    // is ignored entirely and never appears in any decision evidence.
    return notApplicable(
      context,
      ruleId,
      'Optional research sensor observation is disabled.',
    );
  }
  const observedMs = parseTimestampMs(observation.observedAt);
  if (observedMs === null || observedMs > context.nowMs) {
    return notApplicable(
      context,
      ruleId,
      'Observation timestamp is invalid or in the future.',
    );
  }
  if (observation.sessionId !== context.input.session.id) {
    return notApplicable(context, ruleId, 'Observation belongs to another session.');
  }
  if (
    observation.objectiveId !== undefined &&
    context.currentTrial?.objectiveId !== undefined &&
    context.currentTrial.objectiveId !== null &&
    observation.objectiveId !== context.currentTrial.objectiveId
  ) {
    return notApplicable(
      context,
      ruleId,
      'Observation belongs to an unrelated learning objective.',
    );
  }
  if (
    observation.trialId !== undefined &&
    context.currentTrial !== null &&
    observation.trialId !== context.currentTrial.id
  ) {
    return notApplicable(context, ruleId, 'Observation belongs to another trial.');
  }
  return passive(context, ruleId, {
    recommendedAction: 'RECORD_SENSOR_OBSERVATION_ONLY',
    reason:
      'Optional research sensor observation enabled; record the head position/movement observation as research data only. It never affects assessment, adaptation, priority or difficulty.',
    evidence: {
      observationId: observation.observationId,
      observationKind: observation.kind,
      researchObservationEnabled: true,
      affectsAssessment: false,
      affectsDifficulty: false,
      affectsConfiguration: false,
    },
    changes: [],
    evidenceKey: `R013:${observation.observationId}`,
  });
}

// ---------------------------------------------------------------------------
// R014 — TEACHER OVERRIDE (approved teacher configuration)
// ---------------------------------------------------------------------------

function getMatchingOverrides(
  context: RuleEvaluationContext,
): readonly TeacherOverride[] {
  const overrides = context.input.teacherOverrides ?? [];
  const trialId = context.currentTrial?.id;
  const objectiveId = context.currentTrial?.objectiveId ?? null;
  return overrides.filter((override) => {
    if (override.active === false) return false;
    if (
      override.sessionId !== undefined &&
      override.sessionId !== context.input.session.id
    ) {
      return false;
    }
    if (override.trialId !== undefined && override.trialId !== trialId) {
      return false;
    }
    if (
      override.objectiveId !== undefined &&
      override.objectiveId !== objectiveId
    ) {
      return false;
    }
    if (override.createdAt !== undefined) {
      const ms = parseTimestampMs(override.createdAt);
      if (ms === null || ms > context.nowMs) return false;
    }
    return true;
  });
}

function buildOverrideChanges(
  override: TeacherOverride,
  current: PresentationSettings,
): { readonly changes: readonly ConfigurationChange[]; readonly error?: string } {
  const configuration = override.configuration as Record<string, unknown>;
  for (const key of Object.keys(configuration)) {
    if (!(ADAPTATION_VARIABLES as readonly string[]).includes(key)) {
      return {
        changes: [],
        error: `Teacher override contains an unsupported configuration field: ${key}`,
      };
    }
  }
  const changes: ConfigurationChange[] = [];
  for (const variable of ADAPTATION_VARIABLES) {
    const value = configuration[variable];
    if (value === undefined) continue;
    let change: ConfigurationChange;
    try {
      change = validateConfigurationChange({
        variable,
        value,
      } as ConfigurationChange);
    } catch {
      return {
        changes: [],
        error: `Teacher override contains an invalid value for ${variable}.`,
      };
    }
    if (current[variable] !== change.value) changes.push(change);
  }
  return { changes };
}

export function evaluateTeacherOverride(
  context: RuleEvaluationContext,
): RuleEvaluation {
  const ruleId = 'R014' as const;
  if (!isActiveSession(context)) {
    return notApplicable(context, ruleId, 'Session is not active.');
  }
  const matching = getMatchingOverrides(context);
  if (matching.length === 0) {
    return notApplicable(context, ruleId, 'No active teacher override.');
  }
  const override = matching[matching.length - 1];
  if (!override) {
    return notApplicable(context, ruleId, 'No active teacher override.');
  }
  const evidenceBase: DecisionEvidence = {
    overrideId: override.overrideId,
    teacherApproved: override.approved === true,
    teacherReasonProvided: override.reason !== undefined,
    studentMuteActive: isStudentMuteActive(context),
  };
  if (override.approved !== true) {
    return rejected(
      context,
      ruleId,
      'APPLY_TEACHER_OVERRIDE',
      'Teacher override has not been approved; no configuration was applied.',
      evidenceBase,
    );
  }
  const built = buildOverrideChanges(override, context.presentationSettings);
  if (built.error !== undefined) {
    return rejected(
      context,
      ruleId,
      'APPLY_TEACHER_OVERRIDE',
      built.error,
      evidenceBase,
    );
  }
  if (built.changes.length === 0) {
    return rejected(
      context,
      ruleId,
      'APPLY_TEACHER_OVERRIDE',
      'Teacher override does not change the current configuration.',
      evidenceBase,
    );
  }
  if (built.changes.length > 1) {
    return rejected(
      context,
      ruleId,
      'APPLY_TEACHER_OVERRIDE',
      'Teacher override changes more than one adaptation variable; only one variable may be changed at a time.',
      {
        ...evidenceBase,
        requestedVariables: built.changes.map((change) => change.variable),
      },
    );
  }
  const change = built.changes[0];
  if (!change) {
    return rejected(
      context,
      ruleId,
      'APPLY_TEACHER_OVERRIDE',
      'Teacher override does not change the current configuration.',
      evidenceBase,
    );
  }
  const currentValue = context.presentationSettings[change.variable];
  const evidence: DecisionEvidence = {
    ...evidenceBase,
    changedVariable: change.variable,
    previousValue: String(currentValue),
    proposedValue: String(change.value),
  };
  // Privacy and student mute controls outrank teacher overrides.
  if (
    change.variable === 'audioOutput' &&
    change.value === 'ENABLED' &&
    evidenceBase.studentMuteActive === true
  ) {
    return rejected(
      context,
      ruleId,
      'APPLY_TEACHER_OVERRIDE',
      'Teacher override cannot enable audio while the student mute is active.',
      { ...evidence, blockedByStudentMute: true },
    );
  }
  return candidate(context, ruleId, {
    recommendedAction: 'APPLY_TEACHER_OVERRIDE',
    reason: `Approved teacher override ${override.overrideId}: apply the ${change.variable} configuration change while respecting student stop, break, mute and privacy controls.`,
    evidence,
    changes: [change],
    evidenceKey: `R014:${override.overrideId}:${change.variable}:${String(
      change.value,
    )}`,
  });
}

// ---------------------------------------------------------------------------
// Pure evaluation entry points
// ---------------------------------------------------------------------------

export type DecisionRuleEvaluator = (
  context: RuleEvaluationContext,
) => RuleEvaluation;

export const DECISION_RULE_EVALUATORS: Readonly<
  Record<DecisionRuleId, DecisionRuleEvaluator>
> = {
  R001: evaluateBreakRequest,
  R002: evaluateStopRequest,
  R003: evaluateHelpRequest,
  R004: evaluateTargetSize,
  R005: evaluateDragAccessibility,
  R006: evaluateInstructionSupport,
  R007: evaluateLearningSupport,
  R008: evaluateProgression,
  R009: evaluateAssistedSuccess,
  R010: evaluateInactivity,
  R011: evaluateAudioPreference,
  R012: evaluateSkippedActivities,
  R013: evaluateSensorObservation,
  R014: evaluateTeacherOverride,
};

/** Evaluates every rule purely, in stable rule-id order. */
export function evaluateDecisionRules(
  context: RuleEvaluationContext,
): readonly RuleEvaluation[] {
  return (
    Object.keys(DECISION_RULE_EVALUATORS) as DecisionRuleId[]
  ).map((ruleId) => DECISION_RULE_EVALUATORS[ruleId](context));
}

/**
 * Helper used by the engine to reject a candidate whose configuration change
 * would modify more than one adaptation variable.
 */
export function countChangedVariables(
  previous: PresentationSettings,
  proposed: PresentationSettings,
): number {
  return getChangedVariables(previous, proposed).length;
}

/** Exposed for tests/documentation: computes the configuration after a change. */
export function previewConfigurationChange(
  settings: PresentationSettings,
  change: ConfigurationChange,
): PresentationSettings {
  return applyConfigurationChange(settings, change);
}

/** Exposed for documentation/tests: adaptation variables that may change. */
export const CONFIGURABLE_ADAPTATION_VARIABLES: readonly AdaptationVariable[] =
  ADAPTATION_VARIABLES;
