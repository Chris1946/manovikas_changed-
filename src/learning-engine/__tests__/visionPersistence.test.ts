import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryDbState, createSyntheticStudent, openMemoryDb } from './helpers/adaptiveTestDb';
import type { VisionObservationInput } from '../../../electron/lib/adaptiveRepositoryTypes';

function makeInput(overrides: Partial<VisionObservationInput> = {}): VisionObservationInput {
  return {
    studentId: 'S-1',
    sessionId: 'sess-1',
    windowStart: 1000,
    windowEnd: 2000,
    validSampleCount: 3,
    missingSampleCount: 2,
    meanYaw: 5,
    meanPitch: null,
    meanRoll: null,
    orientationChange: 5,
    movementMagnitude: 5,
    movementFrequency: 1,
    relativeFaceSizeChange: null,
    trackingQuality: 'GOOD',
    observationStatus: 'VALID',
    ...overrides,
  };
}

test('Task 8B migration adds the vision_observations table', async () => {
  const state = createMemoryDbState();
  const db = await openMemoryDb(state);
  const repo = db.getAdaptiveRepository();
  const schema = repo.getSchemaSummary();
  assert.ok(schema.tables.includes('vision_observations'), 'vision_observations table missing');
  assert.ok(schema.indexes.includes('idx_vision_observations_dedupe'));
});

test('camera observation persistence requires CAMERA_OBSERVATION consent', async () => {
  const state = createMemoryDbState();
  const db = await openMemoryDb(state);
  createSyntheticStudent(db, 'S-1');
  const repo = db.getAdaptiveRepository();
  assert.throws(() => repo.saveVisionObservation(makeInput()));
  // Grant consent for the camera observation type.
  const consent = repo.saveConsentRecord({
    studentId: 'S-1',
    consentType: 'CAMERA_OBSERVATION',
    granted: true,
  });
  assert.ok(consent.record);
  const saved = repo.saveVisionObservation(makeInput({ dedupeKey: 'vision-dedupe-1' }));
  assert.ok(saved.record);
  assert.ok(saved.record.validSampleCount === 3);
  // Dedupe by dedupeKey: same key is not inserted again.
  const dup = repo.saveVisionObservation(makeInput({ dedupeKey: 'vision-dedupe-1' }));
  assert.equal(dup.inserted, false);
  assert.ok(dup.record);
  // List and fetch.
  const listed = repo.listVisionObservations('S-1');
  assert.equal(listed.length, 1);
  const one = repo.getVisionObservation(listed[0].id);
  assert.ok(one);
  // Delete.
  assert.equal(repo.deleteVisionObservation(one.id), true);
  assert.equal(repo.listVisionObservations('S-1').length, 0);
});

test('later camera withdrawal overrides an older grant even in the same millisecond', async () => {
  const db = await openMemoryDb(createMemoryDbState());
  createSyntheticStudent(db, 'S-1');
  const repo = db.getAdaptiveRepository();
  const common = {studentId:'S-1', consentType:'CAMERA_OBSERVATION', grantedAt:'2025-01-01T00:00:00.000Z'};
  repo.saveConsentRecord({...common,granted:true});
  repo.saveConsentRecord({...common,granted:false,withdrawnAt:common.grantedAt});
  assert.throws(()=>repo.saveVisionObservation(makeInput()),/consent required/);
});
