import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMemoryDbState,
  openMemoryDb,
  createSyntheticStudent,
  seedSession,
} from './helpers/adaptiveTestDb';
import { teacherResearch } from '../../../electron/lib/teacherResearch';
import { practiceReport } from '../analytics/practiceReport';
async function setup() {
  const db = await openMemoryDb(createMemoryDbState());
  await db.setup({teacherPassword:'demo-teacher-pass',adminPassword:'demo-admin-pass'});
  const repo = db.getAdaptiveRepository();
  const studentId = 'PRIVATE-LEARNER';
  createSyntheticStudent(db, studentId, 'Hidden Name');
  createSyntheticStudent(db, 'SECOND');
  const username = 'admin',
    password = 'demo-admin-pass';
  const opts = {
    authorizedBy: (await db.loginTeacher(username, password))!.id,
    studentIds: [studentId],
    consentConfirmed: true,
    username,
    password,
  };
  const grant = {
    studentId,
    consentType: 'RESEARCH_EXPORT',
    granted: true,
    grantedAt: '2020-01-01T00:00:00.000Z',
  };
  return { db, repo, studentId, grant, opts };
}
test('the newest permission record wins on withdrawal, expiration and same-time changes', async () => {
  const { db, repo, opts, studentId, grant } = await setup();
  seedSession(db, { studentId, sessionId: 'Hidden Session' });
  const file = () => teacherResearch(db, opts, 'csv');
  await assert.rejects(file);
  repo.saveConsentRecord(grant);
  assert.ok((await file()).includes('sessions'));
  repo.saveConsentRecord({ ...grant, granted: false });
  await assert.rejects(file);
  assert.equal(repo.hasResearchConsent(studentId), false);
  assert.deepEqual(repo.listConsentedStudentIds(), []);
  repo.saveConsentRecord({ ...grant, expiresAt: '2021-02-01T00:00:00Z' });
  await assert.rejects(file);
  repo.saveConsentRecord({ ...grant, grantedAt: '2099-01-01T00:00:00Z' });
  await assert.rejects(file);
});
test('admin download rejects invalid authorisation and broad scopes', async () => {
  const { db, repo, opts, studentId, grant } = await setup();
  repo.saveConsentRecord(grant);
  seedSession(db, { studentId, sessionId: 'one' });
  for (const patch of [
    { studentIds: [] },
    { studentIds: [studentId, 'SECOND'] },
    { password: 'incorrect' },
    { authorizedBy: 'other' },
    { consentConfirmed: false },
    { includeStudentIds: true },
    { includeFreeText: true },
  ]) {
    await assert.rejects(() => teacherResearch(db, { ...opts, ...patch }, 'json'));
  }
});
test('shared research projection excludes raw IDs, free text and formula strings and preserves links', async () => {
  const { db, repo, opts, studentId, grant } = await setup();
  const sessionId = 'Hidden Session',
    trialId = 'Hidden Trial',
    objectiveId = 'Hidden Objective';
  const at = '2022-01-01T00:00:00Z';
  repo.saveConsentRecord(grant);
  seedSession(db, { studentId, sessionId });
  seedSession(db, { studentId: 'SECOND', sessionId: 'Hidden second' });
  repo.saveTrial({
    studentId,
    sessionId,
    id: trialId,
    objectiveId,
    phase: 'GUIDED_PRACTICE',
    startedAt: at,
    status: 'COMPLETED',
  });
  repo.saveInteractionEvents([
    {
      studentId,
      sessionId,
      trialId,
      eventType: 'PRACTICE_RESPONSE',
      payload: {
        name: 'Hidden',
        selection: '=BAD',
        result: 'Correct',
        ms: 150,
      },
      occurredAt: at,
    },
  ]);
  repo.saveStimulusEvents([
    {
      studentId,
      sessionId,
      trialId,
      stimulusType: '=BAD',
      content: { notes: 'Hidden' },
      presentedAt: at,
    },
  ]);
  repo.savePerformanceRecord({
    studentId,
    sessionId,
    trialId,
    objectiveId,
    outcome: 'CORRECT',
    assistanceType: 'NONE',
    attemptNumber: 1,
    isFirstAttempt: true,
    assistanceRequested: false,
    recordedAt: at,
  });
  repo.saveDecision({
    decisionId: 'Hidden Decision',
    studentId,
    sessionId,
    trialId,
    objectiveId,
    ruleId: 'R001',
    ruleVersion: '1',
    priority: 1,
    recommendedAction: 'two',
    reason: 'Hidden',
    decisionStatus: 'APPLIED',
    timestamp: at,
  });
  repo.saveDecisionOutcome({
    decisionId: 'Hidden Decision',
    outcomeStatus: 'OBSERVED',
  });
  repo.updateStudentBaseline({
    studentId,
    objectiveId,
    windowSize: 5,
    sampleSize: 1,
    successRate: 1,
    band: 'secure',
    computedAt: at,
  });
  const file = await teacherResearch(db, opts, 'json'),
    csv = await teacherResearch(db, opts, 'csv');
  for (const data of [file, csv])
    assert.doesNotMatch(
      data,
      /Hidden|=BAD|PRIVATE|SECOND|2022-|manovikas_teacher/,
    );
  const rows = JSON.parse(file).rows as Record<string, string>[];
  assert.equal(rows.length, 8);
  assert.equal(csv.split('\r\n').length, 9);
  assert.equal(rows[2].trial, rows[1].trial);
  assert.equal(rows[2].outcome, 'Correct');
  assert.equal(rows[6].decision, rows[5].decision);
  assert.equal(rows[7].objective, rows[4].objective);
});
test('practice report separates first tries, retries, skipped steps and practical observations', async () => {
  const { repo, studentId } = await setup();
  for (const [id, state] of [
    ['older', 'COMPLETED'],
    ['newer', 'COMPLETED'],
    ['unfinished', 'ACTIVE'],
  ]) {
    const startedAt =
      id === 'older' ? '2023-01-01T00:00:00Z' : '2024-01-01T00:00:00Z';
    repo.saveSession({
      id,
      state,
      studentId,
      mode: 'HANDBOOK_PRACTICE',
      startedAt,
      activityIds: ['M01A01'],
      resumeState: {
        entries: [
          { step: 'Question 1', result: 'Retry', ms: 100, replays: 2 },
          { step: 'Question 1', result: 'Correct', ms: 300 },
          { step: 'Sequence', result: 'Skipped' },
          {
            step: 'M01A01-O01',
            result: id === 'older' ? 'Independent' : 'Try later',
          },
        ],
      },
    });
  }
  const rows = repo.getSessionHistory(studentId);
  const r = practiceReport(rows, studentId);
  assert.equal(r.first, 0);
  assert.equal(r.total, 2);
  assert.equal(r.retries, 2);
  assert.equal(r.median, 0.2);
  assert.equal(r.replays, 4);
  assert.equal(r.latest.length, 1);
  assert.equal(r.latest[0].result, 'Try later');
  assert.equal(practiceReport(rows, 'SECOND').runs.length, 0);
  assert.equal(practiceReport(rows, studentId, 0, 2).runs.length, 0);
  assert.equal(
    practiceReport(rows, studentId, Date.parse('2023-10-01')).runs.length,
    1,
  );
});
