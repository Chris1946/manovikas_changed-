import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateObservationQuality } from '../vision/ObservationQuality';
import type { HeadPoseSample } from '../vision/VisionTypes';

function sample(timestamp: number, faceCount = 1, valid = true, landmarkConfidence = 1): HeadPoseSample {
  return {
    timestamp,
    yaw: valid ? 0 : null,
    pitch: valid ? 0 : null,
    roll: valid ? 0 : null,
    faceCount,
    landmarkConfidence,
    valid,
    relativeFaceSize: null,
    normalizedHorizontal: null,
    normalizedVertical: null,
  };
}

const options = {
  singleParticipantOnly: true,
  minLandmarkConfidence: 0.5,
  minValidSamples: 1,
  maxFrameDelayMs: 1000,
  unstableTrackingThresholdDeg: 5,
  calibrationRequired: false,
};

test('no samples is UNAVAILABLE', () => {
  const r = evaluateObservationQuality([], options, false);
  assert.equal(r.status, 'UNAVAILABLE');
  assert.ok(r.reasons.includes('NO_SAMPLES'));
});

test('no face detected is a quality failure', () => {
  const r = evaluateObservationQuality([sample(0, 0)], options, false);
  assert.equal(r.status, 'UNKNOWN');
  assert.ok(r.reasons.includes('NO_FACE'));
});

test('multiple faces detected is a quality failure (single participant required)', () => {
  const r = evaluateObservationQuality([sample(0, 2)], options, false);
  assert.ok(r.reasons.includes('MULTIPLE_FACES'));
});

test('low landmark confidence is a quality failure', () => {
  const r = evaluateObservationQuality([sample(0, 1, true, 0.1)], options, false);
  assert.ok(r.reasons.includes('INSUFFICIENT_LANDMARK_CONFIDENCE'));
});

test('insufficient valid samples is a quality failure', () => {
  const r = evaluateObservationQuality([sample(0, 1, false)], { ...options, minValidSamples: 1 }, false);
  assert.ok(r.reasons.includes('INSUFFICIENT_VALID_SAMPLES'));
});

test('excessive frame delay is a quality failure', () => {
  const r = evaluateObservationQuality([sample(0), sample(5000)], options, false);
  assert.ok(r.reasons.includes('EXCESSIVE_FRAME_DELAY'));
});

test('valid samples pass', () => {
  const r = evaluateObservationQuality([sample(0), sample(100)], options, false);
  assert.equal(r.status, 'VALID');
  assert.deepEqual(r.reasons, []);
});

test('calibration required without calibration fails', () => {
  const r = evaluateObservationQuality([sample(0)], { ...options, calibrationRequired: true }, false);
  assert.ok(r.reasons.includes('CALIBRATION_UNAVAILABLE'));
});
