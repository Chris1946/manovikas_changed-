import test from 'node:test';
import assert from 'node:assert/strict';
import init from 'sql.js';
import {
  createMemoryDbState,
  openMemoryDb,
  createSyntheticStudent,
} from './helpers/adaptiveTestDb';
import { guard } from '../../../electron/lib/access';
import {
  preview,
  convolution,
  downloadVectors,
} from '../../../electron/lib/vectors';
const passwords = {
  adminPassword: 'different-admin',
  teacherPassword: 'different-teacher',
};
test('legacy credentials require migration and first setup is single-use', async () => {
  const sql = await init(),
    legacy = new sql.Database();
  legacy.run(
    "CREATE TABLE teachers(id TEXT PRIMARY KEY,username TEXT UNIQUE,password TEXT,display_name TEXT,created_at TEXT); INSERT INTO teachers VALUES('id','teacher','legacy-secret','Teacher','2023')",
  );
  const state = { snapshot: legacy.export() };
  const db = await openMemoryDb(state);
  assert.equal(db.setupState().previous, true);
  assert.ok(!Buffer.from(state.snapshot).includes('legacy-secret'));
  await assert.rejects(db.setup(passwords));
  await db.setup({ ...passwords, previous: 'legacy-secret' });
  await assert.rejects(db.setup(passwords));
  const again = await openMemoryDb(state);
  assert.equal(await again.loginTeacher('teacher', 'legacy-secret'), null);
  assert.equal(
    (await again.loginTeacher('teacher', passwords.teacherPassword))?.role,
    'teacher',
  );
  assert.equal(
    (await again.loginTeacher('admin', passwords.adminPassword))?.role,
    'admin',
  );
  assert.ok(!Buffer.from(state.snapshot).includes(passwords.adminPassword));
});
test('admin boundaries reject teachers and signed-out visitors', () => {
  const staff = {
    id: '1',
    username: 'teacher',
    role: 'teacher' as const,
    display_name: 'T',
  };
  for (const method of [
    'adaptive:listConsentRecords',
    'adaptive:saveConsentRecord',
    'adaptive:exportResearchJson',
    'adaptive:listVisionObservations',
    'admin:preview',
    'admin:vectors',
    'backup:export',
  ]) {
    assert.throws(() => guard(staff, method));
    assert.throws(() => guard(null, method));
  }
  assert.throws(() => guard(null, 'students:list'));
  guard(staff, 'adaptive:cameraAllowed');
});
test('signal CNN reads four coverage values only', () => {
  for (const [pattern, x] of Object.entries({
    'coverage recovering': [0, 0, 1, 1],
    'coverage dropping': [1, 1, 0, 0],
    'steady coverage': [1, 1, 1, 1],
    'low coverage': [0, 0, 0, 0],
  })) {
    const v = convolution(x);
    assert.equal(v.pattern, pattern);
    assert.equal(v.embedding.length, 18);
  }
  assert.throws(() => convolution([1, 1, NaN, 1]));
});
test('model export excludes past windows, masks invalid values and stops at withdrawal', async () => {
  const db = await openMemoryDb(createMemoryDbState());
  await db.setup(passwords);
  const user = await db.loginTeacher('admin', passwords.adminPassword),
    id = 'private-learner';
  createSyntheticStudent(db, id, 'Hidden learner');
  const repo = db.getAdaptiveRepository();
  const grant = (consentType: string, granted = true) =>
    repo.saveConsentRecord({
      studentId: id,
      consentType,
      granted,
      grantedAt: new Date(2000).toISOString(),
    });
  grant('CAMERA_OBSERVATION');
  grant('RESEARCH_EXPORT');
  const get = () =>
    downloadVectors(db, user, id, passwords.adminPassword, true);
  await assert.rejects(get);
  grant('MODEL_RESEARCH');
  for (let i = 1; i <= 6; i++)
    repo.saveVisionObservation({
      studentId: id,
      sessionId: 'private-session',
      validSampleCount: 4,
      missingSampleCount: 0,
      windowStart: i * 1000,
      windowEnd: i * 1000 + 1000,
      meanYaw: 9,
      meanPitch: null,
      meanRoll: null,
      orientationChange: null,
      movementMagnitude: null,
      movementFrequency: null,
      relativeFaceSizeChange: null,
      trackingQuality: i === 6 ? 'POOR' : 'GOOD',
      observationStatus: 'VALID',
    });
  assert.equal(preview(db, id).eligible, 5);
  await assert.rejects(downloadVectors(db, user, id, 'incorrect', true));
  const file = await get();
  assert.doesNotMatch(file, /private|Hidden|windowStart|studentId|createdAt/);
  const rows = file
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s));
  assert.equal(rows[3].model.embedding.length, 18);
  assert.equal(rows[4].values[0], null);
  grant('MODEL_RESEARCH', false);
  await assert.rejects(get);
  assert.equal(preview(db, id).eligible, 0);
});
