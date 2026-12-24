// Task 8B — aggregate observation records from valid head-pose samples.

import type { HeadPoseSample, ObservationRecord } from './VisionTypes';
import { MovementTracker } from './MovementTracker';
import { evaluateObservationQuality, type ObservationQualityOptions } from './ObservationQuality';
import { resolveVisionConfig, VISION_CONFIG_VERSION, type VisionConfig } from './VisionConfig';

export interface AggregateObservationInput {
  observationId: string;
  sessionId: string;
  trialId?: string | null;
  activityId?: string | null;
  researchParticipantId?: string | null;
  stimulusId?: string | null;
  /** window in epoch ms */
  windowStart: number;
  windowEnd: number;
  samples: HeadPoseSample[];
  config?: Partial<VisionConfig>;
  hasCalibration: boolean;
}

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function meanOf(samples: Array<number | null>): number | null {
  const values = samples.filter((v): v is number => v !== null);
  if (!values.length) return null;
  return mean(values);
}

function maxOrientationChange(samples: HeadPoseSample[]): number | null {
  if (samples.length < 2) return null;
  let max = 0;
  for (let i = 1; i < samples.length; i++) {
    const prev = samples[i - 1];
    const cur = samples[i];
    if (prev.yaw === null || prev.pitch === null || prev.roll === null ||
        cur.yaw === null || cur.pitch === null || cur.roll === null) continue;
    const delta = Math.max(
      Math.abs(cur.yaw - prev.yaw),
      Math.abs(cur.pitch - prev.pitch),
      Math.abs(cur.roll - prev.roll),
    );
    if (delta > max) max = delta;
  }
  return max;
}

export function aggregateObservation(input: AggregateObservationInput): ObservationRecord {
  const config = resolveVisionConfig(input.config);
  const windowStart = input.windowStart;
  const windowEnd = input.windowEnd;

  // Only samples inside the window count; validity is decided per sample.
  const inWindow = input.samples.filter((s) => s.timestamp >= windowStart && s.timestamp <= windowEnd);
  const validSamples = inWindow.filter((s) => s.valid);

  // Expected frame count for the window at the configured processing rate.
  const frameIntervalMs = 1000 / config.processingRate;
  const expected = Math.max(0, Math.floor((windowEnd - windowStart) / frameIntervalMs));
  const missingSampleCount = Math.max(0, expected - validSamples.length);

  // Quality evaluation over the in-window samples.
  const qualityOptions: ObservationQualityOptions = {
    singleParticipantOnly: config.singleParticipantOnly,
    minLandmarkConfidence: config.quality.minLandmarkConfidence,
    minValidSamples: config.quality.minValidSamples,
    maxFrameDelayMs: config.quality.maxFrameDelayMs,
    unstableTrackingThresholdDeg: config.quality.unstableTrackingThresholdDeg,
    calibrationRequired: config.quality.calibrationRequired,
  };
  const quality = evaluateObservationQuality(inWindow, qualityOptions, input.hasCalibration);

  // Movement tracking over the valid samples in the window.
  const tracker = new MovementTracker({
    smoothing: config.smoothing,
    unstableTrackingThresholdDeg: config.quality.unstableTrackingThresholdDeg,
  });
  for (const sample of validSamples) tracker.push(sample);
  const movementMagnitude = tracker.getMovementMagnitude();
  const movementFrequency = tracker.getMovementFrequency();

  // orientationChange: max per-axis orientation delta between consecutive valid samples.
  const orientationChange = maxOrientationChange(validSamples);

  // relativeFaceSizeChange: difference between mean relative face size in
  // the second half and the first half (null unless at least two samples).
  let relativeFaceSizeChange: number | null = null;
  if (validSamples.length >= 2) {
    const half = Math.floor(validSamples.length / 2);
    const first = validSamples.slice(0, half);
    const second = validSamples.slice(half);
    const firstValues = first.map((s) => s.relativeFaceSize).filter((v): v is number => v !== null);
    const secondValues = second.map((s) => s.relativeFaceSize).filter((v): v is number => v !== null);
    if (firstValues.length && secondValues.length) {
      const firstMean = mean(firstValues);
      const secondMean = mean(secondValues);
      relativeFaceSizeChange = secondMean - firstMean;
    }
  }

  const trackingQuality: ObservationRecord['trackingQuality'] =
    validSamples.length === 0
      ? 'UNKNOWN'
      : quality.status === 'VALID'
        ? 'GOOD'
        : 'POOR';

  return {
    observationId: input.observationId,
    sessionId: input.sessionId,
    trialId: input.trialId ?? null,
    activityId: input.activityId ?? null,
    researchParticipantId: input.researchParticipantId ?? null,
    stimulusId: input.stimulusId ?? null,
    windowStart,
    windowEnd,
    validSampleCount: validSamples.length,
    missingSampleCount,
    meanYaw: meanOf(validSamples.map((s) => s.yaw)),
    meanPitch: meanOf(validSamples.map((s) => s.pitch)),
    meanRoll: meanOf(validSamples.map((s) => s.roll)),
    orientationChange,
    movementMagnitude,
    movementFrequency,
    relativeFaceSizeChange,
    trackingQuality,
    observationStatus: quality.status,
    configurationVersion: VISION_CONFIG_VERSION,
  };
}
