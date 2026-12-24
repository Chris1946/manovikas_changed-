import test from 'node:test';
import assert from 'node:assert/strict';
import { activities } from '../play/activities';
import { practice } from '../curriculum/practice';
import { label, choices } from '../../lib/lessonSpeech';
test('Each displayed game item, cue, question, ordering tile and picture has a Malayalam reading', () => {
  assert.equal(Object.keys(activities).length, 27);
  for (const [id, a] of Object.entries(activities)) {
    const lesson = practice(id);
    const fields = [
      ...a.rounds.flatMap((r) => [r.subject, ...r.items, r.cue]),
      a.closing,
      ...lesson.questions.flatMap((q) => [q.prompt, ...q.choices]),
      lesson.icon,
      ...(lesson.order || []),
    ];
    for (const v of fields.filter(Boolean))
      assert.match(label(v), /[ഀ-ൿ]/u, id + ' ' + v);
  }
});
test('Spoken options preserve screen order and values', () => {
  assert.equal(
    choices(['🐄', '🐈', '🐓']),
    'തിരഞ്ഞെടുക്കാം. പശു. പൂച്ച. കോഴി.',
  );
  assert.equal(label('500 g'), 'അഞ്ഞൂറ് ഗ്രാം');
  assert.equal(label('🍌 ₹5'), 'പഴം അഞ്ച് രൂപ');
  assert.equal(label('🐦🐦🐦'), 'മൂന്ന് കിളികൾ');
  assert.equal(label('🐟 മീൻ'), 'മീൻ');
  assert.equal(label('12-06-2027'), 'പന്ത്രണ്ട് ജൂൺ രണ്ടായിരത്തി ഇരുപത്തിയേഴ്');
});
