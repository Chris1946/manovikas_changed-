import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { TrackingConfig } from '../config/TrackingConfig';
import type {
  TrackedInteractionEvent,
  TrackingContext,
} from '../types/TrackingEvent';
import {
  InteractionTracker,
  type InteractionTrackerDependencies,
} from '../tracking/InteractionTracker';

export interface UseInteractionTrackerOptions {
  readonly context: TrackingContext;
  readonly config?: Partial<TrackingConfig>;
  readonly dependencies?: InteractionTrackerDependencies;
  readonly onEvent?: (event: TrackedInteractionEvent) => void;
  /** Starts the activity when the surface ref is first attached. */
  readonly startOnAttach?: boolean;
}

export interface UseInteractionTrackerResult {
  readonly tracker: InteractionTracker;
  /** Attach to the activity container: `<div ref={surfaceRef}>`. */
  readonly surfaceRef: (element: HTMLElement | null) => void;
}

/**
 * Optional React adapter for InteractionTracker. Tracking itself is pure
 * TypeScript; this hook only owns the tracker lifecycle and DOM attachment.
 * Production activities are not wired to it yet (Task 2 scope).
 */
export function useInteractionTracker(
  options: UseInteractionTrackerOptions,
): UseInteractionTrackerResult {
  const { context, config, dependencies, onEvent, startOnAttach = false } =
    options;

  const onEventRef = useRef(onEvent);
  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  // Recreate only when the session/trial/activity identity changes.
  const tracker = useMemo(
    () =>
      new InteractionTracker({
        context,
        ...(config !== undefined ? { config } : {}),
        ...(dependencies !== undefined ? { dependencies } : {}),
        onEvent: (event) => onEventRef.current?.(event),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      context.studentId,
      context.sessionId,
      context.trialId,
      context.activityId,
      context.objectiveId,
    ],
  );

  useEffect(() => () => tracker.dispose(), [tracker]);

  useEffect(() => {
    if (context.attemptNumber !== undefined) {
      tracker.setAttemptNumber(context.attemptNumber);
    }
  }, [tracker, context.attemptNumber]);

  const surfaceRef = useCallback(
    (element: HTMLElement | null) => {
      if (element) {
        tracker.attach(element);
        if (startOnAttach && tracker.getState() === 'NOT_STARTED') {
          tracker.startActivity({
            ...(context.activityId !== undefined
              ? { activityId: context.activityId }
              : {}),
            ...(context.objectiveId !== undefined
              ? { objectiveId: context.objectiveId }
              : {}),
            ...(context.trialId !== undefined ? { trialId: context.trialId } : {}),
            ...(context.attemptNumber !== undefined
              ? { attemptNumber: context.attemptNumber }
              : {}),
            ...(context.effectiveConfigHash !== undefined
              ? { effectiveConfigHash: context.effectiveConfigHash }
              : {}),
          });
        }
      } else {
        tracker.detach();
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      tracker,
      startOnAttach,
      context.activityId,
      context.objectiveId,
      context.trialId,
      context.attemptNumber,
      context.effectiveConfigHash,
    ],
  );

  return { tracker, surfaceRef };
}
