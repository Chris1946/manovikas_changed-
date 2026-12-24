import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBaseline,
  convertAttempt,
  createPerformanceService,
  backfillAssessment,
  type AssessmentEvidence,
  type Sample,
  type EvidenceLink,
} from '../performance';
import { handbookDraft, type Catalogue } from '../curriculum';
import {
  openMemoryDb,
  createMemoryDbState,
  createSyntheticStudent,
} from './helpers/adaptiveTestDb';
import type { Attempt } from '../../types';

const time = (i: number) =>
  new Date(Date.UTC(2026, 10, 1, 10, i)).toISOString();
const sample = (n: number, correct = true): Sample => ({
  studentId: 's',
  objectiveId: 'o',
  id: 'r' + n,
  outcome: correct ? 'CORRECT' : 'INCORRECT',
  recordedAt: time(n),
  assistanceType: 'NONE',
  assistanceRequested: false,
});
const calc = (rows: Sample[]) => calculateBaseline('s', 'o', rows);
test('baseline distinguishes missing, insufficient and zero success', () => {
  assert.equal(calc([]).successRate, null);
  assert.equal(calc([sample(1), sample(2)]).band, 'insufficient_data');
  const b = calc([1, 2, 3].map((i) => sample(i, false)));
  assert.equal(b.successRate, 0);
  assert.equal(b.band, 'emerging');
});
test('eligible rolling window ignores skipped, ungraded, accessibility and unrelated evidence before limiting', () => {
  const graded = [1, 2, 3, 4, 5, 6].map((i) => sample(i, i !== 1));
  const b = calc([
    ...graded,
    { ...sample(7, false), outcome: 'SKIPPED' },
    { ...sample(8), outcome: 'UNGRADED' },
    { ...sample(9, false), responseClassification: 'MISSED_TAP' },
    { ...sample(10, false), responseClassification: 'ACCESSIBILITY_FAILURE' },
    { ...sample(11, false), studentId: 'other' },
    { ...sample(12, false), objectiveId: 'other' },
  ]);
  assert.deepEqual(b.evidence.recordIds, ['r2', 'r3', 'r4', 'r5', 'r6']);
  assert.equal(b.band, 'secure');
});
test('newer results affect the band, preserving the unweighted reporting rate', () => {
  const a = calc([sample(1, false), sample(2), sample(3)]);
  const b = calc([sample(1), sample(2), sample(3, false)]);
  assert.equal(a.successRate, 2 / 3);
  assert.equal(b.successRate, a.successRate);
  assert.equal(a.evidence.weightedRate, 5 / 6);
  assert.equal(b.evidence.weightedRate, 0.5);
  assert.equal(a.band, 'secure');
  assert.equal(b.band, 'developing');
});
test('support and duration never lower success or change the band', () => {
  const rows = [1, 2, 3].map((i) => sample(i));
  const supported = rows.map((r, i) => ({
    ...r,
    duration_ms: 500000 * i,
    assistanceType: 'DIRECT_ASSISTANCE',
    assistanceRequested: true,
  }));
  assert.equal(calc(supported).band, calc(rows).band);
  assert.equal(calc(supported).evidence.assistedCount, 3);
  assert.equal(calc(supported).evidence.helpRequestedCount, 3);
});
test('equal weighting and threshold boundaries are configurable', () => {
  const rows = [1, 2, 3, 4, 5].map((i) => sample(i, i <= 2));
  assert.equal(
    calculateBaseline('s', 'o', rows, { weighting: 'equal' }).band,
    'developing',
  );
  assert.equal(
    calculateBaseline('s', 'o', rows, {
      weighting: 'equal',
      developingBelow: 0.4,
      emergingBelow: 0.1,
    }).band,
    'secure',
  );
  for (const config of [
    { windowSize: 0 },
    { minSampleSize: 6 },
    { minSampleSize: 0 },
    { emergingBelow: 0.8 },
    { developingBelow: NaN },
  ])
    assert.throws(() => calculateBaseline('s', 'o', rows, config));
});
test('same-time ordering, duplicate handling, malformed timestamps and conflicting IDs', () => {
  const rows = [1, 2, 3].map((i) => ({ ...sample(i), recordedAt: time(2) }));
  assert.deepEqual(calc(rows), calc([...rows, rows[0]].reverse()));
  assert.throws(() => calc([...rows, { ...rows[0], outcome: 'INCORRECT' }]));
  assert.throws(() => calc([{ ...sample(1), recordedAt: 'bad' }]));
});
function reviewed(): Catalogue {
  const c = handbookDraft();
  const o = { ...c.objectives[0], isActive: true },
    a = c.activities[0];
  o.validationStatus = 'APPROVED';
  o.supportedActivityTypes = ['Picture Matching & Identification'];
  a.validationStatus = 'APPROVED';
  for (const s of c.skills)
    if (o.primarySkillIds.includes(s.skillId)) s.validationStatus = 'APPROVED';
  return {
    ...c,
    objectives: [o, ...c.objectives.slice(1)],
    existingActivities: [
      { id: 'builtin-pic-match', category: o.supportedActivityTypes[0] },
    ],
    mappings: [
      {
        existingActivityId: 'builtin-pic-match',
        curriculumActivityId: a.curriculumActivityId,
        primaryObjectiveId: o.id,
        secondaryObjectiveIds: [],
        intendedSkillIds: o.primarySkillIds,
        mappingStatus: 'APPROVED',
        mappingSource: 'synthetic test only',
        version: '1',
        curriculumContentId: 'fixture',
      },
    ],
  };
}
function evidence(): AssessmentEvidence {
  return {
    assessment: { id: 'a', student_id: 's' },
    question: { id: 'q', assessment_id: 'a', activity_id: 'builtin-pic-match' },
    attempt: {
      id: 'att',
      assessment_question_id: 'q',
      attempt_number: 1,
      completed_at: time(1),
      is_correct: 1,
    },
    sessionId: 'sess',
    trialId: 't',
    objectiveId: reviewed().objectives[0].id,
    curriculumContentId: 'fixture',
    mappingVersion: '1',
    scope: 'OBJECTIVE_ASSESSMENT',
    skipped: false,
    assistanceType: 'VERBAL_PROMPT',
    assistanceRequested: true,
    appliedDecisionIds: ['d', 'd'],
  };
}
test('unmapped, draft, inactive, practice-only, unmatched content and unfinished attempts cannot contribute', () => {
  const c = reviewed(),
    x = evidence();
  assert.equal(convertAttempt(handbookDraft(), x), null);
  for (const patch of [
    { scope: 'SKILL_PRACTICE' as const },
    { scope: 'TEACHER_OBSERVATION' as const },
    { mappingVersion: '2' },
    { curriculumContentId: 'other' },
    { attempt: { ...x.attempt, completed_at: undefined } },
  ])
    assert.equal(convertAttempt(c, { ...x, ...patch }), null);
  c.mappings[0].mappingStatus = 'DRAFT';
  assert.equal(convertAttempt(c, x), null);
  c.mappings[0].mappingStatus = 'APPROVED';
  assert.equal(
    convertAttempt(
      { ...c, objectives: [{ ...c.objectives[0], isActive: false }] },
      x,
    ),
    null,
  );
});
test('conversion retains support and decision IDs independently of grade and duration', () => {
  const c = reviewed(),
    x = evidence(),
    r = convertAttempt(c, x)!;
  assert.equal(r.isFirstAttempt, true);
  assert.equal(r.assistanceType, 'VERBAL_PROMPT');
  assert.deepEqual(r.adaptationDecisionIds, ['d']);
  assert.equal(r.outcome, 'CORRECT');
  assert.ok(r.assistanceRequested);
  assert.deepEqual(
    convertAttempt(c, { ...x, attempt: { ...x.attempt, duration_ms: 99999 } }),
    r,
  );
  assert.equal(convertAttempt(c, { ...x, skipped: true })?.outcome, 'SKIPPED');
  const retry = convertAttempt(c, {
    ...x,
    attempt: { ...x.attempt, attempt_number: 2, is_correct: null },
  });
  assert.equal(retry?.isFirstAttempt, false);
  assert.equal(retry?.outcome, 'UNGRADED');
  assert.throws(() =>
    convertAttempt(c, { ...x, attempt: { ...x.attempt, is_correct: 3 } }),
  );
});
async function fixture() {
  const state = createMemoryDbState(),
    db = await openMemoryDb(state),
    repo = db.getAdaptiveRepository(),
    c = reviewed(),
    base = evidence();
  createSyntheticStudent(db, 's');
  db.createAssessment({
    id: 'a',
    student_id: 's',
    question_set_id: 'set',
    folder_name: 'test',
    folder_path: '/test',
    status: 'in_progress',
  });
  const questionId = db.createAssessmentQuestion({
    assessment_id: 'a',
    question_number: 1,
    activity_id: base.question.activity_id,
    folder_path: '/test/q',
  });
  repo.saveSession({
    id: 'sess',
    studentId: 's',
    assessmentId: 'a',
    mode: 'RUNNER',
    state: 'COMPLETED',
  });
  const links: EvidenceLink[] = [];
  for (let n = 1; n <= 7; n++) {
    const a = db.startAttempt({
      assessment_question_id: questionId,
      started_at: time(n - 1),
    }) as Attempt;
    db.completeAttempt({
      attempt_id: a.id,
      assessment_question_id: questionId,
      completed_at: time(n),
      duration_ms: n * 1000,
      response_text: 'private response',
      is_correct: n === 5 ? undefined : n !== 1,
    });
    const skipped = n === 6;
    repo.saveTrial({
      id: 't' + n,
      sessionId: 'sess',
      studentId: 's',
      activityId: base.question.activity_id,
      phase: 'ASSESSMENT',
      status: skipped ? 'CANCELLED' : 'COMPLETED',
      startedAt: time(n - 1),
      endedAt: time(n),
      attemptNumber: n,
      metadata: { attemptId: a.id, questionId },
    });
    links.push({
      questionId,
      attemptId: a.id,
      trialId: 't' + n,
      sessionId: 'sess',
      mappingVersion: '1',
      objectiveId: base.objectiveId,
      curriculumContentId: 'fixture',
      scope: 'OBJECTIVE_ASSESSMENT',
      assistanceType: 'VISUAL_PROMPT',
      assistanceRequested: true,
      appliedDecisionIds: [],
      skipped,
      responseClassification: n === 7 ? 'ACCESSIBILITY_FAILURE' : 'ANSWER',
    });
  }
  const source = {
    assessments: {
      get: (id: string) => db.getAssessment(id),
      getQuestions: (id: string) => db.getAssessmentQuestions(id),
    },
    attempts: { list: (id: string) => db.listAttempts(id) },
  };
  return {
    state,
    db,
    repo,
    c,
    links,
    source,
    service: createPerformanceService(repo, c),
    objective: base.objectiveId,
  };
}
test('synthetic backfill is idempotent across restart, filtered before LIMIT and leaves original assessment unchanged', async () => {
  const { state, db, repo, c, links, source, service, objective } =
    await fixture();
  const before = db.getAssessmentReportData('a');
  const first = await backfillAssessment(service, source, 'a', [
    ...links,
    links[0],
  ]);
  assert.equal(first.inserted, 7);
  assert.equal(first.duplicates, 1);
  const snap = repo.getStudentBaseline('s', objective)!;
  assert.equal(snap.sampleSize, 4);
  assert.equal(snap.successRate, 0.75);
  assert.equal(snap.band, 'secure');
  assert.deepEqual(
    repo.getGradedWindow('s', objective, 3).map((x) => x.attemptNumber),
    [4, 3, 2],
  );
  assert.equal(repo.getGradedWindow('other', objective, 3).length, 0);
  assert.throws(() => repo.getGradedWindow('s', objective, 0));
  assert.equal(
    repo.getObjectiveHistory('s', objective).performanceRecords.length,
    7,
  );
  assert.doesNotMatch(JSON.stringify(snap), /private response|duration/);
  assert.deepEqual(db.getAssessmentReportData('a'), before);
  const again = (await openMemoryDb(state)).getAdaptiveRepository();
  const result = await backfillAssessment(
    createPerformanceService(again, c),
    source,
    'a',
    [...links].reverse(),
  );
  assert.equal(result.inserted, 0);
  assert.equal(result.duplicates, 7);
  assert.deepEqual(again.getStudentBaseline('s', objective), snap);
});
test('unmapped history and mismatched trial IDs cause no writes', async () => {
  const { repo, source, links, objective, service } = await fixture();
  const empty = await backfillAssessment(
    createPerformanceService(repo, handbookDraft()),
    source,
    'a',
    links,
  );
  assert.equal(empty.excluded, 7);
  await assert.rejects(
    backfillAssessment(service, source, 'a', [
      links[0],
      { ...links[1], trialId: 't3' },
    ]),
    /closed assessment trial/,
  );
  assert.equal(repo.getStudentBaseline('s', objective), null);
  assert.equal(
    repo.getObjectiveHistory('s', objective).performanceRecords.length,
    0,
  );
});
test('concurrent intake, minimum evidence and skipped-only history', async () => {
  const { repo, source, links, objective, service } = await fixture();
  const result = await backfillAssessment(service, source, 'a', links.slice(4));
  assert.equal(result.baselines[0].successRate, null);
  assert.equal(repo.getStudentBaseline('s', objective), null);
  await backfillAssessment(service, source, 'a', [links[0]]);
  assert.equal(
    repo.getStudentBaseline('s', objective)?.band,
    'insufficient_data',
  );
  await Promise.all(
    links.slice(1, 4).map((x) => backfillAssessment(service, source, 'a', [x])),
  );
  assert.equal(repo.getStudentBaseline('s', objective)?.sampleSize, 4);
});

test('replaying after an interrupted snapshot repairs the baseline without duplicate records', async () => {
  const { repo, source, links, objective, c } = await fixture();
  const original = repo.updateStudentBaseline.bind(repo);
  let fail = true;
  repo.updateStudentBaseline = (r) => {
    if (fail) {
      fail = false;
      throw Error('synthetic interruption');
    }
    return original(r);
  };
  const service = createPerformanceService(repo, c);
  await assert.rejects(
    backfillAssessment(service, source, 'a', links),
    /synthetic interruption/,
  );
  assert.equal(repo.getStudentBaseline('s', objective), null);
  const replay = await backfillAssessment(service, source, 'a', links);
  assert.equal(replay.inserted, 0);
  assert.equal(replay.duplicates, 7);
  assert.equal(repo.getStudentBaseline('s', objective)?.sampleSize, 4);
});
