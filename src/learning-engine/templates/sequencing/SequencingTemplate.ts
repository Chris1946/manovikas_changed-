import type {
  SequencingConfiguration,
  TemplateCapability,
} from '../ActivityTemplate';

/** Capabilities declared by the sequencing template. */
export const SEQUENCING_CAPABILITIES: readonly TemplateCapability[] = [
  'SEQUENCING',
  'MULTIPLE_ACCEPTABLE_SEQUENCES',
  'NARRATION',
  'TAP_SELECTION',
  'UNDO',
  'RESET',
  'DEMONSTRATION',
  'HINTS',
  'IMAGE_ITEMS',
];

export interface SequencingResult {
  correct: boolean;
  /** Index into correctSequences, or null when no accepted sequence matches. */
  matchedSequenceIndex: number | null;
  attempt: readonly string[];
}

/**
 * Evaluates an ordering. Several accepted sequences are supported because
 * a real-world procedure may have more than one valid ordering.
 */
export function evaluateSequence(
  config: SequencingConfiguration,
  attempt: readonly string[],
): SequencingResult {
  const matchedSequenceIndex = config.correctSequences.findIndex(
    (seq) =>
      seq.length === attempt.length &&
      seq.every((id, i) => id === attempt[i]),
  );
  return {
    correct: matchedSequenceIndex >= 0,
    matchedSequenceIndex: matchedSequenceIndex >= 0 ? matchedSequenceIndex : null,
    attempt: [...attempt],
  };
}

/** Removes the last placed item (undo). */
export function undoSequenceStep(attempt: readonly string[]): string[] {
  return attempt.slice(0, -1);
}

/** Clears the ordering. */
export function resetSequence(): string[] {
  return [];
}

/**
 * Next expected item for guided assistance: follows the first accepted
 * sequence whose prefix matches the attempt so far.
 */
export function getNextExpectedStep(
  config: SequencingConfiguration,
  attempt: readonly string[],
): string | null {
  const candidate = config.correctSequences.find(
    (seq) =>
      seq.length > attempt.length &&
      attempt.every((id, i) => seq[i] === id),
  );
  return candidate ? candidate[attempt.length] : null;
}
