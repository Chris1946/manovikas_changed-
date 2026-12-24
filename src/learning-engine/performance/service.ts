import type {
  ActivityTrialRow,
  LearningSessionRow,
  PerformanceRecordInput,
  PerformanceRecordRow,
  BatchWriteResult,
  StudentBaselineRecord,
  StudentBaselineRow,
} from '../../../electron/lib/adaptiveRepositoryTypes';
import { validateCurriculum, type Catalogue } from '../curriculum';
import { convertAttempt, type AssessmentEvidence } from './attempt';
import {
  baselineSettings,
  calculateBaseline,
  type BaselineOptions,
} from './baseline';

type Result<T> = T | Promise<T>;
export interface PerformancePort {
  getSession(id: string): Result<LearningSessionRow | null>;
  getTrial(id: string): Result<ActivityTrialRow | null>;
  savePerformanceRecords(
    rows: readonly PerformanceRecordInput[],
  ): Result<BatchWriteResult>;
  getGradedWindow(
    studentId: string,
    objectiveId: string,
    limit: number,
  ): Result<PerformanceRecordRow[]>;
  getStudentBaseline(
    studentId: string,
    objectiveId: string,
  ): Result<StudentBaselineRow | null>;
  updateStudentBaseline(
    record: StudentBaselineRecord,
  ): Result<StudentBaselineRow>;
}

async function verifyLink(port: PerformancePort, x: AssessmentEvidence) {
  const [session, trial] = await Promise.all([
    port.getSession(x.sessionId),
    port.getTrial(x.trialId),
  ]);
  const meta = trial?.metadata as {
    attemptId?: string;
    questionId?: string;
    attempts?: Array<{ id?: string; attemptNumber?: number }>;
    skipped?: boolean | null;
    skippedAttemptId?: string | null;
  } | null;
  const listedAttempt = Array.isArray(meta?.attempts)
    ? meta.attempts.find(
        (a) =>
          a?.id === x.attempt.id &&
          a?.attemptNumber === x.attempt.attempt_number,
      )
    : undefined;
  // Legacy trials stored only the first attempt; newer trials list every
  // attempt so retry evidence can still be verified against its own attempt.
  const linked =
    listedAttempt !== undefined ||
    (meta?.attemptId === x.attempt.id &&
      trial?.attemptNumber === x.attempt.attempt_number);
  const multiAttempt = Array.isArray(meta?.attempts);
  const skipMatches = !multiAttempt
    ? true
    : meta?.skipped === true && meta?.skippedAttemptId === x.attempt.id;
  const retryOnSkippedTrial =
    !x.skipped &&
    trial?.status === 'CANCELLED' &&
    multiAttempt &&
    meta?.skipped === true &&
    meta?.skippedAttemptId !== x.attempt.id;
  if (
    !session ||
    session.studentId !== x.assessment.student_id ||
    session.assessmentId !== x.assessment.id ||
    !trial ||
    trial.studentId !== session.studentId ||
    trial.sessionId !== session.id ||
    trial.activityId !== x.question.activity_id ||
    !linked ||
    !meta ||
    meta.questionId !== x.question.id ||
    (trial.objectiveId !== null && trial.objectiveId !== x.objectiveId) ||
    (x.skipped
      ? (trial.status !== 'CANCELLED' && trial.status !== 'COMPLETED') ||
        !skipMatches
      : trial.status !== 'COMPLETED' && !retryOnSkippedTrial)
  )
    throw Error('Evidence does not match a closed assessment trial');
}

// One service per application serializes persistence and recomputation. Replaying
// the input repairs a failed snapshot write even if every record already exists.
export function createPerformanceService(
  port: PerformancePort,
  catalogue: Catalogue,
  options: BaselineOptions = {},
) {
  const c = structuredClone(catalogue);
  const { errors } = validateCurriculum(c);
  if (errors.length) throw Error(errors.join('\n'));
  const policy = baselineSettings(options);
  async function refresh(studentId: string, objectiveId: string) {
    const rows = await port.getGradedWindow(
      studentId,
      objectiveId,
      policy.windowSize,
    );
    const b = calculateBaseline(studentId, objectiveId, rows, policy);
    // No observations is not zero success. The stored rate column is non-null.
    if (b.successRate === null) return b;
    const prev = await port.getStudentBaseline(studentId, objectiveId);
    if (
      !prev ||
      prev.sampleSize !== b.sampleSize ||
      prev.windowSize !== b.windowSize ||
      prev.successRate !== b.successRate ||
      prev.band !== b.band ||
      JSON.stringify(prev.evidence) !== JSON.stringify(b.evidence)
    ) {
      await port.updateStudentBaseline({ ...b, successRate: b.successRate });
    }
    return b;
  }
  async function ingest(history: readonly AssessmentEvidence[]) {
    const records = new Map<
      string,
      NonNullable<ReturnType<typeof convertAttempt>>
    >();
    const groups = new Map<string, [string, string]>();
    let excluded = 0,
      duplicates = 0;
    for (const x of history) {
      const r = convertAttempt(c, x);
      if (!r) {
        excluded++;
        continue;
      }
      const prior = records.get(r.id);
      if (prior) {
        if (JSON.stringify(prior) !== JSON.stringify(r))
          throw Error('Conflicting attempts in history');
        duplicates++;
        continue;
      }
      await verifyLink(port, x);
      records.set(r.id, r);
      groups.set(JSON.stringify([r.studentId, r.objectiveId]), [
        r.studentId,
        r.objectiveId,
      ]);
    }
    const write = records.size
      ? await port.savePerformanceRecords([...records.values()])
      : { inserted: 0, skipped: 0 };
    const baselines = [];
    for (const [student, objective] of groups.values())
      baselines.push(await refresh(student, objective));
    return {
      inserted: write.inserted,
      duplicates: duplicates + write.skipped,
      excluded,
      baselines,
    };
  }
  let queue = Promise.resolve();
  function backfill(history: readonly AssessmentEvidence[]) {
    // Copy only the fields consumed here. Raw response text and durations stay out.
    const input = history.map((x) => ({
      ...x,
      assessment: { id: x.assessment.id, student_id: x.assessment.student_id },
      question: {
        id: x.question.id,
        assessment_id: x.question.assessment_id,
        activity_id: x.question.activity_id,
      },
      attempt: {
        id: x.attempt.id,
        attempt_number: x.attempt.attempt_number,
        assessment_question_id: x.attempt.assessment_question_id,
        completed_at: x.attempt.completed_at,
        is_correct: x.attempt.is_correct,
      },
      appliedDecisionIds: [...x.appliedDecisionIds],
    }));
    const result = queue.then(() => ingest(input));
    queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
  return {
    backfill,
    recordAttempt: (attempt: AssessmentEvidence) => backfill([attempt]),
  };
}
