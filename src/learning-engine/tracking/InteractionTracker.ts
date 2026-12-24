import { v4 as uuidv4 } from 'uuid';
import {
  resolveTrackingConfig,
  type TrackingConfig,
} from '../config/TrackingConfig';
import type { ObjectiveId, TrialId } from '../types/Identifiers';
import {
  ASSISTANCE_TYPES,
  type AssistanceType,
  type PerformanceOutcome,
} from '../types/PerformanceRecord';
import type {
  TrackEventInput,
  TrackedInteractionEvent,
  TrackingContext,
  TrackingEventType,
} from '../types/TrackingEvent';
import { EventBuffer } from './EventBuffer';

/** Minimal structural DOM types so the tracker is testable without jsdom. */
export interface TrackingRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface TrackingTargetElement {
  closest(selector: string): TrackingTargetElement | null;
  getAttribute(name: string): string | null;
  getBoundingClientRect(): TrackingRect;
}

export interface TrackingDocumentLike {
  elementFromPoint?(x: number, y: number): TrackingTargetElement | null;
}

export interface TrackingSurface {
  getBoundingClientRect(): TrackingRect;
  addEventListener(
    type: string,
    listener: EventListener,
    options?: AddEventListenerOptions,
  ): void;
  removeEventListener(
    type: string,
    listener: EventListener,
    options?: AddEventListenerOptions,
  ): void;
  setPointerCapture?(pointerId: number): void;
  releasePointerCapture?(pointerId: number): void;
  readonly ownerDocument?: TrackingDocumentLike | null;
}

/** PointerEvent fields used by the tracker (browser Pointer Events). */
export interface TrackingPointerEvent {
  readonly pointerId?: number;
  readonly pointerType?: string;
  readonly isPrimary?: boolean;
  readonly clientX: number;
  readonly clientY: number;
  readonly target?: unknown;
}

export interface InteractionTrackerDependencies {
  /** Monotonic clock in ms; defaults to performance.now(). */
  readonly nowMs?: () => number;
  /** UTC ISO-8601 timestamp; defaults to new Date().toISOString(). */
  readonly utcNow?: () => string;
  /** Event id generator; defaults to `<eventIdPrefix>_<uuid>`. */
  readonly generateEventId?: () => string;
}

export interface InteractionTrackerOptions {
  readonly context: TrackingContext;
  readonly config?: Partial<TrackingConfig>;
  readonly dependencies?: InteractionTrackerDependencies;
  /** Called synchronously for every accepted (non-duplicate) event. */
  readonly onEvent?: (event: TrackedInteractionEvent) => void;
  /** Called when the EventBuffer evicts the oldest event on overflow. */
  readonly onBufferEvict?: (event: TrackedInteractionEvent) => void;
}

export type TrackedEventDetails = Omit<TrackEventInput, 'interactionType'>;

export interface StartActivityInput {
  readonly activityId?: string;
  readonly objectiveId?: ObjectiveId;
  readonly trialId?: TrialId;
  readonly attemptNumber?: number;
  readonly effectiveConfigHash?: string;
}

export interface CompleteActivityInput {
  readonly outcome?: PerformanceOutcome;
  readonly inputMethod?: TrackedEventDetails['inputMethod'];
}

export interface SkipActivityInput {
  readonly inputMethod?: TrackedEventDetails['inputMethod'];
}

export interface SessionControlInput {
  readonly inputMethod?: TrackedEventDetails['inputMethod'];
}

export type ActivityTrackingState = 'NOT_STARTED' | 'ACTIVE' | 'PAUSED' | 'ENDED';

interface ResolvedTarget {
  readonly id: string;
  readonly rect: TrackingRect;
}

interface ActivePointerGesture {
  readonly pointerId: number;
  readonly inputMethod: TrackedEventDetails['inputMethod'];
  readonly startX: number;
  readonly startY: number;
  readonly startTarget: ResolvedTarget | null;
  dragStarted: boolean;
}

const LIFECYCLE_EVENT_TYPES: ReadonlySet<TrackingEventType> = new Set([
  'ACTIVITY_STARTED',
  'ACTIVITY_COMPLETED',
  'ACTIVITY_SKIPPED',
  'SESSION_PAUSED',
  'SESSION_RESUMED',
]);

/** Response events receive responseLatencyMs when a prompt mark is active. */
const RESPONSE_EVENT_TYPES: ReadonlySet<TrackingEventType> = new Set([
  'TARGET_SELECTED',
  'TARGET_MISSED',
  'DRAG_COMPLETED',
  'DRAG_FAILED',
  'ANSWER_SUBMITTED',
]);

/** Events that carry the assistance level in effect ("where applicable"). */
const ASSISTANCE_FIELD_EVENTS: ReadonlySet<TrackingEventType> = new Set([
  'TARGET_SELECTED',
  'TARGET_MISSED',
  'DRAG_STARTED',
  'DRAG_COMPLETED',
  'DRAG_FAILED',
  'ANSWER_SUBMITTED',
  'HINT_PROVIDED',
  'TEACHER_INTERVENTION',
  'ACTIVITY_COMPLETED',
  'ACTIVITY_SKIPPED',
]);

const LISTENER_OPTIONS: AddEventListenerOptions = { passive: true };

/**
 * Reusable, React-independent interaction tracker.
 *
 * - Pointer Events: pointerdown / pointermove / pointerup / pointercancel on a
 *   supplied activity surface; mouse, touch and stylus are mapped to
 *   InputMethod. Pointer moves are never logged; pointermove is only used to
 *   detect the single DRAG_STARTED threshold crossing.
 * - Durations: monotonic performance.now() by default; stored timestamps are
 *   UTC ISO-8601. Paused intervals are excluded from elapsedTimeMs and
 *   responseLatencyMs, and all tracking is ignored while paused.
 * - Coordinates: normalized against activity bounds (0..1). Distance is in
 *   CSS pixels from pointer to target centre.
 * - Duplicates: repeated event ids and repeated dedupeKeys within
 *   duplicateWindowMs are suppressed; structural duplicates (double attach,
 *   re-delivered DOM event object) are ignored. Repeated real interactions
 *   remain distinct events.
 * - Privacy: no text, keystrokes or continuous pointer traces are accepted.
 */
export class InteractionTracker {
  readonly config: TrackingConfig;

  private context: TrackingContext;
  private state: ActivityTrackingState = 'NOT_STARTED';
  private disposed = false;

  private activeAccumulatedMs = 0;
  private activeSinceMs: number | null = null;
  private promptMarkActiveMs: number | null = null;
  private currentAssistanceType: AssistanceType = 'NONE';
  /** Stimulus currently available to the activity (Task 3 association). */
  private currentStimulusId: string | undefined;

  private readonly buffer: EventBuffer<TrackedInteractionEvent>;
  private readonly onEvent?: (event: TrackedInteractionEvent) => void;
  private readonly listeners = new Set<(event: TrackedInteractionEvent) => void>();
  private readonly acceptedEventIds = new Set<string>();
  private readonly dedupeLedger = new Map<string, number>();
  private readonly processedDomEvents = new WeakSet<object>();

  private readonly nowMs: () => number;
  private readonly utcNow: () => string;
  private readonly generateEventId: () => string;

  private surface: TrackingSurface | null = null;
  private activeGesture: ActivePointerGesture | null = null;

  constructor(options: InteractionTrackerOptions) {
    this.context = { ...options.context };
    this.config = resolveTrackingConfig(options.config);
    this.buffer = new EventBuffer<TrackedInteractionEvent>({
      capacity: this.config.eventBufferSize,
      ...(options.onBufferEvict ? { onEvict: options.onBufferEvict } : {}),
    });
    this.onEvent = options.onEvent;
    const dependencies = options.dependencies ?? {};
    this.nowMs = dependencies.nowMs ?? (() => performance.now());
    this.utcNow = dependencies.utcNow ?? (() => new Date().toISOString());
    this.generateEventId =
      dependencies.generateEventId ??
      (() => `${this.config.eventIdPrefix}_${uuidv4()}`);
  }

  // ---------------------------------------------------------------------
  // Lifecycle and session control
  // ---------------------------------------------------------------------

  startActivity(input: StartActivityInput = {}): TrackedInteractionEvent | null {
    if (this.disposed) return null;
    if (this.state === 'ACTIVE' || this.state === 'PAUSED') return null;
    if (input.attemptNumber !== undefined) {
      assertAttemptNumber(input.attemptNumber);
    }

    this.context = {
      ...this.context,
      ...(input.activityId !== undefined ? { activityId: input.activityId } : {}),
      ...(input.objectiveId !== undefined
        ? { objectiveId: input.objectiveId }
        : {}),
      ...(input.trialId !== undefined ? { trialId: input.trialId } : {}),
      ...(input.attemptNumber !== undefined
        ? { attemptNumber: input.attemptNumber }
        : {}),
      ...(input.effectiveConfigHash !== undefined
        ? { effectiveConfigHash: input.effectiveConfigHash }
        : {}),
    };

    const now = this.nowMs();
    this.state = 'ACTIVE';
    this.activeAccumulatedMs = 0;
    this.activeSinceMs = now;
    this.promptMarkActiveMs = 0;
    this.currentAssistanceType = 'NONE';
    this.currentStimulusId = undefined;
    this.activeGesture = null;

    return this.append('ACTIVITY_STARTED', {}, { now, elapsed: 0 });
  }

  completeActivity(
    input: CompleteActivityInput = {},
  ): TrackedInteractionEvent | null {
    // Allowed while paused too (teacher ending a paused session): fields use
    // the frozen active time so paused time is never counted.
    if (this.state !== 'ACTIVE' && this.state !== 'PAUSED') return null;
    const now = this.nowMs();
    const elapsed = this.computeActiveElapsedMs(now);
    const event = this.append(
      'ACTIVITY_COMPLETED',
      {
        ...(input.outcome !== undefined ? { outcome: input.outcome } : {}),
        ...(input.inputMethod !== undefined
          ? { inputMethod: input.inputMethod }
          : {}),
      },
      { now, elapsed },
    );
    if (!event) return null;
    this.endTiming(elapsed);
    return event;
  }

  skipActivity(input: SkipActivityInput = {}): TrackedInteractionEvent | null {
    // Allowed while paused too; skipped time is not counted as active time.
    if (this.state !== 'ACTIVE' && this.state !== 'PAUSED') return null;
    const now = this.nowMs();
    const elapsed = this.computeActiveElapsedMs(now);
    const event = this.append(
      'ACTIVITY_SKIPPED',
      {
        // Educational rule: skipped is never recorded as incorrect.
        outcome: 'SKIPPED',
        ...(input.inputMethod !== undefined
          ? { inputMethod: input.inputMethod }
          : {}),
      },
      { now, elapsed },
    );
    if (!event) return null;
    this.endTiming(elapsed);
    return event;
  }

  recordSessionPaused(
    input: SessionControlInput = {},
  ): TrackedInteractionEvent | null {
    if (this.state !== 'ACTIVE') return null;
    const now = this.nowMs();
    const elapsed = this.computeActiveElapsedMs(now);
    const event = this.append(
      'SESSION_PAUSED',
      {
        ...(input.inputMethod !== undefined
          ? { inputMethod: input.inputMethod }
          : {}),
      },
      { now, elapsed },
    );
    if (!event) return null;
    this.activeAccumulatedMs = elapsed;
    this.activeSinceMs = null;
    this.state = 'PAUSED';
    this.cancelGesture();
    return event;
  }

  recordSessionResumed(
    input: SessionControlInput = {},
  ): TrackedInteractionEvent | null {
    if (this.state !== 'PAUSED') return null;
    const now = this.nowMs();
    this.state = 'ACTIVE';
    this.activeSinceMs = now;
    const elapsed = this.activeAccumulatedMs;
    const event = this.append(
      'SESSION_RESUMED',
      {
        ...(input.inputMethod !== undefined
          ? { inputMethod: input.inputMethod }
          : {}),
      },
      { now, elapsed },
    );
    if (!event) {
      this.state = 'PAUSED';
      this.activeSinceMs = null;
    }
    return event;
  }

  // ---------------------------------------------------------------------
  // Explicit event recording (non-pointer events + manual fallbacks)
  // ---------------------------------------------------------------------

  track(input: TrackEventInput): TrackedInteractionEvent | null {
    if (this.state !== 'ACTIVE') return null;
    if (LIFECYCLE_EVENT_TYPES.has(input.interactionType)) return null;
    const { interactionType, ...details } = input;
    return this.append(interactionType, details);
  }

  recordTargetSelected(details: TrackedEventDetails = {}): TrackedInteractionEvent | null {
    return this.recordActive('TARGET_SELECTED', details);
  }

  recordTargetMissed(details: TrackedEventDetails = {}): TrackedInteractionEvent | null {
    return this.recordActive('TARGET_MISSED', details);
  }

  recordDragStarted(details: TrackedEventDetails = {}): TrackedInteractionEvent | null {
    return this.recordActive('DRAG_STARTED', details);
  }

  recordDragCompleted(details: TrackedEventDetails = {}): TrackedInteractionEvent | null {
    return this.recordActive('DRAG_COMPLETED', details);
  }

  recordDragFailed(details: TrackedEventDetails = {}): TrackedInteractionEvent | null {
    return this.recordActive('DRAG_FAILED', details);
  }

  recordAnswerSubmitted(details: TrackedEventDetails = {}): TrackedInteractionEvent | null {
    return this.recordActive('ANSWER_SUBMITTED', details);
  }

  recordInstructionReplayed(
    details: TrackedEventDetails = {},
  ): TrackedInteractionEvent | null {
    return this.recordActive('INSTRUCTION_REPLAYED', details);
  }

  recordHelpRequested(details: TrackedEventDetails = {}): TrackedInteractionEvent | null {
    return this.recordActive('HELP_REQUESTED', details);
  }

  recordBreakRequested(details: TrackedEventDetails = {}): TrackedInteractionEvent | null {
    return this.recordActive('BREAK_REQUESTED', details);
  }

  /** Emits HINT_PROVIDED and makes the assistance level current. */
  recordHintProvided(details: TrackedEventDetails = {}): TrackedInteractionEvent | null {
    if (this.state !== 'ACTIVE') return null;
    const assistanceType: AssistanceType =
      details.assistanceType ?? 'VERBAL_PROMPT';
    this.assertAssistanceType(assistanceType);
    const event = this.append('HINT_PROVIDED', { ...details, assistanceType });
    if (event && assistanceType !== 'NONE') {
      this.currentAssistanceType = assistanceType;
    }
    return event;
  }

  /** Emits TEACHER_INTERVENTION; non-NONE assistance becomes current. */
  recordTeacherIntervention(
    details: TrackedEventDetails = {},
  ): TrackedInteractionEvent | null {
    if (this.state !== 'ACTIVE') return null;
    if (details.assistanceType !== undefined) {
      this.assertAssistanceType(details.assistanceType);
    }
    const event = this.append('TEACHER_INTERVENTION', details);
    if (
      event &&
      details.assistanceType !== undefined &&
      details.assistanceType !== 'NONE'
    ) {
      this.currentAssistanceType = details.assistanceType;
    }
    return event;
  }

  setAssistanceType(assistanceType: AssistanceType): void {
    this.assertAssistanceType(assistanceType);
    this.currentAssistanceType = assistanceType;
  }

  clearAssistance(): void {
    this.currentAssistanceType = 'NONE';
  }

  getAssistanceType(): AssistanceType {
    return this.currentAssistanceType;
  }

  setAttemptNumber(attemptNumber: number): void {
    assertAttemptNumber(attemptNumber);
    this.context = { ...this.context, attemptNumber };
  }

  /**
   * Sets the stimulusId attached to subsequent interaction events so they
   * can be associated with a stimulus record by Task 3. Pass undefined to
   * clear. Only a reference id is stored (never stimulus content).
   */
  setCurrentStimulusId(stimulusId: string | undefined): void {
    if (stimulusId === undefined) {
      this.currentStimulusId = undefined;
      return;
    }
    if (stimulusId.trim().length === 0) {
      throw new RangeError('stimulusId must be a non-empty string.');
    }
    this.currentStimulusId = stimulusId;
  }

  // ---------------------------------------------------------------------
  // Response timing
  // ---------------------------------------------------------------------

  /** Starts a response-latency window at the current active elapsed time. */
  markPromptShown(): boolean {
    if (this.state !== 'ACTIVE') return false;
    this.promptMarkActiveMs = this.computeActiveElapsedMs(this.nowMs());
    return true;
  }

  clearPromptMark(): void {
    this.promptMarkActiveMs = null;
  }

  /** Active time since ACTIVITY_STARTED, excluding paused intervals. */
  getActiveElapsedMs(): number {
    return roundTo(this.computeActiveElapsedMs(this.nowMs()), 2);
  }

  // ---------------------------------------------------------------------
  // Pointer Events integration
  // ---------------------------------------------------------------------

  attach(surface: TrackingSurface): void {
    if (this.disposed) {
      throw new Error('Cannot attach a disposed InteractionTracker.');
    }
    if (this.surface === surface) return; // prevent duplicate listeners
    if (this.surface) this.detach();
    this.surface = surface;
    surface.addEventListener('pointerdown', this.onPointerDown, LISTENER_OPTIONS);
    surface.addEventListener('pointermove', this.onPointerMove, LISTENER_OPTIONS);
    surface.addEventListener('pointerup', this.onPointerUp, LISTENER_OPTIONS);
    surface.addEventListener('pointercancel', this.onPointerCancel, LISTENER_OPTIONS);
  }

  detach(): void {
    if (!this.surface) return;
    const surface = this.surface;
    surface.removeEventListener('pointerdown', this.onPointerDown, LISTENER_OPTIONS);
    surface.removeEventListener('pointermove', this.onPointerMove, LISTENER_OPTIONS);
    surface.removeEventListener('pointerup', this.onPointerUp, LISTENER_OPTIONS);
    surface.removeEventListener('pointercancel', this.onPointerCancel, LISTENER_OPTIONS);
    this.surface = null;
    this.cancelGesture();
  }

  isAttached(): boolean {
    return this.surface !== null;
  }

  /** Detaches DOM listeners, clears subscribers and empties the buffer. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.detach();
    this.listeners.clear();
    this.buffer.clear();
    this.state = 'ENDED';
    this.activeSinceMs = null;
  }

  // ---------------------------------------------------------------------
  // Buffer, subscribers and read accessors
  // ---------------------------------------------------------------------

  subscribe(listener: (event: TrackedInteractionEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getBufferedEvents(): readonly TrackedInteractionEvent[] {
    return this.buffer.toArray();
  }

  drainEvents(): TrackedInteractionEvent[] {
    return this.buffer.drain();
  }

  clearBuffer(): void {
    this.buffer.clear();
  }

  getBufferStats(): { capacity: number; size: number; evictedCount: number } {
    return {
      capacity: this.buffer.capacity,
      size: this.buffer.size,
      evictedCount: this.buffer.evictedCount,
    };
  }

  getState(): ActivityTrackingState {
    return this.state;
  }

  getContext(): TrackingContext {
    return { ...this.context };
  }

  // ---------------------------------------------------------------------
  // Pointer event handlers (browser Pointer Events)
  // ---------------------------------------------------------------------

  private readonly onPointerDown = (event: Event): void => {
    if (this.disposed || this.state !== 'ACTIVE' || !this.surface) return;
    if (!this.markDomEventProcessed(event)) return;
    const pointerId = this.beginPointerEvent(event, true);
    if (pointerId === null) return;
    const surface = this.surface;
    const pointer = readPointerEvent(event);
    if (!pointer) return;
    if (this.activeGesture !== null) return;

    const target = this.resolveTarget(pointer.target);
    const inputMethod = mapPointerType(pointer.pointerType);
    const details = this.buildPointerDetails(
      surface,
      pointer.clientX,
      pointer.clientY,
      inputMethod,
      target,
    );
    this.append('POINTER_DOWN', details);

    const pointerKey = pointer.pointerId ?? 0;
    this.activeGesture = {
      pointerId: pointerKey,
      inputMethod,
      startX: pointer.clientX,
      startY: pointer.clientY,
      startTarget: target,
      dragStarted: false,
    };

    if (pointer.pointerId !== undefined) {
      try {
        surface.setPointerCapture?.(pointer.pointerId);
      } catch {
        // Synthetic or already-released pointers may reject capture.
      }
    }
  };

  private readonly onPointerMove = (event: Event): void => {
    if (this.disposed || this.state !== 'ACTIVE' || !this.surface) return;
    if (!this.markDomEventProcessed(event)) return;
    const gesture = this.activeGesture;
    if (!gesture || gesture.dragStarted) return;
    const pointer = readPointerEvent(event);
    if (!pointer || (pointer.pointerId ?? 0) !== gesture.pointerId) return;
    if (!gesture.startTarget) return; // drags only start from a target

    const dx = pointer.clientX - gesture.startX;
    const dy = pointer.clientY - gesture.startY;
    const travel = Math.hypot(dx, dy);
    if (travel <= this.config.dragThresholdPx) return;

    // Log the drag start once; further pointer moves are ignored (no trace).
    gesture.dragStarted = true;
    const details = this.buildPointerDetails(
      this.surface,
      pointer.clientX,
      pointer.clientY,
      gesture.inputMethod,
      gesture.startTarget,
    );
    this.append('DRAG_STARTED', details);
  };

  private readonly onPointerUp = (event: Event): void => {
    if (this.disposed || !this.surface) return;
    if (!this.markDomEventProcessed(event)) return;
    const gesture = this.activeGesture;
    if (!gesture || this.state !== 'ACTIVE') return;
    const pointer = readPointerEvent(event);
    if (!pointer || (pointer.pointerId ?? 0) !== gesture.pointerId) return;

    this.activeGesture = null;
    this.releaseCapture(pointer.pointerId ?? gesture.pointerId);

    const surface = this.surface;
    const x = pointer.clientX;
    const y = pointer.clientY;
    const upTarget = this.resolveTargetAtPoint(surface, x, y, pointer.target);

    this.append(
      'POINTER_UP',
      this.buildPointerDetails(
        surface,
        x,
        y,
        gesture.inputMethod,
        upTarget,
      ),
    );

    if (gesture.dragStarted) {
      if (upTarget) {
        this.append(
          'DRAG_COMPLETED',
          this.buildPointerDetails(
            surface,
            x,
            y,
            gesture.inputMethod,
            upTarget,
          ),
        );
      } else {
        this.append(
          'DRAG_FAILED',
          this.buildPointerDetails(
            surface,
            x,
            y,
            gesture.inputMethod,
            gesture.startTarget,
          ),
        );
      }
      return;
    }

    if (
      gesture.startTarget !== null &&
      upTarget !== null &&
      gesture.startTarget.id === upTarget.id
    ) {
      this.append(
        'TARGET_SELECTED',
        this.buildPointerDetails(
          surface,
          x,
          y,
          gesture.inputMethod,
          upTarget,
        ),
      );
    } else {
      const missedTarget = gesture.startTarget ?? upTarget;
      this.append(
        'TARGET_MISSED',
        this.buildPointerDetails(
          surface,
          x,
          y,
          gesture.inputMethod,
          missedTarget,
        ),
      );
    }
  };

  private readonly onPointerCancel = (event: Event): void => {
    if (this.disposed) return;
    if (!this.markDomEventProcessed(event)) return;
    const gesture = this.activeGesture;
    if (!gesture) return;
    const pointer = readPointerEvent(event);
    if (pointer && (pointer.pointerId ?? 0) !== gesture.pointerId) return;
    this.cancelGesture();
  };

  /**
   * Guards against the same DOM event object being handled more than once
   * (e.g. duplicate listener wiring). Returns true the first time only.
   */
  private markDomEventProcessed(event: Event): boolean {
    if (typeof event !== 'object' || event === null) return true;
    if (this.processedDomEvents.has(event)) return false;
    this.processedDomEvents.add(event);
    return true;
  }

  /** Returns the pointer id for valid primary pointer events, else null. */
  private beginPointerEvent(event: Event, requirePrimary: boolean): number | null {
    const pointer = readPointerEvent(event);
    if (!pointer) return null;
    if (requirePrimary && pointer.isPrimary === false) return null;
    return pointer.pointerId ?? 0;
  }

  private resolveTarget(rawTarget: unknown): ResolvedTarget | null {
    const element = toTrackingTargetElement(rawTarget);
    if (!element) return null;
    const closest = element.closest(`[${this.config.targetAttribute}]`);
    if (!closest) return null;
    const id = closest.getAttribute(this.config.targetAttribute);
    if (id === null || id.length === 0) return null;
    return { id, rect: closest.getBoundingClientRect() };
  }

  private resolveTargetAtPoint(
    surface: TrackingSurface,
    x: number,
    y: number,
    fallbackEventTarget: unknown,
  ): ResolvedTarget | null {
    const doc = surface.ownerDocument;
    if (doc && typeof doc.elementFromPoint === 'function') {
      // Authoritative for touch (implicit pointer capture retargets events).
      const atPoint = doc.elementFromPoint(x, y);
      return atPoint ? this.resolveTarget(atPoint) : null;
    }
    return this.resolveTarget(fallbackEventTarget);
  }

  private buildPointerDetails(
    surface: TrackingSurface,
    clientX: number,
    clientY: number,
    inputMethod: TrackedEventDetails['inputMethod'],
    target: ResolvedTarget | null,
  ): TrackedEventDetails {
    const bounds = surface.getBoundingClientRect();
    let details: TrackedEventDetails = { inputMethod };
    if (bounds.width > 0) {
      details = {
        ...details,
        normalizedPointerX: roundTo(
          clamp01((clientX - bounds.left) / bounds.width),
          4,
        ),
      };
    }
    if (bounds.height > 0) {
      details = {
        ...details,
        normalizedPointerY: roundTo(
          clamp01((clientY - bounds.top) / bounds.height),
          4,
        ),
      };
    }
    if (target) {
      const centreX = target.rect.left + target.rect.width / 2;
      const centreY = target.rect.top + target.rect.height / 2;
      details = {
        ...details,
        targetId: target.id,
        targetWidth: roundTo(target.rect.width, 2),
        targetHeight: roundTo(target.rect.height, 2),
        distanceFromTarget: roundTo(
          Math.hypot(clientX - centreX, clientY - centreY),
          2,
        ),
      };
    }
    return details;
  }

  private cancelGesture(): void {
    const gesture = this.activeGesture;
    if (!gesture) return;
    this.activeGesture = null;
    this.releaseCapture(gesture.pointerId);
  }

  private releaseCapture(pointerId: number): void {
    if (!this.surface) return;
    try {
      this.surface.releasePointerCapture?.(pointerId);
    } catch {
      // Ignore release failures (pointer already released / synthetic event).
    }
  }

  // ---------------------------------------------------------------------
  // Internal recording
  // ---------------------------------------------------------------------

  private recordActive(
    interactionType: TrackingEventType,
    details: TrackedEventDetails,
  ): TrackedInteractionEvent | null {
    if (this.state !== 'ACTIVE') return null;
    return this.append(interactionType, details);
  }

  private append(
    interactionType: TrackingEventType,
    details: TrackedEventDetails,
    timing?: { now: number; elapsed: number },
  ): TrackedInteractionEvent | null {
    if (this.disposed) return null;

    const now = timing?.now ?? this.nowMs();
    const rawElapsed = timing?.elapsed ?? this.computeActiveElapsedMs(now);

    // Duplicate prevention: explicit event ids are unique forever per tracker.
    if (
      details.eventId !== undefined &&
      this.acceptedEventIds.has(details.eventId)
    ) {
      return null;
    }

    // Duplicate prevention: same logical dedupeKey within the time window.
    const dedupeKey = details.dedupeKey;
    if (dedupeKey !== undefined) {
      this.pruneDedupeLedger(now);
      const lastAccepted = this.dedupeLedger.get(dedupeKey);
      if (
        lastAccepted !== undefined &&
        now - lastAccepted < this.config.duplicateWindowMs
      ) {
        return null;
      }
    }

    const eventId = details.eventId ?? this.generateEventId();
    if (this.acceptedEventIds.has(eventId)) return null;

    if (details.attemptNumber !== undefined) {
      assertAttemptNumber(details.attemptNumber);
    }
    if (
      details.stimulusId !== undefined &&
      details.stimulusId.trim().length === 0
    ) {
      throw new RangeError('stimulusId must be a non-empty string.');
    }
    if (details.assistanceType !== undefined) {
      this.assertAssistanceType(details.assistanceType);
    }

    const trialId = details.trialId ?? this.context.trialId;
    const activityId = details.activityId ?? this.context.activityId;
    const objectiveId = details.objectiveId ?? this.context.objectiveId;
    const attemptNumber = details.attemptNumber ?? this.context.attemptNumber;
    const stimulusId = details.stimulusId ?? this.currentStimulusId;
    const effectiveConfigHash = this.context.effectiveConfigHash;

    let assistanceType = details.assistanceType;
    if (assistanceType === undefined && ASSISTANCE_FIELD_EVENTS.has(interactionType)) {
      assistanceType = this.currentAssistanceType;
    }

    let responseLatencyMs: number | undefined;
    if (
      RESPONSE_EVENT_TYPES.has(interactionType) &&
      this.promptMarkActiveMs !== null
    ) {
      responseLatencyMs = roundTo(
        Math.max(0, rawElapsed - this.promptMarkActiveMs),
        2,
      );
    }

    const event: TrackedInteractionEvent = {
      eventId,
      studentId: this.context.studentId,
      sessionId: this.context.sessionId,
      timestamp: this.utcNow(),
      elapsedTimeMs: roundTo(Math.max(0, rawElapsed), 2),
      interactionType,
      ...(trialId !== undefined ? { trialId } : {}),
      ...(activityId !== undefined ? { activityId } : {}),
      ...(objectiveId !== undefined ? { objectiveId } : {}),
      ...(attemptNumber !== undefined ? { attemptNumber } : {}),
      ...(effectiveConfigHash !== undefined ? { effectiveConfigHash } : {}),
      ...(stimulusId !== undefined ? { stimulusId } : {}),
      ...(details.inputMethod !== undefined
        ? { inputMethod: details.inputMethod }
        : {}),
      ...(details.targetId !== undefined ? { targetId: details.targetId } : {}),
      ...(details.targetWidth !== undefined
        ? { targetWidth: details.targetWidth }
        : {}),
      ...(details.targetHeight !== undefined
        ? { targetHeight: details.targetHeight }
        : {}),
      ...(details.normalizedPointerX !== undefined
        ? { normalizedPointerX: details.normalizedPointerX }
        : {}),
      ...(details.normalizedPointerY !== undefined
        ? { normalizedPointerY: details.normalizedPointerY }
        : {}),
      ...(details.distanceFromTarget !== undefined
        ? { distanceFromTarget: details.distanceFromTarget }
        : {}),
      ...(responseLatencyMs !== undefined ? { responseLatencyMs } : {}),
      ...(assistanceType !== undefined ? { assistanceType } : {}),
      ...(details.outcome !== undefined ? { outcome: details.outcome } : {}),
    };

    this.acceptedEventIds.add(eventId);
    if (dedupeKey !== undefined) this.dedupeLedger.set(dedupeKey, now);
    this.buffer.push(event);
    this.onEvent?.(event);
    for (const listener of [...this.listeners]) listener(event);
    return event;
  }

  private computeActiveElapsedMs(now: number): number {
    if (this.state === 'NOT_STARTED') return 0;
    if (this.state === 'ACTIVE' && this.activeSinceMs !== null) {
      return this.activeAccumulatedMs + Math.max(0, now - this.activeSinceMs);
    }
    return this.activeAccumulatedMs;
  }

  private endTiming(elapsed: number): void {
    this.activeAccumulatedMs = elapsed;
    this.activeSinceMs = null;
    this.state = 'ENDED';
    this.cancelGesture();
  }

  private pruneDedupeLedger(now: number): void {
    const windowMs = this.config.duplicateWindowMs;
    for (const [key, acceptedAt] of this.dedupeLedger) {
      if (now - acceptedAt >= windowMs) this.dedupeLedger.delete(key);
    }
  }

  private assertAssistanceType(value: AssistanceType): void {
    if (!ASSISTANCE_TYPES.includes(value)) {
      throw new RangeError(`Unknown assistance type: ${String(value)}`);
    }
  }
}

function readPointerEvent(event: Event): TrackingPointerEvent | null {
  const raw = event as unknown as Partial<TrackingPointerEvent>;
  if (
    typeof raw.clientX !== 'number' ||
    typeof raw.clientY !== 'number' ||
    !Number.isFinite(raw.clientX) ||
    !Number.isFinite(raw.clientY)
  ) {
    return null;
  }
  return {
    clientX: raw.clientX,
    clientY: raw.clientY,
    ...(typeof raw.pointerId === 'number' ? { pointerId: raw.pointerId } : {}),
    ...(typeof raw.pointerType === 'string'
      ? { pointerType: raw.pointerType }
      : {}),
    ...(typeof raw.isPrimary === 'boolean'
      ? { isPrimary: raw.isPrimary }
      : {}),
    ...(raw.target !== undefined ? { target: raw.target } : {}),
  };
}

function mapPointerType(pointerType: string | undefined): TrackedEventDetails['inputMethod'] {
  switch (pointerType?.toLowerCase()) {
    case 'mouse':
      return 'MOUSE';
    case 'touch':
      return 'TOUCH';
    case 'pen':
      return 'STYLUS';
    default:
      return 'UNKNOWN';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function toTrackingTargetElement(value: unknown): TrackingTargetElement | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.closest !== 'function' ||
    typeof value.getAttribute !== 'function' ||
    typeof value.getBoundingClientRect !== 'function'
  ) {
    return null;
  }
  return value as unknown as TrackingTargetElement;
}

function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function assertAttemptNumber(value: number): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError('attemptNumber must be a positive integer.');
  }
}
