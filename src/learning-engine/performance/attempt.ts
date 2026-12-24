import { v5 as stableId } from 'uuid';
import type { Attempt, AssessmentQuestion, Assessment } from '../../types';
import type {
  AssistanceType,
  ResponseClassification,
} from '../types/PerformanceRecord';
import { PerformanceTracker } from '../tracking/PerformanceTracker';
import type { Catalogue } from '../curriculum/catalogue';
import { canonicalTime } from './baseline';

/** Explicit attempt-specific evidence. A level's final status must never relabel earlier retries. */
export interface AssessmentEvidence {
  assessment: Pick<Assessment, 'id' | 'student_id'>;
  question: Pick<AssessmentQuestion, 'id' | 'assessment_id' | 'activity_id'>;
  attempt: Pick<
    Attempt,
    | 'id'
    | 'assessment_question_id'
    | 'attempt_number'
    | 'completed_at'
    | 'is_correct'
    | 'duration_ms'
  >;
  sessionId: string;
  trialId: string;
  objectiveId: string;
  curriculumContentId: string;
  mappingVersion: string;
  scope: 'OBJECTIVE_ASSESSMENT' | 'SKILL_PRACTICE' | 'TEACHER_OBSERVATION';
  skipped: boolean;
  assistanceType: AssistanceType;
  assistanceRequested: boolean;
  responseClassification?: ResponseClassification;
  appliedDecisionIds: readonly string[];
}
export function canUseAttempt(c: Catalogue, x: AssessmentEvidence) {
  if (
    x.scope !== 'OBJECTIVE_ASSESSMENT' ||
    !x.curriculumContentId?.trim() ||
    !x.mappingVersion?.trim() ||
    !x.objectiveId?.trim()
  )
    return false;
  const o = c.objectives.find((o) => o.id === x.objectiveId);
  if (!o?.isActive || o.validationStatus !== 'APPROVED') return false;
  return c.mappings.some(
    (m) =>
      m.mappingStatus === 'APPROVED' &&
      m.existingActivityId === x.question.activity_id &&
      m.version === x.mappingVersion &&
      m.primaryObjectiveId === o.id &&
      m.curriculumContentId === x.curriculumContentId &&
      c.activities.some(
        (a) =>
          a.curriculumActivityId === m.curriculumActivityId &&
          a.validationStatus === 'APPROVED' &&
          a.learningObjectiveIds.includes(o.id),
      ),
  );
}
export function convertAttempt(c: Catalogue, x: AssessmentEvidence) {
  if (!canUseAttempt(c, x)) return null;
  const {
    assessment: a,
    question: q,
    attempt: t,
    objectiveId,
    sessionId,
    trialId,
  } = x;
  if (
    ![a.student_id, a.id, q.id, t.id, sessionId, trialId].every(
      (id) => typeof id === 'string' && id.trim(),
    ) ||
    q.assessment_id !== a.id ||
    t.assessment_question_id !== q.id
  )
    throw Error('Attempt linkage mismatch');
  if (!t.completed_at) return null;
  if (
    !Number.isSafeInteger(t.attempt_number) ||
    t.attempt_number < 1 ||
    typeof x.skipped !== 'boolean' ||
    typeof x.assistanceRequested !== 'boolean' ||
    !x.assistanceType
  )
    throw Error('Invalid attempt metadata');
  if (t.is_correct != null && t.is_correct !== 0 && t.is_correct !== 1)
    throw Error('Unknown grade');
  if (
    !Array.isArray(x.appliedDecisionIds) ||
    x.appliedDecisionIds.some((id) => typeof id !== 'string' || !id.trim())
  )
    throw Error('Invalid decision reference');
  const recordedAt = canonicalTime(t.completed_at);
  // The same original attempt can be reopened under a different capture session.
  const key = stableId(
    JSON.stringify(['manovikas-attempt-v1', a.student_id, objectiveId, t.id]),
    stableId.URL,
  );
  const tracker = new PerformanceTracker({
    context: { studentId: a.student_id, sessionId, trialId, objectiveId },
    dependencies: { generateRecordId: () => key, utcNow: () => recordedAt },
  });
  tracker.beginAttempt(t.attempt_number);
  const record = tracker.recordOutcome({
    outcome: x.skipped
      ? 'SKIPPED'
      : t.is_correct == null
        ? 'UNGRADED'
        : t.is_correct === 1
          ? 'CORRECT'
          : 'INCORRECT',
    assistanceType: x.assistanceType,
    assistanceRequested: x.assistanceRequested,
    responseClassification: x.responseClassification,
    adaptationDecisionIds: [...new Set(x.appliedDecisionIds)],
  });
  return { ...record, dedupeKey: key };
}
