import type { CurriculumModuleId } from '../types/LearningObjective';
import type { ReviewState } from '../curriculum/catalogue';
import type { AccessibilityAccommodation } from '../types/StudentLearningProfile';

/**
 * Shared types for the reusable, configuration-driven activity templates
 * (Task 1B.3B). A template defines how an activity operates; a curriculum
 * configuration defines what the student is learning. Nothing here is
 * student-facing until a configuration is reviewed and approved.
 */

// Reuse the existing activity phase vocabulary from the engine types.
import type { ActivityPhase } from '../types/ActivityTrial';
export type { ActivityPhase };

export const TEMPLATE_KINDS = [
  'MATCHING',
  'SELECTION',
  'SEQUENCING',
  'GUIDED',
] as const;
export type TemplateKind = (typeof TEMPLATE_KINDS)[number];

/**
 * Capabilities a template declares. These are template capabilities, not a
 * claim that the current renderer provides them
 * (see getRendererCompatibility).
 */
export const TEMPLATE_CAPABILITIES = [
  'TAP_SELECTION',
  'OPTIONAL_DRAGGING',
  'MATCHING',
  'ALTERNATIVE_ANSWERS',
  'SINGLE_SELECTION',
  'MULTIPLE_SELECTION',
  'UNSCORED_PREFERENCE',
  'SEQUENCING',
  'MULTIPLE_ACCEPTABLE_SEQUENCES',
  'UNDO',
  'RESET',
  'DEMONSTRATION',
  'HINTS',
  'RETRY',
  'RANDOMISATION',
  'NARRATION',
  'IMAGE_ITEMS',
  'SOUND_PROMPTS',
  'GUIDED_STEPS',
  'MATERIALS_LIST',
  'TEACHER_DEMONSTRATION',
  'TEACHER_OBSERVATION',
  'ASSISTANCE_RECORDING',
  'SKIP',
  'PAUSE',
  'REPEAT',
] as const;
export type TemplateCapability = (typeof TEMPLATE_CAPABILITIES)[number];

export const EVIDENCE_KINDS = [
  'DIGITAL_RESPONSE',
  'TEACHER_OBSERVATION',
  'REAL_WORLD_PERFORMANCE',
] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export interface EvidenceRequirement {
  kind: EvidenceKind;
  descriptionMl: string;
  required: boolean;
}

export interface DifficultyConfiguration {
  /** Matching pairs shown per round. */
  pairCount?: number;
  /** Selection options shown per round. */
  optionCount?: number;
  /** Sequencing items shown per round. */
  sequenceLength?: number;
  randomizeOrder?: boolean;
  level?: 'EASY' | 'MEDIUM' | 'HARD';
}

export interface PresentationConfiguration {
  targetSize?: 'SMALL' | 'MEDIUM' | 'LARGE';
  targetSpacing?: 'TIGHT' | 'NORMAL' | 'WIDE';
  imageRepresentation?: 'SYMBOL' | 'PICTURE' | 'PHOTOGRAPH';
  backgroundColour?: string;
  contrast?: 'STANDARD' | 'HIGH';
  animation?: boolean;
  narrationEnabled?: boolean;
  instructionRepetition?: number;
}

export interface InteractionConfiguration {
  /** Templates never require dragging; dragging is at most an alternative. */
  method: 'TAP' | 'TAP_OR_DRAG';
  hintAvailability?: boolean;
  retryAllowed?: boolean;
  resetAllowed?: boolean;
  undoAllowed?: boolean;
}

export interface AssistanceConfiguration {
  demonstrationAvailable?: boolean;
  hints?: readonly string[];
  cueing?: 'NONE' | 'VISUAL' | 'VERBAL' | 'MODEL';
  teacherSupport?: boolean;
  accommodations?: readonly AccessibilityAccommodation[];
}

export interface FeedbackConfiguration {
  correctMl: string;
  incorrectMl: string;
  retryMl?: string;
  showAnswerAfterAttempt?: boolean;
  showAnswerBeforeResponse?: boolean;
}

/** Common configuration fields every template supports. */
export interface TemplateConfigBase {
  templateId: string;
  templateVersion: string;
  curriculumModuleId: CurriculumModuleId;
  curriculumActivityId: string;
  learningObjectiveId: string;
  intendedSkillIds: readonly string[];
  activityPhase: ActivityPhase;
  titleMl: string;
  instructionsMl: string;
  narrationAssetId?: string;
  difficultyConfiguration: DifficultyConfiguration;
  presentationConfiguration: PresentationConfiguration;
  interactionConfiguration: InteractionConfiguration;
  assistanceConfiguration: AssistanceConfiguration;
  feedbackConfiguration: FeedbackConfiguration;
  evidenceRequirements: readonly EvidenceRequirement[];
  requiredAssets: readonly string[];
  validationStatus: ReviewState;
}

export interface MatchingItem {
  id: string;
  labelMl?: string;
  symbol?: string;
  imageAssetId?: string;
  altTextMl?: string;
}

export interface MatchingPair {
  leftId: string;
  /** First entry is the primary target; further entries are alternative valid answers. */
  rightIds: readonly string[];
  rationaleMl?: string;
}

export const MATCHING_MODES = [
  'PICTURE_PICTURE',
  'WORD_PICTURE',
  'OBJECT_HABITAT',
  'SOUND_PICTURE',
  'QUANTITY_NUMBER',
  'FEATURE_FUNCTION',
] as const;
export type MatchingMode = (typeof MATCHING_MODES)[number];

export interface MatchingConfiguration extends TemplateConfigBase {
  kind: 'MATCHING';
  matchingMode: MatchingMode;
  leftItems: readonly MatchingItem[];
  rightItems: readonly MatchingItem[];
  pairs: readonly MatchingPair[];
  /** Matching identical labels is answer disclosure unless explicitly intended. */
  identicalLabelsAllowed?: boolean;
}

export interface SelectionOption {
  id: string;
  labelMl?: string;
  symbol?: string;
  imageAssetId?: string;
}

export const SELECTION_MODES = [
  'SINGLE',
  'MULTIPLE',
  'PICTURE',
  'OBJECT',
  'SOUND',
  'PREFERENCE',
] as const;
export type SelectionMode = (typeof SELECTION_MODES)[number];

export interface SelectionConfiguration extends TemplateConfigBase {
  kind: 'SELECTION';
  selectionMode: SelectionMode;
  promptMl: string;
  options: readonly SelectionOption[];
  /** Empty for unscored preference questions. */
  answerIds: readonly string[];
  alternativeResponseIds?: readonly string[];
  /** Preference questions are never scored. */
  scored: boolean;
}

export interface SequencingItem {
  id: string;
  labelMl?: string;
  symbol?: string;
  imageAssetId?: string;
}

export const SEQUENCING_MODES = [
  'PICTURE',
  'WORD',
  'NUMERICAL',
  'STORY_EVENTS',
  'PRACTICAL_TASK',
  'LIFE_CYCLE',
] as const;
export type SequencingMode = (typeof SEQUENCING_MODES)[number];

export interface SequencingConfiguration extends TemplateConfigBase {
  kind: 'SEQUENCING';
  sequencingMode: SequencingMode;
  items: readonly SequencingItem[];
  /** Every accepted ordering. More than one entry supports open-ended procedures. */
  correctSequences: readonly (readonly string[])[];
  demonstrateStepByStep?: boolean;
  guidedAssistance?: boolean;
}

export interface GuidedStep {
  stepId: string;
  instructionsMl: string;
  demonstrationMl?: string;
  expectedActionMl: string;
  requiresTeacherObservation: boolean;
}

export interface GuidedActivityConfiguration extends TemplateConfigBase {
  kind: 'GUIDED';
  materials: readonly string[];
  steps: readonly GuidedStep[];
  allowSkip: boolean;
  allowPause: boolean;
  allowRepeat: boolean;
}

export type TemplateConfiguration =
  | MatchingConfiguration
  | SelectionConfiguration
  | SequencingConfiguration
  | GuidedActivityConfiguration;

/** Configuration changes a template can accept from the decision engine. */
export const ADAPTATION_KEYS = [
  'TARGET_SIZE',
  'TARGET_SPACING',
  'CHOICE_COUNT',
  'PAIR_COUNT',
  'SEQUENCE_LENGTH',
  'IMAGE_REPRESENTATION',
  'BACKGROUND_COLOUR',
  'CONTRAST',
  'NARRATION',
  'ANIMATION',
  'INTERACTION_METHOD',
  'HINT_AVAILABILITY',
  'INSTRUCTION_REPETITION',
] as const;
export type AdaptationKey = (typeof ADAPTATION_KEYS)[number];

export interface TemplateAdaptation {
  key: AdaptationKey;
  value: string | number | boolean;
  /** High-impact adaptations are never applied automatically. */
  approved: boolean;
  /** Decision-engine rule or teacher action that proposed the change. */
  source: string;
}

export interface ActivityTemplateDefinition {
  templateId: string;
  templateVersion: string;
  kind: TemplateKind;
  capabilities: readonly TemplateCapability[];
}

export interface RendererCompatibility {
  templateId: string;
  renderer: 'ActivityRenderer.tsx';
  supportedCapabilities: readonly TemplateCapability[];
  missingCapabilities: readonly TemplateCapability[];
  compatible: boolean;
}

export interface ActivityInstance {
  instanceId: string;
  templateId: string;
  kind: TemplateKind;
  curriculumModuleId: CurriculumModuleId;
  curriculumActivityId: string;
  learningObjectiveId: string;
  activityPhase: ActivityPhase;
  validationStatus: ReviewState;
  prepared: Record<string, unknown>;
}
