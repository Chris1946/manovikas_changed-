import test from 'node:test';
import assert from 'node:assert/strict';
import { RunnerCapture } from '../events/RunnerCapture';
import { listRunnerEvents } from '../events/EventStore';
import { LiveSession } from '../services/LiveSession';
import { handbookDraft, type Catalogue } from '../curriculum';
import {
  openMemoryDb,
  createMemoryDbState,
  createSyntheticStudent,
} from './helpers/adaptiveTestDb';
import type {
  Assessment,
  Settings,
  AssessmentQuestion,
  Attempt,
} from '../../types';

const settings: Settings = {
  voiceNarration: true,
  language: 'both',
  narrationLanguage: 'both',
  musicEnabled: true,
  soundEffects: true,
  reduceMotion: false,
  teacherName: 'test',
  autoAdvance: true,
};

const captureSettings = {
  language: 'ml',
  narrationLanguage: 'ml',
  musicEnabled: true,
  voiceNarration: true,
  soundEffects: true,
} as const;

const question = {
  id: 'q1',
  activity_id: 'builtin-mouse-single-click',
  question_number: 1,
  config: { answer: 'DO_NOT_STORE' },
};

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

async function captureSetup() {
  const state = createMemoryDbState();
  const db = await openMemoryDb(state);
  createSyntheticStudent(db);
  db.createAssessment({
    id: 'a',
    student_id: 'S-1',
    question_set_id: 'synthetic',
    folder_path: '/test',
    folder_name: 'test',
    status: 'in_progress',
  });
  const repo = db.getAdaptiveRepository();
  const runner = new RunnerCapture(repo, 'S-1', 'a');
  runner.begin(question, captureSettings);
  const level = runner.current!;
  return { runner, level, repo, state, db };
}

test('automatic replay is persisted only as an AUDIO stimulus with source AUTO_REPLAY and no student-replay events', async () => {
  const { runner, level, repo } = await captureSetup();
  const playback = deferred();
  level.autoReplay(playback.promise, 'ml', true);
  await Promise.resolve();
  await runner.flush();

  // Nothing is claimed as completed before the playback promise settles.
  const before = (await listRunnerEvents(repo, 'S-1', 'a', 1))[0];
  assert.equal(
    before.stimuli.filter(
      (x) =>
        x.stimulusType === 'AUDIO' &&
        (x.content as { source?: string }).source === 'AUTO_REPLAY',
    ).length,
    0,
  );

  playback.resolve();
  await playback.promise;
  await new Promise<void>((resolve) => setImmediate(resolve));
  level.finish(false);
  runner.end(true);
  await runner.flush();

  const [saved] = await listRunnerEvents(repo, 'S-1', 'a', 1);
  const auto = saved.stimuli.filter(
    (x) => (x.content as { source?: string }).source === 'AUTO_REPLAY',
  );
  assert.equal(auto.length, 1);
  assert.equal(auto[0].stimulusType, 'AUDIO');
  assert.equal(auto[0].language, 'ml');
  const content = auto[0].content as Record<string, unknown>;
  assert.equal(content.audioAssetId, 'instruction-replay-ml');
  assert.equal(content.audioCategory, 'INSTRUCTION');
  assert.equal(content.narrationEnabled, true, 'narrationEnabled');
  assert.equal(content.muted, false, 'muted');
  assert.equal(content.interrupted, false, 'interrupted');
  // The stimulus presentation timestamp is the measured playback start.
  assert.equal(typeof auto[0].presentedAt, 'string');
  assert.equal(typeof content.playbackEnd, 'string');
  assert.equal(typeof content.playbackDurationMs, 'number');

  const types = saved.interactions.map((x) => x.eventType);
  assert.ok(!types.includes('ASSISTANCE_REQUESTED'));
  assert.ok(!types.includes('INSTRUCTION_REPLAYED'));
  assert.ok(!types.includes('INSTRUCTION_NARRATED'));
  assert.ok(!types.includes('TEACHER_OVERRIDE'));
  assert.ok(!types.includes('SKIPPED'));
  assert.doesNotMatch(JSON.stringify(saved), /DO_NOT_STORE|Synthetic Child/);
});

test('an interrupted automatic replay is marked interrupted and never fabricated as complete', async () => {
  const { runner, level, repo } = await captureSetup();
  level.autoReplay(new Promise<void>(() => {}), 'ml', true);
  await Promise.resolve();
  level.interruptAutoReplay();
  await runner.flush();

  const [saved] = await listRunnerEvents(repo, 'S-1', 'a', 1);
  const auto = saved.stimuli.filter(
    (x) => (x.content as { source?: string }).source === 'AUTO_REPLAY',
  );
  assert.equal(auto.length, 1);
  const content = auto[0].content as Record<string, unknown>;
  assert.equal(content.interrupted, true);
  assert.equal(content.audioAssetId, 'instruction-replay-ml');
  assert.ok(
    !saved.interactions.some((x) => x.eventType === 'ASSISTANCE_REQUESTED'),
  );
});

test('an unconfirmed automatic replay promise is recorded as interrupted, not complete', async () => {
  const { runner, level, repo } = await captureSetup();
  level.autoReplay(
    Promise.reject(new Error('synthetic speech failure')),
    'ml',
    true,
  );
  await new Promise<void>((resolve) => setImmediate(resolve));
  await runner.flush();
  const [saved] = await listRunnerEvents(repo, 'S-1', 'a', 1);
  const auto = saved.stimuli.filter(
    (x) => (x.content as { source?: string }).source === 'AUTO_REPLAY',
  );
  assert.equal(auto.length, 1);
  assert.equal((auto[0].content as { interrupted: boolean }).interrupted, true);
  assert.ok(
    !saved.interactions.some((x) => x.eventType === 'ASSISTANCE_REQUESTED'),
  );
});

test('automatic replay is ignored while paused and manual replay stays assistance', async () => {
  const { runner, level, repo } = await captureSetup();
  runner.pause(true);
  level.autoReplay(new Promise<void>(() => {}), 'ml', true);
  await runner.flush();
  let [saved] = await listRunnerEvents(repo, 'S-1', 'a', 1);
  assert.ok(
    !saved.stimuli.some(
      (x) => (x.content as { source?: string }).source === 'AUTO_REPLAY',
    ),
  );

  runner.pause(false);
  const manual = deferred();
  level.narration(manual.promise, 'ml', true, 'replay');
  manual.resolve();
  await manual.promise;
  await Promise.resolve();
  await Promise.resolve();
  level.finish(false);
  runner.end(true);
  await runner.flush();
  [saved] = await listRunnerEvents(repo, 'S-1', 'a', 1);
  const manualInteraction = saved.interactions.find(
    (x) => x.eventType === 'ASSISTANCE_REQUESTED',
  );
  assert.ok(manualInteraction);
  const manualStimulus = saved.stimuli.find(
    (x) =>
      x.stimulusType === 'AUDIO' &&
      (x.content as { audioAssetId?: string }).audioAssetId ===
        'instruction-ml',
  );
  assert.ok(manualStimulus);
  assert.equal(
    (manualStimulus.content as { source?: string }).source,
    undefined,
  );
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

async function runOneTrial(withAutoReplay: boolean) {
  const catalogue = reviewed();
  const db = await openMemoryDb(createMemoryDbState());
  createSyntheticStudent(db, 's');
  const repo = db.getAdaptiveRepository();
  const assessment = db.createAssessment({
    id: 'a',
    student_id: 's',
    question_set_id: 'set',
    folder_name: 'test',
    folder_path: '/test',
    status: 'in_progress',
  }) as Assessment;
  repo.saveLearningProfile({
    studentId: 's',
    teacherVerified: true,
    preferences: {
      profile4B: { repeatInstructions: 'yes', narrationLanguage: 'ml' },
    },
  });
  const capture = new RunnerCapture(repo, 's', 'a');
  const service = new LiveSession(
    repo as unknown as Window['manovikas']['adaptive'],
    capture,
    catalogue,
  );
  const id = db.createAssessmentQuestion({
    assessment_id: 'a',
    question_number: 1,
    activity_id: 'builtin-pic-match',
    folder_path: '/q1',
  });
  const q = {
    id,
    assessment_id: 'a',
    question_number: 1,
    activity_id: 'builtin-pic-match',
    config: {
      mode: 'identify',
      options: ['1', '2'],
      answer: '1',
      objectiveId: catalogue.objectives[0].id,
      scope: 'OBJECTIVE_ASSESSMENT',
      mappingVersion: '1',
      curriculumContentId: 'fixture',
    },
  } as AssessmentQuestion;
  capture.begin(q, settings);
  const level = capture.current!;
  const plan = await service.prepare(q, level, settings);
  assert.equal(plan.repeatVerified, true);
  assert.equal(plan.language, 'ml');

  if (withAutoReplay) {
    const playback = deferred();
    level.autoReplay(playback.promise, 'ml', true);
    playback.resolve();
    await playback.promise;
    await Promise.resolve();
    await Promise.resolve();
  }

  const attempt = db.startAttempt({
    assessment_question_id: id,
    started_at: new Date().toISOString(),
  }) as Attempt;
  level.beginAttempt(attempt, false);
  const saved = db.completeAttempt({
    assessment_question_id: id,
    attempt_id: attempt.id,
    is_correct: true,
    completed_at: new Date().toISOString(),
  }) as Attempt;
  level.finish(false);
  await service.close(plan, level, assessment, q, saved, false, false, 'NONE');
  await capture.flush();

  const [events] = await listRunnerEvents(repo, 's', 'a', 1);
  const history = repo.getObjectiveHistory('s', q.config.objectiveId as string);
  const baseline = repo.getStudentBaseline(
    's',
    q.config.objectiveId as string,
  );
  return { saved, events, history, baseline };
}

test('automatic replay does not change answers, scores, performance records or baselines', async () => {
  const without = await runOneTrial(false);
  const withAuto = await runOneTrial(true);

  assert.equal(without.saved.is_correct, 1);
  assert.equal(withAuto.saved.is_correct, 1);
  assert.equal(withAuto.saved.is_correct, without.saved.is_correct);

  const interactionTypes = (run: typeof without) =>
    run.events.interactions.map((x) => x.eventType);
  assert.deepEqual(
    interactionTypes(withAuto),
    interactionTypes(without),
  );
  assert.ok(
    !interactionTypes(withAuto).includes('ASSISTANCE_REQUESTED'),
  );

  const performanceShape = (run: typeof without) =>
    run.history.performanceRecords.map((record) => ({
      outcome: record.outcome,
      assistanceType: record.assistanceType,
      attemptNumber: record.attemptNumber,
      isFirstAttempt: record.isFirstAttempt,
      assistanceRequested: record.assistanceRequested,
      responseClassification: record.responseClassification,
    }));
  assert.deepEqual(
    performanceShape(withAuto),
    performanceShape(without),
  );
  assert.ok(performanceShape(withAuto).length > 0);

  assert.equal(
    withAuto.baseline?.sampleSize,
    without.baseline?.sampleSize,
  );
  assert.equal(
    withAuto.baseline?.successRate,
    without.baseline?.successRate,
  );
  assert.ok(withAuto.baseline);
  assert.equal(withAuto.baseline.sampleSize, 1);
  assert.equal(withAuto.baseline.successRate, 1);

  const autoStimuli = (run: typeof without) =>
    run.events.stimuli.filter(
      (x) => (x.content as { source?: string }).source === 'AUTO_REPLAY',
    );
  assert.equal(autoStimuli(without).length, 0);
  assert.equal(autoStimuli(withAuto).length, 1);
});
