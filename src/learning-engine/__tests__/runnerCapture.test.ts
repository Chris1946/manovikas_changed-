import test from 'node:test';
import assert from 'node:assert/strict';
import { RunnerCapture } from '../events/RunnerCapture';
import { listRunnerEvents, type EventPort } from '../events/EventStore';
import {
  createMemoryDbState,
  createSyntheticStudent,
  openMemoryDb,
} from './helpers/adaptiveTestDb';
import type { InteractionEventRecord } from '../../../electron/lib/adaptiveRepositoryTypes';
const settings = {
  language: 'ml',
  narrationLanguage: 'ml',
  musicEnabled: true,
  voiceNarration: true,
  soundEffects: true,
} as const;
const q = {
  id: 'q1',
  activity_id: 'builtin-mouse-single-click',
  question_number: 1,
  config: { answer: 'DO_NOT_STORE' },
};
async function setup() {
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
  runner.begin(q, settings);
  const l = runner.current!;
  l.beginAttempt({ id: 'attempt', attempt_number: 1 }, false);
  l.visual('#FFFFFF', '#123456', 18, 2, ['#AA0000', 'blocked']);
  return { runner, l, repo, state, db };
}
test('live capture persists ordered interactions, trial, association and playback across restart', async () => {
  const { runner, l, state } = await setup();
  runner.begin(q, settings);
  l.narration(Promise.resolve(), 'ml', true, 'intro');
  await Promise.resolve();
  l.music(false);
  runner.pause(true);
  l.action('ITEM_PLACED');
  runner.pause(false);
  l.action('COLOUR_PICKED', '#AA0000');
  l.attemptDone(500);
  l.finish(false);
  runner.end(true);
  runner.end();
  await runner.flush();
  const repo = (await openMemoryDb(state)).getAdaptiveRepository();
  const [saved] = await listRunnerEvents(repo, 'S-1', 'a', 1);
  assert.equal(saved.session.state, 'COMPLETED');
  assert.equal(repo.getTrial(l.trialId)?.status, 'COMPLETED');
  const types = saved.interactions.map((x) => x.eventType);
  assert.deepEqual(types, [
    'LEVEL_PRESENTED',
    'ACTIVITY_STARTED',
    'ATTEMPT_STARTED',
    'INSTRUCTION_NARRATED',
    'MUSIC_TOGGLED',
    'SESSION_PAUSED',
    'PAUSED',
    'SESSION_RESUMED',
    'RESUMED',
    'COLOUR_PICKED',
    'TARGET_SELECTED',
    'ATTEMPT_COMPLETED',
    'ANSWER_SUBMITTED',
    'ACTIVITY_COMPLETED',
    'ASSESSMENT_COMPLETED',
  ]);
  assert.ok(
    saved.interactions.every((e) => e.effectiveConfigHash && !e.objectiveId),
  );
  assert.ok(saved.stimuli.some((x) => x.stimulusType === 'VISUAL'));
  assert.ok(
    saved.stimuli.some(
      (x) =>
        x.stimulusType === 'CONFIG_CHANGE' &&
        (x.content as { newValue: boolean }).newValue === false,
    ),
  );
  assert.ok(saved.stimuli.some((x) => x.stimulusType === 'AUDIO'));
  assert.ok(
    saved.stimuli.some(
      (x) =>
        x.stimulusType === 'ASSOCIATION' &&
        (x.content as { causalInference: boolean }).causalInference === false,
    ),
  );
  assert.equal(
    (
      saved.interactions.find((e) => e.eventType === 'MUSIC_TOGGLED')
        ?.payload as { enabled: boolean }
    ).enabled,
    false,
  );
  assert.equal(
    typeof (
      saved.interactions.find((e) => e.eventType === 'TARGET_SELECTED')
        ?.payload as { responseLatencyMs: number }
    ).responseLatencyMs,
    'number',
  );
  assert.doesNotMatch(
    JSON.stringify(saved),
    /DO_NOT_STORE|blocked|Synthetic Child/,
  );
});
test('one text marker per trial, scoped queries, skip and stop keep separate outcomes', async () => {
  const { runner, l, repo } = await setup();
  for (let i = 0; i < 100; i++) l.action('TEXT_ENTERED');
  l.observation();
  l.action('ROUND_RESET');
  l.finish(true);
  runner.begin({ ...q, id: 'q2', question_number: 2 }, settings);
  const next = runner.current!;
  next.beginAttempt({ id: 'attempt2', attempt_number: 2 }, true);
  next.narration(Promise.resolve(), 'en', false, 'replay');
  runner.end();
  await runner.flush();
  const [first] = await listRunnerEvents(repo, 'S-1', 'a', 1);
  const [second] = await listRunnerEvents(repo, 'S-1', 'a', 2);
  assert.equal(
    first.interactions.filter((e) => e.eventType === 'TEXT_ENTERED').length,
    1,
  );
  assert.ok(first.interactions.some((e) => e.eventType === 'SKIPPED'));
  assert.ok(second.interactions.every((e) => e.trialId === next.trialId));
  assert.ok(
    second.interactions.some((e) => e.eventType === 'ASSISTANCE_REQUESTED'),
  );
  assert.ok(
    second.stimuli.some((e) => (e.content as { muted: boolean }).muted),
  );
  assert.equal(second.interactions.at(-1)?.eventType, 'STOPPED');
  assert.equal(second.session.state, 'CANCELLED');
  assert.deepEqual(await listRunnerEvents(repo, 'S-1', 'other'), []);
  assert.deepEqual(await listRunnerEvents(repo, 'other'), []);
});
test('batch retry preserves identifiers and never stores arbitrary colour text', async () => {
  let writes = 0;
  const batches: (readonly InteractionEventRecord[])[] = [];
  const port: EventPort = {
    saveSession() {},
    saveTrial() {},
    saveStimulusEvents() {},
    async saveInteractionEvents(batch) {
      batches.push(batch);
      if (++writes === 1) throw Error('temporary');
    },
  };
  const r = new RunnerCapture(port, 's', 'a');
  r.begin(q, settings);
  r.current!.action('COLOUR_PICKED', 'secret note');
  r.current!.action('OPTION_SELECTED');
  assert.equal(writes, 0);
  await r.flush();
  assert.equal(writes, 2);
  assert.deepEqual(batches[0], batches[1]);
  assert.ok(batches[0].length >= 4);
  assert.doesNotMatch(JSON.stringify(batches), /secret note/);
});
test('music, audio interruption and explicit teacher finish do not fabricate a completed trial', async () => {
  const { runner, l, repo } = await setup();
  l.narration(new Promise(() => {}), 'ml', true, 'intro');
  runner.pause(true);
  runner.end(true, true);
  await runner.flush();
  const [s] = await listRunnerEvents(repo, 'S-1');
  assert.equal(repo.getTrial(l.trialId)?.status, 'CANCELLED');
  assert.ok(s.interactions.some((e) => e.eventType === 'TEACHER_OVERRIDE'));
  assert.ok(
    s.stimuli.some((e) => (e.content as { interrupted: boolean }).interrupted),
  );
  assert.ok(!s.interactions.some((e) => e.eventType === 'ATTEMPT_COMPLETED'));
});
test('replaying identical interaction and stimulus batches is idempotent', async () => {
  const { runner, l, repo } = await setup();
  l.action('PAIR_SELECTED');
  runner.end();
  await runner.flush();
  const i = repo.listInteractionEvents(runner.sessionId),
    s = repo.listStimulusEvents(runner.sessionId);
  assert.equal(repo.saveInteractionEvents(i).inserted, 0);
  assert.equal(repo.saveStimulusEvents(s).inserted, 0);
});
