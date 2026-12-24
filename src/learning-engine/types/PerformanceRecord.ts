import type {
  AdaptationDecisionId,
  ObjectiveId,
  PerformanceRecordId,
  SessionId,
  StudentId,
  TrialId,
} from './Identifiers';

/**
 * Assistance levels describe the support directly provided during a trial.
 * They are separate from CommunicationMethod and AccessibilityAccommodation.
 * Assistance is never treated as academic failure or as an incorrect answer.
 */
export const ASSISTANCE_TYPES = [
  'NONE',
  'VERBAL_PROMPT',
  'VISUAL_PROMPT',
  'DEMONSTRATION',
  'DIRECT_ASSISTANCE',
] as const;

export type AssistanceType = (typeof ASSISTANCE_TYPES)[number];

export const PERFORMANCE_OUTCOMES = [
  'CORRECT',
  'INCORRECT',
  'UNGRADED',
  'SKIPPED',
] as const;

export type PerformanceOutcome = (typeof PERFORMANCE_OUTCOMES)[number];

/**
 * Optional classification of a graded response outcome. `MISSED_TAP` and
 * `ACCESSIBILITY_FAILURE` are never counted as incorrect answers by learning
 * support rules (R007); they preserve the observable cause without changing
 * scoring. Default/omitted means a normal answer for graded outcomes.
 */
export const RESPONSE_CLASSIFICATIONS = [
  'ANSWER',
  'MISSED_TAP',
  'ACCESSIBILITY_FAILURE',
] as const;

export type ResponseClassification =
  (typeof RESPONSE_CLASSIFICATIONS)[number];

/**
 * Objective-level performance evidence for one attempt or observation.
 * `UNGRADED` and `SKIPPED` are not failures; `SKIPPED` is never converted to
 * `INCORRECT`. Duration is intentionally not part of this record.
 */
export interface PerformanceRecord {
  readonly id: PerformanceRecordId;
  readonly studentId: StudentId;
  readonly sessionId: SessionId;
  readonly trialId: TrialId;
  readonly objectiveId: ObjectiveId;
  readonly outcome: PerformanceOutcome;
  readonly assistanceType: AssistanceType;
  /** 1-based attempt/retry number on the same activity/trial context. */
  readonly attemptNumber: number;
  readonly isFirstAttempt: boolean;
  /** True when help/listen/repeat was requested; not penalised. */
  readonly assistanceRequested: boolean;
  /**
   * Optional cause classification for a graded outcome. Missed taps and
   * accessibility failures are excluded from R007 incorrect-answer counts.
   */
  readonly responseClassification?: ResponseClassification;
  readonly adaptationDecisionIds: readonly AdaptationDecisionId[];
  readonly recordedAt: string;
}
