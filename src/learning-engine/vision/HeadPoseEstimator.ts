// Task 8B — head pose estimation from MediaPipe face landmarks.
//
// Landmark indices (MediaPipe FaceMesh canonical):
//   1  nose tip, 10 forehead, 152 chin, 33 left eye outer, 263 right eye
//   outer, 61 left mouth corner, 291 right mouth corner.
// The pose angles are derived from the ear-nose / forehead-chin axes (a
// planar approximation of the 3D head pose; MediaPipe's 3D landmarks would
// allow a full PnP solve but that needs camera intrinsics). This is an
// engineering default, not a medical measurement.

import type { Point } from './VisionTypes';

export const LANDMARK_INDICES = {
  nose: 1,
  forehead: 10,
  chin: 152,
  leftEyeOuter: 33,
  rightEyeOuter: 263,
  leftMouth: 61,
  rightMouth: 291,
} as const;

export const REQUIRED_ANCHOR_INDICES: readonly number[] = [
  LANDMARK_INDICES.nose,
  LANDMARK_INDICES.forehead,
  LANDMARK_INDICES.chin,
  LANDMARK_INDICES.leftEyeOuter,
  LANDMARK_INDICES.rightEyeOuter,
];

export interface HeadPose {
  yaw: number;
  pitch: number;
  roll: number;
}

function sub(a: Point, b: Point): Point {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function cross(a: Point, b: Point): Point {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function norm(a: Point): Point {
  const len = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / len, y: a.y / len, z: a.z / len };
}

/** Average of the given landmark points (used for frame-normalised
 *  positions and relative face size). */
export function averagePoint(points: Point[]): Point | null {
  if (!points.length) return null;
  let x = 0;
  let y = 0;
  let z = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
    z += p.z;
  }
  return { x: x / points.length, y: y / points.length, z: z / points.length };
}

function at(landmarks: Point[], index: number): Point | null {
  if (index < 0 || index >= landmarks.length) return null;
  return landmarks[index];
}

/**
 * Compute yaw/pitch/roll from the eye axis and the forehead-chin axis.
 * Returns null when the required anchor landmarks are missing.
 */
export function estimateHeadPose(landmarks: Point[]): HeadPose | null {
  const leftEye = at(landmarks, LANDMARK_INDICES.leftEyeOuter);
  const rightEye = at(landmarks, LANDMARK_INDICES.rightEyeOuter);
  const forehead = at(landmarks, LANDMARK_INDICES.forehead);
  const chin = at(landmarks, LANDMARK_INDICES.chin);
  if (!leftEye || !rightEye || !forehead || !chin) return null;

  const eyeAxis = norm(sub(rightEye, leftEye));
  const upAxis = norm(sub(chin, forehead));
  const forward = norm(cross(eyeAxis, upAxis));

  // Rotation matrix rows built from the unit axes.
  const R = [
    [eyeAxis.x, upAxis.x, forward.x],
    [eyeAxis.y, upAxis.y, forward.y],
    [eyeAxis.z, upAxis.z, forward.z],
  ];
  const yaw = Math.atan2(R[1][0], R[0][0]);
  const pitch = Math.atan2(-R[2][0], Math.sqrt(R[2][1] ** 2 + R[2][2] ** 2));
  const roll = Math.atan2(R[2][1], R[2][2]);
  return { yaw, pitch, roll };
}

/** Mean visibility of the required anchor landmarks (0..1, or null). */
export function meanAnchorVisibility(landmarks: Point[]): number | null {
  let sum = 0;
  let count = 0;
  for (const index of REQUIRED_ANCHOR_INDICES) {
    const p = at(landmarks, index);
    if (!p) return null;
    const v = p.visibility ?? 1;
    sum += v;
    count++;
  }
  if (count === 0) return null;
  return sum / count;
}

export interface FrameMeasurements {
  pose: HeadPose | null;
  normalizedHorizontal: number | null;
  normalizedVertical: number | null;
  relativeFaceSize: number | null;
  landmarkConfidence: number | null;
}

/**
 * Extract frame-level measurements from landmarks plus frame dimensions.
 * normalizedHorizontal/Vertical are in [-1, 1] relative to frame centre;
 * relativeFaceSize is the chin-forehead extent relative to frame height.
 */
export function extractFrameMeasurements(
  landmarks: Point[],
  frame: { width: number; height: number },
): FrameMeasurements {
  const pose = estimateHeadPose(landmarks);
  let normalizedHorizontal: number | null = null;
  let normalizedVertical: number | null = null;
  let relativeFaceSize: number | null = null;

  const avg = averagePoint(landmarks);
  if (avg) {
    // Landmarks are image-normalised (0..1); express positions relative to
    // the frame centre in [-1, 1].
    normalizedHorizontal = (avg.x - 0.5) * 2;
    normalizedVertical = (avg.y - 0.5) * 2;
  }
  const forehead = at(landmarks, LANDMARK_INDICES.forehead);
  const chin = at(landmarks, LANDMARK_INDICES.chin);
  if (forehead && chin && frame.height > 0) {
    relativeFaceSize = (chin.y - forehead.y) / frame.height;
  }

  const confidence = meanAnchorVisibility(landmarks);
  return { pose, normalizedHorizontal, normalizedVertical, relativeFaceSize, landmarkConfidence: confidence };
}

/** Exponential moving average smoother for a numeric series. */
export function createAngleSmoother(alpha: number): { push: (value: number) => number; get: () => number | null } {
  let last: number | null = null;
  const push = (value: number): number => {
    if (last === null) {
      last = value;
      return value;
    }
    const next = alpha * value + (1 - alpha) * last;
    last = next;
    return next;
  };
  return { push, get: () => last };
}
