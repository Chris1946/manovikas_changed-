import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMemoryDbState,
  createSyntheticStudent,
  openMemoryDb,
} from './helpers/adaptiveTestDb';
import {
  loadProfile,
  readForm,
  saveProfile,
  validateForm,
  effectiveDefaults,
  choices,
  keys,
  type ProfileForm,
} from '../preferences/profile';
async function fixture() {
  const state = createMemoryDbState(),
    db = await openMemoryDb(state);
  createSyntheticStudent(db, 'A');
  createSyntheticStudent(db, 'B');
  const port = db.getAdaptiveRepository();
  return { state, db, port, s: await loadProfile(port, 'A') };
}
test('opening a profile has no write or demographic defaults', async () => {
  const { s, port } = await fixture();
  assert.equal(port.getLearningProfile('A'), null);
  for (const [key, value] of Object.entries(s.form)) {
    assert.ok(value === '' || value === 'UNSPECIFIED', key);
  }
  assert.equal(s.form.communicationMethod, 'UNSPECIFIED');
  assert.equal(s.form.instructionLanguage, '');
  assert.equal(s.form.largeTargets, '');
  assert.equal(effectiveDefaults({}).instructionLanguage, 'ml');
  assert.equal(
    effectiveDefaults({ language: 'both' }).instructionLanguage,
    'both',
  );
  assert.equal(
    effectiveDefaults({ voiceNarration: false }).narrationEnabled,
    false,
  );
});
test('confirmed profile persists through sql.js restart and isolates students', async () => {
  const { port, s, db, state } = await fixture();
  const student = db.getStudent('A');
  const changed: ProfileForm = {
    ...s.form,
    communicationMethod: 'AIDED',
    instructionLanguage: 'ml',
    narrationEnabled: 'no',
    narrationLanguage: 'both',
    motionPreference: 'REDUCED',
    musicPreference: 'NEUTRAL',
    soundPreference: 'DISLIKES',
    largeTargets: 'yes',
    singleTapAlternative: 'no',
    breaks: 'scheduled',
    preferredColours: 'നീല, red, red',
    preferredSounds: 'Rain',
    preferredPictures: 'Animals',
    preferredReinforcers: 'Music',
    notes: 'മലയാളം',
  };
  const saved = await saveProfile(port, s, changed, {}, true);
  const next = (await openMemoryDb(state)).getAdaptiveRepository();
  const loaded = await loadProfile(next, 'A');
  assert.deepEqual(loaded.form, { ...changed, preferredColours: 'നീല, red' });
  assert.equal(loaded.row?.teacherVerified, true);
  assert.equal(loaded.row?.narrationEnabled, false);
  assert.equal(loaded.row?.researchId, saved.row?.researchId);
  assert.equal(next.getLearningProfile('B'), null);
  assert.deepEqual(db.getStudent('A'), student);
  assert.deepEqual(
    (loaded.row?.accessibility as { type: string; enabled: boolean }[])
      .filter((x) => x.enabled)
      .map((x) => x.type)
      .sort(),
    ['LARGE_TARGETS', 'REDUCED_MOTION'],
  );
  assert.ok(!JSON.stringify(saved.row).includes('assistanceType'));
});
test('unset and explicit no stay distinct even when global settings change', async () => {
  const { port, s } = await fixture();
  const saved = await saveProfile(
    port,
    s,
    { ...s.form, largeTargets: 'no' },
    { language: 'both' },
    true,
  );
  assert.equal(saved.form.instructionLanguage, '');
  assert.equal(saved.row?.narrationEnabled, null);
  assert.equal(saved.form.largeTargets, 'no');
  assert.equal(saved.form.repeatInstructions, '');
  const cleared = await saveProfile(
    port,
    saved,
    readForm(null),
    { language: 'en' },
    true,
  );
  assert.equal(cleared.row?.instructionLanguage, 'en');
  assert.equal(cleared.form.instructionLanguage, '');
  assert.equal(cleared.form.largeTargets, '');
  assert.deepEqual(cleared.row?.accessibility, []);
  assert.equal(cleared.row?.researchId, saved.row?.researchId);
});
test('unconfirmed changes, invalid values and oversized text cannot be stored', async () => {
  const { port, s } = await fixture();
  await assert.rejects(saveProfile(port, s, s.form, {}, false), /confirmation/);
  for (const k of keys) {
    for (const v of choices[k]) validateForm({ ...s.form, [k]: v });
    assert.throws(() => validateForm({ ...s.form, [k]: 'invalid' }));
  }
  await assert.rejects(
    saveProfile(port, s, { ...s.form, notes: 'a'.repeat(1501) }, {}, true),
  );
  await assert.rejects(
    saveProfile(
      port,
      s,
      { ...s.form, preferredSounds: 'a'.repeat(401) },
      {},
      true,
    ),
  );
  assert.equal(port.getLearningProfile('A'), null);
});
test('preserves legacy settings, unrelated accommodations and research identifiers', async () => {
  const { port } = await fixture();
  const original = port.saveLearningProfile({
    studentId: 'A',
    instructionLanguage: 'ml',
    preferences: { legacy: true, inputSupports: { largeTargets: true } },
    accessibility: [
      { type: 'MALAYALAM_FIRST', enabled: true, teacherVerified: true },
    ],
  });
  const s = await loadProfile(port, 'A');
  assert.equal(s.form.largeTargets, 'yes');
  const result = await saveProfile(
    port,
    s,
    { ...s.form, notes: 'example' },
    {},
    true,
  );
  assert.equal(result.row?.researchId, original.researchId);
  assert.equal((result.row?.preferences as { legacy: boolean }).legacy, true);
  assert.deepEqual(
    (result.row?.accessibility as unknown[])[0],
    (original.accessibility as unknown[])[0],
  );
});
test('stale edit and mismatched profile read fail without overwriting', async () => {
  const { port, s } = await fixture();
  const latest = await saveProfile(
    port,
    s,
    { ...s.form, notes: 'first' },
    {},
    true,
  );
  await assert.rejects(
    saveProfile(port, s, { ...s.form, notes: 'later' }, {}, true),
    /changed/,
  );
  assert.equal(port.getLearningProfile('A')?.notes, 'first');
  await assert.rejects(
    loadProfile(
      {
        getLearningProfile: async () => latest.row,
        saveLearningProfile: async () => latest.row,
      },
      'B',
    ),
    /mismatch/,
  );
});
test('async bridge rejects failed saves and preserves draft for retry', async () => {
  const { port, s } = await fixture();
  const draft = { ...s.form, notes: 'retry' };
  await assert.rejects(
    saveProfile(
      {
        getLearningProfile: async () => null,
        saveLearningProfile: async () => {
          throw Error('offline');
        },
      },
      s,
      draft,
      {},
      true,
    ),
    /offline/,
  );
  assert.equal(port.getLearningProfile('A'), null);
  const saved = await saveProfile(port, s, draft, {}, true);
  assert.equal(saved.form.notes, 'retry');
});
