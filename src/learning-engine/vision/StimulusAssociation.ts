// Task 8B — associate aggregated observations with stimulus events using a
// shared epoch-ms time base and configurable observation windows.

import type { ObservationAssociation, ObservationRecord, StimulusEventRef } from './VisionTypes';
import { resolveVisionConfig, type VisionConfig } from './VisionConfig';

export interface ObservationWindow {
  start: number;
  end: number;
}

/** Observation window that may contain data about a stimulus. */
export function observationWindowForStimulus(
  stimulus: StimulusEventRef,
  config?: Partial<VisionConfig>,
): ObservationWindow {
  const cfg = resolveVisionConfig(config);
  return {
    start: stimulus.timestamp - cfg.windowMs.beforeMs,
    end: stimulus.timestamp + cfg.windowMs.afterMs,
  };
}

type TemporalRelation = 'BEFORE' | 'AFTER' | 'OVERLAP';

function relationOf(observationWindow: ObservationWindow, stimulusWindow: ObservationWindow): TemporalRelation {
  if (observationWindow.end < stimulusWindow.start) return 'BEFORE';
  if (observationWindow.start > stimulusWindow.end) return 'AFTER';
  return 'OVERLAP';
}

/** Match one observation to one stimulus by window overlap. */
export function associateObservationToStimulus(
  observation: ObservationRecord,
  stimulus: StimulusEventRef,
  config?: Partial<VisionConfig>,
): ObservationAssociation | null {
  const stimulusWindow = observationWindowForStimulus(stimulus, config);
  if (observation.windowEnd < stimulusWindow.start || observation.windowStart > stimulusWindow.end) {
    return null;
  }
  return {
    stimulusId: stimulus.stimulusId,
    observationId: observation.observationId,
    windowStart: Math.max(observation.windowStart, stimulusWindow.start),
    windowEnd: Math.min(observation.windowEnd, stimulusWindow.end),
    temporalRelation: relationOf(
      { start: observation.windowStart, end: observation.windowEnd },
      stimulusWindow,
    ),
    matched: true,
  };
}

/** Batch association of observations with stimuli (one-to-many). */
export function associateObservations(
  observations: ObservationRecord[],
  stimuli: StimulusEventRef[],
  config?: Partial<VisionConfig>,
): ObservationAssociation[] {
  const out: ObservationAssociation[] = [];
  for (const observation of observations) {
    for (const stimulus of stimuli) {
      const assoc = associateObservationToStimulus(observation, stimulus, config);
      if (assoc) out.push(assoc);
    }
  }
  return out;
}
