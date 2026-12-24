import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  handbookDraft,
  handbookReviewNotes,
  createRegistry,
} from '../curriculum';

test('all source bullet positions are represented within the correct activity', () => {
  const notes = handbookReviewNotes(),
    d = handbookDraft();
  assert.equal(notes.length, 27);
  assert.equal(
    notes.reduce((n, r) => n + r.bulletCount, 0),
    97,
  );
  assert.equal(d.objectives.length, 103);
  for (const row of notes) {
    const lesson = d.activities.find(
      (a) => a.curriculumActivityId === row.activityId,
    )!;
    assert.deepEqual(
      lesson.learningObjectiveIds,
      row.references.map((o) => o.objectiveId),
    );
    assert.equal(lesson.learningObjectiveIds[0], row.activityId + '-O01');
    assert.equal(row.objectivePage, lesson.sourcePages.pages[0]);
    assert.equal(row.followUpPage, lesson.sourcePages.pages.at(-1));
    assert.deepEqual(
      [...new Set(row.references.map((o) => o.bullet))].sort(),
      Array.from({ length: row.bulletCount }, (_, i) => i + 1),
    );
  }
});
test('every goal is inactive, traceable and has its own assessment opportunity', () => {
  const d = handbookDraft(),
    r = createRegistry(d);
  assert.deepEqual(
    d.objectives.map((o) => o.id).sort(),
    d.activities.flatMap((a) => a.learningObjectiveIds).sort(),
  );
  for (const o of d.objectives) {
    assert.equal(o.isActive, false);
    assert.equal(o.validationStatus, 'DRAFT');
    assert.ok(
      o.realWorldApplication.trim() && o.evidenceRequirements[0].trim(),
    );
    assert.equal(r.getSkillsByObjective(o.id).length, 1);
  }
  assert.deepEqual(d.mappings, []);
});
test('Malayalam family options and follow-ups are separate from teaching prompts', () => {
  for (const a of handbookDraft().activities)
    assert.ok(a.teachingSteps.length >= 4);
  for (const n of handbookReviewNotes())
    for (const text of [n.familyMl, n.followUpMl])
      assert.match(text, /[\u0D05-\u0D39]/u);
});
test('a spoken choice alone cannot demonstrate writing', () => {
  const r = createRegistry(handbookDraft());
  for (const key of ['M01A01-O02', 'M01A04-O04']) {
    const o = r.getObjectiveById(key)!;
    assert.match(o.titleEn, /write|label/i);
    assert.deepEqual(o.supportedResponseMethods, [
      'KEYBOARD',
      'PRACTICAL_ACTION',
    ]);
  }
});
test('authoring changes do not leak into other draft loads', () => {
  const first = handbookReviewNotes();
  first[0].references.splice(0);
  assert.equal(handbookReviewNotes()[0].references.length, 4);
});
