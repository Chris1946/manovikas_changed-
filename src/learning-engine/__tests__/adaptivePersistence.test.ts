import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMemoryDbState,
  createSyntheticStudent,
  openMemoryDb,
  seedSession,
} from './helpers/adaptiveTestDb';

test('Task 5 migration creates adaptive tables, indexes, and a teacher_observations view without duplicating observations', async () => {
  const state = createMemoryDbState();
  const db = await openMemoryDb(state);
  const repo = db.getAdaptiveRepository();
  const schema = repo.getSchemaSummary();

  for (const table of [
    'learning_profiles',
    'learning_sessions',
    'activity_trials',
    'interaction_events',
    'stimulus_events',
    'performance_records',
    'adaptation_decisions',
    'adaptation_outcomes',
    'student_baselines',
    'consent_records',
    'students',
    'observations',
  ]) {
    assert.ok(schema.tables.includes(table), `missing table ${table}`);
  }
  assert.ok(!schema.tables.includes('teacher_observations'));
  assert.ok(schema.views.includes('teacher_observations'));
  assert.ok(schema.tables.includes('observations'));
  for (const index of [
    'idx_learning_sessions_student_time',
    'idx_interaction_events_student_time',
    'idx_interaction_events_dedupe',
    'idx_stimulus_events_dedupe',
    'idx_performance_records_natural',
    'idx_adaptation_decisions_evidence',
    'idx_adaptation_outcomes_unique',
    'idx_consent_records_dedupe',
  ]) {
    assert.ok(schema.indexes.includes(index), `missing index ${index}`);
  }
});

test('Task 5 migration is additive and preserves existing data across restart', async () => {
  const state = createMemoryDbState();
  const first = await openMemoryDb(state);
  createSyntheticStudent(first, 'S-1', 'Existing Child');
  const activityCount = first.listActivities({}).length;
  assert.ok(activityCount > 0);

  const second = await openMemoryDb(state);
  const student = second.getStudent('S-1');
  assert.ok(student);
  assert.equal(student?.name, 'Existing Child');
  assert.equal(second.listActivities({}).length, activityCount);
  assert.ok(second.getAdaptiveRepository().getSchemaSummary().tables.includes('learning_sessions'));
});

test('sessions and trials persist, return history, and recover after restart', async () => {
  const state = createMemoryDbState();
  const db = await openMemoryDb(state);
  createSyntheticStudent(db, 'S-1');
  const repo = db.getAdaptiveRepository();

  seedSession(db, {
    sessionId: 'sess-1',
    studentId: 'S-1',
    startedAt: '2026-12-21T09:00:00.000Z',
  });
  repo.saveTrial({
    id: 'trial-1',
    sessionId: 'sess-1',
    studentId: 'S-1',
    activityId: 'builtin-color-identify',
    objectiveId: 'OBJ-SYNTH-1',
    phase: 'INDEPENDENT_PRACTICE',
    status: 'IN_PROGRESS',
    assistanceType: 'NONE',
    startedAt: '2026-12-21T09:00:05.000Z',
  });
  const updatedTrial = repo.saveTrial({
    id: 'trial-1',
    sessionId: 'sess-1',
    studentId: 'S-1',
    activityId: 'builtin-color-identify',
    objectiveId: 'OBJ-SYNTH-1',
    phase: 'INDEPENDENT_PRACTICE',
    status: 'COMPLETED',
    assistanceType: 'VERBAL_PROMPT',
    outcome: 'CORRECT',
    firstAttemptCorrect: false,
    attemptNumber: 1,
    startedAt: '2026-12-21T09:00:05.000Z',
    endedAt: '2026-12-21T09:00:12.000Z',
  });
  assert.equal(updatedTrial.status, 'COMPLETED');
  assert.equal(updatedTrial.assistanceType, 'VERBAL_PROMPT');

  const history = repo.getSessionHistory('S-1');
  assert.equal(history.length, 1);
  assert.equal(history[0]?.id, 'sess-1');
  assert.equal(history[0]?.trialCount, 1);
  assert.deepEqual(history[0]?.objectiveIds, ['OBJ-SYNTH-1']);

  // Simulate an app restart against the persisted snapshot.
  const restarted = await openMemoryDb(state);
  const restartedRepo = restarted.getAdaptiveRepository();
  const recoverable = restartedRepo.getRecoverableSession('S-1');
  assert.ok(recoverable);
  assert.equal(recoverable?.id, 'sess-1');
  assert.equal(recoverable?.state, 'ACTIVE');
  assert.equal(recoverable?.currentTrialId, null);

  restartedRepo.saveSession({
    id: 'sess-1',
    studentId: 'S-1',
    mode: 'PRACTICE',
    state: 'COMPLETED',
    objectiveIds: ['OBJ-SYNTH-1'],
    startedAt: '2026-12-21T09:00:00.000Z',
    endedAt: '2026-12-21T09:03:00.000Z',
  });
  assert.equal(restartedRepo.getRecoverableSession('S-1'), null);
  assert.equal(restartedRepo.getSessionHistory('S-1')[0]?.state, 'COMPLETED');
  assert.throws(() =>
    restartedRepo.saveSession({
      id: 'sess-orphan',
      studentId: 'S-UNKNOWN',
      mode: 'PRACTICE',
      state: 'ACTIVE',
    }),
  );
});

test('batched interaction event writes deduplicate by id and dedupe key and roll back on error', async () => {
  const state = createMemoryDbState();
  const db = await openMemoryDb(state);
  createSyntheticStudent(db, 'S-1');
  const repo = db.getAdaptiveRepository();
  seedSession(db, { sessionId: 'sess-1', studentId: 'S-1' });

  const events = [
    {
      id: 'evt-1',
      studentId: 'S-1',
      sessionId: 'sess-1',
      eventType: 'ACTIVITY_STARTED',
      payload: { activityId: 'builtin-color-identify' },
      occurredAt: '2026-12-21T09:00:01.000Z',
    },
    {
      id: 'evt-1',
      studentId: 'S-1',
      sessionId: 'sess-1',
      eventType: 'ACTIVITY_STARTED',
      occurredAt: '2026-12-21T09:00:01.000Z',
    },
    {
      id: 'evt-2',
      studentId: 'S-1',
      sessionId: 'sess-1',
      eventType: 'TARGET_SELECTED',
      occurredAt: '2026-12-21T09:00:02.000Z',
      dedupeKey: 'target-1',
    },
    {
      id: 'evt-3',
      studentId: 'S-1',
      sessionId: 'sess-1',
      eventType: 'TARGET_SELECTED',
      occurredAt: '2026-12-21T09:00:02.500Z',
      dedupeKey: 'target-1',
    },
  ] as const;

  const first = repo.saveInteractionEvents(events);
  assert.deepEqual(first, { requested: 4, inserted: 2, skipped: 2 });
  const repeated = repo.saveInteractionEvents(events);
  assert.deepEqual(repeated, { requested: 4, inserted: 0, skipped: 4 });
  assert.equal(repo.listInteractionEvents('sess-1').length, 2);

  assert.throws(() =>
    repo.saveInteractionEvents([
      {
        id: 'evt-rollback',
        studentId: 'S-1',
        sessionId: 'sess-1',
        eventType: 'PAUSED',
        occurredAt: '2026-12-21T09:00:03.000Z',
      },
      {
        id: 'evt-invalid',
        studentId: 'S-1',
        sessionId: 'sess-1',
        eventType: '',
        occurredAt: '2026-12-21T09:00:04.000Z',
      },
    ]),
  );
  const ids = repo.listInteractionEvents('sess-1').map((event) => event.id);
  assert.ok(!ids.includes('evt-rollback'));
});

test('stimulus event batches persist content and deduplicate records', async () => {
  const db = await openMemoryDb(createMemoryDbState());
  createSyntheticStudent(db, 'S-1');
  const repo = db.getAdaptiveRepository();
  seedSession(db, { sessionId: 'sess-1', studentId: 'S-1' });

  const result = repo.saveStimulusEvents([
    {
      id: 'stim-1',
      studentId: 'S-1',
      sessionId: 'sess-1',
      trialId: 'trial-1',
      activityId: 'builtin-color-identify',
      objectiveId: 'OBJ-SYNTH-1',
      stimulusType: 'NARRATION',
      language: 'ml',
      content: { audioAssetId: 'instruction-1', text: 'Tap red' },
      presentedAt: '2026-12-21T09:00:01.000Z',
    },
    {
      id: 'stim-1',
      studentId: 'S-1',
      sessionId: 'sess-1',
      stimulusType: 'NARRATION',
      presentedAt: '2026-12-21T09:00:01.000Z',
    },
  ]);
  assert.deepEqual(result, { requested: 2, inserted: 1, skipped: 1 });
  const rows = repo.listStimulusEvents('sess-1');
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0]?.content, { audioAssetId: 'instruction-1', text: 'Tap red' });
  assert.equal(rows[0]?.language, 'ml');
});

test('performance records, decisions, outcomes and baselines persist idempotently and build objective history', async () => {
  const db = await openMemoryDb(createMemoryDbState());
  createSyntheticStudent(db, 'S-1');
  const repo = db.getAdaptiveRepository();
  seedSession(db, { sessionId: 'sess-1', studentId: 'S-1' });
  repo.saveTrial({
    id: 'trial-1',
    sessionId: 'sess-1',
    studentId: 'S-1',
    objectiveId: 'OBJ-SYNTH-1',
    phase: 'INDEPENDENT_PRACTICE',
    status: 'COMPLETED',
    startedAt: '2026-12-21T09:00:05.000Z',
  });

  const performance = {
    id: 'perf-1',
    studentId: 'S-1',
    sessionId: 'sess-1',
    trialId: 'trial-1',
    objectiveId: 'OBJ-SYNTH-1',
    outcome: 'INCORRECT',
    assistanceType: 'NONE',
    attemptNumber: 1,
    isFirstAttempt: true,
    assistanceRequested: false,
    responseClassification: 'MISSED_TAP',
    adaptationDecisionIds: ['dec-1'],
    recordedAt: '2026-12-21T09:00:06.000Z',
  } as const;
  const perfFirst = repo.savePerformanceRecord(performance);
  const perfDuplicate = repo.savePerformanceRecord({ ...performance, id: 'perf-other' });
  assert.equal(perfFirst.inserted, true);
  assert.equal(perfDuplicate.inserted, false);
  assert.equal(perfDuplicate.record?.id, 'perf-1');
  assert.equal(perfDuplicate.record?.responseClassification, 'MISSED_TAP');

  const perfBatch = repo.savePerformanceRecords([
    {
      ...performance,
      id: 'perf-2',
      attemptNumber: 2,
      isFirstAttempt: false,
      outcome: 'CORRECT',
      responseClassification: null,
      recordedAt: '2026-12-21T09:00:08.000Z',
    },
    {
      ...performance,
      id: 'perf-2-dup',
      attemptNumber: 2,
      isFirstAttempt: false,
      outcome: 'CORRECT',
      responseClassification: null,
      recordedAt: '2026-12-21T09:00:08.000Z',
    },
  ]);
  assert.deepEqual(perfBatch, { requested: 2, inserted: 1, skipped: 1 });

  const decision = {
    decisionId: 'dec-1',
    studentId: 'S-1',
    sessionId: 'sess-1',
    trialId: 'trial-1',
    objectiveId: 'OBJ-SYNTH-1',
    ruleId: 'R005',
    ruleVersion: '1.0.0',
    priority: 400,
    recommendedAction: 'INCREASE_TARGET_SIZE',
    reason: 'Synthetic decision for persistence test.',
    evidence: { missedTapCount: 2 },
    previousConfiguration: { targetSize: 'STANDARD' },
    proposedConfiguration: { targetSize: 'LARGE' },
    changedVariables: ['targetSize'],
    requiresTeacherApproval: true,
    decisionStatus: 'PROPOSED',
    evidenceKey: 'R005:trial-1:2',
    timestamp: '2026-12-21T09:00:09.000Z',
  } as const;
  assert.equal(repo.saveDecision(decision).inserted, true);
  assert.equal(repo.saveDecision(decision).inserted, false);
  assert.equal(
    repo.saveDecision({ ...decision, decisionId: 'dec-1-dup' }).inserted,
    false,
  );

  const outcome = {
    id: 'out-1',
    decisionId: 'dec-1',
    outcomeStatus: 'APPROVED',
    teacherId: 'T-1',
    reason: 'Teacher approved synthetic change.',
    resolvedAt: '2026-12-21T09:00:10.000Z',
  } as const;
  assert.equal(repo.saveDecisionOutcome(outcome).inserted, true);
  assert.equal(repo.saveDecisionOutcome(outcome).inserted, false);
  assert.equal(
    repo.saveDecisionOutcome({ ...outcome, id: 'out-dup' }).inserted,
    false,
  );
  assert.equal(repo.listDecisionOutcomes('dec-1').length, 1);

  const baselineFirst = repo.updateStudentBaseline({
    studentId: 'S-1',
    objectiveId: 'OBJ-SYNTH-1',
    windowSize: 5,
    sampleSize: 2,
    successRate: 0.5,
    band: 'emerging',
    computedAt: '2026-12-21T09:00:11.000Z',
    evidence: ['perf-1', 'perf-2'],
  });
  const baselineSecond = repo.updateStudentBaseline({
    studentId: 'S-1',
    objectiveId: 'OBJ-SYNTH-1',
    windowSize: 5,
    sampleSize: 3,
    successRate: 0.67,
    band: 'developing',
    computedAt: '2026-12-21T09:05:00.000Z',
    evidence: ['perf-1', 'perf-2', 'perf-3'],
  });
  assert.equal(baselineFirst.id, baselineSecond.id);
  const baseline = repo.getStudentBaseline('S-1', 'OBJ-SYNTH-1');
  assert.equal(baseline?.band, 'developing');
  assert.equal(baseline?.sampleSize, 3);

  const history = repo.getObjectiveHistory('S-1', 'OBJ-SYNTH-1');
  assert.equal(history.performanceRecords.length, 2);
  assert.equal(history.trials.length, 1);
  assert.equal(history.decisions.length, 1);
  assert.equal(history.decisions[0]?.decisionStatus, 'PROPOSED');
  assert.equal(history.baseline?.band, 'developing');
});

test('learning profiles keep a generated research id separate from student names', async () => {
  const db = await openMemoryDb(createMemoryDbState());
  createSyntheticStudent(db, 'S-1', 'Synthetic Child One');
  const repo = db.getAdaptiveRepository();

  const first = repo.saveLearningProfile({
    studentId: 'S-1',
    communicationMethod: 'AIDED',
    instructionLanguage: 'ml',
    notes: 'Teacher note for synthetic child.',
  });
  assert.ok(first.researchId);
  assert.match(first.researchId ?? '', /^R-[A-Z0-9]+$/);
  assert.equal(Object.prototype.hasOwnProperty.call(first, 'name'), false);
  const researchId = first.researchId;

  const second = repo.saveLearningProfile({
    studentId: 'S-1',
    narrationEnabled: true,
    teacherVerified: true,
  });
  assert.equal(second.researchId, researchId);
  assert.equal(second.narrationEnabled, true);
  assert.equal(second.teacherVerified, true);
  assert.equal(repo.ensureResearchId('S-1'), researchId);
});

test('consent records persist, deduplicate, and determine active research consent', async () => {
  const db = await openMemoryDb(createMemoryDbState());
  createSyntheticStudent(db, 'S-1');
  const repo = db.getAdaptiveRepository();

  const consent = repo.saveConsentRecord({
    id: 'consent-1',
    studentId: 'S-1',
    consentType: 'RESEARCH_EXPORT',
    granted: true,
    grantedBy: 'Guardian (synthetic)',
    grantedAt: '2026-12-21T08:00:00.000Z',
    expiresAt: '2027-12-21T08:00:00.000Z',
    dedupeKey: 'consent-1-key',
  });
  assert.equal(consent.inserted, true);
  assert.equal(
    repo.saveConsentRecord({
      id: 'consent-2',
      studentId: 'S-1',
      consentType: 'RESEARCH_EXPORT',
      granted: true,
      dedupeKey: 'consent-1-key',
    }).inserted,
    false,
  );
  assert.equal(repo.hasResearchConsent('S-1', 'RESEARCH_EXPORT', '2026-12-21T10:00:00.000Z'), true);
  assert.equal(repo.hasResearchConsent('S-1', 'RESEARCH_EXPORT', '2028-01-01T00:00:00.000Z'), false);
  assert.equal(repo.listConsentRecords('S-1').length, 1);
  assert.deepEqual(repo.listConsentedStudentIds('RESEARCH_EXPORT', '2026-12-21T10:00:00.000Z'), ['S-1']);
});

test('retention policy persists and prunes old records while retaining active sessions', async () => {
  const db = await openMemoryDb(createMemoryDbState());
  createSyntheticStudent(db, 'S-1');
  const repo = db.getAdaptiveRepository();
  const old = '2020-01-01T00:00:00.000Z';

  repo.saveSession({
    id: 'sess-old',
    studentId: 'S-1',
    mode: 'PRACTICE',
    state: 'COMPLETED',
    startedAt: old,
    endedAt: old,
  });
  repo.saveTrial({
    id: 'trial-old',
    sessionId: 'sess-old',
    studentId: 'S-1',
    objectiveId: 'OBJ-SYNTH-1',
    phase: 'INDEPENDENT_PRACTICE',
    status: 'COMPLETED',
    startedAt: old,
  });
  repo.saveInteractionEvents([
    {
      id: 'evt-old',
      studentId: 'S-1',
      sessionId: 'sess-old',
      eventType: 'ACTIVITY_STARTED',
      occurredAt: old,
    },
  ]);
  repo.saveStimulusEvents([
    {
      id: 'stim-old',
      studentId: 'S-1',
      sessionId: 'sess-old',
      stimulusType: 'NARRATION',
      presentedAt: old,
    },
  ]);
  repo.savePerformanceRecord({
    id: 'perf-old',
    studentId: 'S-1',
    sessionId: 'sess-old',
    trialId: 'trial-old',
    objectiveId: 'OBJ-SYNTH-1',
    outcome: 'CORRECT',
    assistanceType: 'NONE',
    attemptNumber: 1,
    isFirstAttempt: true,
    assistanceRequested: false,
    recordedAt: old,
  });
  repo.saveDecision({
    decisionId: 'dec-old',
    studentId: 'S-1',
    sessionId: 'sess-old',
    ruleId: 'R001',
    ruleVersion: '1.0.0',
    priority: 710,
    recommendedAction: 'STOP_SESSION_SAFELY',
    reason: 'Synthetic old decision.',
    decisionStatus: 'APPLIED',
    timestamp: old,
  });
  repo.saveDecisionOutcome({
    id: 'out-old',
    decisionId: 'dec-old',
    outcomeStatus: 'APPROVED',
    resolvedAt: old,
  });

  // Active session is old, but active sessions are never pruned.
  repo.saveSession({
    id: 'sess-active',
    studentId: 'S-1',
    mode: 'PRACTICE',
    state: 'ACTIVE',
    startedAt: old,
  });
  repo.saveInteractionEvents([
    {
      id: 'evt-active-old',
      studentId: 'S-1',
      sessionId: 'sess-active',
      eventType: 'PAUSED',
      occurredAt: old,
    },
  ]);

  const policy = repo.setRetentionPolicy({
    interactionEventDays: 30,
    stimulusEventDays: 30,
    sessionDays: 30,
    decisionDays: 30,
    performanceRecordDays: 30,
    outcomeDays: 30,
  });
  assert.equal(policy.sessionDays, 30);
  assert.equal(repo.getRetentionPolicy().interactionEventDays, 30);

  const result = repo.applyRetentionPolicy(undefined, '2026-12-21T00:00:00.000Z');
  assert.equal(result.interactionEventsDeleted, 2);
  assert.equal(result.stimulusEventsDeleted, 1);
  assert.equal(result.performanceRecordsDeleted, 1);
  assert.equal(result.outcomesDeleted, 1);
  assert.equal(result.decisionsDeleted, 1);
  assert.equal(result.sessionsDeleted, 1);
  assert.equal(repo.getSession('sess-old'), null);
  assert.ok(repo.getSession('sess-active'));
  assert.equal(repo.listInteractionEvents('sess-active').length, 0);
});

test('deleteStudentAdaptiveData removes one student adaptive data and leaves other students intact', async () => {
  const db = await openMemoryDb(createMemoryDbState());
  createSyntheticStudent(db, 'S-1', 'Synthetic Child One');
  createSyntheticStudent(db, 'S-2', 'Synthetic Child Two');
  const repo = db.getAdaptiveRepository();

  seedSession(db, { sessionId: 'sess-1', studentId: 'S-1' });
  repo.saveTrial({
    id: 'trial-1',
    sessionId: 'sess-1',
    studentId: 'S-1',
    objectiveId: 'OBJ-SYNTH-1',
    phase: 'INDEPENDENT_PRACTICE',
    status: 'COMPLETED',
    startedAt: '2026-12-21T09:00:05.000Z',
  });
  repo.saveInteractionEvents([
    {
      id: 'evt-1',
      studentId: 'S-1',
      sessionId: 'sess-1',
      eventType: 'ACTIVITY_STARTED',
      occurredAt: '2026-12-21T09:00:01.000Z',
    },
  ]);
  repo.saveStimulusEvents([
    {
      id: 'stim-1',
      studentId: 'S-1',
      sessionId: 'sess-1',
      stimulusType: 'NARRATION',
      presentedAt: '2026-12-21T09:00:01.000Z',
    },
  ]);
  repo.savePerformanceRecord({
    id: 'perf-1',
    studentId: 'S-1',
    sessionId: 'sess-1',
    trialId: 'trial-1',
    objectiveId: 'OBJ-SYNTH-1',
    outcome: 'CORRECT',
    assistanceType: 'NONE',
    attemptNumber: 1,
    isFirstAttempt: true,
    assistanceRequested: false,
    recordedAt: '2026-12-21T09:00:06.000Z',
  });
  repo.saveDecision({
    decisionId: 'dec-1',
    studentId: 'S-1',
    sessionId: 'sess-1',
    ruleId: 'R013',
    ruleVersion: '1.0.0',
    priority: 610,
    recommendedAction: 'RECORD_SENSOR_OBSERVATION_ONLY',
    reason: 'Synthetic observation.',
    decisionStatus: 'APPLIED',
    timestamp: '2026-12-21T09:00:07.000Z',
  });
  repo.saveDecisionOutcome({
    id: 'out-1',
    decisionId: 'dec-1',
    outcomeStatus: 'APPROVED',
    resolvedAt: '2026-12-21T09:00:08.000Z',
  });
  repo.updateStudentBaseline({
    studentId: 'S-1',
    objectiveId: 'OBJ-SYNTH-1',
    windowSize: 5,
    sampleSize: 1,
    successRate: 1,
    band: 'secure',
  });
  repo.saveLearningProfile({ studentId: 'S-1' });
  repo.saveConsentRecord({
    id: 'consent-1',
    studentId: 'S-1',
    consentType: 'RESEARCH_EXPORT',
    granted: true,
  });
  db.createAssessment({
    id: 'AS-1',
    student_id: 'S-1',
    question_set_id: 'QS-SYNTH',
    question_set_name: 'Synthetic',
    folder_name: 'as1',
    folder_path: '/synthetic/as1',
    status: 'not_started',
  });
  repo.saveTeacherObservation({
    id: 'obs-1',
    assessmentId: 'AS-1',
    observationType: 'Independent',
    assistanceLevel: 'Independent',
    notes: 'Synthetic observation note.',
  });

  seedSession(db, { sessionId: 'sess-2', studentId: 'S-2' });

  const result = repo.deleteStudentAdaptiveData('S-1');
  assert.equal(result.sessionsDeleted, 1);
  assert.equal(result.trialsDeleted, 1);
  assert.equal(result.interactionEventsDeleted, 1);
  assert.equal(result.stimulusEventsDeleted, 1);
  assert.equal(result.performanceRecordsDeleted, 1);
  assert.equal(result.decisionsDeleted, 1);
  assert.equal(result.outcomesDeleted, 1);
  assert.equal(result.baselinesDeleted, 1);
  assert.equal(result.profilesDeleted, 1);
  assert.equal(result.consentsDeleted, 1);
  assert.equal(result.teacherObservationsDeleted, 1);

  assert.equal(repo.getSessionHistory('S-1').length, 0);
  assert.equal(repo.getStudentBaseline('S-1', 'OBJ-SYNTH-1'), null);
  assert.equal(repo.getLearningProfile('S-1'), null);
  assert.equal(repo.listConsentRecords('S-1').length, 0);
  assert.equal(repo.listTeacherObservations('S-1').length, 0);
  assert.ok(db.getStudent('S-1'));
  assert.equal(repo.getSessionHistory('S-2').length, 1);
});
