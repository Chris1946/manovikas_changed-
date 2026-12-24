import type {
  AudioPlaybackSettings,
  VisualStimulusConfig,
} from '../types/StimulusTracking';

/**
 * Configurable behaviour for the Task 3 stimulus tracking layer.
 * Values are global defaults, never per-student assumptions or inferences.
 */
export interface StimulusTrackingConfig {
  /** Maximum number of stimulus records held in each in-memory buffer. */
  readonly recordBufferSize: number;
  /** Prefix for generated stimulus identifiers. */
  readonly stimulusIdPrefix: string;
  /** Prefix for generated configuration-change identifiers. */
  readonly configChangeIdPrefix: string;
  /**
   * Maximum age (ms) of an available stimulus when associating it with an
   * interaction that has no explicit stimulusId. Purely a linkage window.
   */
  readonly associationWindowMs: number;
}

export const DEFAULT_STIMULUS_TRACKING_CONFIG: StimulusTrackingConfig = {
  recordBufferSize: 500,
  stimulusIdPrefix: 'stim',
  configChangeIdPrefix: 'cfg',
  associationWindowMs: 60_000,
};

/**
 * Neutral visual defaults based on the existing app palette in
 * `src/styles/global.css`. These are not per-student preferences and do not
 * classify colours as liked/disliked. Custom colours must be supplied by
 * teacher configuration.
 */
export const DEFAULT_VISUAL_STIMULUS_CONFIG: VisualStimulusConfig = {
  backgroundColour: '#FBF6EF',
  foregroundColour: '#2F3A3A',
  accentColour: '#F2C98A',
  themeId: 'app-default',
  imageAssetId: null,
  imageRepresentation: null,
  imageWidth: null,
  imageHeight: null,
  imagePosition: null,
  visibleObjectCount: 0,
  targetPosition: null,
  targetSize: null,
  layoutType: 'UNKNOWN',
  animationEnabled: false,
  animationType: 'NONE',
  textSize: 16,
  language: 'both',
};

/**
 * Audio defaults matching the existing `AudioEngine` defaults
 * (`volume: 0.9`, voice enabled). Playback rate is the configured rate;
 * the existing narration service does not expose a configurable rate.
 */
export const DEFAULT_AUDIO_STIMULUS_SETTINGS: AudioPlaybackSettings = {
  configuredVolume: 0.9,
  playbackRate: 1,
  muted: false,
  narrationEnabled: true,
};

/** Merges partial overrides onto the tracking defaults and validates them. */
export function resolveStimulusTrackingConfig(
  overrides: Partial<StimulusTrackingConfig> = {},
): StimulusTrackingConfig {
  const config: StimulusTrackingConfig = {
    ...DEFAULT_STIMULUS_TRACKING_CONFIG,
    ...overrides,
  };
  if (
    !Number.isInteger(config.recordBufferSize) ||
    config.recordBufferSize < 1
  ) {
    throw new RangeError('recordBufferSize must be a positive integer.');
  }
  if (config.stimulusIdPrefix.trim().length === 0) {
    throw new RangeError('stimulusIdPrefix must be a non-empty string.');
  }
  if (config.configChangeIdPrefix.trim().length === 0) {
    throw new RangeError('configChangeIdPrefix must be a non-empty string.');
  }
  if (
    !Number.isFinite(config.associationWindowMs) ||
    config.associationWindowMs < 0
  ) {
    throw new RangeError('associationWindowMs must be a non-negative number.');
  }
  return config;
}
