import type {
  InteractionEventId,
  ObjectiveId,
  SessionId,
  StudentId,
  TrialId,
} from './Identifiers';

export const INTERACTION_EVENT_TYPES = [
  'SESSION_STARTED',
  'SESSION_PAUSED',
  'SESSION_RESUMED',
  'SESSION_COMPLETED',
  'SESSION_CANCELLED',
  'TRIAL_STARTED',
  'TRIAL_COMPLETED',
  'LEVEL_PRESENTED',
  'INSTRUCTION_NARRATED',
  'INSTRUCTION_REPLAYED',
  'ASSISTANCE_REQUESTED',
  'HELP_REQUESTED',
  'ATTEMPT_STARTED',
  'ATTEMPT_COMPLETED',
  'PAUSED',
  'RESUMED',
  'STOPPED',
  'SKIPPED',
  'ROUND_RESET',
  'MUSIC_TOGGLED',
  'OBSERVATION_ADDED',
  'DECISION_PROPOSED',
  'DECISION_APPROVED',
  'DECISION_REJECTED',
  'TEACHER_OVERRIDE',
  'ASSESSMENT_COMPLETED',
  'OPTION_SELECTED',
  'PAIR_SELECTED',
  'ITEM_PLACED',
  'TEXT_ENTERED',
  'COLOUR_PICKED',
  'CANVAS_STROKE_STARTED',
  // Task 2 interaction-tracking events (see types/TrackingEvent.ts)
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
  'HINT_PROVIDED',
  'BREAK_REQUESTED',
  'ACTIVITY_SKIPPED',
  'SESSION_PAUSED',
  'SESSION_RESUMED',
  'TEACHER_INTERVENTION',
] as const;

export type InteractionEventType = (typeof INTERACTION_EVENT_TYPES)[number];

export type InteractionEventPayloadValue = string | number | boolean | null;
export type InteractionEventPayload = Readonly<
  Record<string, InteractionEventPayloadValue>
>;

/**
 * Append-only student interaction evidence.
 * Payloads must contain structured, non-sensitive information only: no raw
 * keystroke streams, continuous pointer traces, camera data or biometrics.
 * Recording/persistence is implemented in a later task.
 */
export interface InteractionEvent {
  readonly id: InteractionEventId;
  readonly studentId: StudentId;
  readonly sessionId: SessionId;
  readonly trialId?: TrialId;
  readonly objectiveId?: ObjectiveId;
  readonly type: InteractionEventType;
  readonly payload: InteractionEventPayload;
  readonly effectiveConfigHash?: string;
  readonly occurredAt: string;
}
