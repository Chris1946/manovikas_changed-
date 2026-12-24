import type { MatchingConfiguration, TemplateCapability } from '../ActivityTemplate';

/** Capabilities declared by the matching template. */
export const MATCHING_CAPABILITIES: readonly TemplateCapability[] = [
  'MATCHING',
  'TAP_SELECTION',
  'IMAGE_ITEMS',
  'OPTIONAL_DRAGGING',
  'ALTERNATIVE_ANSWERS',
  'SOUND_PROMPTS',
  'NARRATION',
  'RANDOMISATION',
  'DEMONSTRATION',
  'HINTS',
  'RETRY',
  'RESET',
];

export interface MatchingResponseItem {
  leftId: string;
  rightId: string;
}

export interface MatchingPairResult {
  leftId: string;
  selectedRightId: string;
  expectedRightIds: readonly string[];
  correct: boolean;
}

export interface MatchingResult {
  correct: boolean;
  pairResults: readonly MatchingPairResult[];
  unmatchedLeftIds: readonly string[];
}

/**
 * Evaluates submitted pairs. A pair is correct when the selected right item
 * is the primary target or a declared alternative. The whole response is
 * correct only when every configured pair is matched correctly.
 */
export function evaluateMatching(
  config: MatchingConfiguration,
  response: readonly MatchingResponseItem[],
): MatchingResult {
  const pairResults: MatchingPairResult[] = [];
  const matchedLeft = new Set<string>();
  for (const pair of config.pairs) {
    const submitted = response.filter((r) => r.leftId === pair.leftId);
    for (const item of submitted) {
      matchedLeft.add(pair.leftId);
      pairResults.push({
        leftId: pair.leftId,
        selectedRightId: item.rightId,
        expectedRightIds: [...pair.rightIds],
        correct: pair.rightIds.includes(item.rightId),
      });
    }
  }
  const unmatchedLeftIds = config.pairs
    .map((p) => p.leftId)
    .filter((id) => !matchedLeft.has(id));
  return {
    correct:
      pairResults.length > 0 &&
      unmatchedLeftIds.length === 0 &&
      pairResults.every((r) => r.correct),
    pairResults,
    unmatchedLeftIds,
  };
}
