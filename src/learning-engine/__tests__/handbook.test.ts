import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  handbookDraft,
  handbookHours,
  createRegistry,
  validateCurriculum,
} from '../curriculum';

test('handbook covers all nine modules and 146 hours', () => {
  const d = handbookDraft();
  assert.deepEqual(
    d.modules.map((m) => m.activityIds.length),
    [5, 3, 3, 3, 2, 3, 3, 2, 3],
  );
  assert.equal(d.activities.length, 27);
  assert.equal(
    d.activities.reduce(
      (sum, a) => sum + handbookHours[a.curriculumActivityId],
      0,
    ),
    146,
  );
  assert.deepEqual(validateCurriculum(d), { errors: [], warnings: [] });
});
test('every lesson has traceable source pages, materials and a draft objective', () => {
  const d = handbookDraft(),
    r = createRegistry(d);
  for (const a of d.activities) {
    assert.ok(
      a.sourcePages.pages.length &&
        a.sourcePages.pages.every((p) => p >= 10 && p <= 147),
    );
    assert.ok(a.requiredMaterials.length && a.teachingSteps.length);
    assert.equal(a.validationStatus, 'DRAFT');
    const o = r.getObjectiveById(a.learningObjectiveIds[0]);
    assert.ok(
      o &&
        o.moduleId === a.moduleId &&
        !o.isActive &&
        o.validationStatus === 'DRAFT',
    );
  }
  assert.equal(d.mappings.length, 0);
});
test('handbook page boundaries preserve shared pages', () => {
  const r = createRegistry(handbookDraft());
  assert.equal(r.getActivitiesByModule(1)[0].sourcePages.pages.at(-1), 19);
  assert.equal(r.getActivitiesByModule(1)[1].sourcePages.pages[0], 19);
  assert.equal(r.getActivitiesByModule(9)[2].sourcePages.pages.at(-1), 147);
});
test('language activity four covers the butterfly life cycle', () => {
  assert.match(
    createRegistry(handbookDraft()).getObjectiveById('M01A04-O01')!.titleEn,
    /butterfly/,
  );
});
