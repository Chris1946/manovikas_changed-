import {
  CURRICULUM_MODULES,
  type CurriculumModuleId,
  type LearningObjective,
} from '../types/LearningObjective';
import type { ObjectiveId, TrialId } from '../types/Identifiers';
import type { AssistanceType } from '../types/PerformanceRecord';
import type {
  CommunicationMethod,
  AccessibilityAccommodation,
} from '../types/StudentLearningProfile';
import type { Activity } from '../../types';
export const moduleTitles = {
  1: 'ഭാഷാനൈപുണി',
  2: 'പരിസരനൈപുണി',
  3: 'ഗണിതനൈപുണി',
  4: 'സാമൂഹിക നൈപുണി',
  5: 'ആരോഗ്യ ജീവിത നൈപുണി',
  6: 'അടിസ്ഥാന തൊഴിൽ നൈപുണി',
  7: 'കലാ നൈപുണി',
  8: 'കായിക നൈപുണി',
  9: 'സാങ്കേതിക നൈപുണി',
} as const satisfies Record<CurriculumModuleId, string>;

export type ReviewState =
  | 'DRAFT'
  | 'PENDING_TEACHER_REVIEW'
  | 'APPROVED'
  | 'ARCHIVED';
export interface SourceReference {
  document: string;
  pages: readonly number[];
}
export interface CatalogueModule {
  moduleId: CurriculumModuleId;
  nameMl: string;
  nameEn: string;
  description: string;
  curriculumVersion: string;
  sourceReference: SourceReference;
  activityIds: readonly string[];
}
export interface CurriculumActivity {
  curriculumActivityId: string;
  moduleId: CurriculumModuleId;
  titleMl: string;
  titleEn: string;
  sourcePages: SourceReference;
  learningObjectiveIds: readonly ObjectiveId[];
  teachingSteps: readonly string[];
  requiredMaterials: readonly string[];
  validationStatus: ReviewState;
}
export interface ObservableSkill {
  skillId: string;
  name: string;
  description: string;
  developmentalArea: string;
  observableIndicators: readonly string[];
  validationStatus: ReviewState;
}
export const responseMethods = [
  'TAP',
  'POINT',
  'SPEECH',
  'AAC',
  'KEYBOARD',
  'GESTURE',
  'PRACTICAL_ACTION',
] as const;
export type ResponseMethod = (typeof responseMethods)[number];
export interface CatalogueObjective extends LearningObjective {
  primarySkillIds: readonly string[];
  supportingSkillIds: readonly string[];
  prerequisiteObjectiveIds: readonly ObjectiveId[];
  supportedActivityTypes: readonly string[];
  supportedResponseMethods: readonly ResponseMethod[];
  evidenceRequirements: readonly string[];
  realWorldApplication: string;
  validationStatus: ReviewState;
}
export interface ObjectiveEvidence {
  trialId: TrialId;
  objectiveId: ObjectiveId;
  observedSkillId: string;
  responseMethod: ResponseMethod;
  communicationMethod: CommunicationMethod;
  accommodations: readonly AccessibilityAccommodation[];
  answerAssistance: AssistanceType;
}
export interface ActivityObjectiveMapping {
  existingActivityId: string;
  curriculumActivityId: string;
  primaryObjectiveId: ObjectiveId;
  secondaryObjectiveIds: readonly ObjectiveId[];
  intendedSkillIds: readonly string[];
  mappingStatus: ReviewState;
  mappingSource: string;
  version: string;
  /**
   * Curriculum-specific content configuration that makes the technical
   * activity evidence this objective (Task 1B.3A). Objective compatibility
   * cannot be claimed without it.
   */
  curriculumContentId?: string;
}
export interface Catalogue {
  modules: readonly CatalogueModule[];
  skills: readonly ObservableSkill[];
  activities: readonly CurriculumActivity[];
  objectives: readonly CatalogueObjective[];
  mappings: readonly ActivityObjectiveMapping[];
  existingActivities: readonly Pick<Activity, 'id' | 'category'>[];
}

// Draft teacher-facing descriptions. No learner content or assessment scores.
const rows: [string, string, string, string][] = [
  [
    'object',
    'Object recognition',
    'Recognition',
    'Selects the named classroom object.',
  ],
  [
    'picture',
    'Picture recognition',
    'Recognition',
    'Finds the same object in a different photograph.',
  ],
  [
    'word',
    'Word recognition',
    'Language',
    'Matches a printed word to a picture without hearing the target.',
  ],
  [
    'listening',
    'Listening comprehension',
    'Language',
    'Responds to a spoken instruction.',
  ],
  [
    'vocabulary',
    'Vocabulary',
    'Language',
    'Uses a word or symbol to name an item.',
  ],
  ['sound', 'Sound association', 'Listening', 'Links a sound to its source.'],
  [
    'visual',
    'Visual discrimination',
    'Recognition',
    'Locates a difference between similar images.',
  ],
  [
    'matching',
    'Matching',
    'Reasoning',
    'Pairs items by the demonstrated feature.',
  ],
  [
    'classification',
    'Classification',
    'Reasoning',
    'Groups objects by a stated property.',
  ],
  [
    'sequence',
    'Sequencing',
    'Reasoning',
    'Orders pictures of a familiar routine.',
  ],
  [
    'count',
    'Counting',
    'Mathematics',
    'Selects the requested number of items.',
  ],
  [
    'quantity',
    'Quantity comparison',
    'Mathematics',
    'Shows which group contains more items.',
  ],
  [
    'shape',
    'Shape recognition',
    'Mathematics',
    'Finds a familiar shape in another object.',
  ],
  [
    'spatial',
    'Spatial understanding',
    'Mathematics',
    'Places an object in the requested position.',
  ],
  [
    'instructions',
    'Following instructions',
    'Daily living',
    'Carries out a requested step.',
  ],
  [
    'problem',
    'Problem solving',
    'Reasoning',
    'Chooses a workable tool for a task.',
  ],
  [
    'communication',
    'Communication',
    'Communication',
    'Expresses a choice through an available method.',
  ],
  ['turn', 'Turn taking', 'Social', 'Responds during a shared turn.'],
  ['cooperation', 'Cooperation', 'Social', 'Contributes to a shared task.'],
  [
    'choice',
    'Decision making',
    'Daily living',
    'Chooses among feasible options.',
  ],
  [
    'fine',
    'Fine motor interaction',
    'Movement',
    'Manipulates an item using an accessible grip.',
  ],
  [
    'gross',
    'Gross motor coordination',
    'Movement',
    'Performs an adapted movement sequence.',
  ],
  [
    'creative',
    'Creative expression',
    'Arts',
    'Chooses materials for an original design.',
  ],
  [
    'daily',
    'Daily living skills',
    'Daily living',
    'Completes part of a familiar routine.',
  ],
  [
    'safety',
    'Safety awareness',
    'Daily living',
    'Indicates when to ask for help in a scenario.',
  ],
  [
    'independence',
    'Functional independence',
    'Daily living',
    'Completes a familiar step without an answer cue.',
  ],
  [
    'digital',
    'Digital interaction',
    'Technology',
    'Opens the requested resource using an accessible control.',
  ],
];

export function draftCatalogue(): Catalogue {
  return {
    modules: CURRICULUM_MODULES.map(({ id: moduleId, titleEn: nameEn }) => {
      const nameMl = moduleTitles[moduleId];
      return {
        moduleId,
        nameMl,
        nameEn,
        description: nameEn + ' curriculum area',
        curriculumVersion: 'draft-1',
        activityIds: [],
        sourceReference: {
          document: 'Secondary Module word Final.pdf',
          pages: [4],
        },
      };
    }),
    skills: rows.map(([skillId, name, developmentalArea, indicator]) => ({
      skillId,
      name,
      developmentalArea,
      description: indicator,
      observableIndicators: [indicator],
      validationStatus: 'DRAFT',
    })),
    activities: [],
    objectives: [],
    mappings: [],
    existingActivities: [],
  };
}
