// Task 8B — observation quality checks.
//
// Invalid observations are never "repaired": they are marked UNKNOWN or
// UNAVAILABLE and their measurements stay null.

import type { HeadPoseSample, ObservationStatus } from './VisionTypes';

export interface ObservationQualityOptions {
  singleParticipantOnly: boolean;
  minLandmarkConfidence: number;
  minValidSamples: number;
  maxFrameDelayMs: number;
  unstableTrackingThresholdDeg: number;
  calibrationRequired: boolean;
}

export interface ObservationQualityResult {
  status: ObservationStatus;
  reasons: string[];
}

export const OBSERVATION_REASONS = {
  NO_SAMPLES: 'NO_SAMPLES',
  NO_FACE: 'NO_FACE',
  MULTIPLE_FACES: 'MULTIPLE_FACES',
  INSUFFICIENT_LANDMARK_CONFIDENCE: 'INSUFFICIENT_LANDMARK_CONFIDENCE',
  UNSTABLE_TRACKING: 'UNSTABLE_TRACKING',
  EXCESSIVE_FRAME_DELAY: 'EXCESSIVE_FRAME_DELAY',
  INSUFFICIENT_VALID_SAMPLES: 'INSUFFICIENT_VALID_SAMPLES',
  CALIBRATION_UNAVAILABLE: 'CALIBRATION_UNAVAILABLE',
} as const;

export function evaluateObservationQuality(
  samples: HeadPoseSample[],
  options: ObservationQualityOptions,
  hasCalibration: boolean,
): ObservationQualityResult {
  const reasons = new Set<string>();

  if (!samples.length) {
    return { status: 'UNAVAILABLE', reasons: [OBSERVATION_REASONS.NO_SAMPLES] };
  }

  for (const sample of samples) {
    if (sample.faceCount === 0) {
      reasons.add(OBSERVATION_REASONS.NO_FACE);
      break;
    }
  }
  if (options.singleParticipantOnly) {
    for (const sample of samples) {
      if (sample.faceCount > 1) {
        reasons.add(OBSERVATION_REASONS.MULTIPLE_FACES);
        break;
      }
    }
  }

  const validSamples = samples.filter((s) => s.valid);
  let confidenceOk = false;
  for (const sample of validSamples) {
    if (sample.landmarkConfidence !== null && sample.landmarkConfidence >= options.minLandmarkConfidence) {
      confidenceOk = true;
      break;
    }
  }
  if (validSamples.length > 0 && !confidenceOk) {
    reasons.add(OBSERVATION_REASONS.INSUFFICIENT_LANDMARK_CONFIDENCE);
  }

  // Excessive frame delay: largest gap between consecutive sample timestamps.
  let maxGap = 0;
  for (let i = 1; i < samples.length; i++) {
    const gap = samples[i].timestamp - samples[i - 1].timestamp;
    if (gap > maxGap) maxGap = gap;
  }
  if (maxGap > options.maxFrameDelayMs) {
    reasons.add(OBSERVATION_REASONS.EXCESSIVE_FRAME_DELAY);
  }

  // Unstable tracking: max axis change between consecutive valid samples.
  for (let i = 1; i < validSamples.length; i++) {
    const prev = validSamples[i - 1];
    const cur = validSamples[i];
    if (
      prev.yaw === null || prev.pitch === null || prev.roll === null ||
      cur.yaw === null || cur.pitch === null || cur.roll === null
    ) continue;
    const delta = Math.max(
      Math.abs(cur.yaw - prev.yaw),
      Math.abs(cur.pitch - prev.pitch),
      Math.abs(cur.roll - prev.roll),
    );
    if (delta > options.unstableTrackingThresholdDeg) {
      reasons.add(OBSERVATION_REASONS.UNSTABLE_TRACKING);
      break;
    }
  }

  if (validSamples.length < options.minValidSamples) {
    reasons.add(OBSERVATION_REASONS.INSUFFICIENT_VALID_SAMPLES);
  }

  if (options.calibrationRequired && !hasCalibration) {
    reasons.add(OBSERVATION_REASONS.CALIBRATION_UNAVAILABLE);
  }

  if (reasons.size === 0) {
    return { status: 'VALID', reasons: [] };
  }
  const status: ObservationStatus = validSamples.length === 0 ? 'UNAVAILABLE' : 'UNKNOWN';
  return { status, reasons: [...reasons] };
}
