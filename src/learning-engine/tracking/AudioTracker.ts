import { v4 as uuidv4 } from 'uuid';
import {
  DEFAULT_AUDIO_STIMULUS_SETTINGS,
  resolveStimulusTrackingConfig,
  type StimulusTrackingConfig,
} from '../config/StimulusTrackingConfig';
import {
  AUDIO_CATEGORIES,
  AUDIO_CONFIG_FIELDS,
  AUDIO_SFX_NAMES,
  CONFIG_CHANGE_SOURCES,
  NARRATION_MODES,
  type AudioCategory,
  type AudioConfigField,
  type AudioConfigurationChangeInput,
  type AudioPlaybackDriver,
  type AudioPlaybackInput,
  type AudioPlaybackRequest,
  type AudioPlaybackSettings,
  type AudioPlaybackSettingsInput,
  type AudioStimulusRecord,
  type NarrationLineLike,
  type NarrationModeLike,
  type PresentationConfigChange,
  type StimulusConfigValue,
  type StimulusTrackingContext,
  type StimulusTrackingDependencies,
} from '../types/StimulusTracking';
import { EventBuffer } from './EventBuffer';
import { assertKnownKeys } from './StimulusTracker';

/**
 * In-memory audio stimulus tracker (Task 3).
 *
 * Playback itself is always delegated to the existing audio service through
 * the narrow structural `AudioPlaybackDriver` port (the `audio` singleton in
 * `src/lib/audio.ts` satisfies it; an adapter is in
 * `src/learning-engine/integrations/audioNarrationAdapter.ts`). No audio is
 * generated or downloaded here, and no new/experimental sounds are defined:
 * only already-supported sound names, teacher-configured clips, and the five
 * supported audio categories are accepted.
 */

export interface AudioTrackerOptions {
  readonly context: StimulusTrackingContext;
  readonly config?: Partial<StimulusTrackingConfig>;
  /** Initial teacher-configured audio settings (defaults otherwise). */
  readonly audioConfig?: AudioPlaybackSettingsInput;
  readonly driver?: AudioPlaybackDriver;
  readonly onRecord?: (record: AudioStimulusRecord) => void;
  readonly onConfigChange?: (change: PresentationConfigChange) => void;
  readonly onBufferEvict?: (record: AudioStimulusRecord) => void;
  readonly dependencies?: StimulusTrackingDependencies;
}

export interface ActiveAudioPlaybackInfo {
  readonly stimulusId: string;
  readonly audioAssetId: string;
  readonly audioCategory: AudioCategory;
  readonly playbackStart: string;
  readonly configuredVolume: number;
  readonly playbackRate: number;
  readonly narrationEnabled: boolean;
}

interface ActiveAudioPlayback {
  readonly stimulusId: string;
  readonly audioAssetId: string;
  readonly audioCategory: AudioCategory;
  readonly playbackStart: string;
  readonly startedMs: number;
  readonly configuredVolume: number;
  readonly playbackRate: number;
  readonly muted: boolean;
  readonly narrationEnabled: boolean;
  readonly replayCount: number;
  readonly playbackKind: AudioPlaybackRequest['kind'] | null;
  readonly resolve: (record: AudioStimulusRecord | null) => void;
  finalized: boolean;
}

function assertNonEmptyString(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new RangeError(`${name} must be a non-empty string.`);
  }
  return value;
}

function assertConfigSource(source: unknown): void {
  if (
    typeof source !== 'string' ||
    !(CONFIG_CHANGE_SOURCES as readonly string[]).includes(source)
  ) {
    throw new RangeError(
      'Configuration changes require a teacher-configured source.',
    );
  }
}

function validateVolume(value: unknown): number {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 1
  ) {
    throw new RangeError('configuredVolume must be a number between 0 and 1.');
  }
  return value;
}

function validatePlaybackRate(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new RangeError('playbackRate must be a positive number.');
  }
  return value;
}

function validateBoolean(value: unknown, fieldName: string): boolean {
  if (typeof value !== 'boolean') {
    throw new RangeError(`${fieldName} must be a boolean.`);
  }
  return value;
}

function assertAudioCategory(value: unknown): AudioCategory {
  if (
    typeof value !== 'string' ||
    !(AUDIO_CATEGORIES as readonly string[]).includes(value)
  ) {
    throw new RangeError(`Unsupported audio category: ${String(value)}`);
  }
  return value as AudioCategory;
}

/** Validates and normalises one audio configuration field value. */
export function validateAudioConfigField(
  field: AudioConfigField,
  value: unknown,
): StimulusConfigValue {
  switch (field) {
    case 'configuredVolume':
      return validateVolume(value);
    case 'playbackRate':
      return validatePlaybackRate(value);
    case 'muted':
      return validateBoolean(value, 'muted');
    case 'narrationEnabled':
      return validateBoolean(value, 'narrationEnabled');
  }
}

function resolveAudioSettings(
  overrides: AudioPlaybackSettingsInput = {},
  base: AudioPlaybackSettings = DEFAULT_AUDIO_STIMULUS_SETTINGS,
): AudioPlaybackSettings {
  assertKnownKeys(
    overrides,
    ['configuredVolume', 'playbackRate', 'muted', 'narrationEnabled'],
    'audio configuration',
  );
  const configuredVolume =
    overrides.configuredVolume !== undefined
      ? validateVolume(overrides.configuredVolume)
      : validateVolume(base.configuredVolume);
  const playbackRate =
    overrides.playbackRate !== undefined
      ? validatePlaybackRate(overrides.playbackRate)
      : validatePlaybackRate(base.playbackRate);
  const muted =
    overrides.muted !== undefined
      ? validateBoolean(overrides.muted, 'muted')
      : validateBoolean(base.muted, 'muted');
  const narrationEnabled =
    overrides.narrationEnabled !== undefined
      ? validateBoolean(overrides.narrationEnabled, 'narrationEnabled')
      : validateBoolean(base.narrationEnabled, 'narrationEnabled');
  return { configuredVolume, playbackRate, muted, narrationEnabled };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateNarrationLine(line: unknown): NarrationLineLike {
  if (!isRecord(line)) {
    throw new RangeError('Narration line must be an object with ml/en text.');
  }
  assertKnownKeys(line, ['ml', 'en', 'roman'], 'narration line');
  if (typeof line.ml !== 'string' || typeof line.en !== 'string') {
    throw new RangeError('Narration line ml/en values must be strings.');
  }
  if (line.roman !== undefined && typeof line.roman !== 'string') {
    throw new RangeError('Narration line roman value must be a string.');
  }
  return {
    ml: line.ml,
    en: line.en,
    ...(typeof line.roman === 'string' ? { roman: line.roman } : {}),
  };
}

function validatePlaybackRequest(
  playback: AudioPlaybackRequest,
): AudioPlaybackRequest {
  if (!isRecord(playback)) {
    throw new RangeError('playback request must be an object.');
  }
  switch (playback.kind) {
    case 'NARRATION': {
      assertKnownKeys(
        playback,
        ['kind', 'line', 'mode', 'clipBase'],
        'narration playback request',
      );
      const line = validateNarrationLine(playback.line);
      const mode = playback.mode;
      if (
        typeof mode !== 'string' ||
        !(NARRATION_MODES as readonly string[]).includes(mode)
      ) {
        throw new RangeError('Narration mode must be ml, en or both.');
      }
      if (
        playback.clipBase !== undefined &&
        typeof playback.clipBase !== 'string'
      ) {
        throw new RangeError('clipBase must be a string when provided.');
      }
      return {
        kind: 'NARRATION',
        line,
        mode: mode as NarrationModeLike,
        ...(typeof playback.clipBase === 'string'
          ? { clipBase: playback.clipBase }
          : {}),
      };
    }
    case 'CLIP': {
      assertKnownKeys(playback, ['kind', 'url'], 'clip playback request');
      const url = assertNonEmptyString(playback.url, 'playback.url');
      return { kind: 'CLIP', url };
    }
    case 'SFX': {
      assertKnownKeys(playback, ['kind', 'name'], 'sound effect request');
      const name = playback.name;
      if (
        typeof name !== 'string' ||
        !(AUDIO_SFX_NAMES as readonly string[]).includes(name)
      ) {
        throw new RangeError(`Unsupported sound effect: ${String(name)}`);
      }
      return {
        kind: 'SFX',
        name: name as (typeof AUDIO_SFX_NAMES)[number],
      };
    }
    default:
      throw new RangeError('Unsupported audio playback request kind.');
  }
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function replayLedgerKey(
  context: StimulusTrackingContext,
  audioAssetId: string,
): string {
  return `${context.sessionId}\u0000${context.trialId}\u0000${audioAssetId}`;
}

export class AudioTracker {
  private readonly context: StimulusTrackingContext;
  private readonly config: StimulusTrackingConfig;
  private currentSettings: AudioPlaybackSettings;
  private readonly driver?: AudioPlaybackDriver;
  private readonly buffer: EventBuffer<AudioStimulusRecord>;
  private readonly onRecord?: (record: AudioStimulusRecord) => void;
  private readonly onConfigChange?: (change: PresentationConfigChange) => void;
  private readonly listeners = new Set<(record: AudioStimulusRecord) => void>();
  private readonly configChangeListeners = new Set<
    (change: PresentationConfigChange) => void
  >();
  private readonly active = new Map<string, ActiveAudioPlayback>();
  private readonly usedIds = new Set<string>();
  private readonly replayLedger = new Map<string, number>();
  private readonly configChanges: PresentationConfigChange[] = [];
  private readonly nowMs: () => number;
  private readonly utcNow: () => string;
  private readonly generateStimulusId: () => string;
  private readonly generateChangeId: () => string;
  private disposed = false;

  constructor(options: AudioTrackerOptions) {
    assertNonEmptyString(options.context.studentId, 'studentId');
    assertNonEmptyString(options.context.sessionId, 'sessionId');
    assertNonEmptyString(options.context.trialId, 'trialId');
    assertNonEmptyString(options.context.activityId, 'activityId');
    if (options.context.objectiveId !== undefined) {
      assertNonEmptyString(options.context.objectiveId, 'objectiveId');
    }
    this.context = { ...options.context };
    this.config = resolveStimulusTrackingConfig(options.config);
    this.currentSettings = resolveAudioSettings(options.audioConfig);
    this.driver = options.driver;
    this.buffer = new EventBuffer<AudioStimulusRecord>({
      capacity: this.config.recordBufferSize,
      ...(options.onBufferEvict ? { onEvict: options.onBufferEvict } : {}),
    });
    this.onRecord = options.onRecord;
    this.onConfigChange = options.onConfigChange;

    const dependencies = options.dependencies ?? {};
    this.nowMs = dependencies.nowMs ?? (() => performance.now());
    this.utcNow = dependencies.utcNow ?? (() => new Date().toISOString());
    this.generateStimulusId =
      dependencies.generateStimulusId ??
      (() => `${this.config.stimulusIdPrefix}_${uuidv4()}`);
    this.generateChangeId =
      dependencies.generateChangeId ??
      (() => `${this.config.configChangeIdPrefix}_${uuidv4()}`);
  }

  getContext(): StimulusTrackingContext {
    return { ...this.context };
  }

  getConfiguration(): AudioPlaybackSettings {
    return { ...this.currentSettings };
  }

  hasStimulusId(stimulusId: string): boolean {
    return this.usedIds.has(stimulusId) || this.active.has(stimulusId);
  }

  getActivePlaybacks(): readonly ActiveAudioPlaybackInfo[] {
    return [...this.active.values()].map((playback) => ({
      stimulusId: playback.stimulusId,
      audioAssetId: playback.audioAssetId,
      audioCategory: playback.audioCategory,
      playbackStart: playback.playbackStart,
      configuredVolume: playback.configuredVolume,
      playbackRate: playback.playbackRate,
      narrationEnabled: playback.narrationEnabled,
    }));
  }

  /**
   * Starts an audio stimulus playback through the configured driver.
   *
   * The returned promise resolves with the append-only record when playback
   * ends, is interrupted, is suppressed (muted or narration disabled for
   * INSTRUCTION/NARRATION), or returns null when disposed/duplicate.
   * Invalid categories/configurations throw RangeError.
   */
  play(input: AudioPlaybackInput): Promise<AudioStimulusRecord | null> {
    if (this.disposed) return Promise.resolve(null);

    assertKnownKeys(
      input,
      [
        'stimulusId',
        'audioAssetId',
        'audioCategory',
        'playback',
        'configuredVolume',
        'playbackRate',
        'muted',
        'narrationEnabled',
      ],
      'audio stimulus',
    );
    const audioAssetId = assertNonEmptyString(
      input.audioAssetId,
      'audioAssetId',
    );
    const audioCategory = assertAudioCategory(input.audioCategory);
    const settingsOverrides: AudioPlaybackSettingsInput = {
      ...(input.configuredVolume !== undefined
        ? { configuredVolume: input.configuredVolume }
        : {}),
      ...(input.playbackRate !== undefined
        ? { playbackRate: input.playbackRate }
        : {}),
      ...(input.muted !== undefined ? { muted: input.muted } : {}),
      ...(input.narrationEnabled !== undefined
        ? { narrationEnabled: input.narrationEnabled }
        : {}),
    };
    const settings = resolveAudioSettings(settingsOverrides, this.currentSettings);
    const playback =
      input.playback !== undefined
        ? validatePlaybackRequest(input.playback)
        : undefined;

    let stimulusId: string;
    if (input.stimulusId !== undefined) {
      stimulusId = assertNonEmptyString(input.stimulusId, 'stimulusId');
    } else {
      stimulusId = assertNonEmptyString(
        this.generateStimulusId(),
        'stimulusId',
      );
    }
    if (this.hasStimulusId(stimulusId)) return Promise.resolve(null);

    const ledgerKey = replayLedgerKey(this.context, audioAssetId);
    const replayCount = this.replayLedger.get(ledgerKey) ?? 0;
    this.replayLedger.set(ledgerKey, replayCount + 1);
    this.usedIds.add(stimulusId);

    const mutedReason = settings.muted;
    const narrationSuppressed =
      !settings.narrationEnabled &&
      (audioCategory === 'INSTRUCTION' || audioCategory === 'NARRATION');
    if (mutedReason || narrationSuppressed) {
      // Record the configured stimulus as suppressed. It never became
      // audible; PresentationTracker excludes these records from
      // interaction associations.
      const timestamp = this.utcNow();
      const record = this.buildRecord({
        stimulusId,
        audioAssetId,
        audioCategory,
        playbackStart: timestamp,
        playbackEnd: timestamp,
        playbackDurationMs: 0,
        configuredVolume: settings.configuredVolume,
        playbackRate: settings.playbackRate,
        replayCount,
        muted: settings.muted,
        interrupted: false,
        narrationEnabled: settings.narrationEnabled,
      });
      this.emitRecord(record);
      return Promise.resolve(record);
    }

    let resolvePlayback!: (record: AudioStimulusRecord | null) => void;
    const promise = new Promise<AudioStimulusRecord | null>((resolve) => {
      resolvePlayback = resolve;
    });

    const active: ActiveAudioPlayback = {
      stimulusId,
      audioAssetId,
      audioCategory,
      playbackStart: this.utcNow(),
      startedMs: this.nowMs(),
      configuredVolume: settings.configuredVolume,
      playbackRate: settings.playbackRate,
      muted: settings.muted,
      narrationEnabled: settings.narrationEnabled,
      replayCount,
      playbackKind: playback?.kind ?? null,
      resolve: resolvePlayback,
      finalized: false,
    };
    this.active.set(stimulusId, active);
    this.startDriverPlayback(active, playback, settings.configuredVolume);
    return promise;
  }

  /**
   * Interrupts one active playback, asking the existing audio service to
   * cancel speech when the playback is narration-based. Returns null when no
   * matching active playback exists.
   */
  interruptPlayback(stimulusId: string): AudioStimulusRecord | null {
    if (this.disposed) return null;
    const active = this.active.get(stimulusId);
    if (!active) return null;
    if (active.playbackKind === 'NARRATION') this.cancelDriverSpeech();
    return this.finalize(active, true);
  }

  /** Interrupts every active playback at the same clock instant. */
  interruptAll(): AudioStimulusRecord[] {
    if (this.disposed) return [];
    const activePlaybacks = [...this.active.values()];
    if (activePlaybacks.length === 0) return [];
    if (activePlaybacks.some((playback) => playback.playbackKind === 'NARRATION')) {
      this.cancelDriverSpeech();
    }
    const endMs = this.nowMs();
    const endIso = this.utcNow();
    const records: AudioStimulusRecord[] = [];
    for (const active of activePlaybacks) {
      const record = this.finalize(active, true, endIso, endMs);
      if (record) records.push(record);
    }
    return records;
  }

  /**
   * Applies a teacher-configured audio setting change for future playbacks
   * and records it. Active playbacks keep the settings captured at start.
   */
  applyConfigurationChange(
    input: AudioConfigurationChangeInput,
  ): PresentationConfigChange | null {
    if (this.disposed) return null;
    assertKnownKeys(
      input,
      ['scope', 'field', 'newValue', 'source', 'stimulusId'],
      'configuration change',
    );
    if (input.scope !== 'AUDIO') {
      throw new RangeError('AudioTracker only accepts AUDIO changes.');
    }
    if (
      typeof input.field !== 'string' ||
      !(AUDIO_CONFIG_FIELDS as readonly string[]).includes(input.field)
    ) {
      throw new RangeError(`Unknown audio configuration field: ${String(input.field)}`);
    }
    assertConfigSource(input.source);
    if (input.stimulusId !== undefined) {
      assertNonEmptyString(input.stimulusId, 'stimulusId');
    }

    const field = input.field as AudioConfigField;
    const previousValue = this.currentSettings[field];
    const newValue = validateAudioConfigField(field, input.newValue);
    if (previousValue === newValue) return null;

    this.currentSettings = {
      ...this.currentSettings,
      [field]: newValue,
    } as AudioPlaybackSettings;

    const change: PresentationConfigChange = {
      changeId: assertNonEmptyString(this.generateChangeId(), 'changeId'),
      scope: 'AUDIO',
      field,
      previousValue,
      newValue,
      source: input.source,
      teacherConfigured: true,
      studentId: this.context.studentId,
      sessionId: this.context.sessionId,
      trialId: this.context.trialId,
      activityId: this.context.activityId,
      ...(this.context.objectiveId !== undefined
        ? { objectiveId: this.context.objectiveId }
        : {}),
      timestamp: this.utcNow(),
      ...(input.stimulusId !== undefined
        ? { stimulusId: input.stimulusId }
        : {}),
    };

    this.configChanges.push(change);
    this.onConfigChange?.(change);
    for (const listener of [...this.configChangeListeners]) listener(change);
    return change;
  }

  subscribe(listener: (record: AudioStimulusRecord) => void): () => void {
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

  getRecords(): readonly AudioStimulusRecord[] {
    return this.buffer.toArray();
  }

  drainRecords(): AudioStimulusRecord[] {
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

  getConfigChanges(): readonly PresentationConfigChange[] {
    return [...this.configChanges];
  }

  isDisposed(): boolean {
    return this.disposed;
  }

  dispose(): void {
    if (this.disposed) return;
    if (this.active.size > 0) this.interruptAll();
    this.disposed = true;
    this.listeners.clear();
    this.configChangeListeners.clear();
    this.buffer.clear();
  }

  private startDriverPlayback(
    active: ActiveAudioPlayback,
    playback: AudioPlaybackRequest | undefined,
    configuredVolume: number,
  ): void {
    const driver = this.driver;
    if (!driver || !playback) {
      // No driver configured: record an immediate zero-duration completion
      // (simulated/offline use). With a driver, actual playback is awaited.
      this.finalize(active, false);
      return;
    }
    try {
      switch (playback.kind) {
        case 'NARRATION':
          Promise.resolve(
            driver.narrate(playback.line, playback.mode, playback.clipBase),
          ).then(
            () => {
              this.finalize(active, false);
            },
            () => {
              this.finalize(active, true);
            },
          );
          break;
        case 'CLIP':
          Promise.resolve(
            driver.playClip(playback.url, configuredVolume),
          ).then(
            (played) => {
              this.finalize(active, !played);
            },
            () => {
              this.finalize(active, true);
            },
          );
          break;
        case 'SFX':
          driver.sfx(playback.name);
          this.finalize(active, false);
          break;
      }
    } catch {
      this.finalize(active, true);
    }
  }

  private cancelDriverSpeech(): void {
    try {
      this.driver?.cancelSpeech();
    } catch {
      // The existing audio service is best-effort; tracking must not throw
      // into a child's session.
    }
  }

  private finalize(
    active: ActiveAudioPlayback,
    interrupted: boolean,
    endIsoOverride?: string,
    endMsOverride?: number,
  ): AudioStimulusRecord | null {
    if (active.finalized) return null;
    active.finalized = true;
    this.active.delete(active.stimulusId);
    const endMs = endMsOverride ?? this.nowMs();
    const endIso = endIsoOverride ?? this.utcNow();
    const playbackDurationMs = roundTo(Math.max(0, endMs - active.startedMs), 2);

    const record = this.buildRecord({
      stimulusId: active.stimulusId,
      audioAssetId: active.audioAssetId,
      audioCategory: active.audioCategory,
      playbackStart: active.playbackStart,
      playbackEnd: endIso,
      playbackDurationMs,
      configuredVolume: active.configuredVolume,
      playbackRate: active.playbackRate,
      replayCount: active.replayCount,
      muted: active.muted,
      interrupted,
      narrationEnabled: active.narrationEnabled,
    });
    this.emitRecord(record);
    active.resolve(record);
    return record;
  }

  private buildRecord(
    fields: Omit<
      AudioStimulusRecord,
      | 'studentId'
      | 'sessionId'
      | 'trialId'
      | 'activityId'
      | 'objectiveId'
      | 'effectiveConfigHash'
    >,
  ): AudioStimulusRecord {
    return {
      studentId: this.context.studentId,
      sessionId: this.context.sessionId,
      trialId: this.context.trialId,
      activityId: this.context.activityId,
      ...(this.context.objectiveId !== undefined
        ? { objectiveId: this.context.objectiveId }
        : {}),
      ...(this.context.effectiveConfigHash !== undefined
        ? { effectiveConfigHash: this.context.effectiveConfigHash }
        : {}),
      ...fields,
    };
  }

  private emitRecord(record: AudioStimulusRecord): void {
    this.buffer.push(record);
    this.onRecord?.(record);
    for (const listener of [...this.listeners]) listener(record);
  }
}
