import type { InteractionEventId, ObjectiveId, TrialId } from './Identifiers';
import type {
  InteractionEvent,
  InteractionEventType,
} from './InteractionEvent';
import type { AssistanceType, PerformanceOutcome } from './PerformanceRecord';

/**
 * Interaction events captured by the Task 2 tracking layer.
 * Every value is part of the authoritative Task 1 InteractionEventType
 * catalogue, so tracked events can be converted with
 * `toInteractionEvent()` for later persistence.
 */
export const TRACKING_EVENT_TYPES = [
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
] as const satisfies readonly InteractionEventType[];

export type TrackingEventType = (typeof TRACKING_EVENT_TYPES)[number];

/**
 * Pointer Events input types supported by the tracker.
 * Browser `pointerType` values map: mouse -> MOUSE, touch -> TOUCH,
 * pen -> STYLUS; anything else -> UNKNOWN.
 */
export const INPUT_METHODS = ['MOUSE', 'TOUCH', 'STYLUS', 'UNKNOWN'] as const;
export type InputMethod = (typeof INPUT_METHODS)[number];

/**
 * Structured interaction event recorded by the Task 2 tracker.
 *
 * Inherits studentId, sessionId, trialId?, objectiveId? and
 * effectiveConfigHash? from the Task 1 `InteractionEvent`. `eventId` maps to
 * the Task 1 `id`, `interactionType` maps to `type` and `timestamp` maps to
 * the UTC `occurredAt` value.
 *
 * Privacy: no free text, answer text, keystrokes, continuous pointer traces
 * or timestamps of individual pointer moves are stored here.
 */
export interface TrackedInteractionEvent
  extends Omit<InteractionEvent, 'id' | 'type' | 'payload' | 'occurredAt'> {
  readonly eventId: InteractionEventId;
  readonly activityId?: string;
  /** UTC ISO-8601 timestamp of storage. */
  readonly timestamp: string;
  /** Active time since ACTIVITY_STARTED, excluding paused intervals. */
  readonly elapsedTimeMs?: number;
  readonly interactionType: TrackingEventType;
  /** Optional link to the stimulus presented when this interaction occurred. */
  readonly stimulusId?: string;
  readonly inputMethod?: InputMethod;
  readonly targetId?: string;
  /** Target bounds in CSS pixels at the time of the interaction. */
  readonly targetWidth?: number;
  readonly targetHeight?: number;
  /** Pointer X relative to activity bounds (0 = left edge, 1 = right edge). */
  readonly normalizedPointerX?: number;
  /** Pointer Y relative to activity bounds (0 = top edge, 1 = bottom edge). */
  readonly normalizedPointerY?: number;
  /** Distance in CSS pixels from the pointer to the target centre. */
  readonly distanceFromTarget?: number;
  /** Active time from the current prompt mark to this response, excluding pauses. */
  readonly responseLatencyMs?: number;
  readonly attemptNumber?: number;
  readonly assistanceType?: AssistanceType;
  readonly outcome?: PerformanceOutcome;
}

/** Base context shared by InteractionTracker and PerformanceTracker. */
export interface TrackingContext {
  readonly studentId: string;
  readonly sessionId: string;
  readonly trialId?: TrialId;
  readonly activityId?: string;
  readonly objectiveId?: ObjectiveId;
  readonly attemptNumber?: number;
  readonly effectiveConfigHash?: string;
}

/** Low-level input accepted by InteractionTracker.track(). */
export interface TrackEventInput {
  readonly interactionType: TrackingEventType;
  /** Optional link to a stimulus record (Task 3 association). */
  readonly stimulusId?: string;
  /** Optional caller-supplied id; enables duplicate-id detection. */
  readonly eventId?: InteractionEventId;
  /**
   * Optional logical dedupe key. Identical keys within the configured
   * duplicateWindowMs are suppressed; distinct interactions (e.g. repeated
   * taps) without a shared key are never collapsed.
   */
  readonly dedupeKey?: string;
  readonly activityId?: string;
  readonly objectiveId?: ObjectiveId;
  readonly trialId?: TrialId;
  readonly attemptNumber?: number;
  readonly inputMethod?: InputMethod;
  readonly targetId?: string;
  readonly targetWidth?: number;
  readonly targetHeight?: number;
  readonly normalizedPointerX?: number;
  readonly normalizedPointerY?: number;
  readonly distanceFromTarget?: number;
  readonly assistanceType?: AssistanceType;
  readonly outcome?: PerformanceOutcome;
}

/** Converts a tracked event into the Task 1 append-only event shape. */
export function toInteractionEvent(
  event: TrackedInteractionEvent,
): InteractionEvent {
  const payload: Record<string, string | number | boolean | null> = {};
  const entries: readonly (readonly [string, string | number | boolean | null | undefined])[] = [
    ['activityId', event.activityId],
    ['stimulusId', event.stimulusId],
    ['elapsedTimeMs', event.elapsedTimeMs],
    ['inputMethod', event.inputMethod],
    ['targetId', event.targetId],
    ['targetWidth', event.targetWidth],
    ['targetHeight', event.targetHeight],
    ['normalizedPointerX', event.normalizedPointerX],
    ['normalizedPointerY', event.normalizedPointerY],
    ['distanceFromTarget', event.distanceFromTarget],
    ['responseLatencyMs', event.responseLatencyMs],
    ['attemptNumber', event.attemptNumber],
    ['assistanceType', event.assistanceType],
    ['outcome', event.outcome],
  ];
  for (const [key, value] of entries) {
    if (value !== undefined) payload[key] = value;
  }

  const base: InteractionEvent = {
    id: event.eventId,
    studentId: event.studentId,
    sessionId: event.sessionId,
    type: event.interactionType,
    payload,
    occurredAt: event.timestamp,
    ...(event.trialId !== undefined ? { trialId: event.trialId } : {}),
    ...(event.objectiveId !== undefined
      ? { objectiveId: event.objectiveId }
      : {}),
    ...(event.effectiveConfigHash !== undefined
      ? { effectiveConfigHash: event.effectiveConfigHash }
      : {}),
  };
  return base;
}
