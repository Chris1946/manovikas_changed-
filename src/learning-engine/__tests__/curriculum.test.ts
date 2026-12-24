import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  draftCatalogue,
  createRegistry,
  validateCurriculum,
  type Catalogue,
} from '../curriculum';
type Mutable<T> = { -readonly [P in keyof T]: Mutable<T[P]> };
function fixture() {
  const d = draftCatalogue() as Mutable<Catalogue>;
  d.modules[0].activityIds = ['lesson'];
  d.activities.push({
    curriculumActivityId: 'lesson',
    moduleId: 1,
    titleMl: 'കളി',
    titleEn: 'Game',
    sourcePages: { document: 'synthetic', pages: [] },
    learningObjectiveIds: ['one', 'two'],
    teachingSteps: ['ചിത്രം കാണിക്കൂ'],
    requiredMaterials: [],
    validationStatus: 'DRAFT',
  });
  for (const objectiveId of ['one', 'two'])
    d.objectives.push({
      id: objectiveId,
      description: 'Synthetic',
      orderIndex: 0,
      isActive: true,
      moduleId: 1,
      titleMl: 'ചിത്രം',
      titleEn: 'Picture',
      observableCriteria: ['Point at a picture'],
      primarySkillIds: ['picture'],
      supportingSkillIds: ['matching'],
      prerequisiteObjectiveIds: [],
      supportedActivityTypes: ['selection'],
      supportedResponseMethods: ['POINT', 'TAP'],
      evidenceRequirements: ['first choice'],
      realWorldApplication: 'choose a card',
      validationStatus: 'DRAFT',
    });
  for (const id of ['a', 'b']) {
    d.existingActivities.push({ id, category: 'selection' });
    d.mappings.push({
      existingActivityId: id,
      curriculumActivityId: 'lesson',
      primaryObjectiveId: 'one',
      secondaryObjectiveIds: ['two'],
      intendedSkillIds: ['picture'],
      mappingStatus: 'DRAFT',
      mappingSource: 'synthetic',
      version: '1',
      curriculumContentId: 'synthetic-content',
    });
  }
  return d;
}
test('seed has nine modules, 27 draft skills and no lesson imports', () => {
  const d = draftCatalogue() as Mutable<Catalogue>;
  assert.equal(createRegistry(d).getAllModules().length, 9);
  assert.equal(d.skills.length, 27);
  assert.ok(d.skills.every((s) => s.validationStatus === 'DRAFT'));
  assert.equal(d.activities.length, 0);
});
test('lookups and many-to-many relationships', () => {
  const r = createRegistry(fixture());
  assert.equal(r.getModuleById(1)?.nameMl, 'ഭാഷാനൈപുണി');
  assert.equal(r.getActivitiesByModule(1)[0].curriculumActivityId, 'lesson');
  assert.equal(r.getObjectivesByModule(1).length, 2);
  assert.equal(r.getObjectiveById('one')!.validationStatus, 'DRAFT');
  assert.equal(r.getSkillsByObjective('two').length, 2);
  assert.equal(r.getObjectivesByActivity('b').length, 2);
  assert.equal(r.getActivitiesByObjective('two').length, 2);
  assert.deepEqual(r.getObjectivesByActivity('lesson'), []);
});
test('legacy activities remain unmapped', () => {
  const d = fixture();
  d.existingActivities.push({ id: 'old', category: 'quiz' });
  assert.deepEqual(createRegistry(d).warnings, ['unmapped old']);
});
test('draft changes cannot mutate registry', () => {
  const d = fixture(),
    r = createRegistry(d);
  d.objectives[0].titleMl = '';
  r.getSkillsByObjective('one')[0].name = '';
  assert.ok(r.getSkillsByObjective('one')[0].name);
  assert.equal(r.getObjectiveById('one')!.titleMl, 'ചിത്രം');
});
const invalidCases: [string, (d: Mutable<Catalogue>) => void, RegExp][] = [
  ['duplicate ID', (d) => d.skills.push(d.skills[0]), /duplicate skill/],
  ['duplicate map', (d) => d.mappings.push(d.mappings[0]), /duplicate mapping/],
  [
    'unknown module',
    (d) => (d.objectives[0].moduleId = 99 as 1),
    /objective module/,
  ],
  ['unknown activity', (d) => d.existingActivities.pop(), /unknown activity/],
  [
    'missing objective',
    (d) => (d.activities[0].learningObjectiveIds = []),
    /missing objective/,
  ],
  [
    'missing skill',
    (d) => (d.objectives[0].primarySkillIds = ['unknown' as never]),
    /invalid skill/,
  ],
  [
    'mapping mismatch',
    (d) => (d.mappings[0].intendedSkillIds = ['digital']),
    /unrelated skill/,
  ],
  ['language', (d) => (d.activities[0].titleMl = 'Game'), /missing Malayalam/],
  [
    'response',
    (d) => (d.objectives[0].supportedResponseMethods = ['unknown' as never]),
    /unsupported response/,
  ],
  [
    'cycle',
    (d) => {
      d.objectives[0].prerequisiteObjectiveIds = ['two'];
      d.objectives[1].prerequisiteObjectiveIds = ['one'];
    },
    /cycle/,
  ],
  [
    'premature approval',
    (d) => (d.mappings[0].mappingStatus = 'APPROVED'),
    /unreviewed mapping/,
  ],
];
for (const [label, change, pattern] of invalidCases)
  test(label, () => {
    const d = fixture();
    change(d);
    assert.match(validateCurriculum(d).errors.join(' '), pattern);
    assert.throws(() => createRegistry(d), pattern);
  });

test('reviewed active mappings validate without assigning any performance', () => {
  const d = fixture();
  d.activities[0].validationStatus = 'APPROVED';
  d.objectives.forEach((o) => {
    o.validationStatus = 'APPROVED';
  });
  d.skills.forEach((s) => {
    s.validationStatus = 'APPROVED';
  });
  d.mappings[0].mappingStatus = 'APPROVED';
  assert.deepEqual(validateCurriculum(d), { errors: [], warnings: [] });
  d.objectives[0].isActive = false;
  assert.match(validateCurriculum(d).errors.join(' '), /unreviewed mapping/);
});
