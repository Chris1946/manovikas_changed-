import { v4 as uuidv4 } from 'uuid';
import type {
  AdaptationDecisionId,
  ObjectiveId,
  SessionId,
  StudentId,
  TrialId,
} from '../types/Identifiers';
import {
  ASSISTANCE_TYPES,
  PERFORMANCE_OUTCOMES,
  RESPONSE_CLASSIFICATIONS,
  type AssistanceType,
  type PerformanceOutcome,
  type PerformanceRecord,
  type ResponseClassification,
} from '../types/PerformanceRecord';
import type { TrackedInteractionEvent } from '../types/TrackingEvent';
import type { InteractionTracker } from './InteractionTracker';

/** Required context for Task 1 PerformanceRecord creation. */
export interface PerformanceTrackerContext {
  readonly studentId: StudentId;
  readonly sessionId: SessionId;
  readonly trialId: TrialId;
  readonly objectiveId: ObjectiveId;
}

export interface PerformanceTrackerDependencies {
  /** UTC ISO-8601 timestamp; defaults to new Date().toISOString(). */
  readonly utcNow?: () => string;
  /** Record id generator; defaults to `perf_<uuid>`. */
  readonly generateRecordId?: () => string;
}

export interface PerformanceTrackerOptions {
  readonly context: PerformanceTrackerContext;
  readonly dependencies?: PerformanceTrackerDependencies;
  readonly onRecord?: (record: PerformanceRecord) => void;
}

export interface RecordOutcomeInput {
  readonly outcome: PerformanceOutcome;
  readonly assistanceType?: AssistanceType;
  readonly assistanceRequested?: boolean;
  readonly responseClassification?: ResponseClassification;
  readonly adaptationDecisionIds?: readonly AdaptationDecisionId[];
}

/**
 * Builds Task 1 `PerformanceRecord` objects for a student's trial/objective
 * and tracks retry/attempt numbering and assistance state.
 *
 * - Attempts: call `beginAttempt()` at the start of each attempt. If
 *   `recordOutcome()` is called without a current attempt (or twice without a
 *   new `beginAttempt()`), the tracker advances the attempt number itself.
 * - Assistance: can be set directly (`applyAssistance`,
 *   `markAssistanceRequested`) or derived from an attached InteractionTracker
 *   via `observe(tracker)` (HELP_REQUESTED, HINT_PROVIDED,
 *   TEACHER_INTERVENTION and assistance-carrying events).
 * - Educational rules: SKIPPED never becomes INCORRECT; assistance never
 *   reduces an outcome to failure; durations/timings are not part of
 *   PerformanceRecord. No database persistence happens here.
 */
export class PerformanceTracker {
  private context: PerformanceTrackerContext;
  private readonly nowUtc: () => string;
  private readonly generateRecordId: () => string;
  private readonly onRecord?: (record: PerformanceRecord) => void;

  private attemptNumber = 0;
  private attemptOutcomeRecorded = false;
  private assistanceRequested = false;
  private currentAssistanceType: AssistanceType = 'NONE';

  private readonly records: PerformanceRecord[] = [];
  private unsubscribeFromTracker: (() => void) | null = null;

  constructor(options: PerformanceTrackerOptions) {
    this.context = { ...options.context };
    const dependencies = options.dependencies ?? {};
    this.nowUtc = dependencies.utcNow ?? (() => new Date().toISOString());
    this.generateRecordId =
      dependencies.generateRecordId ?? (() => `perf_${uuidv4()}`);
    this.onRecord = options.onRecord;
  }

  /**
   * Subscribes to an InteractionTracker to derive assistance state for the
   * current attempt. Returns an unsubscribe function; observing another
   * tracker replaces the previous subscription.
   */
  observe(tracker: InteractionTracker): () => void {
    this.unsubscribeFromTracker?.();
    const unsubscribe = tracker.subscribe((event) => this.handleEvent(event));
    this.unsubscribeFromTracker = unsubscribe;
    return () => {
      if (this.unsubscribeFromTracker === unsubscribe) {
        this.unsubscribeFromTracker = null;
      }
      unsubscribe();
    };
  }

  /** Starts a new attempt and resets per-attempt assistance tracking. */
  beginAttempt(attemptNumber?: number): number {
    if (attemptNumber !== undefined) {
      assertAttemptNumber(attemptNumber);
      this.attemptNumber = attemptNumber;
    } else {
      this.attemptNumber += 1;
    }
    this.attemptOutcomeRecorded = false;
    this.assistanceRequested = false;
    this.currentAssistanceType = 'NONE';
    return this.attemptNumber;
  }

  getCurrentAttemptNumber(): number {
    return this.attemptNumber;
  }

  applyAssistance(assistanceType: AssistanceType): void {
    assertAssistanceType(assistanceType);
    this.currentAssistanceType = assistanceType;
  }

  markAssistanceRequested(): void {
    this.assistanceRequested = true;
  }

  getAssistanceState(): {
    assistanceType: AssistanceType;
    assistanceRequested: boolean;
  } {
    return {
      assistanceType: this.currentAssistanceType,
      assistanceRequested: this.assistanceRequested,
    };
  }

  /** Records a SKIPPED outcome; never converted to INCORRECT. */
  recordSkip(
    input: Omit<RecordOutcomeInput, 'outcome'> = {},
  ): PerformanceRecord {
    return this.recordOutcome({ ...input, outcome: 'SKIPPED' });
  }

  /** Records an objective-level outcome as a Task 1 PerformanceRecord. */
  recordOutcome(input: RecordOutcomeInput): PerformanceRecord {
    assertOutcome(input.outcome);
    if (input.assistanceType !== undefined) {
      assertAssistanceType(input.assistanceType);
    }
    if (input.responseClassification !== undefined) {
      assertResponseClassification(input.responseClassification);
    }

    // Auto-provision attempt 1 (or the next attempt after a recorded outcome).
    if (this.attemptNumber === 0) {
      this.attemptNumber = 1;
      this.attemptOutcomeRecorded = false;
    } else if (this.attemptOutcomeRecorded) {
      this.beginAttempt();
    }

    const assistanceType = input.assistanceType ?? this.currentAssistanceType;
    const assistanceRequested =
      input.assistanceRequested ?? this.assistanceRequested;

    const record: PerformanceRecord = {
      id: this.generateRecordId(),
      studentId: this.context.studentId,
      sessionId: this.context.sessionId,
      trialId: this.context.trialId,
      objectiveId: this.context.objectiveId,
      outcome: input.outcome,
      assistanceType,
      attemptNumber: this.attemptNumber,
      isFirstAttempt: this.attemptNumber === 1,
      assistanceRequested,
      ...(input.responseClassification !== undefined
        ? { responseClassification: input.responseClassification }
        : {}),
      adaptationDecisionIds: [...(input.adaptationDecisionIds ?? [])],
      recordedAt: this.nowUtc(),
    };

    this.attemptOutcomeRecorded = true;
    this.records.push(record);
    this.onRecord?.(record);
    return record;
  }

  /** Updates context for a new trial/objective within the same session. */
  updateContext(
    patch: Partial<Pick<PerformanceTrackerContext, 'trialId' | 'objectiveId'>>,
  ): void {
    this.context = { ...this.context, ...patch };
  }

  getContext(): PerformanceTrackerContext {
    return { ...this.context };
  }

  getRecords(): readonly PerformanceRecord[] {
    return [...this.records];
  }

  drainRecords(): PerformanceRecord[] {
    return this.records.splice(0, this.records.length);
  }

  dispose(): void {
    this.unsubscribeFromTracker?.();
    this.unsubscribeFromTracker = null;
  }

  private handleEvent(event: TrackedInteractionEvent): void {
    switch (event.interactionType) {
      case 'HELP_REQUESTED':
        this.assistanceRequested = true;
        break;
      case 'HINT_PROVIDED':
      case 'TEACHER_INTERVENTION':
        if (event.assistanceType && event.assistanceType !== 'NONE') {
          this.currentAssistanceType = event.assistanceType;
        }
        break;
      default:
        if (event.assistanceType && event.assistanceType !== 'NONE') {
          this.currentAssistanceType = event.assistanceType;
        }
        break;
    }
  }
}

function assertAttemptNumber(value: number): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError('attemptNumber must be a positive integer.');
  }
}

function assertAssistanceType(value: AssistanceType): void {
  if (!ASSISTANCE_TYPES.includes(value)) {
    throw new RangeError(`Unknown assistance type: ${String(value)}`);
  }
}

function assertOutcome(value: PerformanceOutcome): void {
  if (!PERFORMANCE_OUTCOMES.includes(value)) {
    throw new RangeError(`Unknown performance outcome: ${String(value)}`);
  }
}

function assertResponseClassification(value: ResponseClassification): void {
  if (!RESPONSE_CLASSIFICATIONS.includes(value)) {
    throw new RangeError(
      `Unknown response classification: ${String(value)}`,
    );
  }
}
