import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { LiveCameraSession } from '../vision/LiveCameraSession';
import type { LandmarkRunner } from '../vision/LiveCameraSession';
import type { Frame, FrameSource } from '../vision/frameCapture';
import type { CameraManager } from '../vision/CameraManager';
import type { CameraConsentChecker } from '../vision/VisionPermissionManager';
import { WorkerLandmarker } from '../vision/WorkerLandmarker';
import { resolveAssetUrl, resolveModelAssetPath, resolveWasmBasePath } from '../vision/assetPaths';
import { createMemoryDbState, createSyntheticStudent, openMemoryDb, seedSession } from './helpers/adaptiveTestDb';
import type { VisionObservationInput } from '../../../electron/lib/adaptiveRepositoryTypes';
import type { StimulusEventRef } from '../vision/VisionTypes';

// Task 8B.1 — resilience, offline and non-interference tests.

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

interface SessionFixture {
  session: LiveCameraSession;
  saved: Record<string, unknown>[];
  calls: { cameraStart: number; cameraStop: number; frameStart: number; frameStop: number; runnerInit: number; runnerClose: number; objectUrl?: string };
}

function makeSession(options: {
  frames?: Frame[];
  cameraState?: string;
  initError?: Error;
  detectError?: Error;
  consentGranted?: boolean;
} = {}): SessionFixture {
  const frames = options.frames ?? [];
  const calls = { cameraStart: 0, cameraStop: 0, frameStart: 0, frameStop: 0, runnerInit: 0, runnerClose: 0 };
  const saved: Record<string, unknown>[] = [];
  const frameSource = {
    async capture(maxCount: number): Promise<Frame[]> {
      return frames.splice(0, maxCount);
    },
    start() {
      calls.frameStart++;
    },
    stop() {
      calls.frameStop++;
    },
  } as unknown as FrameSource;
  const cameraManager = {
    async start() {
      calls.cameraStart++;
    },
    stop() {
      calls.cameraStop++;
    },
    pause() {},
    resume() {},
    getCameraStatus: () => ({ state: options.cameraState ?? 'ACTIVE' }),
  } as unknown as CameraManager;
  const landmarkRunner: LandmarkRunner = {
    async init() {
      calls.runnerInit++;
      if (options.initError) throw options.initError;
    },
    async detect() {
      if (options.detectError) throw options.detectError;
      return { frameTimestamp: Date.now(), faces: [synthLandmarks()] };
    },
    async close() {
      calls.runnerClose++;
    },
  };
  const consentGranted = options.consentGranted !== false;
  const consentChecker: CameraConsentChecker = async () => ({
    consentGranted,
    consentType: 'CAMERA_OBSERVATION',
    reason: 'MISSING',
  });
  const stimulusProvider = (): StimulusEventRef[] => [
    { stimulusId: 'st-1', stimulusType: 'NARRATION', timestamp: 1_000 },
  ];
  const session = new LiveCameraSession({
    cameraManager,
    frameSource,
    landmarkRunner,
    consentChecker,
    stimulusProvider,
    sessionId: 'sess-1',
    studentId: 'S-1',
    activated: true,
    hasCalibration: false,
    repository: {
      saveVisionObservation: (record: Record<string, unknown>) => {
        saved.push(record);
        return { inserted: true, observationId: String(record.observationId ?? 'obs') };
      },
    },
  });
  return { session, saved, calls };
}

test('worker init failure rejects start and releases the camera/frame source that already started', async () => {
  const f = makeSession({ initError: new Error('worker failed') });
  await assert.rejects(() => f.session.start());
  assert.equal(f.calls.cameraStart, 1);
  assert.equal(f.calls.cameraStop, 1);
  assert.equal(f.calls.frameStop, 1);
  assert.equal(f.session.getStatus().state, 'STOPPED');
});

test('landmark detection failure yields no sample and the pipeline keeps running', async () => {
  const f = makeSession({
    frames: [{ id: 1, timestamp: 1_000, image: 'frame-1' }],
    detectError: new Error('inference failed'),
  });
  await f.session.start();
  await assert.doesNotReject(() => f.session.processAvailable());
  assert.equal(f.saved.length, 0);
  const status = f.session.getStatus();
  assert.equal(status.state, 'ACTIVE');
  assert.equal(status.validObservationCount, 0);
});

test('camera disconnection (no frames, UNAVAILABLE camera) is reflected without crashing', async () => {
  const statuses: string[] = [];
  const f = makeSession({ frames: [], cameraState: 'UNAVAILABLE' });
  await f.session.start();
  await f.session.processAvailable();
  assert.equal(f.session.getStatus().cameraState, 'UNAVAILABLE');
  assert.equal(f.saved.length, 0);
  assert.equal(statuses.length, 0);
});

test('WorkerLandmarker duplicate init creates one worker; close terminates once (duplicate init guard)', async () => {
  let created = 0;
  let terminated = 0;
  const fakeWorker = {
    onmessage: null as ((event: MessageEvent) => void) | null,
    onerror: null as ((event: unknown) => void) | null,
    posted: [] as unknown[],
    postMessage(message: unknown) {
      fakeWorker.posted.push(message);
    },
    terminate() {
      terminated++;
    },
  };
  const landmarker = new WorkerLandmarker({
    createWorker: () => {
      created++;
      return fakeWorker as unknown as Worker;
    },
  });
  await landmarker.init();
  await landmarker.init();
  assert.equal(created, 1);
  assert.equal((fakeWorker.posted[0] as { type?: string }).type, 'init');
  await landmarker.close();
  await landmarker.close();
  assert.equal(terminated, 1);
});

test('WorkerLandmarker relays results, maps worker errors to empty faces, and settles pending on close', async () => {
  const fakeWorker = {
    onmessage: null as ((event: MessageEvent) => void) | null,
    onerror: null as ((event: unknown) => void) | null,
    postMessage(message: { id?: number; image?: unknown; type?: string }) {
      if (typeof message.id === 'number') {
        queueMicrotask(() => {
          if (message.image === 'ok') {
            fakeWorker.onmessage?.({ data: { id: message.id, faces: [synthLandmarks()] } } as unknown as MessageEvent);
          } else {
            fakeWorker.onmessage?.({ data: { id: message.id, error: 'boom' } } as unknown as MessageEvent);
          }
        });
      }
    },
    terminate() {},
  };
  const landmarker = new WorkerLandmarker({ createWorker: () => fakeWorker as unknown as Worker });
  await landmarker.init();
  const good = await landmarker.detect('ok');
  assert.equal(good.faces.length, 1);
  const bad = await landmarker.detect('fail');
  assert.deepEqual(bad.faces, []);

  // Worker-level error settles pending detections as empty.
  const fakeHang = {
    onmessage: null as ((event: MessageEvent) => void) | null,
    onerror: null as ((event: unknown) => void) | null,
    postMessage() {},
    terminate() {},
  };
  const hanging = new WorkerLandmarker({ createWorker: () => fakeHang as unknown as Worker });
  await hanging.init();
  const pending = hanging.detect('hang');
  fakeHang.onerror?.(new Error('worker crashed'));
  assert.deepEqual((await pending).faces, []);

  // Closing with a pending detection settles it too.
  const p2 = hanging.detect('hang-2');
  await hanging.close();
  assert.deepEqual((await p2).faces, []);
});

test('offline asset resolution: browser paths, packaged file:// URLs, local model and Wasm files, no CDN', async () => {
  // No location (Node): paths are unchanged.
  assert.equal(resolveAssetUrl('/models/face_landmarker.task'), '/models/face_landmarker.task');
  // Browser location: same-origin absolute paths.
  (globalThis as Record<string, unknown>).location = { protocol: 'http:', href: 'http://localhost:5173/' };
  assert.equal(resolveModelAssetPath('/models/face_landmarker.task'), '/models/face_landmarker.task');
  assert.equal(resolveWasmBasePath('/wasm'), '/wasm');
  // Packaged Electron file:// location: resolve relative to the document.
  (globalThis as Record<string, unknown>).location = {
    protocol: 'file:',
    href: 'file:///Applications/Manovikas/dist/index.html',
  };
  assert.equal(
    resolveModelAssetPath('/models/face_landmarker.task'),
    'file:///Applications/Manovikas/dist/models/face_landmarker.task',
  );
  assert.equal(resolveWasmBasePath('/wasm'), 'file:///Applications/Manovikas/dist/wasm');
  delete (globalThis as Record<string, unknown>).location;

  // Local assets exist on disk (no external download).
  const root = process.cwd();
  const model = path.join(root, 'public', 'models', 'face_landmarker.task');
  assert.equal(existsSync(model), true);
  assert.ok(readFileSync(model).length > 1_000_000);
  assert.equal(existsSync(path.join(root, 'public', 'wasm', 'vision_wasm_internal.wasm')), true);

  // No CDN references in the vision engine or Electron main.
  const sources = [
    'src/learning-engine/vision/visionWorker.ts',
    'src/learning-engine/vision/WorkerLandmarker.ts',
    'src/learning-engine/vision/FaceLandmarkerService.ts',
    'src/learning-engine/vision/assetPaths.ts',
    'electron/main.ts',
  ].map((rel) => readFileSync(path.join(root, rel), 'utf8'));
  for (const text of sources) {
    assert.equal(/cdn\.jsdelivr|storage\.googleapis|gstatic/.test(text), false);
  }
});

test('saving vision observations does not change learning scores/decisions and stores aggregates only', async () => {
  const db = await openMemoryDb(createMemoryDbState());
  createSyntheticStudent(db, 'S-1');
  seedSession(db, { sessionId: 'sess-1', studentId: 'S-1' });
  const repo = db.getAdaptiveRepository();
  repo.saveTrial({
    id: 'trial-1',
    sessionId: 'sess-1',
    studentId: 'S-1',
    activityId: 'builtin-color-identify',
    objectiveId: 'OBJ-SYNTH-1',
    phase: 'INDEPENDENT_PRACTICE',
    status: 'COMPLETED',
    startedAt: '2026-12-21T09:00:05.000Z',
  });
  repo.savePerformanceRecord({
    id: 'perf-1',
    studentId: 'S-1',
    sessionId: 'sess-1',
    trialId: 'trial-1',
    objectiveId: 'OBJ-SYNTH-1',
    outcome: 'CORRECT',
    assistanceType: 'NONE',
    attemptNumber: 1,
    isFirstAttempt: true,
    assistanceRequested: false,
    recordedAt: '2026-12-21T09:00:07.000Z',
  });
  repo.saveDecision({
    decisionId: 'dec-1',
    studentId: 'S-1',
    sessionId: 'sess-1',
    trialId: 'trial-1',
    objectiveId: 'OBJ-SYNTH-1',
    ruleId: 'R005',
    ruleVersion: '1.0.0',
    priority: 400,
    recommendedAction: 'INCREASE_TARGET_SIZE',
    reason: 'Synthetic decision.',
    evidence: { studentId: 'S-1', missedTapCount: 2 },
    previousConfiguration: { studentId: 'S-1', targetSize: 'STANDARD' },
    proposedConfiguration: { studentId: 'S-1', targetSize: 'LARGE' },
    changedVariables: ['targetSize'],
    requiresTeacherApproval: true,
    decisionStatus: 'PROPOSED',
    evidenceKey: 'R005:trial-1:2',
    timestamp: '2026-12-21T09:00:08.000Z',
  });
  const before = {
    decisions: JSON.stringify(repo.listDecisions('sess-1')),
    graded: JSON.stringify(repo.getGradedWindow('S-1', 'OBJ-SYNTH-1', 10)),
  };

  repo.saveConsentRecord({ studentId: 'S-1', consentType: 'CAMERA_OBSERVATION', granted: true });
  const input: VisionObservationInput = {
    studentId: 'S-1',
    sessionId: 'sess-1',
    stimulusId: 'st-1',
    windowStart: 1000,
    windowEnd: 3000,
    validSampleCount: 4,
    missingSampleCount: 1,
    meanYaw: 4.2,
    meanPitch: 1.1,
    meanRoll: 0.4,
    orientationChange: 3,
    movementMagnitude: 2,
    movementFrequency: 1,
    relativeFaceSizeChange: null,
    trackingQuality: 'GOOD',
    observationStatus: 'VALID',
    dedupeKey: 'obs-st-1',
  };
  const saved = repo.saveVisionObservation(input);
  assert.ok(saved.record);

  const after = {
    decisions: JSON.stringify(repo.listDecisions('sess-1')),
    graded: JSON.stringify(repo.getGradedWindow('S-1', 'OBJ-SYNTH-1', 10)),
  };
  assert.deepEqual(after, before);

  // Aggregate-only record: no raw frame/landmark/embedding/biometric fields.
  const row = saved.record as unknown as Record<string, unknown>;
  for (const forbidden of ['landmarks', 'frame', 'image', 'video', 'audio', 'embedding', 'template', 'photo']) {
    assert.equal(forbidden in row, false, `unexpected raw field ${forbidden}`);
  }
});
