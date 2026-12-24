import type { StudentId } from './Identifiers';

/**
 * Communication methods describe how a student communicates.
 * They are deliberately separate from AssistanceType: a student's
 * communication method is never an assistance level or an ability judgement.
 */
export const COMMUNICATION_METHODS = [
  'VERBAL',
  'AIDED',
  'NON_VERBAL',
  'UNSPECIFIED',
] as const;

export type CommunicationMethod = (typeof COMMUNICATION_METHODS)[number];

/**
 * Accessibility accommodations are teacher-approved environment or
 * presentation supports. They are deliberately separate from AssistanceType
 * and must never be treated as academic failure.
 */
export const ACCESSIBILITY_ACCOMMODATION_TYPES = [
  'MALAYALAM_FIRST',
  'LARGE_TARGETS',
  'REDUCED_MOTION',
  'CALM_MODE',
  'NO_TIMER',
  'SINGLE_TAP_ALTERNATIVE',
  'VISUAL_DEMONSTRATION',
  'REPEATED_INSTRUCTIONS',
  'ICON_SUPPORT',
] as const;

export type AccessibilityAccommodationType =
  (typeof ACCESSIBILITY_ACCOMMODATION_TYPES)[number];

export interface AccessibilityAccommodation {
  readonly type: AccessibilityAccommodationType;
  readonly enabled: boolean;
  readonly teacherVerified: boolean;
  readonly notes?: string;
}

export const INSTRUCTION_LANGUAGES = ['ml', 'en', 'both'] as const;
export type InstructionLanguage = (typeof INSTRUCTION_LANGUAGES)[number];

export const SENSORY_PREFERENCES = [
  'LIKES',
  'DISLIKES',
  'NEUTRAL',
  'UNSPECIFIED',
] as const;
export type SensoryPreference = (typeof SENSORY_PREFERENCES)[number];

export const MOTION_PREFERENCES = ['REDUCED', 'NORMAL', 'UNSPECIFIED'] as const;
export type MotionPreference = (typeof MOTION_PREFERENCES)[number];

export interface PromptSupports {
  readonly repeatInstructions: boolean;
  readonly visualDemonstration: boolean;
}

export interface InputSupports {
  readonly largeTargets: boolean;
  readonly singleTapAlternative: boolean;
  readonly extendedResponseTime: boolean;
}

/**
 * Individual student learning preferences, maintained by teachers.
 * Defaults are supplied by engine/application settings, never inferred from
 * age, grade, section or communication method.
 */
export interface StudentLearningPreferences {
  readonly instructionLanguage: InstructionLanguage;
  /** null means inherit the application narration setting. */
  readonly narrationEnabled: boolean | null;
  readonly narrationLanguage: InstructionLanguage | null;
  readonly musicPreference: SensoryPreference;
  readonly soundPreference: SensoryPreference;
  readonly motionPreference: MotionPreference;
  readonly prefersTimerHidden: boolean;
  readonly preferredColours: readonly string[];
  readonly preferredSounds: readonly string[];
  readonly preferredPictures: readonly string[];
  readonly preferredReinforcers: readonly string[];
  readonly promptSupports: PromptSupports;
  readonly inputSupports: InputSupports;
  readonly notes?: string;
}

export interface StudentLearningProfile {
  readonly studentId: StudentId;
  readonly preferences: StudentLearningPreferences;
  readonly communicationMethod: CommunicationMethod;
  readonly accessibilityAccommodations: readonly AccessibilityAccommodation[];
  readonly teacherVerified: boolean;
  readonly updatedAt?: string;
}
