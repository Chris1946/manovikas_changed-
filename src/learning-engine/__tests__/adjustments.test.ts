import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAdaptations,
  adjustmentCatalogue,
  actionsForChange,
  actionsForSettings,
  type Adjustment,
  type AdjustmentName,
} from '../adaptations';
import { DEFAULT_PRESENTATION_SETTINGS } from '../decision/DecisionTypes';
const base = {
  mode: 'identify',
  objectiveId: 'o',
  answer: 'B',
  options: ['A', 'B', 'C', 'D'],
  requiredOptionIndices: [1],
  scoring: { points: 5 },
  shortInstructionMl: 'ഒന്ന് തിരഞ്ഞെടുക്കുക',
  hintMl: 'നോക്കുക',
  scaffolds: [
    {
      objectiveId: 'o',
      preservesObjective: true,
      id: 'two',
      indices: [1, 2],
      level: 2,
    },
  ],
};
const reduce: Adjustment = { type: 'REDUCE_OPTIONS', variant: 'two' };
const pair: Adjustment = { type: 'CHUNK_TASK', size: 2 };
const gesture: Adjustment = { type: 'SIMPLIFY_GESTURE' };
const match = {
  mode: 'match',
  pairs: ['a', 'b', 'c', 'd'].map((left) => ({
    left,
    right: left.toUpperCase(),
  })),
};
function approved(
  action: Adjustment,
  config: Record<string, unknown> = base,
  mode: 'PRACTICE' | 'ASSESSMENT' = 'ASSESSMENT',
) {
  return applyAdaptations(config, [action], { mode, approved: [action] });
}
test('no action preserves all keys and returns an independent copy', () => {
  const r = applyAdaptations(base, []);
  assert.deepEqual(r, {
    config: base,
    diff: [],
    flags: {},
    recommendations: [],
  });
  assert.notEqual(r.config.options, base.options);
});
test('unknown operations, arbitrary config patches and malformed sizes fail closed', () => {
  for (const a of [
    { type: 'answer' },
    { type: 'MUTE_AUDIO', answer: 'C' },
    { type: '__proto__' },
    { type: 'CHUNK_TASK', size: 1 },
    { type: 'INCREASE_TARGET_SIZE', size: 'small' },
  ]) {
    assert.throws(() => approved(a as Adjustment));
  }
});
test('teacher-enabled supports alone cannot lower difficulty or approve a different variant', () => {
  for (const policy of [
    { enabled: ['REDUCE_OPTIONS'] as AdjustmentName[] },
    { approved: [{ type: 'REDUCE_OPTIONS', variant: 'other' } as Adjustment] },
  ]) {
    const r = applyAdaptations(base, [reduce], {
      mode: 'ASSESSMENT',
      ...policy,
    });
    assert.equal(r.recommendations[0].reason, 'teacher-review');
    assert.deepEqual(r.config, base);
  }
});
for (const [type, expected] of Object.entries({
  MALAYALAM_FIRST: { language: 'ml' },
  REPEAT_INSTRUCTION: { replay: true },
  INCREASE_TARGET_SIZE: { size: 'LARGE' },
  REDUCE_DISTRACTIONS: { calm: true, music: false },
  PROVIDE_EXTRA_TIME_OR_NO_TIMER: { hideTimer: true },
  MUTE_AUDIO: { muted: true },
})) {
  test(type + ' needs opt-in and leaves answers unchanged', () => {
    const action = { type } as Adjustment;
    assert.equal(applyAdaptations(base, [action]).diff.length, 0);
    const r = applyAdaptations(base, [action], {
      mode: 'ASSESSMENT',
      enabled: [action.type],
    });
    assert.deepEqual(r.flags, expected);
    assert.deepEqual(r.config, base);
  });
}
test('reduction selects an authored subset and never mutates the base, score or objective', () => {
  const copy = structuredClone(base);
  const r = approved(reduce);
  assert.deepEqual(r.config, { ...base, options: ['B', 'C'] });
  assert.deepEqual(r.diff[0].before, base.options);
  assert.deepEqual(base, copy);
  assert.deepEqual(
    approved({ ...reduce }, { ...base, requiredOptionIndices: [0, 1] }).config
      .options,
    base.options,
  );
});
test('missing answer, ambiguous options, one-item choice and objective mismatch are rejected', () => {
  for (const patch of [
    { indices: [0, 3] },
    { indices: [1] },
    { indices: [1, 1] },
    { indices: [1, 10] },
    { preservesObjective: false },
    { objectiveId: 'wrong' },
  ]) {
    const r = approved(reduce, {
      ...base,
      scaffolds: [{ ...base.scaffolds[0], ...patch }],
    });
    assert.equal(r.recommendations[0].reason, 'unsupported');
  }
  assert.equal(
    approved(reduce, { ...base, options: ['b', 'B', 'C', 'D'] }).diff.length,
    0,
  );
  assert.equal(
    approved(reduce, { ...base, mode: 'group-select' }).diff.length,
    0,
  );
});
test('single tap is available only in approved gesture practice', () => {
  for (const mode of ['right-click', 'double-click']) {
    assert.deepEqual(approved(gesture, { mode }, 'PRACTICE').flags, {
      tapPractice: true,
    });
    assert.equal(approved(gesture, { mode }).diff.length, 0);
  }
  assert.equal(
    approved(gesture, { mode: 'free-draw' }, 'PRACTICE').diff.length,
    0,
  );
});
test('matching keeps the entire key and rejects ambiguous or singleton chunks', () => {
  const r = approved(pair, match);
  assert.deepEqual(r.flags, { chunkSize: 2 });
  assert.deepEqual(r.config, match);
  assert.equal(
    approved(pair, { ...match, pairs: match.pairs.slice(0, 3) }).diff.length,
    0,
  );
  assert.equal(
    approved(pair, { ...match, pairs: [...match.pairs, ...match.pairs] }).diff
      .length,
    0,
  );
  assert.equal(approved(pair, { mode: 'order' }).diff.length, 0);
});
test('reviewed demonstration, prompts, guided practice and cue reduction are narrowly scoped', () => {
  assert.equal(
    approved({ type: 'VISUAL_DEMONSTRATION' }).flags.demonstration,
    true,
  );
  assert.equal(
    approved({ type: 'SHORTER_MALAYALAM' }).flags.shortInstruction,
    base.shortInstructionMl,
  );
  assert.equal(approved({ type: 'GUIDED_PRACTICE' }).diff.length, 0);
  assert.equal(
    approved({ type: 'GUIDED_PRACTICE' }, base, 'PRACTICE').flags.guided,
    true,
  );
  assert.equal(approved({ type: 'REDUCE_ANSWER_CUES' }).flags.hideHint, true);
});
test('all seven decision settings map to requests without granting approval', () => {
  assert.deepEqual(actionsForSettings(DEFAULT_PRESENTATION_SETTINGS), []);
  const actions = actionsForSettings({
    targetSize: 'LARGE',
    dragMode: 'TAP_TO_SELECT',
    instructionSupport: 'DEMONSTRATION',
    practiceMode: 'GUIDED_PRACTICE',
    difficultyLevel: 2,
    answerCues: 'REDUCED',
    audioOutput: 'MUTED',
  });
  assert.equal(actions.length, 7);
  assert.equal(applyAdaptations(base, actions).diff.length, 0);
  assert.equal(
    actionsForChange({
      variable: 'instructionSupport',
      value: 'SHORTER_MALAYALAM',
    })[0].type,
    'SHORTER_MALAYALAM',
  );
  assert.throws(() =>
    actionsForSettings({
      ...DEFAULT_PRESENTATION_SETTINGS,
      difficultyLevel: 3,
      maxApprovedDifficultyLevel: 2,
    }),
  );
  assert.throws(() =>
    actionsForChange({ variable: 'difficultyLevel', value: 0 }),
  );
});
test('only one reviewed option transform applies and unknown difficulty stays pending', () => {
  const level: Adjustment = { type: 'DIFFICULTY_LEVEL', level: 2 };
  const r = applyAdaptations(base, [level, reduce], {
    mode: 'ASSESSMENT',
    approved: [level, reduce],
  });
  assert.equal(r.flags.difficultyLevel, 2);
  assert.equal(r.recommendations[0].reason, 'conflict');
  assert.equal(approved({ type: 'DIFFICULTY_LEVEL', level: 9 }).diff.length, 0);
  assert.equal(Object.keys(adjustmentCatalogue).length, 14);
});
