// Task 8B — vision engine configuration.
//
// Defaults are experimental engineering defaults; every value is
// configurable and clamped/normalized by resolveVisionConfig().

/**
 * Vision engine configuration (experimental engineering defaults).
 * Resolution 640x480, processing rate clamped to 5..10 FPS,
 * at most one simultaneous inference and single-participant observation.
 */
export interface VisionConfig {
  resolution: { width: number; height: number };
  processingRate: number;
  maxInferenceConcurrent: number;
  singleParticipantOnly: boolean;
  smoothing: { alpha: number };
  quality: {
    minLandmarkConfidence: number;
    minValidSamples: number;
    maxFrameDelayMs: number;
    unstableTrackingThresholdDeg: number;
    calibrationRequired: boolean;
  };
  windowMs: { beforeMs: number; afterMs: number };
}

export const VISION_CONFIG_VERSION = 'task8b-v1';

export const DEFAULT_VISION_CONFIG: VisionConfig = {
  resolution: { width: 640, height: 480 },
  // Processing rate is bounded to 5..10 FPS.
  processingRate: 5,
  maxInferenceConcurrent: 1,
  singleParticipantOnly: true,
  smoothing: { alpha: 0.5 },
  quality: {
    minLandmarkConfidence: 0.5,
    minValidSamples: 1,
    maxFrameDelayMs: 1000,
    unstableTrackingThresholdDeg: 5,
    calibrationRequired: false,
  },
  windowMs: { beforeMs: 1000, afterMs: 1000 },
};

const MIN_PROCESSING_RATE = 5;
const MAX_PROCESSING_RATE = 10;

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Clamp/normalize a partial config into a full VisionConfig. */
export function resolveVisionConfig(partial?: Partial<VisionConfig>): VisionConfig {
  const base = { ...DEFAULT_VISION_CONFIG };
  if (partial) {
    if (partial.resolution) {
      base.resolution = {
        width: clampNumber(Number(partial.resolution.width) || 640, 1, 3840),
        height: clampNumber(Number(partial.resolution.height) || 480, 1, 2160),
      };
    }
    if (typeof partial.processingRate === 'number') {
      base.processingRate = clampNumber(Math.round(partial.processingRate), MIN_PROCESSING_RATE, MAX_PROCESSING_RATE);
    }
    if (typeof partial.maxInferenceConcurrent === 'number') {
      base.maxInferenceConcurrent = Math.max(1, Math.round(partial.maxInferenceConcurrent));
    }
    if (typeof partial.singleParticipantOnly === 'boolean') {
      base.singleParticipantOnly = partial.singleParticipantOnly;
    }
    if (partial.smoothing && typeof partial.smoothing.alpha === 'number') {
      base.smoothing = { alpha: clampNumber(partial.smoothing.alpha, 0, 1) };
    }
    if (partial.quality) {
      base.quality = {
        minLandmarkConfidence: clampNumber(
          Number(partial.quality.minLandmarkConfidence ?? DEFAULT_VISION_CONFIG.quality.minLandmarkConfidence),
          0,
          1,
        ),
        minValidSamples: Math.max(1, Math.round(partial.quality.minValidSamples ?? DEFAULT_VISION_CONFIG.quality.minValidSamples)),
        maxFrameDelayMs: Math.max(1, Math.round(partial.quality.maxFrameDelayMs ?? DEFAULT_VISION_CONFIG.quality.maxFrameDelayMs)),
        unstableTrackingThresholdDeg: clampNumber(
          Number(partial.quality.unstableTrackingThresholdDeg ?? DEFAULT_VISION_CONFIG.quality.unstableTrackingThresholdDeg),
          0.001,
          180,
        ),
        calibrationRequired: partial.quality.calibrationRequired === true,
      };
    }
    if (partial.windowMs) {
      base.windowMs = {
        beforeMs: Math.max(0, Math.round(partial.windowMs.beforeMs ?? DEFAULT_VISION_CONFIG.windowMs.beforeMs)),
        afterMs: Math.max(0, Math.round(partial.windowMs.afterMs ?? DEFAULT_VISION_CONFIG.windowMs.afterMs)),
      };
    }
  }
  return base;
}
