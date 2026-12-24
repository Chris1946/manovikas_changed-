import test from 'node:test';
import assert from 'node:assert/strict';
import { MovementTracker } from '../vision/MovementTracker';
import type { HeadPoseSample } from '../vision/VisionTypes';

let ts = 1000000;
function sample(yaw: number | null, pitch: number | null, roll: number | null, valid = true): HeadPoseSample {
  return {
    timestamp: ts++,
    yaw,
    pitch,
    roll,
    faceCount: 1,
    landmarkConfidence: 1,
    valid,
    relativeFaceSize: null,
    normalizedHorizontal: null,
    normalizedVertical: null,
  };
}

function makeTracker() {
  return new MovementTracker({
    smoothing: { alpha: 1 },
    unstableTrackingThresholdDeg: 5,
  });
}

test('constant orientation gives zero movement magnitude and frequency', () => {
  const tracker = makeTracker();
  tracker.push(sample(0, 0, 0));
  tracker.push(sample(0, 0, 0));
  tracker.push(sample(0, 0, 0));
  assert.equal(tracker.getMovementMagnitude(), 0);
  assert.equal(tracker.getMovementFrequency(), 0);
});

test('rotating head yields positive movement magnitude and frequency', () => {
  const tracker = makeTracker();
  tracker.push(sample(0, 0, 0));
  tracker.push(sample(10, 0, 0));
  tracker.push(sample(20, 0, 0));
  const magnitude = tracker.getMovementMagnitude();
  const frequency = tracker.getMovementFrequency();
  assert.ok(magnitude !== null && magnitude > 9);
  assert.ok(frequency !== null && frequency > 0);
});

test('invalid samples are ignored', () => {
  const tracker = makeTracker();
  tracker.push(sample(null, null, null, false));
  tracker.push(sample(5, 5, 5, false));
  assert.equal(tracker.getMovementMagnitude(), null);
  assert.equal(tracker.getMovementFrequency(), null);
});
