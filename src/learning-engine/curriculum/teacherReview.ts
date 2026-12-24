import { handbookDraft, handbookReviewNotes } from './handbook';
import { OBJECTIVE_CLASSIFICATIONS } from './objectiveClassifications';

/** Read-only join for staff. Never registers an activity or changes the catalogue. */
export function teacherReviewRows(routes = OBJECTIVE_CLASSIFICATIONS) {
  const c = handbookDraft();
  const notes = handbookReviewNotes();
  if (
    routes.length !== c.objectives.length ||
    new Set(routes.map((x) => x.objectiveId)).size !== routes.length
  )
    throw Error('Incomplete or duplicate recommendations');
  return c.objectives.map((o) => {
    const a = c.activities.find((x) => x.learningObjectiveIds.includes(o.id));
    const m = c.modules.find((x) => x.moduleId === o.moduleId);
    const n = notes.find((x) => x.activityId === a?.curriculumActivityId);
    const ref = n?.references.find((x) => x.objectiveId === o.id);
    const r = routes.find((x) => x.objectiveId === o.id);
    if (
      !a ||
      !m ||
      !n ||
      !ref ||
      ref.bullet < 1 ||
      ref.bullet > n.bulletCount ||
      !r ||
      r.reviewStatus !== 'DRAFT' ||
      o.validationStatus !== 'DRAFT' ||
      a.validationStatus !== 'DRAFT' ||
      o.isActive
    )
      throw Error('Review source changed for ' + o.id);
    return {
      id: o.id,
      module: m.moduleId,
      moduleMl: m.nameMl,
      activity: a.titleMl,
      page: n.objectivePage,
      bullet: ref.bullet,
      ml: o.titleMl,
      en: o.titleEn,
      criterion: o.observableCriteria.join(' '),
      transfer: o.realWorldApplication,
      route: r.route,
      scope: r.evidences,
      reason: r.justification,
      steps: a.teachingSteps,
      materials: a.requiredMaterials,
      follow: n.followUpMl,
      family: n.familyMl,
    };
  });
}
export type ReviewRow = ReturnType<typeof teacherReviewRows>[number];
export const verdicts = ['PENDING', 'SUITABLE', 'REVISE', 'DISCUSS'] as const;
export type Response = {
  id: string;
  wording: (typeof verdicts)[number];
  method: (typeof verdicts)[number];
  evidence: (typeof verdicts)[number];
  notes: string;
};
export function readFeedback(
  input: unknown,
  version: string,
  rows: ReviewRow[],
): Response[] {
  if (
    !input ||
    typeof input !== 'object' ||
    !('version' in input) ||
    input.version !== version ||
    !('responses' in input) ||
    !Array.isArray(input.responses) ||
    input.responses.length !== rows.length
  )
    throw Error('Wrong review version or length');
  return input.responses.map((r, i) => {
    if (
      !r ||
      r.id !== rows[i].id ||
      ![r.wording, r.method, r.evidence].every((v) => verdicts.includes(v)) ||
      typeof r.notes !== 'string' ||
      r.notes.length > 2000
    )
      throw Error('Invalid review entry');
    return {
      id: r.id,
      wording: r.wording,
      method: r.method,
      evidence: r.evidence,
      notes: r.notes,
    };
  });
}
