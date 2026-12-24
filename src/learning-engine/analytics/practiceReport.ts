import type { LearningSessionRow } from '../../../electron/lib/adaptiveRepositoryTypes';
import { handbookDraft } from '../curriculum/handbook';
import rows from '../curriculum/handbook.json';
import { recommend } from '../adaptations/practiceSupport';
export const catalogue = handbookDraft();
const goals = new Map(
  catalogue.objectives.map((o) => [String(o.id), o.titleEn]),
);
type Step = {
  step: string;
  result: string;
  assisted?: boolean;
  ms?: number;
  replays?: number;
  supports?: string[];
};
export function practiceReport(
  history: LearningSessionRow[],
  student: string,
  from = 0,
  moduleId = 0,
) {
  const sessions = history
    .filter(
      (s) =>
        s.studentId === student &&
        s.mode === 'HANDBOOK_PRACTICE' &&
        s.state === 'COMPLETED' &&
        Date.parse(s.startedAt ?? s.createdAt) >= from,
    )
    .sort(
      (a, b) =>
        Date.parse(b.startedAt ?? b.createdAt) -
        Date.parse(a.startedAt ?? a.createdAt),
    );
  const lessons = rows.filter((r) => !moduleId || r.moduleId === moduleId);
  const runs = sessions.flatMap((s) => {
    const lesson = lessons.find((r) => r.id === s.activityIds[0]);
    if (!lesson) return [];
    const raw = (s.resumeState as { entries?: unknown } | null)?.entries;
    const entries: Step[] = Array.isArray(raw)
      ? raw.filter(
          (e) =>
            e && typeof e.step === 'string' && typeof e.result === 'string',
        )
      : [];
    const graded = entries.filter(
      (e) =>
        ['Question 1', 'Question 2', 'Sequence'].includes(e.step) &&
        ['Correct', 'Retry'].includes(e.result),
    );
    const first = graded.filter(
      (e, i) => graded.findIndex((v) => v.step === e.step) === i,
    );
    const observations = entries
      .filter(
        (e) =>
          e.step.startsWith(lesson.id + '-') &&
          goals.has(e.step) &&
          ['Independent', 'With support', 'Try later'].includes(e.result),
      )
      .map((e) => ({ id: e.step, name: goals.get(e.step)!, result: e.result }));
    return [
      {
        id: s.id,
        lesson,
        at: s.startedAt ?? s.createdAt,
        correct: first.filter((e) => e.result === 'Correct').length,
        total: first.length,
        graded,
        observations,
        entries,
        activity: entries.some((e) => e.result === 'Practised'),
      },
    ];
  });
  const observations = runs.flatMap((s) => s.observations);
  const latest = [
    ...new Map([...observations].reverse().map((o) => [o.id, o])).values(),
  ].reverse();
  const attempts = runs.flatMap((s) => s.graded);
  const recent = runs
    .filter((s, i) => runs.findIndex((x) => x.lesson.id === s.lesson.id) === i)
    .map((run) => ({
      ...run,
      plan: recommend(sessions, student, run.lesson.id),
    }));
  const ms = attempts
    .flatMap((e) =>
      typeof e.ms === 'number' && Number.isFinite(e.ms) && e.ms >= 0
        ? [e.ms]
        : [],
    )
    .sort((a, b) => a - b);
  return {
    runs,
    latest,
    recent,
    lessons,
    attempts,
    first: runs.reduce((sum, r) => sum + r.correct, 0),
    total: runs.reduce((sum, r) => sum + r.total, 0),
    retries: attempts.filter((e) => e.result === 'Retry').length,
    replays: attempts.reduce(
      (sum, e) =>
        sum + (typeof e.replays === 'number' && e.replays >= 0 ? e.replays : 0),
      0,
    ),
    median: ms.length
      ? (ms[Math.floor(ms.length / 2)] + ms[Math.floor((ms.length - 1) / 2)]) /
        2000
      : null,
  };
}
