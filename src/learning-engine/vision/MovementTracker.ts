// Task 8B — movement tracking from smoothed head orientation samples.
//
// movementMagnitude is the RMS of the per-axis orientation deltas between
// consecutive tracked samples (degrees); movementFrequency counts
// significant orientation changes (max axis delta above the configured
// unstable threshold) per elapsed second. Orientation is the smoothed
// (yaw, pitch, roll) triple.

import type { HeadPoseSample } from './VisionTypes';
import { createAngleSmoother } from './HeadPoseEstimator';

export interface MovementTrackerOptions {
  smoothing: { alpha: number };
  maxTrackedSamples?: number;
  unstableTrackingThresholdDeg: number;
}

const DEFAULT_MAX_TRACKED_SAMPLES = 600;

export class MovementTracker {
  private yawSmoother: ReturnType<typeof createAngleSmoother>;
  private pitchSmoother: ReturnType<typeof createAngleSmoother>;
  private rollSmoother: ReturnType<typeof createAngleSmoother>;
  private history: Array<{ timestamp: number; yaw: number; pitch: number; roll: number }> = [];
  private unstableChanges = 0;
  private firstTimestamp: number | null = null;
  private lastTimestamp: number | null = null;

  constructor(private readonly options: MovementTrackerOptions) {
    this.yawSmoother = createAngleSmoother(options.smoothing.alpha);
    this.pitchSmoother = createAngleSmoother(options.smoothing.alpha);
    this.rollSmoother = createAngleSmoother(options.smoothing.alpha);
  }

  /** Feed one frame sample. Only valid samples with all three angles are tracked. */
  push(sample: HeadPoseSample): void {
    if (!sample.valid || sample.yaw === null || sample.pitch === null || sample.roll === null) return;
    const yaw = this.yawSmoother.push(sample.yaw);
    const pitch = this.pitchSmoother.push(sample.pitch);
    const roll = this.rollSmoother.push(sample.roll);
    if (this.firstTimestamp === null) this.firstTimestamp = sample.timestamp;
    this.lastTimestamp = sample.timestamp;
    this.history.push({ timestamp: sample.timestamp, yaw, pitch, roll });
    if (this.history.length > (this.options.maxTrackedSamples ?? DEFAULT_MAX_TRACKED_SAMPLES)) {
      this.history.shift();
    }
    // Count significant orientation changes against the previous sample.
    if (this.history.length >= 2) {
      const prev = this.history[this.history.length - 2];
      const cur = this.history[this.history.length - 1];
      const delta = Math.max(
        Math.abs(cur.yaw - prev.yaw),
        Math.abs(cur.pitch - prev.pitch),
        Math.abs(cur.roll - prev.roll),
      );
      if (delta > this.options.unstableTrackingThresholdDeg) this.unstableChanges++;
    }
  }

  /** RMS of per-axis orientation deltas between consecutive tracked samples. */
  getMovementMagnitude(): number | null {
    if (this.history.length < 2) return null;
    let sumSq = 0;
    let count = 0;
    for (let i = 1; i < this.history.length; i++) {
      const prev = this.history[i - 1];
      const cur = this.history[i];
      const dx = cur.yaw - prev.yaw;
      const dy = cur.pitch - prev.pitch;
      const dz = cur.roll - prev.roll;
      sumSq += dx * dx + dy * dy + dz * dz;
      count++;
    }
    return Math.sqrt(sumSq / count);
  }

  /** Significant orientation changes per elapsed second (null if < 2 samples). */
  getMovementFrequency(): number | null {
    if (this.history.length < 2 || this.firstTimestamp === null || this.lastTimestamp === null) return null;
    const elapsedSec = (this.lastTimestamp - this.firstTimestamp) / 1000;
    if (elapsedSec <= 0) return null;
    return this.unstableChanges / elapsedSec;
  }
}
