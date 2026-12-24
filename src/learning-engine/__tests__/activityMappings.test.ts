import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVITY_COMPATIBILITY,
  ACTIVITY_MAPPINGS,
  BUILTIN_ACTIVITY_IDS,
  OBJECTIVE_CLASSIFICATIONS,
  TECHNICAL_CATEGORIES,
  createRegistry,
  getActivitiesByCategory,
  getActivitiesForModule,
  getActivitiesForSkill,
  getActivityCapabilities,
  getActivityCategory,
  getCompatibleActivitiesForObjective,
  getMappingCoverageReport,
  getMappingSuitability,
  getObjectiveClassification,
  getObjectivesForActivity,
  getObjectivesRequiringNewRenderers,
  getTeacherObservedObjectives,
  getUnmappedActivities,
  getUnmappedObjectives,
  handbookDraft,
  validateCurriculum,
  type Catalogue,
} from '../curriculum';

type Mutable<T> = { -readonly [P in keyof T]: Mutable<T[P]> };

/** Handbook catalogue with one reviewed technical activity mapping. */
function withMapping(contentId = 'reviewed-content') {
  const d = handbookDraft() as Mutable<Catalogue>;
  const objective = d.objectives[0];
  objective.supportedActivityTypes = ['Picture Matching & Identification'];
  d.existingActivities.push({
    id: 'builtin-pic-match',
    category: 'Picture Matching & Identification',
  });
  d.mappings.push({
    existingActivityId: 'builtin-pic-match',
    curriculumActivityId: d.activities[0].curriculumActivityId,
    primaryObjectiveId: objective.id,
    secondaryObjectiveIds: [],
    intendedSkillIds: [...objective.primarySkillIds],
    mappingStatus: 'DRAFT',
    mappingSource: 'integration test',
    version: '1',
    curriculumContentId: contentId,
  });
  return d;
}

test('handbook draft and built-in catalogue stay integrated', () => {
  const d = handbookDraft();
  assert.equal(d.modules.length, 9);
  assert.equal(d.activities.length, 27);
  assert.equal(d.objectives.length, 103);
  assert.equal(BUILTIN_ACTIVITY_IDS.length, 28);
  assert.equal(new Set(BUILTIN_ACTIVITY_IDS).size, 28);
  assert.deepEqual(validateCurriculum(d), { errors: [], warnings: [] });
});

test('built-in activities expose real technical categories', () => {
  assert.equal(ACTIVITY_COMPATIBILITY.length, 28);
  for (const a of ACTIVITY_COMPATIBILITY) {
    assert.ok(TECHNICAL_CATEGORIES.includes(a.category), a.activityId);
    assert.ok(a.capabilities.length > 0, a.activityId);
    assert.equal(a.requiresCurriculumContent, true);
  }
  assert.deepEqual(
    Object.fromEntries(
      TECHNICAL_CATEGORIES.map((c) => [c, getActivitiesByCategory(c).length]),
    ),
    {
      'Computer Awareness': 2,
      'Mouse Operations': 4,
      'Keyboard Operations': 6,
      'Colour Activities': 5,
      'Picture Matching & Identification': 2,
      'Number Activities': 3,
      'English Letters & Words': 4,
      'Drawing & Colouring': 2,
    },
  );
  assert.equal(getActivityCategory('builtin-num-recognize'), 'Number Activities');
  assert.deepEqual(getActivityCapabilities('builtin-kb-small-word'), ['type-target']);
  assert.throws(() => getActivityCapabilities('builtin-nope'), /Unknown activity id/);
  assert.throws(() => getActivityCategory('builtin-nope'), /Unknown activity id/);
});

test('every handbook objective has one explicit DRAFT classification', () => {
  const d = handbookDraft();
  const ids = new Set(d.objectives.map((o) => o.id));
  const classified = new Set(OBJECTIVE_CLASSIFICATIONS.map((c) => c.objectiveId));
  assert.equal(classified.size, 103);
  assert.equal(OBJECTIVE_CLASSIFICATIONS.length, 103);
  for (const id of ids) assert.ok(classified.has(id), `unclassified ${id}`);
  for (const id of classified) assert.ok(ids.has(id), `orphan classification ${id}`);
  // Existing objective identifiers are preserved and all rows stay DRAFT.
  assert.ok(ids.has('M01A01-O01'));
  for (const o of d.objectives) assert.match(o.id, /^M\d{2}A\d{2}-O\d{2}$/);
  assert.ok(OBJECTIVE_CLASSIFICATIONS.every((c) => c.reviewStatus === 'DRAFT'));
});

test('reference review routes are recorded as recommendations, not quotas', () => {
  const routes = OBJECTIVE_CLASSIFICATIONS.map((c) => c.route);
  const count = (r: string) => routes.filter((x) => x === r).length;
  assert.deepEqual(
    {
      MATCH: count('MATCH'),
      CHOICE: count('CHOICE'),
      ORDER: count('ORDER'),
      TEACHER: count('TEACHER'),
      NEW_TOOL: count('NEW_TOOL'),
    },
    { MATCH: 12, CHOICE: 12, ORDER: 7, TEACHER: 60, NEW_TOOL: 12 },
  );
});

test('delivery kinds distinguish practice, assessment, teacher evidence and renderer gaps', () => {
  const by = (pred: (c: (typeof OBJECTIVE_CLASSIFICATIONS)[number]) => boolean) =>
    OBJECTIVE_CLASSIFICATIONS.filter(pred);
  const configurable = by((c) => c.delivery === 'CONFIGURABLE_TEMPLATE');
  assert.equal(configurable.length, 31);
  assert.equal(
    by(
      (c) =>
        c.delivery === 'CONFIGURABLE_TEMPLATE' &&
        c.evidences === 'OBJECTIVE_ASSESSMENT',
    ).length,
    28,
  );
  assert.equal(
    by(
      (c) =>
        c.delivery === 'CONFIGURABLE_TEMPLATE' &&
        c.evidences === 'SKILL_PRACTICE',
    ).length,
    3,
  );
  for (const c of OBJECTIVE_CLASSIFICATIONS) {
    if (c.delivery === 'CONFIGURABLE_TEMPLATE') {
      assert.ok(c.evidences, c.objectiveId);
    } else {
      assert.equal(c.evidences, null, c.objectiveId);
    }
  }
  assert.equal(by((c) => c.delivery === 'TEACHER_OBSERVED').length, 60);
  assert.equal(by((c) => c.delivery === 'NEW_RENDERER').length, 12);
});

test('no speculative activity mapping is kept', () => {
  assert.equal(ACTIVITY_MAPPINGS.length, 0);
  assert.ok(ACTIVITY_MAPPINGS.every((m) => m.mappingStatus !== 'APPROVED'));
});

test('valid reviewed mapping passes validateCurriculum and createRegistry', () => {
  const d = withMapping();
  assert.deepEqual(validateCurriculum(d), { errors: [], warnings: [] });
  const r = createRegistry(d);
  assert.equal(r.getObjectivesByActivity('builtin-pic-match').length, 1);
});

test('invalid mappings are rejected', () => {
  const cases: [string, (d: Mutable<Catalogue>) => void, RegExp][] = [
    [
      'unknown technical activity',
      (d) => (d.mappings[0].existingActivityId = 'builtin-nope'),
      /unknown activity/,
    ],
    [
      'unknown curriculum activity',
      (d) => (d.mappings[0].curriculumActivityId = 'M99A99'),
      /unknown activity/,
    ],
    [
      'unknown objective',
      (d) => (d.mappings[0].primaryObjectiveId = 'M99A99-O99'),
      /objective not in activity|activity type not supported/,
    ],
    [
      'unsupported activity category',
      (d) => (d.existingActivities[0].category = 'Mouse Operations'),
      /activity type not supported/,
    ],
    [
      'missing curriculum content',
      (d) => delete d.mappings[0].curriculumContentId,
      /missing curriculum content/,
    ],
    [
      'unrelated skill',
      (d) => (d.mappings[0].intendedSkillIds = ['digital']),
      /unrelated skill/,
    ],
    [
      'duplicate mapping',
      (d) => d.mappings.push({ ...d.mappings[0] }),
      /duplicate mapping/,
    ],
    [
      'objective not linked to curriculum activity',
      (d) => (d.activities[0].learningObjectiveIds = []),
      /objective not in activity/,
    ],
    [
      'premature approval',
      (d) => (d.mappings[0].mappingStatus = 'APPROVED'),
      /unreviewed mapping/,
    ],
  ];
  for (const [label, change, pattern] of cases) {
    const d = withMapping();
    change(d);
    assert.match(validateCurriculum(d).errors.join(' '), pattern, label);
    assert.throws(() => createRegistry(d), pattern, label);
  }
});

test('empty supportedActivityTypes never implies compatibility', () => {
  const d = handbookDraft();
  assert.ok(d.objectives.every((o) => o.supportedActivityTypes.length === 0));
  // No mapping can be validated against an objective without an explicit
  // supported activity type, even when the technical activity exists.
  const m = withMapping();
  m.objectives[0].supportedActivityTypes = [];
  assert.match(
    validateCurriculum(m).errors.join(' '),
    /activity type not supported/,
  );
});

test('authoring lookups do not fabricate coverage', () => {
  assert.deepEqual(getCompatibleActivitiesForObjective('M01A01-O01'), []);
  assert.deepEqual(getObjectivesForActivity('builtin-num-recognize'), []);
  assert.deepEqual(getActivitiesForModule(1), []);
  assert.deepEqual(getActivitiesForSkill('vocabulary'), []);
  assert.equal(getUnmappedActivities().length, 28);
  assert.deepEqual(getUnmappedObjectives(), []);
  assert.equal(getTeacherObservedObjectives().length, 60);
  assert.equal(getObjectivesRequiringNewRenderers().length, 12);
  assert.throws(() => getObjectivesForActivity('builtin-nope'), /Unknown activity id/);
  assert.throws(() => getCompatibleActivitiesForObjective('nope'), /Unknown objective id/);
  assert.throws(() => getActivitiesForModule(99), /Unknown module id/);
  assert.throws(() => getActivitiesForSkill('nope'), /Unknown skill id/);
});

test('suitability is explicit and authoring-only', () => {
  assert.equal(getMappingSuitability('M03A01-O01'), 'SKILL_PRACTICE');
  assert.equal(getMappingSuitability('M02A01-O01'), 'CONFIGURABLE');
  assert.equal(getMappingSuitability('M05A01-O01'), 'TEACHER_OBSERVED');
  assert.equal(getMappingSuitability('M06A01-O05'), 'NEW_RENDERER_REQUIRED');
  assert.equal(getMappingSuitability('M01A01-O01'), 'CONFIGURABLE');
  assert.equal(getObjectiveClassification('M01A01-O01')?.route, 'MATCH');
  assert.throws(() => getMappingSuitability('nope'), /Unknown objective id/);
});

test('coverage report keeps zero forced mappings', () => {
  const report = getMappingCoverageReport();
  assert.deepEqual(report, {
    totalObjectives: 103,
    mappedObjectives: 0,
    directObjectives: 0,
    configurableObjectives: 28,
    skillPracticeObjectives: 3,
    teacherObservedObjectives: 60,
    newRendererObjectives: 12,
    unmappedObjectives: 0,
    totalActivities: 28,
    mappedActivities: 0,
    coveragePercent: 0,
  });
});
