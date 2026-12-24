import type { SelectionConfiguration, TemplateCapability } from '../ActivityTemplate';

/** Capabilities declared by the selection template. */
export const SELECTION_CAPABILITIES: readonly TemplateCapability[] = [
  'SINGLE_SELECTION',
  'MULTIPLE_SELECTION',
  'UNSCORED_PREFERENCE',
  'SOUND_PROMPTS',
  'TAP_SELECTION',
  'IMAGE_ITEMS',
  'RANDOMISATION',
  'NARRATION',
];

export interface SelectionResult {
  /** False for preference questions: they are never scored. */
  scored: boolean;
  /** null when the question is unscored. */
  correct: boolean | null;
  selectedIds: readonly string[];
  expectedIds: readonly string[];
  incorrectSelectedIds: readonly string[];
  missingAnswerIds: readonly string[];
}

/**
 * Evaluates a selection. Preference questions always return an unscored
 * result, even if a caller passes a selection. For scored questions the
 * declared alternatives are accepted but never required.
 */
export function evaluateSelection(
  config: SelectionConfiguration,
  selectedIds: readonly string[],
): SelectionResult {
  const expectedIds = [...config.answerIds];
  if (!config.scored || config.selectionMode === 'PREFERENCE') {
    return {
      scored: false,
      correct: null,
      selectedIds: [...selectedIds],
      expectedIds,
      incorrectSelectedIds: [],
      missingAnswerIds: [],
    };
  }
  const acceptable = new Set([
    ...config.answerIds,
    ...(config.alternativeResponseIds ?? []),
  ]);
  const incorrectSelectedIds = selectedIds.filter((id) => !acceptable.has(id));
  const missingAnswerIds = config.answerIds.filter(
    (id) => !selectedIds.includes(id),
  );
  const multiple = config.selectionMode === 'MULTIPLE';
  const correct = multiple
    ? incorrectSelectedIds.length === 0 && missingAnswerIds.length === 0
    : selectedIds.length === 1 &&
      incorrectSelectedIds.length === 0 &&
      acceptable.has(selectedIds[0]);
  return {
    scored: true,
    correct,
    selectedIds: [...selectedIds],
    expectedIds,
    incorrectSelectedIds,
    missingAnswerIds,
  };
}
