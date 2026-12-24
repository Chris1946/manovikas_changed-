import test from 'node:test';
import assert from 'node:assert/strict';
import { LiveCameraSession } from '../vision/LiveCameraSession';
import type { Frame } from '../vision/frameCapture';
import type { CameraConsentChecker } from '../vision/VisionPermissionManager';
import type { LiveCameraSessionDeps } from '../vision/LiveCameraSession';
import type { StimulusEventRef } from '../vision/VisionTypes';

function synthLandmarks(): unknown[] {
  const pts: unknown[] = [];
  for (let i = 0; i < 478; i++) pts.push({ x: 0.5, y: 0.5, z: 0, visibility: 1 });
  pts[1] = { x: 0.5, y: 0.5, z: 0, visibility: 1 };
  pts[10] = { x: 0.5, y: 0.3, z: 0, visibility: 1 };
  pts[152] = { x: 0.5, y: 0.7, z: 0, visibility: 1 };
  pts[33] = { x: 0.4, y: 0.5, z: 0, visibility: 1 };
  pts[263] = { x: 0.6, y: 0.5, z: 0, visibility: 1 };
  return pts;
}

function makeDeps(opts: { consentGranted?: boolean; frames?: Frame[]; multipleFaces?: boolean } = {}) {
  const consentGranted = opts.consentGranted !== false;
  const frames = opts.frames ?? [
    { id: 1, timestamp: 4500, image: 'f1' },
    { id: 2, timestamp: 5000, image: 'f2' },
    { id: 3, timestamp: 5500, image: 'f3' },
  ];
  const frameSource = {
    capture: async (maxCount: number) => frames.splice(0, maxCount),
    start() {},
    stop() {},
  };
  const cameraCalls: string[] = [];
  const cameraManager = {
    start: async () => { cameraCalls.push('start'); },
    stop: async () => { cameraCalls.push('stop'); },
    pause() {},
    resume() {},
    getCameraStatus: () => ({ state: 'ACTIVE' }),
  };
  const landmarkRunner = {
    init: async () => {},
    detect: async () => ({
      frameTimestamp: Date.now(),
      faces: opts.multipleFaces ? [synthLandmarks(), synthLandmarks()] : [synthLandmarks()],
    }),
    close: async () => {},
  };
  const consentChecker: CameraConsentChecker = async () => ({
    consentGranted,
    consentType: 'CAMERA_OBSERVATION',
    reason: consentGranted ? 'MISSING' : 'MISSING',
  });
  const stimulusProvider = () => [{ stimulusId: 'st-1', stimulusType: 'NARRATION' as const, timestamp: 5000 }];
  const saved: Record<string, unknown>[] = [];
  const repository = {
    saveVisionObservation: (record: Record<string, unknown>) => {
      saved.push(record);
      return { inserted: true, record };
    },
  };
  const deps: LiveCameraSessionDeps = {
    cameraManager: cameraManager as unknown as LiveCameraSessionDeps['cameraManager'],
    frameSource: frameSource as unknown as LiveCameraSessionDeps['frameSource'],
    landmarkRunner: landmarkRunner as unknown as LiveCameraSessionDeps['landmarkRunner'],
    consentChecker,
    stimulusProvider: stimulusProvider as LiveCameraSessionDeps['stimulusProvider'],
    sessionId: 'sess-1',
    studentId: 'S-1',
    activated: true,
    repository: repository as unknown as LiveCameraSessionDeps['repository'],
    hasCalibration: false,
  };
  return { deps, saved, cameraCalls };
}

test('live session processes frames, aggregates the stimulus window and persists the observation', async () => {
  const { deps, saved } = makeDeps();
  const session = new LiveCameraSession(deps);
  await session.start();
  await session.processAvailable();
  await session.finalize();
  assert.equal(saved.length, 1);
  const rec = saved[0] as Record<string, unknown>;
  assert.equal(rec.stimulusId, 'st-1');
  assert.equal(rec.validSampleCount, 3);
  assert.equal(rec.observationStatus, 'VALID');
  assert.equal((rec.meanYaw as number) !== null, true);
});

test('consent missing prevents camera access', async () => {
  const { deps, cameraCalls } = makeDeps({ consentGranted: false });
  const session = new LiveCameraSession(deps);
  await assert.rejects(() => session.start());
  assert.equal(cameraCalls.length, 0);
});

test('duplicate start is prevented', async () => {
  const { deps } = makeDeps();
  const session = new LiveCameraSession(deps);
  await session.start();
  await assert.rejects(() => session.start());
});

test('multiple faces produce no samples and raise the multiple-face warning', async () => {
  const { deps, saved } = makeDeps({ multipleFaces: true });
  const session = new LiveCameraSession(deps);
  await session.start();
  await session.processAvailable();
  await session.finalize();
  assert.equal(saved.length, 0);
  const status = session.getStatus();
  assert.equal(status.multipleFaceWarning, true);
});

test('stop releases camera and frame source resources', async () => {
  const { deps, cameraCalls } = makeDeps();
  const session = new LiveCameraSession(deps);
  await session.start();
  await session.stop();
  assert.ok(cameraCalls.includes('stop'));
});
