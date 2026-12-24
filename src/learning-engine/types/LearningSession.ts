import type { ObjectiveId, SessionId, StudentId, TrialId } from './Identifiers';

export const SESSION_STATES = [
  'IDLE',
  'STARTING',
  'ACTIVE',
  'PAUSED',
  'COMPLETED',
  'CANCELLED',
] as const;

export type SessionState = (typeof SESSION_STATES)[number];

export const SESSION_MODES = ['FORMAL_ASSESSMENT', 'PRACTICE'] as const;
export type SessionMode = (typeof SESSION_MODES)[number];

/**
 * Configuration supplied when a learning session is started.
 * `assessmentId` is an optional traceability link to the existing assessment
 * system; the engine does not read or write the database in Task 1.
 */
export interface SessionConfig {
  readonly studentId: StudentId;
  readonly learningObjectiveIds: readonly ObjectiveId[];
  readonly mode: SessionMode;
  readonly activityIds?: readonly string[];
  readonly assessmentId?: string;
  readonly plannedDurationMinutes?: number;
}

/**
 * Lifecycle state owned by SessionManager/LearningEngine.
 * Timestamps are ISO-8601 strings. `startedAt` is set when the session enters
 * STARTING; `endedAt` is set on COMPLETED or CANCELLED.
 */
export interface LearningSession {
  readonly id: SessionId;
  readonly config: SessionConfig;
  readonly state: SessionState;
  readonly currentTrialId: TrialId | null;
  readonly trialIds: readonly TrialId[];
  readonly createdAt: string;
  readonly startedAt: string | null;
  readonly pausedAt: string | null;
  readonly endedAt: string | null;
}
