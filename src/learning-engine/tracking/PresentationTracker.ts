import { v4 as uuidv4 } from 'uuid';
import {
  resolveStimulusTrackingConfig,
  type StimulusTrackingConfig,
} from '../config/StimulusTrackingConfig';
import type { TrialId } from '../types/Identifiers';
import type {
  AudioPlaybackDriver,
  AudioPlaybackInput,
  AudioPlaybackSettingsInput,
  AudioStimulusRecord,
  PreparedVisualPresentation,
  PresentationConfigChange,
  StimulusAssociationBasis,
  StimulusConfigurationChangeInput,
  StimulusInteractionAssociation,
  StimulusRecord,
  StimulusRecordKind,
  StimulusTrackingContext,
  StimulusTrackingDependencies,
  VisualStimulusConfig,
  VisualStimulusConfigInput,
  VisualStimulusInput,
  VisualStimulusRecord,
} from '../types/StimulusTracking';
import type { TrackedInteractionEvent } from '../types/TrackingEvent';
import {
  AudioTracker,
  type ActiveAudioPlaybackInfo,
} from './AudioTracker';
import { StimulusTracker, assertKnownKeys } from './StimulusTracker';

/**
 * Orchestrates visual and audio stimulus tracking for a task activity
 * (Task 3).
 *
 * Responsibilities:
 *  - track when a prepared visual stimulus *actually becomes available*
 *    (`prepareVisual` → `markVisualAvailable`); no record is emitted while it
 *    is only configured/pending;
 *  - delegate audio playback to `AudioTracker` (which reuses the existing
 *    audio service through a driver port);
 *  - record teacher-configured presentation configuration changes during the
 *    activity;
 *  - associate stimulus records with Task 2 interaction records by trialId,
 *    stimulusId and timestamps without inferring causation, emotion or
 *    colour/sound preference.
 */

export interface PresentationTrackerOptions {
  readonly context: StimulusTrackingContext;
  readonly config?: Partial<StimulusTrackingConfig>;
  readonly visualConfig?: VisualStimulusConfigInput;
  readonly audioConfig?: AudioPlaybackSettingsInput;
  /** Existing audio service (or simulated driver) used for playback. */
  readonly driver?: AudioPlaybackDriver;
  readonly onRecord?: (record: StimulusRecord) => void;
  readonly onConfigChange?: (change: PresentationConfigChange) => void;
  readonly onBufferEvict?: (record: StimulusRecord) => void;
  readonly dependencies?: StimulusTrackingDependencies;
}

export interface StimulusAssociationOptions {
  /** Overrides the configured association window for this call only. */
  readonly associationWindowMs?: number;
}

function assertNonEmptyString(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new RangeError(`${name} must be a non-empty string.`);
  }
  return value;
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function clonePrepared(
  prepared: PreparedVisualPresentation,
): PreparedVisualPresentation {
  const config = prepared.configuration;
  return {
    stimulusId: prepared.stimulusId,
    preparedAt: prepared.preparedAt,
    configuration: {
      ...config,
      imagePosition: config.imagePosition
        ? { x: config.imagePosition.x, y: config.imagePosition.y }
        : null,
      targetPosition: config.targetPosition
        ? { x: config.targetPosition.x, y: config.targetPosition.y }
        : null,
    },
  };
}

/**
 * An audio record was actually audible only when it was not muted and, for
 * instruction/narration categories, narration was enabled. Suppressed
 * records are retained as configuration evidence but are not treated as
 * available stimuli for interaction association.
 */
export function isAudioStimulusAvailable(record: AudioStimulusRecord): boolean {
  if (record.muted) return false;
  if (
    (record.audioCategory === 'INSTRUCTION' ||
      record.audioCategory === 'NARRATION') &&
    !record.narrationEnabled
  ) {
    return false;
  }
  return true;
}

/** The timestamp at which a stimulus actually became available. */
export function getStimulusAvailabilityTimestamp(
  record: StimulusRecord,
): string {
  return 'presentationTimestamp' in record
    ? record.presentationTimestamp
    : record.playbackStart;
}

interface AssociationCandidate {
  readonly record: StimulusRecord;
  readonly kind: StimulusRecordKind;
  readonly stimulusId: string;
  readonly availableAt: string;
  readonly availableMs: number;
}

export class PresentationTracker {
  private readonly context: StimulusTrackingContext;
  private readonly config: StimulusTrackingConfig;
  private readonly stimuli: StimulusTracker;
  private readonly audio: AudioTracker;
  private readonly utcNow: () => string;
  private readonly generateStimulusId: () => string;
  private readonly pendingVisual = new Map<string, PreparedVisualPresentation>();
  private readonly listeners = new Set<(record: StimulusRecord) => void>();
  private readonly configChangeListeners = new Set<
    (change: PresentationConfigChange) => void
  >();
  private readonly configChanges: PresentationConfigChange[] = [];
  private readonly onRecord?: (record: StimulusRecord) => void;
  private readonly onConfigChange?: (change: PresentationConfigChange) => void;
  private disposed = false;

  constructor(options: PresentationTrackerOptions) {
    assertNonEmptyString(options.context.studentId, 'studentId');
    assertNonEmptyString(options.context.sessionId, 'sessionId');
    assertNonEmptyString(options.context.trialId, 'trialId');
    assertNonEmptyString(options.context.activityId, 'activityId');
    if (options.context.objectiveId !== undefined) {
      assertNonEmptyString(options.context.objectiveId, 'objectiveId');
    }
    this.context = { ...options.context };
    this.config = resolveStimulusTrackingConfig(options.config);

    const dependencies = options.dependencies ?? {};
    this.utcNow = dependencies.utcNow ?? (() => new Date().toISOString());
    const nowMs = dependencies.nowMs ?? (() => performance.now());
    const generateStimulusId =
      dependencies.generateStimulusId ??
      (() => `${this.config.stimulusIdPrefix}_${uuidv4()}`);
    const generateChangeId =
      dependencies.generateChangeId ??
      (() => `${this.config.configChangeIdPrefix}_${uuidv4()}`);
    this.generateStimulusId = generateStimulusId;
    this.onRecord = options.onRecord;
    this.onConfigChange = options.onConfigChange;

    const childDependencies: StimulusTrackingDependencies = {
      nowMs,
      utcNow: this.utcNow,
      generateStimulusId,
      generateChangeId,
    };

    this.stimuli = new StimulusTracker({
      context: this.context,
      config: this.config,
      ...(options.visualConfig !== undefined
        ? { visualConfig: options.visualConfig }
        : {}),
      ...(options.onBufferEvict
        ? { onBufferEvict: options.onBufferEvict }
        : {}),
      dependencies: childDependencies,
      onRecord: (record) => this.handleRecord(record),
      onConfigChange: (change) => this.handleConfigChange(change),
    });

    this.audio = new AudioTracker({
      context: this.context,
      config: this.config,
      ...(options.audioConfig !== undefined
        ? { audioConfig: options.audioConfig }
        : {}),
      ...(options.driver !== undefined ? { driver: options.driver } : {}),
      ...(options.onBufferEvict
        ? { onBufferEvict: options.onBufferEvict }
        : {}),
      dependencies: childDependencies,
      onRecord: (record) => this.handleRecord(record),
      onConfigChange: (change) => this.handleConfigChange(change),
    });
  }

  getContext(): StimulusTrackingContext {
    return { ...this.context };
  }

  getVisualConfiguration(): VisualStimulusConfig {
    return this.stimuli.getConfiguration();
  }

  getAudioConfiguration() {
    return this.audio.getConfiguration();
  }

  // ---------------------------------------------------------------------
  // Visual presentation lifecycle (configured -> actually available)
  // ---------------------------------------------------------------------

  /**
   * Prepares (configures) a visual stimulus without recording it yet.
   * The configuration snapshot is taken now; later configuration changes
   * only affect subsequent preparations. Returns null when disposed or when
   * the explicit stimulusId is already reserved/used.
   */
  prepareVisual(
    input: VisualStimulusInput = {},
  ): PreparedVisualPresentation | null {
    if (this.disposed) return null;
    const { stimulusId: explicitId, ...overrides } = input;
    const stimulusId = assertNonEmptyString(
      explicitId ?? this.generateStimulusId(),
      'stimulusId',
    );
    if (
      this.pendingVisual.has(stimulusId) ||
      this.stimuli.hasStimulusId(stimulusId) ||
      this.audio.hasStimulusId(stimulusId)
    ) {
      return null;
    }
    const prepared: PreparedVisualPresentation = {
      stimulusId,
      preparedAt: this.utcNow(),
      configuration: this.stimuli.resolveConfiguration(overrides),
    };
    this.pendingVisual.set(stimulusId, prepared);
    return clonePrepared(prepared);
  }

  /**
   * Marks a prepared visual stimulus as actually available now. The emitted
   * record's `presentationTimestamp` is the actual availability time.
   * Returns null for unknown/cancelled/disposed presentations.
   */
  markVisualAvailable(stimulusId: string): VisualStimulusRecord | null {
    if (this.disposed) return null;
    const prepared = this.pendingVisual.get(stimulusId);
    if (!prepared) return null;
    this.pendingVisual.delete(stimulusId);
    return this.stimuli.present({
      stimulusId,
      ...prepared.configuration,
    });
  }

  /** Convenience: prepare and immediately mark a visual stimulus available. */
  presentVisual(input: VisualStimulusInput = {}): VisualStimulusRecord | null {
    const prepared = this.prepareVisual(input);
    if (!prepared) return null;
    return this.markVisualAvailable(prepared.stimulusId);
  }

  /** Cancels a pending (not yet available) visual presentation. */
  cancelVisual(stimulusId: string): boolean {
    if (this.disposed) return false;
    return this.pendingVisual.delete(stimulusId);
  }

  getPendingVisualPresentations(): readonly PreparedVisualPresentation[] {
    return [...this.pendingVisual.values()].map(clonePrepared);
  }

  // ---------------------------------------------------------------------
  // Audio stimulus playback (delegated to AudioTracker / existing service)
  // ---------------------------------------------------------------------

  playAudio(input: AudioPlaybackInput): Promise<AudioStimulusRecord | null> {
    if (this.disposed) return Promise.resolve(null);
    if (input.stimulusId !== undefined) {
      const stimulusId = assertNonEmptyString(input.stimulusId, 'stimulusId');
      if (
        this.pendingVisual.has(stimulusId) ||
        this.stimuli.hasStimulusId(stimulusId) ||
        this.audio.hasStimulusId(stimulusId)
      ) {
        return Promise.resolve(null);
      }
    }
    return this.audio.play(input);
  }

  interruptAudio(stimulusId?: string): AudioStimulusRecord[] {
    if (this.disposed) return [];
    if (stimulusId === undefined) return this.audio.interruptAll();
    const record = this.audio.interruptPlayback(stimulusId);
    return record ? [record] : [];
  }

  getActiveAudioPlaybacks(): readonly ActiveAudioPlaybackInfo[] {
    return this.audio.getActivePlaybacks();
  }

  // ---------------------------------------------------------------------
  // Configuration changes during an activity
  // ---------------------------------------------------------------------

  /**
   * Records a teacher-configured presentation change. Visual and audio
   * changes apply to future presentations; already-emitted records are
   * immutable. Throws RangeError for an unapproved source, unknown field or
   * invalid value; returns null when disposed or unchanged.
   */
  recordConfigurationChange(
    input: StimulusConfigurationChangeInput,
  ): PresentationConfigChange | null {
    if (this.disposed) return null;
    assertKnownKeys(
      input,
      ['scope', 'field', 'newValue', 'source', 'stimulusId'],
      'configuration change',
    );
    if (input.scope === 'VISUAL') {
      return this.stimuli.applyConfigurationChange(input);
    }
    if (input.scope === 'AUDIO') {
      return this.audio.applyConfigurationChange(input);
    }
    throw new RangeError(
      `Unsupported configuration scope: ${String((input as { readonly scope?: unknown }).scope)}`,
    );
  }

  getConfigurationChanges(): readonly PresentationConfigChange[] {
    return [...this.configChanges];
  }

  // ---------------------------------------------------------------------
  // Records and non-causal association with interaction records
  // ---------------------------------------------------------------------

  getVisualRecords(): readonly VisualStimulusRecord[] {
    return this.stimuli.getRecords();
  }

  getAudioRecords(): readonly AudioStimulusRecord[] {
    return this.audio.getRecords();
  }

  /** Visual + audio records ordered by actual availability timestamp. */
  getAllRecords(): readonly StimulusRecord[] {
    const combined: StimulusRecord[] = [
      ...this.stimuli.getRecords(),
      ...this.audio.getRecords(),
    ];
    return combined
      .map((record, index) => ({
        record,
        index,
        time: Date.parse(getStimulusAvailabilityTimestamp(record)),
      }))
      .sort((left, right) => {
        const leftFinite = Number.isFinite(left.time);
        const rightFinite = Number.isFinite(right.time);
        if (leftFinite && rightFinite && left.time !== right.time) {
          return left.time - right.time;
        }
        return left.index - right.index;
      })
      .map((entry) => entry.record);
  }

  getStimulusRecord(stimulusId: string): StimulusRecord | null {
    for (const record of this.stimuli.getRecords()) {
      if (record.stimulusId === stimulusId) return record;
    }
    for (const record of this.audio.getRecords()) {
      if (record.stimulusId === stimulusId) return record;
    }
    return null;
  }

  /**
   * Links interaction records to stimulus records that were actually
   * available earlier in the same session/trial.
   *
   * Matching rules:
   *  - an interaction carrying `stimulusId` links only to that stimulus when
   *    it was available at or before the interaction timestamp
   *    (`EXPLICIT_STIMULUS_ID`);
   *  - otherwise, all available stimuli in the same trial within the
   *    association window (default 60 s) are linked
   *    (`SAME_TRIAL_TIME_WINDOW`).
   *
   * These are temporal/contextual links only: `causalInference` is always
   * false and no emotional reaction or preference is derived.
   */
  associateInteractions(
    interactions: readonly TrackedInteractionEvent[],
    options: StimulusAssociationOptions = {},
  ): StimulusInteractionAssociation[] {
    if (this.disposed) return [];
    const windowMs =
      options.associationWindowMs ?? this.config.associationWindowMs;
    if (!Number.isFinite(windowMs) || windowMs < 0) {
      throw new RangeError('associationWindowMs must be a non-negative number.');
    }

    const candidates = this.buildAssociationCandidates();
    const associations: StimulusInteractionAssociation[] = [];

    for (const interaction of interactions) {
      if (
        interaction.sessionId !== this.context.sessionId ||
        interaction.trialId !== this.context.trialId
      ) {
        continue;
      }
      const interactionMs = Date.parse(interaction.timestamp);
      if (!Number.isFinite(interactionMs)) continue;

      const explicitId = interaction.stimulusId;
      const matches: {
        candidate: AssociationCandidate;
        basis: StimulusAssociationBasis;
      }[] = [];

      if (typeof explicitId === 'string' && explicitId.length > 0) {
        for (const candidate of candidates) {
          if (
            candidate.stimulusId === explicitId &&
            candidate.availableMs <= interactionMs
          ) {
            matches.push({ candidate, basis: 'EXPLICIT_STIMULUS_ID' });
          }
        }
      } else {
        for (const candidate of candidates) {
          const elapsed = interactionMs - candidate.availableMs;
          if (elapsed >= 0 && elapsed <= windowMs) {
            matches.push({ candidate, basis: 'SAME_TRIAL_TIME_WINDOW' });
          }
        }
      }

      matches.sort((left, right) => {
        if (left.candidate.availableMs !== right.candidate.availableMs) {
          return left.candidate.availableMs - right.candidate.availableMs;
        }
        return left.candidate.stimulusId.localeCompare(
          right.candidate.stimulusId,
        );
      });

      for (const { candidate, basis } of matches) {
        associations.push({
          interactionEventId: interaction.eventId,
          interactionType: interaction.interactionType,
          stimulusId: candidate.stimulusId,
          stimulusKind: candidate.kind,
          sessionId: this.context.sessionId,
          trialId: this.context.trialId as TrialId,
          stimulusAvailableAt: candidate.availableAt,
          interactionTimestamp: interaction.timestamp,
          elapsedSinceAvailabilityMs: roundTo(
            interactionMs - candidate.availableMs,
            2,
          ),
          associationBasis: basis,
          causalInference: false,
        });
      }
    }
    return associations;
  }

  private buildAssociationCandidates(): AssociationCandidate[] {
    const candidates: AssociationCandidate[] = [];
    for (const record of this.stimuli.getRecords()) {
      const availableMs = Date.parse(record.presentationTimestamp);
      if (!Number.isFinite(availableMs)) continue;
      candidates.push({
        record,
        kind: 'VISUAL',
        stimulusId: record.stimulusId,
        availableAt: record.presentationTimestamp,
        availableMs,
      });
    }
    for (const record of this.audio.getRecords()) {
      if (!isAudioStimulusAvailable(record)) continue;
      const availableMs = Date.parse(record.playbackStart);
      if (!Number.isFinite(availableMs)) continue;
      candidates.push({
        record,
        kind: 'AUDIO',
        stimulusId: record.stimulusId,
        availableAt: record.playbackStart,
        availableMs,
      });
    }
    return candidates;
  }

  // ---------------------------------------------------------------------
  // Subscriptions, buffer stats and disposal
  // ---------------------------------------------------------------------

  subscribe(listener: (record: StimulusRecord) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeConfigChanges(
    listener: (change: PresentationConfigChange) => void,
  ): () => void {
    this.configChangeListeners.add(listener);
    return () => {
      this.configChangeListeners.delete(listener);
    };
  }

  getBufferStats(): {
    visual: { capacity: number; size: number; evictedCount: number };
    audio: { capacity: number; size: number; evictedCount: number };
  } {
    return {
      visual: this.stimuli.getBufferStats(),
      audio: this.audio.getBufferStats(),
    };
  }

  isDisposed(): boolean {
    return this.disposed;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.pendingVisual.clear();
    this.listeners.clear();
    this.configChangeListeners.clear();
    this.configChanges.length = 0;
    this.stimuli.dispose();
    this.audio.dispose();
  }

  private handleRecord(record: StimulusRecord): void {
    if (this.disposed) return;
    this.onRecord?.(record);
    for (const listener of [...this.listeners]) listener(record);
  }

  private handleConfigChange(change: PresentationConfigChange): void {
    if (this.disposed) return;
    this.configChanges.push(change);
    this.onConfigChange?.(change);
    for (const listener of [...this.configChangeListeners]) listener(change);
  }
}
