import type { ObjectiveId } from './Identifiers';

/**
 * The nine curriculum modules used by Manovikas Special School.
 * Order is the module numbering from the school curriculum.
 */
export interface CurriculumModule {
  readonly id: number;
  readonly titleEn: string;
}

export const CURRICULUM_MODULES = [
  { id: 1, titleEn: 'Language development' },
  { id: 2, titleEn: 'Environmental awareness' },
  { id: 3, titleEn: 'Mathematical development' },
  { id: 4, titleEn: 'Social skills' },
  { id: 5, titleEn: 'Health and daily living' },
  { id: 6, titleEn: 'Vocational skills' },
  { id: 7, titleEn: 'Art and creativity' },
  { id: 8, titleEn: 'Physical and motor development' },
  { id: 9, titleEn: 'Technological skills' },
] as const satisfies readonly CurriculumModule[];

export type CurriculumModuleId = (typeof CURRICULUM_MODULES)[number]['id'];

/**
 * A specific, observable curriculum learning objective.
 * Multiple activities may practise or demonstrate the same objective.
 */
export interface LearningObjective {
  readonly id: ObjectiveId;
  readonly moduleId: CurriculumModuleId;
  readonly titleEn: string;
  readonly titleMl: string;
  readonly description: string;
  readonly observableCriteria: readonly string[];
  readonly orderIndex: number;
  readonly isActive: boolean;
}
