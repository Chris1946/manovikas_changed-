import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activities, allowed, complete, weight } from '../play/activities';
import rows from '../curriculum/handbook.json';
test('one playable exercise for each handbook lesson', () => {
  assert.deepEqual(
    Object.keys(activities).sort(),
    rows.map((row) => row.id).sort(),
  );
  assert.equal(new Set(Object.values(activities).map((a) => a.kind)).size, 15);
});
for (const [id, a] of Object.entries(activities)) {
  test(id + ' accepts a complete path and rejects unrelated inputs', () => {
    const h: string[] = [];
    for (const r of a.rounds) {
      assert.ok(r.cue && r.items.length >= 2);
      assert.equal(new Set(r.items).size, r.items.length);
      assert.equal(complete(a, h), false);
      assert.equal(allowed(a, h, 'invalid'), false);
      if (r.target)
        assert.deepEqual(
          r.items.filter((v) => allowed(a, h, v)),
          [r.target],
        );
      if (a.kind === 'balance') {
        h.push('500 g', '500 g');
        continue;
      }
      const item = r.items.find((v) => allowed(a, h, v));
      assert.ok(item);
      h.push(item);
    }
    assert.equal(complete(a, h), true);
    assert.equal(allowed(a, h, h[0]), false);
  });
}
test('balance and groups reject overflow and allow alternative solutions', () => {
  const a = activities.M03A02,
    h = ['500 g', '200 g', '200 g'];
  assert.equal(weight(h), 900);
  assert.equal(allowed(a, h, '200 g'), false);
  assert.equal(allowed(a, h, '100 g'), true);
  assert.equal(complete(a, [...h, '100 g']), true);
  const b = activities.M03A03,
    [left, right] = b.rounds[0].items;
  assert.equal(allowed(b, Array(5).fill(left), left), false);
  assert.equal(allowed(b, Array(5).fill(left), right), true);
});
