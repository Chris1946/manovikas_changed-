import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateHeadPose, extractFrameMeasurements, meanAnchorVisibility } from '../vision/HeadPoseEstimator';
import type { Point } from '../vision/VisionTypes';

function mk(x: number, y: number, z = 0, visibility = 1): Point {
  return { x, y, z, visibility };
}

function frontalLandmarks(): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < 478; i++) pts.push(mk(0.5, 0.5));
  pts[1] = mk(0.5, 0.5); // nose
  pts[10] = mk(0.5, 0.3); // forehead
  pts[152] = mk(0.5, 0.7); // chin
  pts[33] = mk(0.4, 0.5); // left eye outer
  pts[263] = mk(0.6, 0.5); // right eye outer
  return pts;
}

function turnedLandmarks(): Point[] {
  const pts = frontalLandmarks();
  pts[33] = mk(0.4, 0.6); // left eye outer lower -> yaw tilt
  pts[263] = mk(0.6, 0.5);
  return pts;
}

test('estimateHeadPose returns null when anchors are missing', () => {
  const partial: Point[] = [];
  for (let i = 0; i < 10; i++) partial.push(mk(0.5, 0.5));
  assert.equal(estimateHeadPose(partial), null);
});

test('frontal face gives near-zero yaw/pitch/roll', () => {
  const pose = estimateHeadPose(frontalLandmarks());
  assert.ok(pose);
  assert.ok(Math.abs(pose.yaw) < 1e-6);
  assert.ok(Math.abs(pose.pitch) < 1e-6);
  assert.ok(Math.abs(pose.roll) < 1e-6);
});

test('turned face produces a non-zero yaw', () => {
  const pose = estimateHeadPose(turnedLandmarks());
  assert.ok(pose);
  assert.ok(Math.abs(pose.yaw) > 0.1);
  // Expected sign: left eye below right eye -> nose turns left (negative yaw).
  assert.ok(pose.yaw < 0);
});

test('extractFrameMeasurements computes normalized positions and relative face size', () => {
  const frame = { width: 640, height: 480 };
  const m = extractFrameMeasurements(frontalLandmarks(), frame);
  assert.ok(m.pose);
  assert.ok(m.normalizedHorizontal !== null && Math.abs(m.normalizedHorizontal) < 1e-9);
  assert.ok(m.normalizedVertical !== null && Math.abs(m.normalizedVertical) < 1e-9);
  assert.ok(m.relativeFaceSize !== null && Math.abs(m.relativeFaceSize - (0.7 - 0.3) / 480) < 1e-9);
  assert.ok(m.landmarkConfidence !== null && Math.abs(m.landmarkConfidence - 1) < 1e-9);
});

test('meanAnchorVisibility reflects landmark visibility', () => {
  const pts = frontalLandmarks();
  pts[1] = mk(0.5, 0.5, 0, 0.5);
  const c = meanAnchorVisibility(pts);
  assert.ok(c !== null && Math.abs(c - 0.9) < 1e-9);
});
