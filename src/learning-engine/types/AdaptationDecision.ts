import type {
  AdaptationDecisionId,
  ObjectiveId,
  SessionId,
  StudentId,
  TrialId,
} from './Identifiers';

export const ADAPTATION_ACTION_TYPES = [
  'MALAYALAM_FIRST',
  'REPEAT_INSTRUCTION',
  'INCREASE_TARGET_SIZE',
  'REDUCE_DISTRACTIONS',
  'NO_TIMER',
  'SIMPLIFY_GESTURE',
  'OFFER_RESPONSE_SUPPORT',
  'PREFERRED_STIMULUS',
  'FEEDBACK_STYLE',
  'REDUCE_OPTIONS',
  'CHUNK_TASK',
  'SHOW_EXAMPLE',
  'VISUAL_DEMONSTRATION',
  'SUGGEST_ENRICHMENT',
  'NO_CHANGE',
] as const;

export type AdaptationActionType = (typeof ADAPTATION_ACTION_TYPES)[number];

export const ADAPTATION_APPROVAL_STATUSES = [
  'AUTO_APPLIED',
  'PENDING',
  'APPROVED',
  'REJECTED',
  'OVERRIDDEN',
] as const;

export type AdaptationApprovalStatus =
  (typeof ADAPTATION_APPROVAL_STATUSES)[number];

export type DecisionParameterValue = string | number | boolean | null;
export type DecisionSnapshotValue =
  | DecisionParameterValue
  | readonly string[];

/**
 * Append-only adaptation decision record.
 * Decision evaluation/application rules are intentionally not implemented in
 * Task 1; this interface defines the explainable, auditable shape.
 */
export interface AdaptationDecision {
  readonly id: AdaptationDecisionId;
  readonly studentId: StudentId;
  readonly sessionId: SessionId;
  readonly trialId?: TrialId;
  readonly objectiveId?: ObjectiveId;
  readonly ruleId: string;
  readonly priority: number;
  readonly actionType: AdaptationActionType;
  readonly actionParams: Readonly<Record<string, DecisionParameterValue>>;
  readonly inputSnapshot: Readonly<Record<string, DecisionSnapshotValue>>;
  readonly explanation: string;
  readonly approvalRequired: boolean;
  readonly approvalStatus: AdaptationApprovalStatus;
  readonly approvedBy?: string;
  readonly appliedConfigDiff?: Readonly<Record<string, DecisionSnapshotValue>>;
  readonly decidedAt: string;
  readonly resolvedAt?: string;
}
