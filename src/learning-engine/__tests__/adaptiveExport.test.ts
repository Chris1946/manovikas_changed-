import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMemoryDbState,
  createSyntheticStudent,
  openMemoryDb,
  seedSession,
} from './helpers/adaptiveTestDb';

test('research export requires explicit authorisation and consent confirmation', async () => {
  const db = await openMemoryDb(createMemoryDbState());
  createSyntheticStudent(db, 'S-1');
  const repo = db.getAdaptiveRepository();

  assert.throws(() =>
    repo.exportResearchJson({ authorizedBy: '', consentConfirmed: true }),
  );
  assert.throws(() =>
    repo.exportResearchJson({ authorizedBy: 'research-lead', consentConfirmed: false }),
  );
  assert.throws(() =>
    repo.exportResearchCsv({ authorizedBy: '', consentConfirmed: true }),
  );
  assert.throws(() =>
    repo.exportResearchCsv({ authorizedBy: 'research-lead', consentConfirmed: false }),
  );
});

test('JSON research export excludes student names, ids and free text by default', async () => {
  const db = await openMemoryDb(createMemoryDbState());
  createSyntheticStudent(db, 'S-1', 'Synthetic Child One');
  createSyntheticStudent(db, 'S-2', 'Synthetic Child Two');
  const repo = db.getAdaptiveRepository();

  const profile = repo.saveLearningProfile({
    studentId: 'S-1',
    communicationMethod: 'AIDED',
    instructionLanguage: 'ml',
    notes: 'Synthetic Child One teacher note.',
  });
  const researchId = profile.researchId;
  assert.ok(researchId);

  seedSession(db, { sessionId: 'sess-1', studentId: 'S-1' });
  repo.saveTrial({
    id: 'trial-1',
    sessionId: 'sess-1',
    studentId: 'S-1',
    activityId: 'builtin-color-identify',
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
      eventType: 'TARGET_SELECTED',
      payload: {
        studentId: 'S-1',
        activityId: 'builtin-color-identify',
        notes: 'Synthetic Child One interaction note.',
      },
      occurredAt: '2026-12-21T09:00:06.000Z',
    },
  ]);
  repo.saveStimulusEvents([
    {
      id: 'stim-1',
      studentId: 'S-1',
      sessionId: 'sess-1',
      stimulusType: 'NARRATION',
      content: { studentId: 'S-1', audioAssetId: 'instruction-1' },
      presentedAt: '2026-12-21T09:00:04.000Z',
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
    recordedAt: '2026-12-21T09:00:07.000Z',
  });
  repo.saveDecision({
    decisionId: 'dec-1',
    studentId: 'S-1',
    sessionId: 'sess-1',
    trialId: 'trial-1',
    objectiveId: 'OBJ-SYNTH-1',
    ruleId: 'R005',
    ruleVersion: '1.0.0',
    priority: 400,
    recommendedAction: 'INCREASE_TARGET_SIZE',
    reason: 'Synthetic decision.',
    evidence: { studentId: 'S-1', missedTapCount: 2 },
    previousConfiguration: { studentId: 'S-1', targetSize: 'STANDARD' },
    proposedConfiguration: { studentId: 'S-1', targetSize: 'LARGE' },
    changedVariables: ['targetSize'],
    requiresTeacherApproval: true,
    decisionStatus: 'PROPOSED',
    evidenceKey: 'R005:trial-1:2',
    timestamp: '2026-12-21T09:00:08.000Z',
  });
  repo.saveDecisionOutcome({
    id: 'out-1',
    decisionId: 'dec-1',
    outcomeStatus: 'APPROVED',
    teacherId: 'T-1',
    resolvedAt: '2026-12-21T09:00:09.000Z',
  });
  repo.updateStudentBaseline({
    studentId: 'S-1',
    objectiveId: 'OBJ-SYNTH-1',
    windowSize: 5,
    sampleSize: 1,
    successRate: 1,
    band: 'secure',
    computedAt: '2026-12-21T09:00:10.000Z',
  });
  repo.saveConsentRecord({
    id: 'consent-1',
    studentId: 'S-1',
    consentType: 'RESEARCH_EXPORT',
    granted: true,
    grantedBy: 'Synthetic Guardian',
    grantedAt: '2026-12-21T08:00:00.000Z',
    notes: 'Synthetic Child One consent note.',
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
    notes: 'Synthetic Child One observation note.',
  });
  seedSession(db, { sessionId: 'sess-2', studentId: 'S-2' });

  const json = repo.exportResearchJson({
    authorizedBy: 'research-lead',
    consentConfirmed: true,
  });
  assert.ok(!json.includes('Synthetic Child One'));
  assert.ok(!json.includes('Synthetic Child Two'));
  assert.ok(!json.includes('teacher note'));
  assert.ok(!json.includes('consent note'));
  assert.ok(!json.includes('observation note'));
  assert.ok(!json.includes('interaction note'));

  const bundle = JSON.parse(json) as {
    meta: {
      deidentified: boolean;
      freeTextIncluded: boolean;
      authorizedBy: string;
      counts: Record<string, number>;
    };
    profiles: Record<string, unknown>[];
    sessions: Record<string, unknown>[];
    activityTrials: Record<string, unknown>[];
    interactionEvents: Record<string, unknown>[];
    stimulusEvents: Record<string, unknown>[];
    performanceRecords: Record<string, unknown>[];
    adaptationDecisions: Record<string, unknown>[];
    adaptationOutcomes: Record<string, unknown>[];
    studentBaselines: Record<string, unknown>[];
    teacherObservations: Record<string, unknown>[];
    consentRecords: Record<string, unknown>[];
  };
  assert.equal(bundle.meta.deidentified, true);
  assert.equal(bundle.meta.freeTextIncluded, false);
  assert.equal(bundle.meta.authorizedBy, 'research-lead');
  assert.equal(bundle.meta.counts.sessions, 2);

  const allRows = [
    ...bundle.sessions,
    ...bundle.activityTrials,
    ...bundle.interactionEvents,
    ...bundle.stimulusEvents,
    ...bundle.performanceRecords,
    ...bundle.adaptationDecisions,
    ...bundle.adaptationOutcomes,
    ...bundle.studentBaselines,
    ...bundle.teacherObservations,
    ...bundle.consentRecords,
  ];
  for (const row of allRows) {
    assert.equal(
      Object.prototype.hasOwnProperty.call(row, 'studentId'),
      false,
      'studentId must be excluded by default',
    );
    // S-1 has a research id; S-2 has no profile and must map to null, never a raw id.
    assert.ok(
      row.researchId === researchId || row.researchId === null,
      'researchId must be the pseudonymous id or null',
    );
  }
  assert.ok(!json.includes('"S-1"'));
  assert.ok(!json.includes('"S-2"'));
  assert.equal(bundle.profiles.length, 1);
  assert.equal(bundle.profiles[0]?.researchId, researchId);
  assert.equal(Object.prototype.hasOwnProperty.call(bundle.profiles[0] ?? {}, 'studentId'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(bundle.profiles[0] ?? {}, 'notes'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(bundle.teacherObservations[0] ?? {}, 'notes'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(bundle.consentRecords[0] ?? {}, 'notes'), false);

  const sessionConfig = bundle.sessions[0]?.config as Record<string, unknown> | undefined;
  assert.equal(sessionConfig?.studentId, undefined);
  const eventPayload = bundle.interactionEvents[0]?.payload as Record<string, unknown> | undefined;
  assert.equal(eventPayload?.studentId, undefined);
  assert.equal(eventPayload?.notes, undefined);
  const stimulusContent = bundle.stimulusEvents[0]?.content as Record<string, unknown> | undefined;
  assert.equal(stimulusContent?.studentId, undefined);
  const decisionEvidence = bundle.adaptationDecisions[0]?.evidence as Record<string, unknown> | undefined;
  assert.equal(decisionEvidence?.studentId, undefined);

  // Consent-record gating can restrict the export to consented participants only.
  const consentedOnly = JSON.parse(
    repo.exportResearchJson({
      authorizedBy: 'research-lead',
      consentConfirmed: true,
      requireConsentRecords: true,
    }),
  ) as typeof bundle;
  assert.equal(consentedOnly.meta.counts.sessions, 1);
  assert.equal(consentedOnly.meta.counts.profiles, 1);
  assert.equal(consentedOnly.sessions[0]?.researchId, researchId);

  // Explicit opt-in can include raw student ids (never student names).
  const withIds = JSON.parse(
    repo.exportResearchJson({
      authorizedBy: 'research-lead',
      consentConfirmed: true,
      includeStudentIds: true,
    }),
  ) as typeof bundle;
  assert.equal(withIds.meta.deidentified, false);
  assert.ok(withIds.sessions.some((row) => row.studentId === 'S-1'));
  assert.ok(!JSON.stringify(withIds).includes('Synthetic Child One'));

  // Explicit opt-in can include free text; names still never appear.
  const withFreeText = JSON.parse(
    repo.exportResearchJson({
      authorizedBy: 'research-lead',
      consentConfirmed: true,
      includeFreeText: true,
    }),
  ) as typeof bundle;
  assert.equal(withFreeText.meta.freeTextIncluded, true);
  assert.equal(withFreeText.profiles[0]?.notes, 'Synthetic Child One teacher note.');
  assert.ok(!JSON.stringify(withFreeText).includes('Synthetic Child Two'));
});

test('CSV research export is de-identified by default and supports explicit id opt-in', async () => {
  const db = await openMemoryDb(createMemoryDbState());
  createSyntheticStudent(db, 'S-1', 'Synthetic Child One');
  const repo = db.getAdaptiveRepository();
  const profile = repo.saveLearningProfile({ studentId: 'S-1' });
  const researchId = profile.researchId ?? '';
  assert.ok(researchId);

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
    recordedAt: '2026-12-21T09:00:07.000Z',
  });
  repo.updateStudentBaseline({
    studentId: 'S-1',
    objectiveId: 'OBJ-SYNTH-1',
    windowSize: 5,
    sampleSize: 1,
    successRate: 1,
    band: 'secure',
  });

  const csv = repo.exportResearchCsv({
    authorizedBy: 'research-lead',
    consentConfirmed: true,
  });
  const lines = csv.split('\n');
  assert.equal(
    lines[0],
    'research_id,objective_id,outcome,assistance_type,attempt_number,is_first_attempt,assistance_requested,response_classification,recorded_at,session_id,trial_id,baseline_band',
  );
  assert.ok(lines[1]?.startsWith(`${researchId},OBJ-SYNTH-1,CORRECT,NONE,1,true,false,`));
  assert.ok(lines[1]?.endsWith(',secure'));
  assert.ok(!csv.includes('Synthetic Child One'));
  assert.ok(!csv.includes('student_id'));

  const csvWithIds = repo.exportResearchCsv({
    authorizedBy: 'research-lead',
    consentConfirmed: true,
    includeStudentIds: true,
  });
  assert.ok(csvWithIds.split('\n')[0]?.startsWith('research_id,student_id,objective_id,'));
  assert.ok(csvWithIds.includes(`${researchId},S-1,OBJ-SYNTH-1`));
  assert.ok(!csvWithIds.includes('Synthetic Child One'));
});
