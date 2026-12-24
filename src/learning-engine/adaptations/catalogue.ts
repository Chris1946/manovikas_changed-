import {
  ADAPTATION_VARIABLES,
  validateConfigurationChange,
  validatePresentationSettings,
  type ConfigurationChange,
  type PresentationSettings,
} from '../decision/DecisionTypes';

// "enabled" supports require explicit teacher opt-in. Other changes always
// require a separately reviewed action for this particular question.
export const adjustmentCatalogue = {
  MALAYALAM_FIRST: 'enabled',
  REPEAT_INSTRUCTION: 'enabled',
  REDUCE_OPTIONS: 'review',
  INCREASE_TARGET_SIZE: 'enabled',
  SIMPLIFY_GESTURE: 'review',
  VISUAL_DEMONSTRATION: 'review',
  CHUNK_TASK: 'review',
  REDUCE_DISTRACTIONS: 'enabled',
  PROVIDE_EXTRA_TIME_OR_NO_TIMER: 'enabled',
  SHORTER_MALAYALAM: 'review',
  GUIDED_PRACTICE: 'review',
  DIFFICULTY_LEVEL: 'review',
  REDUCE_ANSWER_CUES: 'review',
  MUTE_AUDIO: 'enabled',
} as const;
export type AdjustmentName = keyof typeof adjustmentCatalogue;
export type Adjustment =
  | { type: 'INCREASE_TARGET_SIZE'; size?: 'LARGE' | 'EXTRA_LARGE' }
  | { type: 'REDUCE_OPTIONS'; variant: string }
  | { type: 'CHUNK_TASK'; size: number }
  | { type: 'DIFFICULTY_LEVEL'; level: number }
  | {
      type: Exclude<
        AdjustmentName,
        | 'INCREASE_TARGET_SIZE'
        | 'REDUCE_OPTIONS'
        | 'CHUNK_TASK'
        | 'DIFFICULTY_LEVEL'
      >;
    };
export interface AdjustmentPolicy {
  mode: 'PRACTICE' | 'ASSESSMENT';
  enabled?: readonly AdjustmentName[];
  approved?: readonly Adjustment[];
}
export function actionsForChange(change: ConfigurationChange): Adjustment[] {
  validateConfigurationChange(change);
  switch (change.variable) {
    case 'targetSize':
      return change.value === 'STANDARD'
        ? []
        : [{ type: 'INCREASE_TARGET_SIZE', size: change.value }];
    case 'dragMode':
      return change.value === 'TAP_TO_SELECT'
        ? [{ type: 'SIMPLIFY_GESTURE' }]
        : [];
    case 'instructionSupport':
      return change.value === 'STANDARD'
        ? []
        : [
            {
              type:
                change.value === 'DEMONSTRATION'
                  ? 'VISUAL_DEMONSTRATION'
                  : 'SHORTER_MALAYALAM',
            },
          ];
    case 'practiceMode':
      return change.value === 'GUIDED_PRACTICE'
        ? [{ type: 'GUIDED_PRACTICE' }]
        : [];
    case 'difficultyLevel':
      return change.value === 1
        ? []
        : [{ type: 'DIFFICULTY_LEVEL', level: change.value }];
    case 'answerCues':
      return change.value === 'REDUCED' ? [{ type: 'REDUCE_ANSWER_CUES' }] : [];
    case 'audioOutput':
      return change.value === 'MUTED' ? [{ type: 'MUTE_AUDIO' }] : [];
  }
}
export function actionsForSettings(s: PresentationSettings): Adjustment[] {
  validatePresentationSettings(s);
  if (
    s.maxApprovedDifficultyLevel !== undefined &&
    s.difficultyLevel > s.maxApprovedDifficultyLevel
  )
    throw Error('Above approved difficulty');
  return ADAPTATION_VARIABLES.flatMap((variable) =>
    actionsForChange({ variable, value: s[variable] } as ConfigurationChange),
  );
}
