import assert from 'node:assert/strict';
import { test } from 'node:test';
import { practice } from '../curriculum/practice';
import { handbookDraft } from '../curriculum/handbook';

test('each draft lesson has two answerable practice questions and observation goals', () => {
  const { activities, objectives } = handbookDraft();
  const ids = new Set(activities.map((a) => a.curriculumActivityId));
  assert.equal(ids.size, 27);
  let total = 0;
  for (const id of ids) {
    const lesson = practice(id);
    assert.ok(lesson.intro && lesson.icon);
    assert.equal(lesson.questions.length, 2);
    for (const q of lesson.questions) {
      assert.ok(q.prompt && q.answer && q.choices.includes(q.answer));
      assert.equal(new Set(q.choices.filter(Boolean)).size, 3);
    }
    if (lesson.order) {
      assert.ok(lesson.order.length >= 2);
      assert.equal(
        new Set(lesson.order.filter(Boolean)).size,
        lesson.order.length,
      );
    }
    const goals = objectives.filter((o) => o.id.startsWith(id + '-'));
    assert.ok(goals.length);
    total += goals.length;
  }
  assert.equal(total, 103);
});
