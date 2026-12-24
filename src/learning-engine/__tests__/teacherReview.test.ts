import test from 'node:test';
import assert from 'node:assert/strict';
import { teacherReviewRows, readFeedback } from '../curriculum/teacherReview';
import {
  OBJECTIVE_CLASSIFICATIONS as routes,
  handbookDraft,
} from '../curriculum';
const rows = teacherReviewRows();
const responses = rows.map(({ id }) => ({
  id,
  wording: 'PENDING',
  method: 'REVISE',
  evidence: 'DISCUSS',
  notes: 'മാറ്റം',
}));
const file = { version: 'v1', responses };
test('staff pack links 103 distinct draft goals to 97 source positions', () => {
  assert.equal(new Set(rows.map((r) => r.id)).size, 103);
  assert.equal(new Set(rows.map((r) => [r.page, r.bullet].join('/'))).size, 97);
  assert.equal(rows.filter((r) => r.scope === 'SKILL_PRACTICE').length, 3);
  assert.equal(rows.filter((r) => r.route === 'TEACHER').length, 60);
  assert.ok(rows.every((r) => r.ml && r.reason && r.criterion));
});
test('missing, duplicate and approved recommendations stop the draft export', () => {
  assert.throws(() => teacherReviewRows(routes.slice(1)));
  assert.throws(() => teacherReviewRows([routes[1], ...routes.slice(1)]));
  assert.throws(() =>
    teacherReviewRows([
      { ...routes[0], reviewStatus: 'APPROVED' },
      ...routes.slice(1),
    ]),
  );
});
test('feedback retains Malayalam and cannot publish content', () => {
  assert.deepEqual(readFeedback(file, 'v1', rows), responses);
  assert.ok(
    handbookDraft().objectives.every(
      (o) => !o.isActive && o.validationStatus === 'DRAFT',
    ),
  );
});
test('wrong versions, IDs, lengths, approval and oversized notes rejected', () => {
  assert.throws(() => readFeedback(file, 'v2', rows));
  assert.throws(() => readFeedback({ ...file, responses: [] }, 'v1', rows));
  for (const patch of [
    { id: 'wrong' },
    { method: 'APPROVED' },
    { notes: 'x'.repeat(2001) },
  ])
    assert.throws(() =>
      readFeedback(
        {
          ...file,
          responses: [{ ...responses[0], ...patch }, ...responses.slice(1)],
        },
        'v1',
        rows,
      ),
    );
});
