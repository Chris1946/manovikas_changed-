import type { LearningSessionRow } from '../../../electron/lib/adaptiveRepositoryTypes';
export type Support = 'two' | 'clue' | 'slow';
export const reasons: Record<Support, string> = {
  two: 'One incorrect selection. Remove that option for the retry.',
  clue: 'Two unsuccessful attempts on this step. Model the answer or first sequence item.',
  slow: 'Two replay requests on this step. Offer slower local narration.',
};
export type Outcome = {
  step: string;
  result: string;
  supports: Support[];
  replays: number;
  ms: number;
  choices: number;
};
export function retrySupport(
  errors: number,
  choices: number,
  hasClue: boolean,
): Support | undefined {
  if (errors >= 2 && !hasClue) return 'clue';
  if (errors === 1 && choices > 2) return 'two';
}
export function replaySpeed(count: number, adaptive: boolean, slow: boolean) {
  return slow || (adaptive && count >= 2) ? 0.75 : 0.9;
}
type History = Pick<
  LearningSessionRow,
  'studentId' | 'activityIds' | 'mode' | 'state' | 'resumeState' | 'startedAt'
>;
function entries(row: History): Outcome[] {
  const data = row.resumeState as { version?: number; entries?: unknown };
  if (data?.version !== 2 || !Array.isArray(data.entries)) return [];
  return data.entries.filter(
    (v): v is Outcome =>
      v &&
      Array.isArray(v.supports) &&
      ['Question 1', 'Question 2', 'Sequence'].includes(v.step) &&
      ['Correct', 'Retry', 'Skipped'].includes(v.result) &&
      Number.isFinite(v.ms) &&
      v.ms >= 0 &&
      Number.isInteger(v.replays) &&
      v.replays >= 0,
  );
}
// History is bounded by lesson and learner. No gaze, speech ability, timing or diagnosis enters the decision.
export function recommend(rows: History[], student: string, lesson: string) {
  const sessions = rows
    .filter(
      (s) =>
        student &&
        s.studentId === student &&
        s.activityIds.includes(lesson) &&
        s.mode === 'HANDBOOK_PRACTICE' &&
        s.state === 'COMPLETED',
    )
    .sort((a, b) => (b.startedAt ?? '').localeCompare(a.startedAt ?? ''))
    .map(entries)
    .filter((es) => es.some((e) => e.result !== 'Skipped'))
    .slice(0, 5);
  const recent = sessions.slice(0, 2);
  const twoHelped = recent.filter((es) =>
    es.some(
      (e) =>
        e.result === 'Correct' &&
        e.supports.includes('two') &&
        !e.supports.includes('clue') &&
        e.choices === 2,
    ),
  ).length;
  const replayed = recent.filter((es) =>
    es.some((e) => e.result !== 'Skipped' && e.replays >= 2),
  ).length;
  const ready =
    recent.length === 2 &&
    recent.every((es) =>
      ['Question 1', 'Question 2'].every((step) => {
        const first = es.find((e) => e.step === step);
        return (
          first?.result === 'Correct' &&
          first.choices === 2 &&
          !first.supports.includes('clue') &&
          !first.supports.includes('two')
        );
      }),
    );
  const scored = sessions.flat().filter((e) => e.result !== 'Skipped');
  const times = scored.map((e) => e.ms).sort((a, b) => a - b);
  const mid = Math.floor(times.length / 2);
  return {
    sessions: sessions.length,
    twoHelped,
    replayed,
    choices: ready ? 3 : twoHelped === 2 ? 2 : undefined,
    slow: replayed === 2,
    medianMs: times.length
      ? (times[mid] + times[times.length - 1 - mid]) / 2
      : null,
    stats: (['two', 'clue', 'slow'] as Support[])
      .map((key) => {
        const trials = scored.filter((e) => e.supports.includes(key));
        return {
          key,
          attempts: trials.length,
          correct: trials.filter((e) => e.result === 'Correct').length,
        };
      })
      .filter((t) => t.attempts),
  };
}
