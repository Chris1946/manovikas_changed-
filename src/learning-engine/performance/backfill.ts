import type { Assessment, AssessmentQuestion, Attempt } from '../../types';
import type { AssessmentEvidence } from './attempt';
import type { createPerformanceService } from './service';
type Read<T> = T | Promise<T>;
interface HistorySource {
  assessments: {
    get(id: string): Read<Assessment | null>;
    getQuestions(id: string): Read<readonly AssessmentQuestion[]>;
  };
  attempts: { list(id: string): Read<readonly Attempt[]> };
}
export type EvidenceLink = Omit<
  AssessmentEvidence,
  'assessment' | 'question' | 'attempt'
> & { questionId: string; attemptId: string };
// Explicit links only. Never infer a mapping or assistance from the question title,
// final question status, time taken, teacher notes or communication preferences.
export async function backfillAssessment(
  service: ReturnType<typeof createPerformanceService>,
  source: HistorySource,
  assessmentId: string,
  links: readonly EvidenceLink[],
) {
  const a = await source.assessments.get(assessmentId);
  if (!a || a.id !== assessmentId) throw Error('Unknown assessment');
  const questions = await source.assessments.getQuestions(assessmentId);
  const cache = new Map<string, readonly Attempt[]>();
  const history: AssessmentEvidence[] = [];
  for (const link of links) {
    const q = questions.find(
      (q) => q.id === link.questionId && q.assessment_id === assessmentId,
    );
    if (!q) throw Error('Question does not belong to assessment');
    if (!cache.has(q.id)) cache.set(q.id, await source.attempts.list(q.id));
    const t = cache
      .get(q.id)
      ?.find(
        (t) => t.id === link.attemptId && t.assessment_question_id === q.id,
      );
    if (!t) throw Error('Attempt does not belong to question');
    history.push({
      ...link,
      assessment: { id: a.id, student_id: a.student_id },
      question: {
        id: q.id,
        assessment_id: q.assessment_id,
        activity_id: q.activity_id,
      },
      attempt: {
        id: t.id,
        assessment_question_id: q.id,
        attempt_number: t.attempt_number,
        completed_at: t.completed_at,
        is_correct: t.is_correct,
      },
    });
  }
  return service.backfill(history);
}
