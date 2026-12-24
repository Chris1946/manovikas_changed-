// Task 8B.1 — stimulus timestamp sync.
//
// Stimulus events are persisted with ISO `presentedAt` strings (see
// src/learning-engine/types/StimulusEvent.ts). LiveCameraSession works with
// StimulusEventRef (epoch ms timestamps) so observation windows line up
// with the real stimulus/event timestamps.

import type { StimulusEvent } from '../types/StimulusEvent';
import type { StimulusEventRef, StimulusType } from './VisionTypes';

const STIMULUS_TYPE_MAP: Record<string, StimulusType> = {
  INSTRUCTION_TEXT: 'INSTRUCTION_TEXT',
  NARRATION: 'NARRATION',
  PROMPT: 'PROMPT',
  OPTION_SET: 'OPTION_SET',
  COLOUR: 'COLOUR',
  SOUND: 'SOUND',
  IMAGE: 'IMAGE',
  DEMONSTRATION: 'DEMONSTRATION',
};

/** Convert one stimulus event record to a StimulusEventRef.
 *  Returns null when the event has no valid ISO timestamp. */
export function stimulusEventToRef(event: StimulusEvent): StimulusEventRef | null {
  const stimulusType = STIMULUS_TYPE_MAP[event.type] ?? 'UNKNOWN_STIMULUS';
  const timestamp = Date.parse(event.presentedAt);
  if (!Number.isFinite(timestamp)) return null;
  return {
    stimulusId: event.id,
    stimulusType,
    timestamp,
  };
}

/** Convert stimulus event records to StimulusEventRefs, sorted by
 *  timestamp (monotonic order). Events without a parseable timestamp are
 *  skipped. */
export function stimulusEventsToRefs(events: readonly StimulusEvent[]): StimulusEventRef[] {
  const refs: StimulusEventRef[] = [];
  for (const event of events) {
    const ref = stimulusEventToRef(event);
    if (ref) refs.push(ref);
  }
  refs.sort((a, b) => a.timestamp - b.timestamp);
  return refs;
}
