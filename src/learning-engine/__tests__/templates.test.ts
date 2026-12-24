import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createActivityInstance,
  createSeededRandom,
  evaluateMatching,
  evaluateSelection,
  evaluateSequence,
  getNextExpectedStep,
  getPublishedTemplates,
  getRendererCompatibility,
  getSupportedTemplates,
  getTemplateById,
  getTemplateCapabilities,
  getTemplatesForObjective,
  handbookDraft,
  advanceGuided,
  applyAdaptation,
  createGuidedProgress,
  getGuidedEvidenceStatus,
  recordTeacherObservation,
  registerTemplate,
  resetSequence,
  undoSequenceStep,
  validateAdaptation,
  validateTemplateConfiguration,
  type GuidedActivityConfiguration,
  type MatchingConfiguration,
  type SelectionConfiguration,
  type SequencingConfiguration,
  type TemplateConfigBase,
} from '../index';

const handbook = handbookDraft();
function objective(id: string) {
  const found = handbook.objectives.find((o) => o.id === id);
  assert.ok(found, id);
  return found;
}
function base(objectiveId: string): TemplateConfigBase {
  const o = objective(objectiveId);
  return {
    templateId: 'synthetic-template',
    templateVersion: '1.0.0',
    curriculumModuleId: o.moduleId,
    curriculumActivityId: o.id.slice(0, 6),
    learningObjectiveId: o.id,
    intendedSkillIds: [o.primarySkillIds[0]],
    activityPhase: 'GUIDED_PRACTICE',
    titleMl: 'ചിത്രം ചേർക്കുക',
    instructionsMl: 'ശരിയായ കാര്യം തിരഞ്ഞെടുക്കുക',
    difficultyConfiguration: {},
    presentationConfiguration: {},
    interactionConfiguration: { method: 'TAP' },
    assistanceConfiguration: {},
    feedbackConfiguration: {
      correctMl: 'ശരിയാണ്',
      incorrectMl: 'വീണ്ടും ശ്രമിക്കുക',
    },
    evidenceRequirements: [
      {
        kind: 'DIGITAL_RESPONSE',
        descriptionMl: 'ഡിജിറ്റൽ ഉത്തരം',
        required: true,
      },
    ],
    requiredAssets: [],
    validationStatus: 'DRAFT',
  };
}

function matching(
  overrides: Partial<MatchingConfiguration> = {},
): MatchingConfiguration {
  return {
    ...base('M01A01-O01'),
    templateId: 'matching-template',
    kind: 'MATCHING',
    matchingMode: 'WORD_PICTURE',
    leftItems: [
      { id: 'l-cat', labelMl: 'പൂച്ച' },
      { id: 'l-dog', labelMl: 'നായ' },
    ],
    rightItems: [
      { id: 'r-cat', symbol: '🐈' },
      { id: 'r-dog', symbol: '🐕' },
      { id: 'r-cat-alt', symbol: '🐱' },
    ],
    pairs: [
      { leftId: 'l-cat', rightIds: ['r-cat'] },
      { leftId: 'l-dog', rightIds: ['r-dog'] },
    ],
    ...overrides,
  };
}

function selection(
  overrides: Partial<SelectionConfiguration> = {},
): SelectionConfiguration {
  return {
    ...base('M01A03-O03'),
    templateId: 'selection-template',
    kind: 'SELECTION',
    selectionMode: 'SINGLE',
    promptMl: 'ഏതാണ് ഉത്തരം?',
    options: [
      { id: 'opt-cat', labelMl: 'പൂച്ച' },
      { id: 'opt-dog', labelMl: 'നായ' },
      { id: 'opt-cow', symbol: '🐄' },
    ],
    answerIds: ['opt-cat'],
    scored: true,
    ...overrides,
  };
}

function sequencing(
  overrides: Partial<SequencingConfiguration> = {},
): SequencingConfiguration {
  return {
    ...base('M01A01-O04'),
    templateId: 'sequencing-template',
    kind: 'SEQUENCING',
    sequencingMode: 'LIFE_CYCLE',
    items: [
      { id: 'egg', labelMl: 'മുട്ട' },
      { id: 'chick', labelMl: 'കോഴിക്കുഞ്ഞ്' },
      { id: 'hen', labelMl: 'കോഴി' },
    ],
    correctSequences: [
      ['egg', 'chick', 'hen'],
      ['egg', 'hen', 'chick'],
    ],
    ...overrides,
  };
}

function guided(
  overrides: Partial<GuidedActivityConfiguration> = {},
): GuidedActivityConfiguration {
  return {
    ...base('M05A01-O01'),
    templateId: 'guided-activity-template',
    kind: 'GUIDED',
    materials: ['ത്രെഡ്', 'മണി'],
    steps: [
      {
        stepId: 's1',
        instructionsMl: 'ത്രെഡ് എടുക്കുക',
        expectedActionMl: 'ത്രെഡ് എടുത്തു',
        requiresTeacherObservation: true,
      },
      {
        stepId: 's2',
        instructionsMl: 'മണി കോർക്കുക',
        expectedActionMl: 'മണി കോർത്തു',
        requiresTeacherObservation: true,
      },
    ],
    allowSkip: true,
    allowPause: true,
    allowRepeat: true,
    evidenceRequirements: [
      {
        kind: 'REAL_WORLD_PERFORMANCE',
        descriptionMl: 'യഥാർത്ഥ പ്രവർത്തനം',
        required: true,
      },
    ],
    ...overrides,
  };
}

test('matching template validates and evaluates correct pairs', () => {
  const config = matching();
  assert.deepEqual(validateTemplateConfiguration(config).errors, []);
  const result = evaluateMatching(config, [
    { leftId: 'l-cat', rightId: 'r-cat' },
    { leftId: 'l-dog', rightId: 'r-dog' },
  ]);
  assert.equal(result.correct, true);
  assert.equal(result.unmatchedLeftIds.length, 0);
});

test('matching accepts alternative valid answers', () => {
  const config = matching({
    pairs: [
      { leftId: 'l-cat', rightIds: ['r-cat', 'r-cat-alt'] },
      { leftId: 'l-dog', rightIds: ['r-dog'] },
    ],
  });
  assert.deepEqual(validateTemplateConfiguration(config).errors, []);
  const result = evaluateMatching(config, [
    { leftId: 'l-cat', rightId: 'r-cat-alt' },
    { leftId: 'l-dog', rightId: 'r-dog' },
  ]);
  assert.equal(result.correct, true);
  assert.equal(result.pairResults[0].expectedRightIds.length, 2);
});

test('matching rejects incorrect and incomplete answers', () => {
  const config = matching();
  const wrong = evaluateMatching(config, [
    { leftId: 'l-cat', rightId: 'r-dog' },
    { leftId: 'l-dog', rightId: 'r-cat' },
  ]);
  assert.equal(wrong.correct, false);
  assert.ok(wrong.pairResults.every((r) => !r.correct));
  const incomplete = evaluateMatching(config, [
    { leftId: 'l-cat', rightId: 'r-cat' },
  ]);
  assert.equal(incomplete.correct, false);
  assert.deepEqual(incomplete.unmatchedLeftIds, ['l-dog']);
});

test('selection supports single and multiple answers', () => {
  const single = selection();
  assert.equal(evaluateSelection(single, ['opt-cat']).correct, true);
  assert.equal(evaluateSelection(single, ['opt-dog']).correct, false);
  const multiple = selection({
    selectionMode: 'MULTIPLE',
    answerIds: ['opt-cat', 'opt-dog'],
  });
  assert.equal(evaluateSelection(multiple, ['opt-cat', 'opt-dog']).correct, true);
  assert.equal(evaluateSelection(multiple, ['opt-cat']).correct, false);
  assert.equal(
    evaluateSelection(multiple, ['opt-cat', 'opt-dog', 'opt-cow']).correct,
    false,
  );
});

test('preference selection is never scored', () => {
  const preference = selection({
    selectionMode: 'PREFERENCE',
    scored: false,
    answerIds: [],
  });
  assert.deepEqual(validateTemplateConfiguration(preference).errors, []);
  const result = evaluateSelection(preference, ['opt-dog']);
  assert.equal(result.scored, false);
  assert.equal(result.correct, null);
  const invalid = selection({
    selectionMode: 'PREFERENCE',
    scored: false,
    answerIds: ['opt-cat'],
  });
  assert.match(
    validateTemplateConfiguration(invalid).errors.join(' '),
    /preference questions must not be scored/,
  );
});

test('sequencing validates a correct order and alternatives', () => {
  const config = sequencing();
  assert.deepEqual(validateTemplateConfiguration(config).errors, []);
  assert.deepEqual(evaluateSequence(config, ['egg', 'chick', 'hen']), {
    correct: true,
    matchedSequenceIndex: 0,
    attempt: ['egg', 'chick', 'hen'],
  });
  const alternative = evaluateSequence(config, ['egg', 'hen', 'chick']);
  assert.equal(alternative.correct, true);
  assert.equal(alternative.matchedSequenceIndex, 1);
  assert.equal(evaluateSequence(config, ['hen', 'egg', 'chick']).correct, false);
});

test('sequencing supports undo, reset and guided next step', () => {
  assert.deepEqual(undoSequenceStep(['egg', 'chick']), ['egg']);
  assert.deepEqual(resetSequence(), []);
  assert.equal(getNextExpectedStep(sequencing(), []), 'egg');
  assert.equal(getNextExpectedStep(sequencing(), ['egg']), 'chick');
});

test('guided activity progresses through steps and actions', () => {
  const config = guided();
  let progress = createGuidedProgress(config);
  progress = advanceGuided(config, progress, 'NEXT');
  assert.deepEqual(progress.completedStepIds, ['s1']);
  progress = advanceGuided(config, progress, 'SKIP');
  assert.deepEqual(progress.skippedStepIds, ['s2']);
  progress = advanceGuided(config, progress, 'PAUSE');
  assert.equal(progress.paused, true);
  const paused = advanceGuided(config, progress, 'NEXT');
  assert.equal(paused.currentStepIndex, progress.currentStepIndex);
  progress = advanceGuided(config, paused, 'RESUME');
  progress = advanceGuided(config, progress, 'REPEAT');
  assert.equal(progress.repeats, 1);
});

test('guided digital completion never establishes real-world independence', () => {
  const config = guided();
  let progress = createGuidedProgress(config);
  progress = advanceGuided(config, progress, 'NEXT');
  progress = advanceGuided(config, progress, 'NEXT');
  const digitalOnly = getGuidedEvidenceStatus(progress, []);
  assert.equal(digitalOnly.independentCompletion, null);
  assert.equal(digitalOnly.realWorldEvidence, 'PENDING_TEACHER_OBSERVATION');
  const observations = recordTeacherObservation(config, [], {
    stepId: 's1',
    assistance: 'NONE',
    independent: true,
  });
  const observed = getGuidedEvidenceStatus(progress, observations);
  assert.equal(observed.independentCompletion, true);
  assert.equal(observed.realWorldEvidence, 'RECORDED');
  const assisted = recordTeacherObservation(config, observations, {
    stepId: 's2',
    assistance: 'VERBAL_PROMPT',
    independent: false,
  });
  assert.equal(getGuidedEvidenceStatus(progress, assisted).independentCompletion, false);
  assert.throws(
    () =>
      recordTeacherObservation(config, [], {
        stepId: 'nope',
        assistance: 'NONE',
        independent: true,
      }),
    /Unknown guided step/,
  );
  assert.match(
    validateTemplateConfiguration(
      guided({
        evidenceRequirements: [
          {
            kind: 'DIGITAL_RESPONSE',
            descriptionMl: 'ഡിജിറ്റൽ ഉത്തരം',
            required: true,
          },
        ],
      }),
    ).errors.join(' '),
    /guided activity requires real-world evidence/,
  );
});

test('invalid asset references are rejected', () => {
  const missingNarration = matching({ narrationAssetId: 'audio-cat' });
  assert.match(
    validateTemplateConfiguration(missingNarration).errors.join(' '),
    /missing asset reference audio-cat/,
  );
  const missingImage = matching({
    leftItems: [{ id: 'l-cat', imageAssetId: 'img-cat' }],
  });
  assert.match(
    validateTemplateConfiguration(missingImage).errors.join(' '),
    /missing asset reference img-cat/,
  );
  const valid = matching({
    narrationAssetId: 'audio-cat',
    requiredAssets: ['audio-cat'],
  });
  assert.deepEqual(validateTemplateConfiguration(valid).errors, []);
});

test('invalid objective and curriculum references are rejected', () => {
  const unknownObjective = matching({ learningObjectiveId: 'M99A99-O99' });
  assert.match(
    validateTemplateConfiguration(unknownObjective).errors.join(' '),
    /unknown objective/,
  );
  const unknownActivity = matching({ curriculumActivityId: 'M99A99' });
  assert.match(
    validateTemplateConfiguration(unknownActivity).errors.join(' '),
    /unknown curriculum activity/,
  );
  const notInActivity = matching({ curriculumActivityId: 'M01A02' });
  assert.match(
    validateTemplateConfiguration(notInActivity).errors.join(' '),
    /objective not in activity/,
  );
  const wrongModule = matching({ curriculumModuleId: 3 });
  assert.match(
    validateTemplateConfiguration(wrongModule).errors.join(' '),
    /module mismatch/,
  );
  const unrelatedSkill = matching({ intendedSkillIds: ['digital'] });
  assert.match(
    validateTemplateConfiguration(unrelatedSkill).errors.join(' '),
    /unrelated skill/,
  );
});

test('duplicate identifiers are rejected', () => {
  const duplicateOptions = selection({
    options: [
      { id: 'opt-cat', labelMl: 'പൂച്ച' },
      { id: 'opt-cat', labelMl: 'നായ' },
    ],
  });
  assert.match(
    validateTemplateConfiguration(duplicateOptions).errors.join(' '),
    /duplicate option/,
  );
  const duplicateLeft = matching({
    leftItems: [
      { id: 'l-cat', labelMl: 'പൂച്ച' },
      { id: 'l-cat', labelMl: 'നായ' },
    ],
  });
  assert.match(
    validateTemplateConfiguration(duplicateLeft).errors.join(' '),
    /duplicate left item/,
  );
  const duplicatePair = matching({
    pairs: [
      { leftId: 'l-cat', rightIds: ['r-cat'] },
      { leftId: 'l-cat', rightIds: ['r-dog'] },
    ],
  });
  assert.match(
    validateTemplateConfiguration(duplicatePair).errors.join(' '),
    /duplicate pair left/,
  );
  const duplicateStep = guided({
    steps: [
      {
        stepId: 's1',
        instructionsMl: 'ഒന്ന്',
        expectedActionMl: 'ഒന്ന്',
        requiresTeacherObservation: true,
      },
      {
        stepId: 's1',
        instructionsMl: 'രണ്ട്',
        expectedActionMl: 'രണ്ട്',
        requiresTeacherObservation: true,
      },
    ],
  });
  assert.match(
    validateTemplateConfiguration(duplicateStep).errors.join(' '),
    /duplicate guided step/,
  );
});

test('accessibility adaptations are validated and applied', () => {
  const config = matching();
  const enlarged = applyAdaptation(config, {
    key: 'TARGET_SIZE',
    value: 'LARGE',
    approved: false,
    source: 'R003',
  });
  assert.equal(enlarged.presentationConfiguration.targetSize, 'LARGE');
  assert.equal(enlarged.learningObjectiveId, config.learningObjectiveId);
  assert.deepEqual(enlarged.evidenceRequirements, config.evidenceRequirements);
  assert.throws(
    () =>
      applyAdaptation(config, {
        key: 'PAIR_COUNT',
        value: 1,
        approved: false,
        source: 'R004',
      }),
    /adaptation requires approval/,
  );
  const approved = applyAdaptation(config, {
    key: 'PAIR_COUNT',
    value: 1,
    approved: true,
    source: 'R004',
  });
  assert.equal(approved.difficultyConfiguration.pairCount, 1);
  assert.match(
    validateAdaptation(config, {
      key: 'PAIR_COUNT',
      value: 99,
      approved: true,
      source: 'R004',
    }).join(' '),
    /pair count out of range/,
  );
  assert.match(
    validateAdaptation(config, {
      key: 'HINT_AVAILABILITY',
      value: 'SHOW_ANSWER',
      approved: false,
      source: 'R005',
    }).join(' '),
    /must not reveal answers/,
  );
  assert.match(
    validateAdaptation(config, {
      key: 'INTERACTION_METHOD',
      value: 'DRAG',
      approved: true,
      source: 'R006',
    }).join(' '),
    /dragging must not be required/,
  );
  assert.match(
    validateAdaptation(
      selection({ selectionMode: 'MULTIPLE', answerIds: ['opt-cat', 'opt-dog'] }),
      {
        key: 'CHOICE_COUNT',
        value: 1,
        approved: true,
        source: 'R007',
      },
    ).join(' '),
    /would remove answers/,
  );
});

test('missing Malayalam content is rejected', () => {
  assert.match(
    validateTemplateConfiguration(matching({ titleMl: 'Matching game' })).errors.join(' '),
    /missing Malayalam title/,
  );
  assert.match(
    validateTemplateConfiguration(matching({ instructionsMl: 'Match the pairs' })).errors.join(' '),
    /missing Malayalam instructions/,
  );
  assert.match(
    validateTemplateConfiguration(selection({ promptMl: 'Pick one' })).errors.join(' '),
    /missing Malayalam prompt/,
  );
});

test('answer leakage is prevented', () => {
  const identical = matching({
    rightItems: [
      { id: 'r-cat', labelMl: 'പൂച്ച' },
      { id: 'r-dog', labelMl: 'നായ' },
    ],
  });
  assert.match(
    validateTemplateConfiguration(identical).errors.join(' '),
    /answer disclosure l-cat/,
  );
  assert.deepEqual(
    validateTemplateConfiguration(
      matching({
        identicalLabelsAllowed: true,
        rightItems: [
          { id: 'r-cat', labelMl: 'പൂച്ച' },
          { id: 'r-dog', labelMl: 'നായ' },
        ],
      }),
    ).errors,
    [],
  );
  const flaggedOption = selection({
    options: [
      { id: 'opt-cat', labelMl: 'പൂച്ച', correct: true } as never,
      { id: 'opt-dog', labelMl: 'നായ' },
    ],
  });
  assert.match(
    validateTemplateConfiguration(flaggedOption).errors.join(' '),
    /answer disclosure in option opt-cat/,
  );
  const revealingFeedback = selection({
    feedbackConfiguration: {
      correctMl: 'ശരിയാണ്',
      incorrectMl: 'വീണ്ടും ശ്രമിക്കുക',
      showAnswerBeforeResponse: true,
    },
  });
  assert.match(
    validateTemplateConfiguration(revealingFeedback).errors.join(' '),
    /answer disclosure before response/,
  );
});

test('template registry is authoring-only and never publishes drafts', () => {
  assert.deepEqual(getPublishedTemplates(), []);
  const defs = getSupportedTemplates();
  assert.ok(defs.length >= 4);
  assert.ok(defs.every((d) => d.templateId && d.capabilities.length));
  assert.throws(
    () => registerTemplate(defs[0]),
    /Duplicate template/,
  );
  registerTemplate({
    templateId: 'synthetic-template',
    templateVersion: '1.0.0',
    kind: 'GUIDED',
    capabilities: ['GUIDED_STEPS'],
  });
  assert.equal(getTemplateById('synthetic-template')?.kind, 'GUIDED');
  assert.deepEqual(getTemplateCapabilities('matching-template').includes('MATCHING'), true);
  assert.throws(() => getTemplateCapabilities('nope'), /Unknown template/);
});

test('templates follow explicit objective classifications', () => {
  assert.deepEqual(
    getTemplatesForObjective('M02A01-O01').map((t) => t.templateId),
    ['matching-template'],
  );
  assert.deepEqual(
    getTemplatesForObjective('M01A03-O03').map((t) => t.templateId),
    ['selection-template'],
  );
  assert.deepEqual(
    getTemplatesForObjective('M01A01-O04').map((t) => t.templateId),
    ['sequencing-template'],
  );
  assert.deepEqual(getTemplatesForObjective('M05A01-O01'), []);
});

test('renderer compatibility separates template capability from availability', () => {
  const matchingCompat = getRendererCompatibility('matching-template');
  assert.equal(matchingCompat.renderer, 'ActivityRenderer.tsx');
  assert.equal(matchingCompat.compatible, false);
  assert.ok(matchingCompat.missingCapabilities.includes('OPTIONAL_DRAGGING'));
  assert.ok(matchingCompat.missingCapabilities.includes('HINTS'));
  assert.ok(matchingCompat.missingCapabilities.includes('NARRATION'));
  assert.ok(matchingCompat.missingCapabilities.includes('ALTERNATIVE_ANSWERS'));
  assert.ok(matchingCompat.supportedCapabilities.includes('TAP_SELECTION'));
  const sequencingCompat = getRendererCompatibility('sequencing-template');
  assert.ok(sequencingCompat.missingCapabilities.includes('IMAGE_ITEMS'));
  assert.ok(sequencingCompat.missingCapabilities.includes('UNDO'));
  const guidedCompat = getRendererCompatibility('guided-activity-template');
  assert.ok(guidedCompat.missingCapabilities.includes('TEACHER_OBSERVATION'));
  assert.ok(guidedCompat.missingCapabilities.includes('ASSISTANCE_RECORDING'));
  const selectionCompat = getRendererCompatibility('selection-template');
  assert.ok(selectionCompat.supportedCapabilities.includes('MULTIPLE_SELECTION'));
  assert.ok(selectionCompat.missingCapabilities.includes('UNSCORED_PREFERENCE'));
});

test('activity instances are deterministic with injected randomness', () => {
  const config = selection({ randomizeOrder: undefined } as never);
  const a = createActivityInstance(config, {
    rng: createSeededRandom(42),
    instanceId: 'test-instance',
  });
  const b = createActivityInstance(config, {
    rng: createSeededRandom(42),
    instanceId: 'test-instance',
  });
  assert.deepEqual(a.prepared, b.prepared);
  assert.equal(a.instanceId, 'test-instance');
  assert.equal(a.validationStatus, 'DRAFT');
  assert.equal(a.learningObjectiveId, config.learningObjectiveId);
  assert.throws(
    () => createActivityInstance(matching({ learningObjectiveId: 'nope' })),
    /unknown objective/,
  );
  const matchingInstance = createActivityInstance(matching(), {
    rng: createSeededRandom(1),
  });
  assert.equal((matchingInstance.prepared.left as unknown[]).length, 2);
  assert.equal((matchingInstance.prepared.right as unknown[]).length, 2);
  const guidedInstance = createActivityInstance(guided(), {
    rng: createSeededRandom(1),
  });
  assert.equal((guidedInstance.prepared.steps as unknown[]).length, 2);
});
