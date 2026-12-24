import type {
  InteractionEventId,
  ObjectiveId,
  SessionId,
  StudentId,
  TrialId,
} from './Identifiers';
import type { InstructionLanguage } from './StudentLearningProfile';
import type { TrackedInteractionEvent } from './TrackingEvent';

/**
 * Task 3 educational stimulus tracking types.
 *
 * These records describe *what was presented and when it became available*.
 * They deliberately contain no emotional-reaction, preference, attention or
 * ability fields. A later student action is never assumed to be caused by a
 * stimulus; associations are non-causal links only (see
 * `StimulusInteractionAssociation`).
 */

export const AUDIO_CATEGORIES = [
  'INSTRUCTION',
  'NARRATION',
  'ANIMAL_SOUND',
  'POSITIVE_FEEDBACK',
  'GENERAL_FEEDBACK',
] as const;
export type AudioCategory = (typeof AUDIO_CATEGORIES)[number];

export const VISUAL_LAYOUT_TYPES = [
  'SINGLE_TARGET',
  'ROW',
  'COLUMN',
  'GRID',
  'STACK',
  'FREE',
  'UNKNOWN',
] as const;
export type VisualLayoutType = (typeof VISUAL_LAYOUT_TYPES)[number];

export const ANIMATION_TYPES = [
  'NONE',
  'FADE',
  'SLIDE',
  'PULSE',
  'BOUNCE',
  'OTHER',
] as const;
export type AnimationType = (typeof ANIMATION_TYPES)[number];

export const IMAGE_REPRESENTATIONS = [
  'EMOJI',
  'ICON',
  'ILLUSTRATION',
  'PHOTOGRAPH',
  'DRAWING',
  'NONE',
] as const;
export type ImageRepresentation = (typeof IMAGE_REPRESENTATIONS)[number];

/**
 * Sound-effect names already supported by `src/lib/audio.ts`. No new or
 * experimental sounds are defined by the tracking layer.
 */
export const AUDIO_SFX_NAMES = [
  'click',
  'pop',
  'correct',
  'wrong',
  'sparkle',
  'levelup',
  'cheer',
  'complete',
  'whoosh',
  'star',
  'paint',
] as const;
export type AudioSfxName = (typeof AUDIO_SFX_NAMES)[number];

export const NARRATION_MODES = ['ml', 'en', 'both'] as const;
export type NarrationModeLike = (typeof NARRATION_MODES)[number];

/** Structural equivalent of `NarrationLine` in `src/lib/audio.ts` / `narration.ts`. */
export interface NarrationLineLike {
  readonly ml: string;
  readonly en: string;
  readonly roman?: string;
}

/**
 * Only teacher-configured sources may change presentation settings.
 * There is intentionally no unapproved/experimental configuration source.
 */
export const CONFIG_CHANGE_SOURCES = [
  'TEACHER_SETTING',
  'ACTIVITY_CONFIGURATION',
  'TEACHER_APPROVED_ADAPTATION',
] as const;
export type ConfigChangeSource = (typeof CONFIG_CHANGE_SOURCES)[number];

export const CONFIG_CHANGE_SCOPES = ['VISUAL', 'AUDIO'] as const;
export type ConfigChangeScope = (typeof CONFIG_CHANGE_SCOPES)[number];

export const VISUAL_CONFIG_FIELDS = [
  'backgroundColour',
  'foregroundColour',
  'accentColour',
  'themeId',
  'imageAssetId',
  'imageRepresentation',
  'imageWidth',
  'imageHeight',
  'imagePosition',
  'visibleObjectCount',
  'targetPosition',
  'targetSize',
  'layoutType',
  'animationEnabled',
  'animationType',
  'textSize',
  'language',
] as const;
export type VisualConfigField = (typeof VISUAL_CONFIG_FIELDS)[number];

export const AUDIO_CONFIG_FIELDS = [
  'configuredVolume',
  'playbackRate',
  'muted',
  'narrationEnabled',
] as const;
export type AudioConfigField = (typeof AUDIO_CONFIG_FIELDS)[number];

/** Required context for stimulus records. `trialId` enables later association. */
export interface StimulusTrackingContext {
  readonly studentId: StudentId;
  readonly sessionId: SessionId;
  readonly trialId: TrialId;
  readonly activityId: string;
  readonly objectiveId?: ObjectiveId;
  readonly effectiveConfigHash?: string;
}

/** Normalized position relative to the activity bounds (0 = left/top, 1 = right/bottom). */
export interface StimulusPosition {
  readonly x: number;
  readonly y: number;
}

/** A hex colour, numeric/boolean value, position, or null (not applicable). */
export type StimulusConfigValue =
  | string
  | number
  | boolean
  | null
  | StimulusPosition;

/** Fully resolved visual presentation configuration. */
export interface VisualStimulusConfig {
  readonly backgroundColour: string;
  readonly foregroundColour: string;
  readonly accentColour: string;
  readonly themeId: string;
  readonly imageAssetId: string | null;
  readonly imageRepresentation: ImageRepresentation | null;
  readonly imageWidth: number | null;
  readonly imageHeight: number | null;
  readonly imagePosition: StimulusPosition | null;
  readonly visibleObjectCount: number;
  readonly targetPosition: StimulusPosition | null;
  readonly targetSize: number | null;
  readonly layoutType: VisualLayoutType;
  readonly animationEnabled: boolean;
  readonly animationType: AnimationType;
  readonly textSize: number;
  readonly language: InstructionLanguage;
}

export type VisualStimulusConfigInput = Partial<VisualStimulusConfig>;

export interface VisualStimulusInput extends VisualStimulusConfigInput {
  /** Optional caller-supplied id; duplicate ids within a tracker are dropped. */
  readonly stimulusId?: string;
}

/**
 * Append-only visual stimulus record captured when the stimulus actually
 * becomes available (see `PresentationTracker.markVisualAvailable`).
 */
export interface VisualStimulusRecord extends VisualStimulusConfig {
  readonly studentId: StudentId;
  readonly stimulusId: string;
  readonly sessionId: SessionId;
  readonly trialId: TrialId;
  readonly activityId: string;
  readonly objectiveId?: ObjectiveId;
  readonly effectiveConfigHash?: string;
  /** UTC ISO-8601 timestamp of actual availability. */
  readonly presentationTimestamp: string;
  /** WCAG relative-luminance contrast ratio between foreground and background. */
  readonly contrastRatio: number;
}

/** Configured audio playback settings (global defaults, never inferred). */
export interface AudioPlaybackSettings {
  readonly configuredVolume: number;
  readonly playbackRate: number;
  readonly muted: boolean;
  readonly narrationEnabled: boolean;
}

export type AudioPlaybackSettingsInput = Partial<AudioPlaybackSettings>;

/** Playback request passed to the existing audio service through a driver. */
export type AudioPlaybackRequest =
  | {
      readonly kind: 'NARRATION';
      readonly line: NarrationLineLike;
      readonly mode: NarrationModeLike;
      readonly clipBase?: string;
    }
  | {
      readonly kind: 'CLIP';
      readonly url: string;
    }
  | {
      readonly kind: 'SFX';
      readonly name: AudioSfxName;
    };

/**
 * Structural port satisfied by the existing `audio` singleton in
 * `src/lib/audio.ts`. Keeping it structural keeps the pure engine free of
 * DOM/runtime imports while reusing the real audio service (and allowing a
 * simulated driver in tests).
 */
export interface AudioPlaybackDriver {
  narrate(
    line: NarrationLineLike,
    mode: NarrationModeLike,
    clipBase?: string,
  ): Promise<void>;
  playClip(url: string, volume?: number): Promise<boolean>;
  sfx(name: AudioSfxName): void;
  cancelSpeech(): void;
}

export interface AudioPlaybackInput extends AudioPlaybackSettingsInput {
  /** Optional caller-supplied id; duplicate ids within a tracker are dropped. */
  readonly stimulusId?: string;
  readonly audioAssetId: string;
  readonly audioCategory: AudioCategory;
  readonly playback?: AudioPlaybackRequest;
}

/**
 * Append-only audio stimulus record, emitted once playback finishes, is
 * interrupted, or is suppressed while muted/narration-disabled.
 *
 * `playbackStart`/`playbackEnd` are UTC ISO-8601 timestamps captured when
 * playback actually starts/ends (not when it was requested/configured).
 * `replayCount` is the number of earlier playback records for the same
 * `audioAssetId` in the same session and trial (0 for the first playback).
 */
export interface AudioStimulusRecord {
  readonly studentId: StudentId;
  readonly stimulusId: string;
  readonly sessionId: SessionId;
  readonly trialId: TrialId;
  readonly activityId: string;
  readonly objectiveId?: ObjectiveId;
  readonly effectiveConfigHash?: string;
  readonly audioAssetId: string;
  readonly audioCategory: AudioCategory;
  readonly playbackStart: string;
  readonly playbackEnd: string;
  readonly playbackDurationMs: number;
  readonly configuredVolume: number;
  readonly playbackRate: number;
  readonly replayCount: number;
  readonly muted: boolean;
  readonly interrupted: boolean;
  readonly narrationEnabled: boolean;
}

export type StimulusRecord = VisualStimulusRecord | AudioStimulusRecord;
export type StimulusRecordKind = 'VISUAL' | 'AUDIO';

export interface VisualConfigurationChangeInput {
  readonly scope: 'VISUAL';
  readonly field: VisualConfigField;
  readonly newValue: StimulusConfigValue;
  readonly source: ConfigChangeSource;
  /** Optional link to a stimulus presented during the activity. */
  readonly stimulusId?: string;
}

export interface AudioConfigurationChangeInput {
  readonly scope: 'AUDIO';
  readonly field: AudioConfigField;
  readonly newValue: StimulusConfigValue;
  readonly source: ConfigChangeSource;
  readonly stimulusId?: string;
}

export type StimulusConfigurationChangeInput =
  | VisualConfigurationChangeInput
  | AudioConfigurationChangeInput;

/**
 * Append-only record of a presentation configuration change during an
 * activity. `teacherConfigured` is always true: only teacher settings,
 * teacher-authored activity configuration, or teacher-approved adaptations
 * may alter presentation settings. A change applies to future presentations;
 * already-recorded stimulus snapshots are never mutated.
 */
export interface PresentationConfigChange {
  readonly changeId: string;
  readonly scope: ConfigChangeScope;
  readonly field: VisualConfigField | AudioConfigField;
  readonly previousValue: StimulusConfigValue;
  readonly newValue: StimulusConfigValue;
  readonly source: ConfigChangeSource;
  readonly teacherConfigured: true;
  readonly studentId: StudentId;
  readonly sessionId: SessionId;
  readonly trialId: TrialId;
  readonly activityId: string;
  readonly objectiveId?: ObjectiveId;
  readonly timestamp: string;
  readonly stimulusId?: string;
}

/** A visual presentation that is configured but not yet available. */
export interface PreparedVisualPresentation {
  readonly stimulusId: string;
  readonly preparedAt: string;
  readonly configuration: VisualStimulusConfig;
}

export const STIMULUS_ASSOCIATION_BASES = [
  'EXPLICIT_STIMULUS_ID',
  'SAME_TRIAL_TIME_WINDOW',
] as const;
export type StimulusAssociationBasis =
  (typeof STIMULUS_ASSOCIATION_BASES)[number];

/**
 * Non-causal link between a stimulus record and an interaction record.
 * It records only that the stimulus was actually available in the same trial
 * at or before the interaction timestamp (within the configured window).
 * `causalInference` is always false: no claim is made that the stimulus caused
 * the student action, nor is any emotional reaction or preference inferred.
 */
export interface StimulusInteractionAssociation {
  readonly interactionEventId: InteractionEventId;
  readonly interactionType: TrackedInteractionEvent['interactionType'];
  readonly stimulusId: string;
  readonly stimulusKind: StimulusRecordKind;
  readonly sessionId: SessionId;
  readonly trialId: TrialId;
  readonly stimulusAvailableAt: string;
  readonly interactionTimestamp: string;
  readonly elapsedSinceAvailabilityMs: number;
  readonly associationBasis: StimulusAssociationBasis;
  readonly causalInference: false;
}

/** Injectable clock/id dependencies shared by the Task 3 trackers. */
export interface StimulusTrackingDependencies {
  /** Monotonic clock in milliseconds; defaults to performance.now(). */
  readonly nowMs?: () => number;
  /** UTC ISO-8601 timestamp; defaults to new Date().toISOString(). */
  readonly utcNow?: () => string;
  /** Stimulus id generator; defaults to `stim_<uuid>`. */
  readonly generateStimulusId?: () => string;
  /** Change record id generator; defaults to `cfg_<uuid>`. */
  readonly generateChangeId?: () => string;
}
