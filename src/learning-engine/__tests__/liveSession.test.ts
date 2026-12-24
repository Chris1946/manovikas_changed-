import test from 'node:test';
import assert from 'node:assert/strict';
import { LiveSession, linkFor } from '../services/LiveSession';
import { RunnerCapture } from '../events/RunnerCapture';
import {
  openMemoryDb,
  createMemoryDbState,
  createSyntheticStudent,
} from './helpers/adaptiveTestDb';
import { handbookDraft, type Catalogue } from '../curriculum';
import type {
  Assessment,
  Settings,
  AssessmentQuestion,
  Attempt,
} from '../../types';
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
async function setup(profile = {}, verified = true, c = handbookDraft()) {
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
    preferences: { profile4B: profile },
    teacherVerified: verified,
  });
  const capture = new RunnerCapture(repo, 's', 'a');
  const service = new LiveSession(
    repo as unknown as Window['manovikas']['adaptive'],
    capture,
    c,
  );
  let i = 0;
  async function start() {
    const id = db.createAssessmentQuestion({
      assessment_id: 'a',
      question_number: ++i,
      activity_id: 'builtin-pic-match',
      folder_path: '/q' + i,
    });
    const q = {
      id,
      assessment_id: 'a',
      question_number: i,
      activity_id: 'builtin-pic-match',
      config: {
        mode: 'identify',
        options: ['1', '2'],
        answer: '1',
        objectiveId: c.objectives[0].id,
        scope: 'OBJECTIVE_ASSESSMENT',
        mappingVersion: '1',
        curriculumContentId: 'fixture',
      },
    } as AssessmentQuestion;
    capture.begin(q, settings);
    const l = capture.current!;
    const p = await service.prepare(q, l, settings);
    async function end(skipped = false) {
      const a = db.startAttempt({
        assessment_question_id: id,
        started_at: new Date().toISOString(),
      }) as Attempt;
      l.beginAttempt(a, false);
      const saved = db.completeAttempt({
        assessment_question_id: id,
        attempt_id: a.id,
        is_correct: skipped ? undefined : true,
        completed_at: new Date().toISOString(),
      }) as Attempt;
      l.finish(skipped);
      await service.close(p, l, assessment, q, saved, skipped, false, 'NONE');
    }
    return { p, l, q, end };
  }
  return { start, capture, service, repo };
}
test('unverified preferences and handbook drafts cannot activate a support or a baseline', async () => {
  const { start, repo } = await setup({ largeTargets: 'yes' }, false);
  const { p, end, q } = await start();
  assert.equal(p.flags.size, undefined);
  assert.equal(p.link, undefined);
  await end();
  assert.equal(repo.getStudentBaseline('s', q.config.objectiveId), null);
});
test('approved mapping records a real closed trial and a skip never lowers the baseline', async () => {
  const c = reviewed();
  const { start, repo } = await setup({}, true, c);
  const a = await start();
  assert.ok(a.p.link);
  assert.equal(
    linkFor(c, { ...a.q, config: { ...a.q.config, mappingVersion: '2' } }),
    undefined,
  );
  await a.end();
  await (await start()).end(true);
  const baseline = repo.getStudentBaseline('s', a.q.config.objectiveId);
  assert.equal(baseline?.sampleSize, 1);
  assert.equal(baseline.successRate, 1);
});
test('review is scoped, requires identity, rejects duplicate actions and suppresses rejected suggestions', async () => {
  const { start, service, repo } = await setup({ visualDemonstration: 'yes' });
  const { p, l, q, end } = await start();
  assert.equal(p.suggestion?.type, 'VISUAL_DEMONSTRATION');
  await assert.rejects(service.review(p, q, l, '', 'APPROVED', 'test'));
  const next = await service.review(p, q, l, 'teacher', 'REJECTED', 'test');
  assert.equal(next.flags.demonstration, undefined);
  await assert.rejects(service.review(p, q, l, 'teacher', 'APPROVED', 'test'));
  assert.equal(
    repo.listDecisionOutcomes(p.proposalId!)[0].teacherId,
    'teacher',
  );
  await end();
  const b = await start();
  await assert.rejects(
    service.review(p, b.q, b.l, 'teacher', 'APPROVED', 'test'),
  );
  assert.equal(b.p.suggestion, undefined);
});
test('auto adjustment respects profile opt-in, cooldown and session cap', async () => {
  const { start } = await setup({ extendedResponseTime: 'yes' });
  const levels = [];
  for (let i = 1; i <= 10; i++) {
    const { p, end } = await start();
    if (p.flags.hideTimer) levels.push(i);
    await end(true);
  }
  assert.deepEqual(levels, [3, 6]);
});
test('without opt-in two skips only propose a teacher-reviewed support', async () => {
  const { start } = await setup();
  await (await start()).end(true);
  await (await start()).end(true);
  const { p } = await start();
  assert.equal(p.flags.hideTimer, undefined);
  assert.equal(p.suggestion?.type, 'PROVIDE_EXTRA_TIME_OR_NO_TIMER');
});
test('muted profile suppresses voice, replay and music', async () => {
  const { start } = await setup({
    repeatInstructions: 'yes',
    soundPreference: 'DISLIKES',
  });
  const { p } = await start();
  assert.ok(p.flags.muted);
  assert.equal(p.voice, false);
  assert.equal(p.music, false);
  assert.equal(p.flags.replay, undefined);
  assert.ok(!p.choices.some((a) => a.type === 'REPEAT_INSTRUCTION'));
});
test('teacher override replaces the automatic decision while retaining verified defaults', async () => {
  const { start, service } = await setup({
    largeTargets: 'yes',
    extendedResponseTime: 'yes',
  });
  await (await start()).end(true);
  await (await start()).end(true);
  const { p, q, l } = await start();
  assert.ok(p.automaticId);
  const next = await service.review(
    p,
    q,
    l,
    'teacher',
    'OVERRIDE',
    'Prefer calm',
    p.choices.find((x) => x.type === 'REDUCE_DISTRACTIONS'),
  );
  assert.equal(next.flags.hideTimer, undefined);
  assert.ok(next.flags.calm);
  assert.equal(next.flags.size, 'LARGE');
  assert.ok(!next.applied.includes(p.automaticId));
});
