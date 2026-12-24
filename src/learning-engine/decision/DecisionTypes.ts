import type {
  AdaptationDecisionId,
  ObjectiveId,
  SessionId,
  StudentId,
  TrialId,
} from '../types/Identifiers';
import type { ActivityPhase } from '../types/ActivityTrial';
import type { AssistanceType, PerformanceOutcome } from '../types/PerformanceRecord';
import {
  TRACKING_EVENT_TYPES,
  type TrackedInteractionEvent,
} from '../types/TrackingEvent';

/**
 * Task 4 deterministic decision-engine domain types.
 *
 * This module is pure TypeScript: no React, DOM, Electron or database imports.
 * Every decision is derived only from the supplied snapshot and configurable
 * thresholds; no clock, random value or external service is consulted while a
 * rule is being evaluated (the engine injects `now`/ids at its boundary).
 */

// ---------------------------------------------------------------------------
// Rule ids, versions and recommended actions
// ---------------------------------------------------------------------------

export const DECISION_RULE_IDS = [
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
] as const;

export type DecisionRuleId = (typeof DECISION_RULE_IDS)[number];
export type DecisionRecordRuleId = DecisionRuleId | 'NO_ACTION';

export const RULE_VERSION = '1.0.0';

export const RECOMMENDED_ACTIONS = [
  'PAUSE_SESSION_FOR_BREAK',
  'STOP_SESSION_SAFELY',
  'OFFER_HINT',
  'OFFER_DEMONSTRATION',
  'INCREASE_TARGET_SIZE',
  'OFFER_TAP_TO_SELECT',
  'USE_SHORTER_MALAYALAM_INSTRUCTION',
  'START_GUIDED_PRACTICE',
  'CONTINUE_GUIDED_PRACTICE',
  'OFFER_FRESH_OPPORTUNITY_WITH_REDUCED_CUES',
  'INCREASE_DIFFICULTY_BY_ONE_STEP',
  'OFFER_HELP_MORE_TIME_OR_BREAK',
  'RESPECT_AUDIO_MUTE',
  'OFFER_ALTERNATIVE_ACTIVITY_OR_BREAK',
  'RECORD_SENSOR_OBSERVATION_ONLY',
  'APPLY_TEACHER_OVERRIDE',
  'NO_ACTION',
] as const;

export type RecommendedActionType = (typeof RECOMMENDED_ACTIONS)[number];

export const DECISION_STATUSES = [
  'PROPOSED',
  'APPLIED',
  'REJECTED',
  'NO_ACTION',
] as const;

export type DecisionStatus = (typeof DECISION_STATUSES)[number];

export const TEACHER_RESOLUTION_STATUSES = ['APPROVED', 'REJECTED'] as const;
export type TeacherResolutionStatus = (typeof TEACHER_RESOLUTION_STATUSES)[number];

// ---------------------------------------------------------------------------
// Presentation / adaptation configuration
// ---------------------------------------------------------------------------

export const TARGET_SIZE_LEVELS = ['STANDARD', 'LARGE', 'EXTRA_LARGE'] as const;
export type TargetSizeLevel = (typeof TARGET_SIZE_LEVELS)[number];

export const DRAG_MODES = ['DRAG', 'TAP_TO_SELECT'] as const;
export type DragMode = (typeof DRAG_MODES)[number];

export const INSTRUCTION_SUPPORT_LEVELS = [
  'STANDARD',
  'SHORTER_MALAYALAM',
  'DEMONSTRATION',
] as const;
export type InstructionSupportLevel =
  (typeof INSTRUCTION_SUPPORT_LEVELS)[number];

export const PRACTICE_MODES = ['STANDARD', 'GUIDED_PRACTICE'] as const;
export type PracticeMode = (typeof PRACTICE_MODES)[number];

export const ANSWER_CUE_LEVELS = ['STANDARD', 'REDUCED'] as const;
export type AnswerCueLevel = (typeof ANSWER_CUE_LEVELS)[number];

export const AUDIO_OUTPUT_STATES = ['ENABLED', 'MUTED'] as const;
export type AudioOutputState = (typeof AUDIO_OUTPUT_STATES)[number];

/**
 * The adaptation variables a decision may change. At most one of these may
 * differ between `previousConfiguration` and `proposedConfiguration`, except
 * for immediate student controls (which in this engine change none of them).
 */
export const ADAPTATION_VARIABLES = [
  'targetSize',
  'dragMode',
  'instructionSupport',
  'practiceMode',
  'difficultyLevel',
  'answerCues',
  'audioOutput',
] as const;

export type AdaptationVariable = (typeof ADAPTATION_VARIABLES)[number];

export interface AdaptationVariables {
  readonly targetSize: TargetSizeLevel;
  readonly dragMode: DragMode;
  readonly instructionSupport: InstructionSupportLevel;
  readonly practiceMode: PracticeMode;
  readonly difficultyLevel: number;
  readonly answerCues: AnswerCueLevel;
  readonly audioOutput: AudioOutputState;
}

export interface PresentationSettings extends AdaptationVariables {
  /**
   * Optional ceiling for an approved difficulty increase. When undefined the
   * engine may propose the next step (still requiring teacher approval).
   */
  readonly maxApprovedDifficultyLevel?: number;
}

export const DEFAULT_PRESENTATION_SETTINGS: PresentationSettings = {
  targetSize: 'STANDARD',
  dragMode: 'DRAG',
  instructionSupport: 'STANDARD',
  practiceMode: 'STANDARD',
  difficultyLevel: 1,
  answerCues: 'STANDARD',
  audioOutput: 'ENABLED',
};

export type ConfigurationChange =
  | { readonly variable: 'targetSize'; readonly value: TargetSizeLevel }
  | { readonly variable: 'dragMode'; readonly value: DragMode }
  | {
      readonly variable: 'instructionSupport';
      readonly value: InstructionSupportLevel;
    }
  | { readonly variable: 'practiceMode'; readonly value: PracticeMode }
  | { readonly variable: 'difficultyLevel'; readonly value: number }
  | { readonly variable: 'answerCues'; readonly value: AnswerCueLevel }
  | { readonly variable: 'audioOutput'; readonly value: AudioOutputState };

function assertNever(value: never): never {
  throw new RangeError(
    `Unsupported decision configuration value: ${String(value)}`,
  );
}

/** Returns a new configuration with exactly one adaptation variable changed. */
export function applyConfigurationChange(
  settings: PresentationSettings,
  change: ConfigurationChange,
): PresentationSettings {
  switch (change.variable) {
    case 'targetSize':
      return { ...settings, targetSize: change.value };
    case 'dragMode':
      return { ...settings, dragMode: change.value };
    case 'instructionSupport':
      return { ...settings, instructionSupport: change.value };
    case 'practiceMode':
      return { ...settings, practiceMode: change.value };
    case 'difficultyLevel':
      return { ...settings, difficultyLevel: change.value };
    case 'answerCues':
      return { ...settings, answerCues: change.value };
    case 'audioOutput':
      return { ...settings, audioOutput: change.value };
    default:
      return assertNever(change);
  }
}

/**
 * Applies a list of changes in order. Rules only ever supply one change; the
 * engine rejects multi-variable non-control decisions before calling this.
 */
export function applyConfigurationChanges(
  settings: PresentationSettings,
  changes: readonly ConfigurationChange[],
): PresentationSettings {
  return changes.reduce(
    (current, change) => applyConfigurationChange(current, change),
    settings,
  );
}

/** Returns the adaptation variables whose values differ between two snapshots. */
export function getChangedVariables(
  previous: PresentationSettings,
  proposed: PresentationSettings,
): readonly AdaptationVariable[] {
  const changed: AdaptationVariable[] = [];
  for (const variable of ADAPTATION_VARIABLES) {
    if (previous[variable] !== proposed[variable]) changed.push(variable);
  }
  return changed;
}

export function clonePresentationSettings(
  settings: PresentationSettings,
): PresentationSettings {
  return { ...settings };
}

/**
 * Validates a presentation configuration. Unknown keys are not possible at
 * the type level, but runtime callers (e.g. persisted teacher overrides) may
 * still pass malformed data, so values are checked explicitly.
 */
export function validatePresentationSettings(
  settings: PresentationSettings,
): PresentationSettings {
  if (!(TARGET_SIZE_LEVELS as readonly string[]).includes(settings.targetSize)) {
    throw new RangeError(`Unsupported targetSize: ${String(settings.targetSize)}`);
  }
  if (!(DRAG_MODES as readonly string[]).includes(settings.dragMode)) {
    throw new RangeError(`Unsupported dragMode: ${String(settings.dragMode)}`);
  }
  if (
    !(INSTRUCTION_SUPPORT_LEVELS as readonly string[]).includes(
      settings.instructionSupport,
    )
  ) {
    throw new RangeError(
      `Unsupported instructionSupport: ${String(settings.instructionSupport)}`,
    );
  }
  if (!(PRACTICE_MODES as readonly string[]).includes(settings.practiceMode)) {
    throw new RangeError(`Unsupported practiceMode: ${String(settings.practiceMode)}`);
  }
  if (
    !Number.isInteger(settings.difficultyLevel) ||
    settings.difficultyLevel < 1
  ) {
    throw new RangeError('difficultyLevel must be a positive integer.');
  }
  if (
    settings.maxApprovedDifficultyLevel !== undefined &&
    (!Number.isInteger(settings.maxApprovedDifficultyLevel) ||
      settings.maxApprovedDifficultyLevel < 1)
  ) {
    throw new RangeError(
      'maxApprovedDifficultyLevel must be a positive integer when provided.',
    );
  }
  if (!(ANSWER_CUE_LEVELS as readonly string[]).includes(settings.answerCues)) {
    throw new RangeError(`Unsupported answerCues: ${String(settings.answerCues)}`);
  }
  if (!(AUDIO_OUTPUT_STATES as readonly string[]).includes(settings.audioOutput)) {
    throw new RangeError(`Unsupported audioOutput: ${String(settings.audioOutput)}`);
  }
  return { ...settings };
}

/** Validates a single configuration change value. */
export function validateConfigurationChange(
  change: ConfigurationChange,
): ConfigurationChange {
  switch (change.variable) {
    case 'targetSize':
      if (!(TARGET_SIZE_LEVELS as readonly string[]).includes(change.value)) {
        throw new RangeError(`Unsupported targetSize: ${String(change.value)}`);
      }
      return change;
    case 'dragMode':
      if (!(DRAG_MODES as readonly string[]).includes(change.value)) {
        throw new RangeError(`Unsupported dragMode: ${String(change.value)}`);
      }
      return change;
    case 'instructionSupport':
      if (
        !(INSTRUCTION_SUPPORT_LEVELS as readonly string[]).includes(change.value)
      ) {
        throw new RangeError(
          `Unsupported instructionSupport: ${String(change.value)}`,
        );
      }
      return change;
    case 'practiceMode':
      if (!(PRACTICE_MODES as readonly string[]).includes(change.value)) {
        throw new RangeError(`Unsupported practiceMode: ${String(change.value)}`);
      }
      return change;
    case 'difficultyLevel':
      if (!Number.isInteger(change.value) || change.value < 1) {
        throw new RangeError('difficultyLevel must be a positive integer.');
      }
      return change;
    case 'answerCues':
      if (!(ANSWER_CUE_LEVELS as readonly string[]).includes(change.value)) {
        throw new RangeError(`Unsupported answerCues: ${String(change.value)}`);
      }
      return change;
    case 'audioOutput':
      if (!(AUDIO_OUTPUT_STATES as readonly string[]).includes(change.value)) {
        throw new RangeError(`Unsupported audioOutput: ${String(change.value)}`);
      }
      return change;
    default:
      return assertNever(change);
  }
}

// ---------------------------------------------------------------------------
// Interaction, history and accessibility inputs
// ---------------------------------------------------------------------------

/**
 * Decision-only interaction event types that the Task 2 tracker does not emit
 * directly. They let callers surface explicit student controls (stop request,
 * audio mute/unmute) in the same chronological evidence stream without
 * changing the Task 2 event catalogue.
 */
export const DECISION_ONLY_INTERACTION_TYPES = [
  'SESSION_STOP_REQUESTED',
  'AUDIO_MUTED',
  'AUDIO_UNMUTED',
] as const;

export type DecisionOnlyInteractionType =
  (typeof DECISION_ONLY_INTERACTION_TYPES)[number];

export const DECISION_INTERACTION_TYPES = [
  ...TRACKING_EVENT_TYPES,
  ...DECISION_ONLY_INTERACTION_TYPES,
] as const;

export type DecisionInteractionType =
  (typeof DECISION_INTERACTION_TYPES)[number];

/**
 * Interaction evidence accepted by the decision engine. A regular Task 2
 * `TrackedInteractionEvent` is assignable to this shape unchanged.
 */
export type DecisionInteractionEvent = Omit<
  TrackedInteractionEvent,
  'interactionType'
> & {
  readonly interactionType: DecisionInteractionType;
};

/** Trial-level evidence used for cross-trial rules (R008, R012). */
export interface TrialHistoryEntry {
  readonly trialId: TrialId;
  readonly sessionId: SessionId;
  readonly objectiveId: ObjectiveId;
  readonly activityId: string | null;
  /** Optional distinct example/stimulus-set identifier for R008 variety. */
  readonly exampleId?: string;
  readonly phase: ActivityPhase;
  readonly outcome: PerformanceOutcome;
  readonly assistanceType: AssistanceType;
  /** True when the first response on the trial was correct without help. */
  readonly firstAttemptCorrect?: boolean;
  /** Optional UTC ISO-8601 timestamp; future entries are ignored. */
  readonly recordedAt?: string;
}

/** Accessibility settings supplied by teacher/profile configuration. */
export interface AccessibilitySettings {
  readonly malayalamFirst: boolean;
  readonly largeTargets: boolean;
  readonly singleTapAlternative: boolean;
  readonly visualDemonstration: boolean;
  readonly repeatedInstructions: boolean;
  readonly reducedMotion: boolean;
  readonly calmMode: boolean;
  readonly noTimer: boolean;
  readonly iconSupport: boolean;
  readonly extendedResponseTime: boolean;
}

export type AccessibilitySettingsOverrides = Partial<AccessibilitySettings>;

/**
 * A teacher alternative configuration. It is applied only when `approved` is
 * true, its scope matches the current session/trial/objective, and it changes
 * exactly one adaptation variable. Student stop/break and mute controls always
 * take precedence over it.
 */
export interface TeacherOverride {
  readonly overrideId: string;
  readonly approved: boolean;
  readonly configuration: Partial<AdaptationVariables>;
  readonly reason?: string;
  readonly createdAt?: string;
  readonly active?: boolean;
  readonly sessionId?: SessionId;
  readonly trialId?: TrialId;
  readonly objectiveId?: ObjectiveId;
}

/**
 * Optional research sensor observation (e.g. head position/movement change).
 * It is recorded only when the optional research-observation setting is
 * enabled and never changes any configuration, assessment or difficulty.
 */
export const SENSOR_OBSERVATION_KINDS = [
  'HEAD_POSITION_CHANGE',
  'HEAD_MOVEMENT_CHANGE',
] as const;
export type SensorObservationKind = (typeof SENSOR_OBSERVATION_KINDS)[number];

export interface SensorObservationInput {
  readonly observationId: string;
  readonly sessionId: SessionId;
  readonly trialId?: TrialId;
  readonly objectiveId?: ObjectiveId;
  readonly kind: SensorObservationKind;
  readonly observedAt: string;
}

// ---------------------------------------------------------------------------
// Decision evidence, records and history
// ---------------------------------------------------------------------------

export type DecisionEvidenceValue =
  | string
  | number
  | boolean
  | null
  | readonly string[];

export type DecisionEvidence = Readonly<Record<string, DecisionEvidenceValue>>;

/**
 * One deterministic, explainable decision record.
 *
 * `proposedConfiguration` differs from `previousConfiguration` only for
 * `PROPOSED` (awaiting teacher approval) and `APPLIED` decisions. For
 * `REJECTED` and `NO_ACTION` records it equals `previousConfiguration`.
 */
export interface DecisionRecord {
  readonly decisionId: AdaptationDecisionId;
  readonly ruleId: DecisionRecordRuleId;
  readonly ruleVersion: string;
  readonly sessionId: SessionId;
  readonly trialId: TrialId | null;
  readonly studentId: StudentId;
  readonly objectiveId: ObjectiveId | null;
  readonly timestamp: string;
  readonly priority: number;
  readonly recommendedAction: RecommendedActionType;
  readonly reason: string;
  readonly evidence: DecisionEvidence;
  readonly previousConfiguration: PresentationSettings;
  readonly proposedConfiguration: PresentationSettings;
  readonly changedVariables: readonly AdaptationVariable[];
  readonly requiresTeacherApproval: boolean;
  readonly decisionStatus: DecisionStatus;
  /** Stable key used to prevent repeated firing from the same evidence. */
  readonly evidenceKey: string | null;
}

export interface DecisionResolution {
  readonly resolutionId: string;
  readonly decisionId: AdaptationDecisionId;
  readonly status: TeacherResolutionStatus;
  readonly resolvedAt: string;
  readonly reason?: string;
  readonly approvedBy?: string;
}
