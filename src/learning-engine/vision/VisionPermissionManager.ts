// Task 8B — camera observation consent gate.
//
// Camera observation requires an explicit, purpose-specific consent record
// (consent_type 'CAMERA_OBSERVATION'). Teacher activation alone is not
// sufficient; missing, withdrawn or expired consent denies the feature.

import type { CameraConsentResult } from './VisionTypes';

export const CAMERA_OBSERVATION_CONSENT_TYPE = 'CAMERA_OBSERVATION';

export type CameraConsentChecker = (studentId: string) => CameraConsentResult | Promise<CameraConsentResult>;

export async function ensureCameraObservationConsent(
  checker: CameraConsentChecker,
  studentId: string,
): Promise<boolean> {
  const result = await checker(studentId);
  return result.consentGranted;
}

export async function hasCameraObservationConsent(
  checker: CameraConsentChecker,
  studentId: string,
): Promise<boolean> {
  const result = await checker(studentId);
  return result.consentGranted;
}

export function cameraConsentResult(overrides?: Partial<CameraConsentResult>): CameraConsentResult {
  return {
    consentGranted: false,
    consentType: CAMERA_OBSERVATION_CONSENT_TYPE,
    reason: 'MISSING',
    ...overrides,
  };
}
