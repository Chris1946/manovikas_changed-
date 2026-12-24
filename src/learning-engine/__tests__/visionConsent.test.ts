import test from 'node:test';
import assert from 'node:assert/strict';
import { hasCameraObservationConsent, ensureCameraObservationConsent } from '../vision/VisionPermissionManager';
import type { CameraConsentChecker } from '../vision/VisionPermissionManager';

const checker: CameraConsentChecker = async () => ({
  consentGranted: true,
  consentType: 'CAMERA_OBSERVATION',
  reason: 'MISSING',
});

test('consent granted passes', async () => {
  assert.equal(await ensureCameraObservationConsent(checker, 's1'), true);
  assert.equal(await hasCameraObservationConsent(checker, 's1'), true);
});

test('consent missing denies', async () => {
  const noConsent: CameraConsentChecker = async () => ({
    consentGranted: false,
    consentType: 'CAMERA_OBSERVATION',
    reason: 'MISSING',
  });
  assert.equal(await hasCameraObservationConsent(noConsent, 's1'), false);
});
