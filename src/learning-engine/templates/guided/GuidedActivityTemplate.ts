import type { AssistanceType } from '../../types/PerformanceRecord';
import type {
  GuidedActivityConfiguration,
  TemplateCapability,
} from '../ActivityTemplate';

/** Capabilities declared by the guided activity template. */
export const GUIDED_CAPABILITIES: readonly TemplateCapability[] = [
  'GUIDED_STEPS',
  'MATERIALS_LIST',
  'NARRATION',
  'TEACHER_DEMONSTRATION',
  'TEACHER_OBSERVATION',
  'ASSISTANCE_RECORDING',
  'SKIP',
  'PAUSE',
  'REPEAT',
  'IMAGE_ITEMS',
];

export interface GuidedProgress {
  currentStepIndex: number;
  completedStepIds: readonly string[];
  skippedStepIds: readonly string[];
  paused: boolean;
  repeats: number;
}

export type GuidedAction = 'NEXT' | 'SKIP' | 'PAUSE' | 'RESUME' | 'REPEAT' | 'RESET';

export interface TeacherObservation {
  stepId: string;
  assistance: AssistanceType;
  /** Recorded by a teacher; never inferred from digital completion. */
  independent: boolean;
}

export interface GuidedEvidenceStatus {
  digitalStepsCompleted: number;
  teacherObservations: number;
  /** null until a teacher records an observation. */
  independentCompletion: boolean | null;
  realWorldEvidence: 'PENDING_TEACHER_OBSERVATION' | 'RECORDED';
}

export function createGuidedProgress(
  config: GuidedActivityConfiguration,
): GuidedProgress {
  return {
    currentStepIndex: 0,
    completedStepIds: [],
    skippedStepIds: [],
    paused: false,
    repeats: 0,
  };
}

/**
 * Advances the guided session. Completing every digital instruction does
 * not establish independence: independence is only recorded through
 * recordTeacherObservation.
 */
export function advanceGuided(
  config: GuidedActivityConfiguration,
  progress: GuidedProgress,
  action: GuidedAction,
): GuidedProgress {
  if (action === 'RESET') return createGuidedProgress(config);
  if (action === 'PAUSE') return { ...progress, paused: true };
  if (action === 'RESUME') return { ...progress, paused: false };
  if (action === 'REPEAT') return { ...progress, repeats: progress.repeats + 1 };
  if (progress.paused) return progress;
  const step = config.steps[progress.currentStepIndex];
  if (!step) return progress;
  if (action === 'SKIP') {
    if (!config.allowSkip) return progress;
    return {
      ...progress,
      skippedStepIds: [...progress.skippedStepIds, step.stepId],
      currentStepIndex: progress.currentStepIndex + 1,
    };
  }
  return {
    ...progress,
    completedStepIds: [...progress.completedStepIds, step.stepId],
    currentStepIndex: progress.currentStepIndex + 1,
  };
}

export function recordTeacherObservation(
  config: GuidedActivityConfiguration,
  observations: readonly TeacherObservation[],
  observation: TeacherObservation,
): TeacherObservation[] {
  if (!config.steps.some((s) => s.stepId === observation.stepId)) {
    throw new Error(`Unknown guided step: ${observation.stepId}`);
  }
  return [...observations, observation];
}

/**
 * Independent completion is derived only from teacher observations.
 * Completing digital instructions leaves it null.
 */
export function getGuidedEvidenceStatus(
  progress: GuidedProgress,
  observations: readonly TeacherObservation[],
): GuidedEvidenceStatus {
  const independentCompletion =
    observations.length === 0
      ? null
      : observations.every((o) => o.independent);
  return {
    digitalStepsCompleted: progress.completedStepIds.length,
    teacherObservations: observations.length,
    independentCompletion,
    realWorldEvidence:
      observations.length === 0 ? 'PENDING_TEACHER_OBSERVATION' : 'RECORDED',
  };
}
