import type { AssistanceType, PerformanceOutcome } from './PerformanceRecord';
import type { ObjectiveId, SessionId, StudentId, TrialId } from './Identifiers';

export const ACTIVITY_PHASES = [
  'DEMONSTRATION',
  'GUIDED_PRACTICE',
  'INDEPENDENT_PRACTICE',
  'REAL_WORLD_OBSERVATION',
] as const;

export type ActivityPhase = (typeof ACTIVITY_PHASES)[number];

export const TRIAL_STATUSES = [
  'IN_PROGRESS',
  'PAUSED',
  'COMPLETED',
  'CANCELLED',
] as const;

export type TrialStatus = (typeof TRIAL_STATUSES)[number];

export interface StartTrialInput {
  readonly phase?: ActivityPhase;
  readonly activityId?: string;
  readonly objectiveId?: ObjectiveId;
}

export interface CompleteTrialInput {
  readonly assistanceType?: AssistanceType;
  readonly outcome?: PerformanceOutcome;
}

/**
 * One activity trial inside a learning session.
 * An active/paused trial may be closed on session completion or cancellation.
 */
export interface ActivityTrial {
  readonly id: TrialId;
  readonly sessionId: SessionId;
  readonly studentId: StudentId;
  readonly activityId: string | null;
  readonly objectiveId: ObjectiveId | null;
  readonly phase: ActivityPhase;
  readonly status: TrialStatus;
  readonly assistanceType: AssistanceType;
  readonly outcome: PerformanceOutcome | null;
  readonly startedAt: string;
  readonly pausedAt: string | null;
  readonly endedAt: string | null;
}
