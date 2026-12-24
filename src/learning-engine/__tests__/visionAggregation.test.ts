import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateObservation } from '../vision/ObservationAggregator';
import type { HeadPoseSample } from '../vision/VisionTypes';

function sample(timestamp: number, yaw: number | null): HeadPoseSample {
  return {
    timestamp,
    yaw,
    pitch: 0,
    roll: 0,
    faceCount: 1,
    landmarkConfidence: 1,
    valid: yaw !== null,
    relativeFaceSize: null,
    normalizedHorizontal: null,
    normalizedVertical: null,
  };
}

test('aggregate with no valid samples is UNAVAILABLE with null measurements', () => {
  const rec = aggregateObservation({
    observationId: 'obs-1',
    sessionId: 's1',
    windowStart: 0,
    windowEnd: 1000,
    samples: [sample(100, null)],
    hasCalibration: false,
  });
  assert.equal(rec.observationStatus, 'UNAVAILABLE');
  assert.equal(rec.validSampleCount, 0);
  assert.equal(rec.meanYaw, null);
  assert.equal(rec.meanPitch, null);
  assert.equal(rec.meanRoll, null);
  assert.equal(rec.orientationChange, null);
  assert.equal(rec.movementMagnitude, null);
  assert.equal(rec.movementFrequency, null);
  assert.equal(rec.missingSampleCount, 5); // 1000ms at 5fps = 5 expected frames
});

test('aggregate computes means over in-window valid samples', () => {
  const rec = aggregateObservation({
    observationId: 'obs-2',
    sessionId: 's1',
    windowStart: 0,
    windowEnd: 1000,
    samples: [sample(100, 0), sample(300, 0.5), sample(500, 1), sample(9000, 99)],
    hasCalibration: false,
    config: { smoothing: { alpha: 1 } },
  });
  assert.equal(rec.observationStatus, 'VALID');
  assert.equal(rec.validSampleCount, 3);
  assert.ok(Math.abs(rec.meanYaw! - 0.5) < 1e-9);
  assert.ok(Math.abs((rec.orientationChange ?? 0) - 0.5) < 1e-9);
  assert.ok(Math.abs((rec.movementMagnitude ?? 0) - 0.5) < 1e-9);
  assert.ok(rec.movementFrequency === null || rec.movementFrequency >= 0);
  assert.equal(rec.missingSampleCount, 2); // 5 expected - 3 valid
});

test('samples outside the window are ignored', () => {
  const rec = aggregateObservation({
    observationId: 'obs-3',
    sessionId: 's1',
    windowStart: 0,
    windowEnd: 100,
    samples: [sample(500, 5)],
    hasCalibration: false,
  });
  assert.equal(rec.validSampleCount, 0);
  assert.equal(rec.observationStatus, 'UNAVAILABLE');
});
