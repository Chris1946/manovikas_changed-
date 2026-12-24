import { draftCatalogue } from '../curriculum/catalogue';
import { handbookDraft } from '../curriculum/handbook';
import { EVIDENCE_KINDS } from './ActivityTemplate';
import { ACTIVITY_PHASES } from '../types/ActivityTrial';
import type {
  AdaptationKey,
  MatchingConfiguration,
  PresentationConfiguration,
  SelectionConfiguration,
  SequencingConfiguration,
  GuidedActivityConfiguration,
  TemplateAdaptation,
  TemplateConfiguration,
} from './ActivityTemplate';

/**
 * Validates template configurations against the real curriculum data
 * (handbookDraft) and the draft skill catalogue. It never approves content:
 * validation only reports errors and warnings.
 */

const handbook = handbookDraft();
const base = draftCatalogue();

const MALAYALAM = /[\u0D05-\u0D39]/u;
const REVIEW_STATES = ['DRAFT', 'PENDING_TEACHER_REVIEW', 'APPROVED', 'ARCHIVED'];

export interface TemplateValidationResult {
  errors: string[];
  warnings: string[];
}

function hasMalayalam(value: string | undefined): boolean {
  return typeof value === 'string' && MALAYALAM.test(value);
}

function isPositiveInteger(value: unknown): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function uniqueIds(ids: readonly string[], label: string, errors: string[]): void {
  if (new Set(ids).size !== ids.length) errors.push(`duplicate ${label}`);
  if (ids.some((id) => !id.trim())) errors.push(`empty ${label}`);
}

function validateCommon(
  config: TemplateConfiguration,
  errors: string[],
): void {
  if (!config.templateId.trim()) errors.push('missing template id');
  if (!config.templateVersion.trim()) errors.push('missing template version');
  if (
    !Number.isInteger(config.curriculumModuleId) ||
    config.curriculumModuleId < 1 ||
    config.curriculumModuleId > 9
  ) {
    errors.push(`unknown module id ${config.curriculumModuleId}`);
  }
  const activity = handbook.activities.find(
    (a) => a.curriculumActivityId === config.curriculumActivityId,
  );
  if (!activity) {
    errors.push(`unknown curriculum activity ${config.curriculumActivityId}`);
  }
  const objective = handbook.objectives.find(
    (o) => o.id === config.learningObjectiveId,
  );
  if (!objective) {
    errors.push(`unknown objective ${config.learningObjectiveId}`);
  }
  if (activity && objective) {
    if (!activity.learningObjectiveIds.includes(objective.id)) {
      errors.push(`objective not in activity ${objective.id}`);
    }
    if (objective.moduleId !== config.curriculumModuleId) {
      errors.push(`module mismatch ${objective.id}`);
    }
  }
  if (!config.intendedSkillIds.length) errors.push('missing intended skills');
  for (const skillId of config.intendedSkillIds) {
    const skill = base.skills.find((s) => s.skillId === skillId);
    if (!skill) errors.push(`unknown skill ${skillId}`);
    else if (
      objective &&
      !objective.primarySkillIds.includes(skillId) &&
      !objective.supportingSkillIds.includes(skillId)
    ) {
      errors.push(`unrelated skill ${skillId}`);
    }
  }
  if (!ACTIVITY_PHASES.includes(config.activityPhase)) {
    errors.push(`unknown activity phase ${config.activityPhase}`);
  }
  if (!hasMalayalam(config.titleMl)) errors.push('missing Malayalam title');
  if (!hasMalayalam(config.instructionsMl)) {
    errors.push('missing Malayalam instructions');
  }
  if (!hasMalayalam(config.feedbackConfiguration.correctMl)) {
    errors.push('missing Malayalam correct feedback');
  }
  if (!hasMalayalam(config.feedbackConfiguration.incorrectMl)) {
    errors.push('missing Malayalam incorrect feedback');
  }
  if (config.feedbackConfiguration.showAnswerBeforeResponse === true) {
    errors.push('answer disclosure before response');
  }
  uniqueIds(config.requiredAssets, 'asset', errors);
  if (config.narrationAssetId) {
    if (!config.narrationAssetId.trim()) errors.push('empty narration asset');
    if (!config.requiredAssets.includes(config.narrationAssetId)) {
      errors.push(`missing asset reference ${config.narrationAssetId}`);
    }
  }
  if (
    config.interactionConfiguration.method !== 'TAP' &&
    config.interactionConfiguration.method !== 'TAP_OR_DRAG'
  ) {
    errors.push('dragging must not be required');
  }
  if (!config.evidenceRequirements.length) {
    errors.push('missing evidence requirements');
  }
  if (!config.evidenceRequirements.some((e) => e.required)) {
    errors.push('no required evidence');
  }
  for (const e of config.evidenceRequirements) {
    if (!EVIDENCE_KINDS.includes(e.kind)) errors.push(`unknown evidence kind ${e.kind}`);
    if (!hasMalayalam(e.descriptionMl)) {
      errors.push(`missing Malayalam evidence description ${e.kind}`);
    }
  }
  if (!REVIEW_STATES.includes(config.validationStatus)) {
    errors.push(`unknown review status ${config.validationStatus}`);
  }
  const d = config.difficultyConfiguration;
  for (const key of ['pairCount', 'optionCount', 'sequenceLength'] as const) {
    const value = d[key];
    if (value !== undefined && !isPositiveInteger(value)) {
      errors.push(`invalid ${key} ${value}`);
    }
  }
  if (
    config.presentationConfiguration.instructionRepetition !== undefined &&
    (!Number.isInteger(config.presentationConfiguration.instructionRepetition) ||
      config.presentationConfiguration.instructionRepetition < 0)
  ) {
    errors.push('invalid instruction repetition');
  }
}

function validateMatching(
  config: MatchingConfiguration,
  errors: string[],
): void {
  uniqueIds(config.leftItems.map((i) => i.id), 'left item', errors);
  uniqueIds(config.rightItems.map((i) => i.id), 'right item', errors);
  const all = [...config.leftItems, ...config.rightItems].map((i) => i.id);
  uniqueIds(all, 'item id shared across sides', errors);
  for (const item of [...config.leftItems, ...config.rightItems]) {
    if (!item.labelMl && !item.symbol && !item.imageAssetId) {
      errors.push(`empty item ${item.id}`);
    }
    if (item.imageAssetId && !config.requiredAssets.includes(item.imageAssetId)) {
      errors.push(`missing asset reference ${item.imageAssetId}`);
    }
  }
  uniqueIds(config.pairs.map((p) => p.leftId), 'pair left', errors);
  const leftIds = new Set(config.leftItems.map((i) => i.id));
  const rightIds = new Set(config.rightItems.map((i) => i.id));
  for (const pair of config.pairs) {
    if (!leftIds.has(pair.leftId)) errors.push(`unknown pair left ${pair.leftId}`);
    if (!pair.rightIds.length) errors.push(`empty pair right ${pair.leftId}`);
    uniqueIds(pair.rightIds, `pair right ${pair.leftId}`, errors);
    for (const id of pair.rightIds) {
      if (!rightIds.has(id)) errors.push(`unknown pair right ${id}`);
    }
  }
  const labelled = (items: readonly { labelMl?: string }[]) =>
    items
      .map((i) => i.labelMl)
      .filter((label): label is string => Boolean(label));
  uniqueIds(labelled(config.leftItems), 'left label', errors);
  uniqueIds(labelled(config.rightItems), 'right label', errors);
  if (!config.identicalLabelsAllowed) {
    for (const pair of config.pairs) {
      const left = config.leftItems.find((i) => i.id === pair.leftId);
      const right = config.rightItems.find((i) => i.id === pair.rightIds[0]);
      if (left?.labelMl && right?.labelMl && left.labelMl === right.labelMl) {
        errors.push(`answer disclosure ${pair.leftId}`);
      }
    }
  }
  if (
    config.difficultyConfiguration.pairCount !== undefined &&
    config.difficultyConfiguration.pairCount > config.pairs.length
  ) {
    errors.push('pair count exceeds configured pairs');
  }
}

function validateSelection(
  config: SelectionConfiguration,
  errors: string[],
): void {
  uniqueIds(config.options.map((o) => o.id), 'option', errors);
  if (!hasMalayalam(config.promptMl)) errors.push('missing Malayalam prompt');
  if (config.options.length < 2) errors.push('at least two options required');
  for (const option of config.options) {
    const raw = option as unknown as Record<string, unknown>;
    if (raw.correct !== undefined || raw.isCorrect !== undefined) {
      errors.push(`answer disclosure in option ${option.id}`);
    }
    if (!option.labelMl && !option.symbol && !option.imageAssetId) {
      errors.push(`empty option ${option.id}`);
    }
  }
  const optionIds = new Set(config.options.map((o) => o.id));
  for (const id of config.answerIds) {
    if (!optionIds.has(id)) errors.push(`unknown answer ${id}`);
  }
  for (const id of config.alternativeResponseIds ?? []) {
    if (!optionIds.has(id)) errors.push(`unknown alternative ${id}`);
  }
  const preference =
    config.selectionMode === 'PREFERENCE' || config.scored === false;
  if (preference) {
    if (config.answerIds.length || (config.alternativeResponseIds ?? []).length) {
      errors.push('preference questions must not be scored');
    }
  } else if (!config.answerIds.length) {
    errors.push('missing answer ids');
  }
  if (
    config.difficultyConfiguration.optionCount !== undefined &&
    (config.difficultyConfiguration.optionCount > config.options.length ||
      config.difficultyConfiguration.optionCount < config.answerIds.length)
  ) {
    errors.push('option count incompatible with answers');
  }
}

function validateSequencing(
  config: SequencingConfiguration,
  errors: string[],
): void {
  uniqueIds(config.items.map((i) => i.id), 'sequence item', errors);
  for (const item of config.items) {
    if (!item.labelMl && !item.symbol && !item.imageAssetId) {
      errors.push(`empty sequence item ${item.id}`);
    }
    if (item.imageAssetId && !config.requiredAssets.includes(item.imageAssetId)) {
      errors.push(`missing asset reference ${item.imageAssetId}`);
    }
  }
  const itemIds = new Set(config.items.map((i) => i.id));
  if (!config.correctSequences.length) errors.push('missing correct sequence');
  const expectedLength =
    config.difficultyConfiguration.sequenceLength ?? config.items.length;
  uniqueIds(
    config.correctSequences.map((s) => s.join('>')),
    'correct sequence',
    errors,
  );
  const firstSet = [...(config.correctSequences[0] ?? [])].sort().join('>');
  for (const seq of config.correctSequences) {
    uniqueIds(seq, 'sequence entry', errors);
    if (seq.length !== expectedLength) {
      errors.push(`sequence length mismatch ${seq.join('>')}`);
    }
    // Every accepted ordering must use the same item set so the prepared
    // pool is well defined.
    if ([...seq].sort().join('>') !== firstSet) {
      errors.push(`sequence item set mismatch ${seq.join('>')}`);
    }
    for (const id of seq) {
      if (!itemIds.has(id)) errors.push(`unknown sequence item ${id}`);
    }
  }
}

function validateGuided(
  config: GuidedActivityConfiguration,
  errors: string[],
  warnings: string[],
): void {
  if (!config.materials.length) errors.push('missing materials');
  uniqueIds(config.steps.map((s) => s.stepId), 'guided step', errors);
  if (!config.steps.length) errors.push('missing guided steps');
  for (const step of config.steps) {
    if (!hasMalayalam(step.instructionsMl)) {
      errors.push(`missing Malayalam instructions ${step.stepId}`);
    }
    if (!hasMalayalam(step.expectedActionMl)) {
      errors.push(`missing Malayalam expected action ${step.stepId}`);
    }
  }
  if (!config.steps.some((s) => s.requiresTeacherObservation)) {
    warnings.push('no step requires teacher observation');
  }
  if (
    !config.evidenceRequirements.some(
      (e) => e.kind === 'REAL_WORLD_PERFORMANCE' && e.required,
    )
  ) {
    errors.push('guided activity requires real-world evidence');
  }
}

export function validateTemplateConfiguration(
  config: TemplateConfiguration,
): TemplateValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  validateCommon(config, errors);
  switch (config.kind) {
    case 'MATCHING':
      validateMatching(config, errors);
      break;
    case 'SELECTION':
      validateSelection(config, errors);
      break;
    case 'SEQUENCING':
      validateSequencing(config, errors);
      break;
    case 'GUIDED':
      validateGuided(config, errors, warnings);
      break;
    default:
      errors.push(`unknown template kind ${(config as { kind?: string }).kind}`);
  }
  return { errors, warnings };
}

/* ------------------------------------------------------------------ */
/* Adaptation support                                                  */
/* ------------------------------------------------------------------ */

export type { AdaptationKey };

/**
 * High-impact changes are never applied automatically: they need explicit
 * approval before they can alter a configuration.
 */
export const HIGH_IMPACT_ADAPTATIONS: readonly AdaptationKey[] = [
  'CHOICE_COUNT',
  'PAIR_COUNT',
  'SEQUENCE_LENGTH',
  'IMAGE_REPRESENTATION',
  'NARRATION',
  'INTERACTION_METHOD',
];

export function validateAdaptation(
  config: TemplateConfiguration,
  adaptation: TemplateAdaptation,
): string[] {
  const errors: string[] = [];
  if (!adaptation.source.trim()) errors.push('missing adaptation source');
  if (HIGH_IMPACT_ADAPTATIONS.includes(adaptation.key) && !adaptation.approved) {
    errors.push(`adaptation requires approval ${adaptation.key}`);
  }
  const applicable: Record<AdaptationKey, readonly string[]> = {
    TARGET_SIZE: ['MATCHING', 'SELECTION', 'SEQUENCING', 'GUIDED'],
    TARGET_SPACING: ['MATCHING', 'SELECTION', 'SEQUENCING', 'GUIDED'],
    CHOICE_COUNT: ['SELECTION'],
    PAIR_COUNT: ['MATCHING'],
    SEQUENCE_LENGTH: ['SEQUENCING'],
    IMAGE_REPRESENTATION: ['MATCHING', 'SELECTION', 'SEQUENCING'],
    BACKGROUND_COLOUR: ['MATCHING', 'SELECTION', 'SEQUENCING', 'GUIDED'],
    CONTRAST: ['MATCHING', 'SELECTION', 'SEQUENCING', 'GUIDED'],
    NARRATION: ['MATCHING', 'SELECTION', 'SEQUENCING', 'GUIDED'],
    ANIMATION: ['MATCHING', 'SELECTION', 'SEQUENCING', 'GUIDED'],
    INTERACTION_METHOD: ['MATCHING', 'SELECTION', 'SEQUENCING'],
    HINT_AVAILABILITY: ['MATCHING', 'SEQUENCING'],
    INSTRUCTION_REPETITION: ['MATCHING', 'SELECTION', 'SEQUENCING', 'GUIDED'],
  };
  if (!applicable[adaptation.key].includes(config.kind)) {
    errors.push(`adaptation not applicable ${adaptation.key} ${config.kind}`);
  }
  const value = adaptation.value;
  switch (adaptation.key) {
    case 'TARGET_SIZE':
      if (!['SMALL', 'MEDIUM', 'LARGE'].includes(String(value))) {
        errors.push('invalid target size');
      }
      break;
    case 'TARGET_SPACING':
      if (!['TIGHT', 'NORMAL', 'WIDE'].includes(String(value))) {
        errors.push('invalid target spacing');
      }
      break;
    case 'IMAGE_REPRESENTATION':
      if (!['SYMBOL', 'PICTURE', 'PHOTOGRAPH'].includes(String(value))) {
        errors.push('invalid image representation');
      }
      break;
    case 'CONTRAST':
      if (!['STANDARD', 'HIGH'].includes(String(value))) {
        errors.push('invalid contrast');
      }
      break;
    case 'INTERACTION_METHOD':
      if (!['TAP', 'TAP_OR_DRAG'].includes(String(value))) {
        errors.push('dragging must not be required');
      }
      break;
    case 'HINT_AVAILABILITY':
      if (!['NONE', 'HINT'].includes(String(value))) {
        errors.push('hint adaptation must not reveal answers');
      }
      break;
    case 'NARRATION':
    case 'ANIMATION':
      if (typeof value !== 'boolean') errors.push('invalid boolean adaptation');
      break;
    case 'BACKGROUND_COLOUR':
      if (typeof value !== 'string' || !value.trim()) {
        errors.push('invalid background colour');
      }
      break;
    case 'INSTRUCTION_REPETITION':
      if (!Number.isInteger(value) || Number(value) < 0) {
        errors.push('invalid instruction repetition');
      }
      break;
    case 'CHOICE_COUNT': {
      if (config.kind !== 'SELECTION') break;
      const n = Number(value);
      if (!isPositiveInteger(n) || n > config.options.length) {
        errors.push('choice count out of range');
      } else if (n < config.answerIds.length) {
        errors.push('choice count would remove answers');
      }
      break;
    }
    case 'PAIR_COUNT': {
      if (config.kind !== 'MATCHING') break;
      const n = Number(value);
      if (!isPositiveInteger(n) || n > config.pairs.length) {
        errors.push('pair count out of range');
      }
      break;
    }
    case 'SEQUENCE_LENGTH': {
      if (config.kind !== 'SEQUENCING') break;
      const n = Number(value);
      if (!isPositiveInteger(n) || n > config.items.length) {
        errors.push('sequence length out of range');
      }
      break;
    }
    default:
      break;
  }
  return errors;
}

/**
 * Applies one approved adaptation. The learning objective, template and
 * curriculum references are never changed, and evidence requirements are
 * preserved, so an adaptation cannot silently redefine what is assessed.
 */
export function applyAdaptation(
  config: TemplateConfiguration,
  adaptation: TemplateAdaptation,
): TemplateConfiguration {
  const errors = validateAdaptation(config, adaptation);
  if (errors.length) throw new Error(errors.join('\n'));
  const presentation: PresentationConfiguration = {
    ...config.presentationConfiguration,
  };
  switch (adaptation.key) {
    case 'TARGET_SIZE':
      presentation.targetSize = adaptation.value as 'SMALL' | 'MEDIUM' | 'LARGE';
      break;
    case 'TARGET_SPACING':
      presentation.targetSpacing = adaptation.value as 'TIGHT' | 'NORMAL' | 'WIDE';
      break;
    case 'IMAGE_REPRESENTATION':
      presentation.imageRepresentation = adaptation.value as
        | 'SYMBOL'
        | 'PICTURE'
        | 'PHOTOGRAPH';
      break;
    case 'BACKGROUND_COLOUR':
      presentation.backgroundColour = String(adaptation.value);
      break;
    case 'CONTRAST':
      presentation.contrast = adaptation.value as 'STANDARD' | 'HIGH';
      break;
    case 'NARRATION':
      presentation.narrationEnabled = Boolean(adaptation.value);
      break;
    case 'ANIMATION':
      presentation.animation = Boolean(adaptation.value);
      break;
    case 'INSTRUCTION_REPETITION':
      presentation.instructionRepetition = Number(adaptation.value);
      break;
    default:
      break;
  }
  const difficulty = { ...config.difficultyConfiguration };
  if (adaptation.key === 'CHOICE_COUNT') difficulty.optionCount = Number(adaptation.value);
  if (adaptation.key === 'PAIR_COUNT') difficulty.pairCount = Number(adaptation.value);
  if (adaptation.key === 'SEQUENCE_LENGTH') difficulty.sequenceLength = Number(adaptation.value);
  const interaction = { ...config.interactionConfiguration };
  if (adaptation.key === 'INTERACTION_METHOD') {
    interaction.method = adaptation.value as 'TAP' | 'TAP_OR_DRAG';
  }
  if (adaptation.key === 'HINT_AVAILABILITY') {
    interaction.hintAvailability = adaptation.value === 'HINT';
  }
  const next: TemplateConfiguration = {
    ...config,
    presentationConfiguration: presentation,
    difficultyConfiguration: difficulty,
    interactionConfiguration: interaction,
  };
  const nextErrors = validateTemplateConfiguration(next).errors;
  if (nextErrors.length) throw new Error(nextErrors.join('\n'));
  return next;
}
