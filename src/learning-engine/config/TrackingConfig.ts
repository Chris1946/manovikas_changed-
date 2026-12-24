/**
 * Configurable behaviour for the Task 2 interaction tracking layer.
 * Values are global defaults, never per-student assumptions.
 */
export interface TrackingConfig {
  /** Maximum number of events held in the in-memory EventBuffer. */
  readonly eventBufferSize: number;
  /** Window (monotonic ms) in which the same dedupeKey is suppressed. */
  readonly duplicateWindowMs: number;
  /** Pointer travel in CSS pixels before a press becomes a drag. */
  readonly dragThresholdPx: number;
  /** Attribute used to discover activity targets from pointer event targets. */
  readonly targetAttribute: string;
  /** Prefix for generated event identifiers. */
  readonly eventIdPrefix: string;
}

export const DEFAULT_TRACKING_CONFIG: TrackingConfig = {
  eventBufferSize: 500,
  duplicateWindowMs: 1000,
  dragThresholdPx: 8,
  targetAttribute: 'data-target-id',
  eventIdPrefix: 'evt',
};

/** Merges partial overrides onto the defaults (flat config). */
export function resolveTrackingConfig(
  overrides: Partial<TrackingConfig> = {},
): TrackingConfig {
  const config: TrackingConfig = { ...DEFAULT_TRACKING_CONFIG, ...overrides };
  if (!Number.isInteger(config.eventBufferSize) || config.eventBufferSize < 1) {
    throw new RangeError('eventBufferSize must be a positive integer.');
  }
  if (!Number.isFinite(config.duplicateWindowMs) || config.duplicateWindowMs < 0) {
    throw new RangeError('duplicateWindowMs must be a non-negative number.');
  }
  if (!Number.isFinite(config.dragThresholdPx) || config.dragThresholdPx < 0) {
    throw new RangeError('dragThresholdPx must be a non-negative number.');
  }
  return config;
}
