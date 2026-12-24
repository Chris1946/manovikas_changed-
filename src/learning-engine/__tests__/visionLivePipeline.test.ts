import test from 'node:test';
import assert from 'node:assert/strict';
import { LiveCameraSession } from '../vision/LiveCameraSession';
import type { Frame, FrameSource } from '../vision/frameCapture';
import type {
  LandmarkFrameDetection,
  LandmarkRunner,
  LiveCameraSessionDeps,
} from '../vision/LiveCameraSession';
import type { CameraManager } from '../vision/CameraManager';
import type { CameraConsentChecker } from '../vision/VisionPermissionManager';
import { stimulusEventsToRefs } from '../vision/stimulusSync';
import type { StimulusEvent } from '../types/StimulusEvent';
import type { StimulusEventRef } from '../vision/VisionTypes';
import type { VisionConfig } from '../vision/VisionConfig';

// Task 8B.1 — full pipeline integration test.
//
// Real modules: LiveCameraSession, frameToSamples/HeadPoseEstimator,
// ObservationAggregator, StimulusAssociation, stimulusEventsToRefs.
// Controlled fakes: frame source (epoch-ms frame timestamps), landmark
// runner (synthetic single-face detections), camera manager, repository,
// consent checker.

// Synthetic MediaPipe-style landmarks (same approach as the existing
// visionLiveSession tests) so frame → pose extraction yields valid samples.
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

function makeFrame(id: number, timestamp: number): Frame {
  return { id, timestamp, image: `frame-${id}` };
}

function makeDetection(frame: Frame, faceCount: number): LandmarkFrameDetection {
  return {
    frameTimestamp: frame.timestamp,
    faces: Array.from({ length: faceCount }, () => synthLandmarks()),
  };
}

function makeStimulusEvent(overrides: Partial<StimulusEvent> = {}): StimulusEvent {
  return {
    id: 'stim-1',
    studentId: 'S-1',
    sessionId: 'sess-1',
    type: 'NARRATION',
    language: 'en',
    content: {},
    presentedAt: '2026-12-23T10:00:00.000Z',
    ...overrides,
  };
}

const STIMULUS_TIME = Date.parse('2026-12-23T10:00:00.000Z');

interface Pipeline {
  session: LiveCameraSession;
  saved: Record<string, unknown>[];
  cameraCalls: string[];
  frameSourceCalls: { start: number; stop: number };
  landmarkCalls: { init: number; close: number };
  addFrame: (timestamp: number, faceCount: number) => void;
  setConsent: (granted: boolean) => void;
  setStimulusRecords: (records: StimulusEvent[]) => void;
}

function createPipeline(
  opts: { stimulusRecords?: StimulusEvent[]; config?: Partial<VisionConfig> } = {},
) {
  let stimulusRecords = opts.stimulusRecords ?? [makeStimulusEvent()];
  const frames: Frame[] = [];
  const detections: LandmarkFrameDetection[] = [];
  let consentGranted = true;
  const cameraCalls: string[] = [];
  const frameSourceCalls = { start: 0, stop: 0 };
  const landmarkCalls = { init: 0, close: 0 };
  const saved: Record<string, unknown>[] = [];

  const frameSource = {
    start() {
      frameSourceCalls.start++;
    },
    stop() {
      frameSourceCalls.stop++;
    },
    capture: async (maxCount: number) => frames.splice(0, maxCount),
  };
  const cameraManager = {
    start: async () => {
      cameraCalls.push('start');
    },
    stop: async () => {
      cameraCalls.push('stop');
    },
    pause: () => {
      cameraCalls.push('pause');
    },
    resume: async () => {
      cameraCalls.push('resume');
    },
    getCameraStatus: () => ({ state: 'ACTIVE' }),
  };
  const landmarkRunner = {
    init: async () => {
      landmarkCalls.init++;
    },
    detect: async () =>
      detections.length ? detections.shift()! : { frameTimestamp: Date.now(), faces: [] },
    close: async () => {
      landmarkCalls.close++;
    },
  };
  const repository = {
    saveVisionObservation: (record: Record<string, unknown>) => {
      saved.push(record);
      return { inserted: true, observationId: (record as { observationId?: string }).observationId };
    },
  };
  const consentChecker: CameraConsentChecker = async () => ({
    consentGranted,
    consentType: 'CAMERA_OBSERVATION',
    reason: 'MISSING',
  });
  const stimulusProvider = async (): Promise<StimulusEventRef[]> => stimulusEventsToRefs(stimulusRecords);
  const deps: LiveCameraSessionDeps = {
    cameraManager: cameraManager as unknown as CameraManager,
    frameSource: frameSource as unknown as FrameSource,
    landmarkRunner: landmarkRunner as unknown as LandmarkRunner,
    consentChecker,
    stimulusProvider: stimulusProvider as LiveCameraSessionDeps['stimulusProvider'],
    sessionId: 'sess-1',
    studentId: 'S-1',
    activated: true,
    hasCalibration: false,
    repository: repository as unknown as LiveCameraSessionDeps['repository'],
    config: opts.config,
  };
  const session = new LiveCameraSession(deps);

  return {
    session,
    saved,
    cameraCalls,
    frameSourceCalls,
    landmarkCalls,
    addFrame: (timestamp: number, faceCount: number) => {
      const frame = makeFrame(frames.length + 1, timestamp);
      frames.push(frame);
      detections.push(makeDetection(frame, faceCount));
    },
    setConsent: (granted: boolean) => {
      consentGranted = granted;
    },
    setStimulusRecords: (records: StimulusEvent[]) => {
      stimulusRecords = records;
    },
  };
}

test('frames inside a stimulus window are aggregated into an observation tied to the real stimulus id/timestamp', async () => {
  const p = createPipeline();
  p.addFrame(STIMULUS_TIME - 500, 1);
  p.addFrame(STIMULUS_TIME, 1);
  p.addFrame(STIMULUS_TIME + 500, 1);
  await p.session.start();
  await p.session.processAvailable();
  assert.equal(p.saved.length, 1);
  const rec = p.saved[0] as Record<string, unknown>;
  assert.equal(rec.stimulusId, 'stim-1');
  assert.equal(rec.observationId, 'obs-stim-1');
  assert.equal(rec.windowStart, STIMULUS_TIME - 1000);
  assert.equal(rec.windowEnd, STIMULUS_TIME + 1000);
  assert.equal(rec.validSampleCount, 3);
  assert.equal(rec.observationStatus, 'VALID');
});

test('frames outside stimulus windows produce no observation', async () => {
  const p = createPipeline();
  p.addFrame(STIMULUS_TIME - 5000, 1);
  p.addFrame(STIMULUS_TIME + 5000, 1);
  await p.session.start();
  await p.session.processAvailable();
  assert.equal(p.saved.length, 0);
});

test('multiple faces on a frame produce no sample, set the warning, and yield no observation from that frame', async () => {
  const p = createPipeline();
  p.addFrame(STIMULUS_TIME - 500, 2);
  await p.session.start();
  await p.session.processAvailable();
  assert.equal(p.saved.length, 0);
  assert.equal(p.session.getStatus().multipleFaceWarning, true);

  // A window with one valid frame and one multiple-face frame: only the
  // valid frame contributes a sample.
  const p2 = createPipeline();
  p2.addFrame(STIMULUS_TIME - 500, 1);
  p2.addFrame(STIMULUS_TIME + 500, 2);
  await p2.session.start();
  await p2.session.processAvailable();
  assert.equal(p2.saved.length, 1);
  const rec = p2.saved[0] as Record<string, unknown>;
  assert.equal(rec.validSampleCount, 1);
  assert.equal(p2.session.getStatus().multipleFaceWarning, true);
});

test('missing faces (detection.faces = []) produce no sample', async () => {
  const p = createPipeline();
  p.addFrame(STIMULUS_TIME - 500, 0);
  p.addFrame(STIMULUS_TIME, 0);
  await p.session.start();
  await p.session.processAvailable();
  assert.equal(p.saved.length, 0);
  assert.equal(p.session.getStatus().multipleFaceWarning, false);
});

test('missing consent rejects start() and camera access is never requested', async () => {
  const p = createPipeline();
  p.setConsent(false);
  await assert.rejects(() => p.session.start());
  assert.equal(p.cameraCalls.length, 0);
  assert.equal(p.frameSourceCalls.start, 0);
  assert.equal(p.landmarkCalls.init, 0);
  assert.equal(p.session.getStatus().state, 'STOPPED');
});

test('duplicate start() rejects', async () => {
  const p = createPipeline();
  await p.session.start();
  await assert.rejects(() => p.session.start());
});

test('pause stops frame capture; resume revalidates consent', async () => {
  const p = createPipeline();
  p.addFrame(STIMULUS_TIME - 500, 1);
  await p.session.start();
  assert.equal(p.frameSourceCalls.start, 1);
  await p.session.pause();
  assert.equal(p.frameSourceCalls.stop, 1);
  assert.ok(p.cameraCalls.includes('pause'));

  // Revoke consent: resume must reject before restarting frame capture.
  p.setConsent(false);
  await assert.rejects(() => p.session.resume());

  // Restore consent: resume restarts frame capture and camera.
  p.setConsent(true);
  await p.session.resume();
  assert.equal(p.frameSourceCalls.start, 2);
  assert.ok(p.cameraCalls.includes('resume'));
});

test('stop releases frame source, camera and landmark runner; later finalize/processAvailable are no-ops', async () => {
  const p = createPipeline();
  p.addFrame(STIMULUS_TIME - 500, 1);
  await p.session.start();
  await p.session.stop();
  assert.equal(p.frameSourceCalls.stop, 1);
  assert.ok(p.cameraCalls.includes('stop'));
  assert.equal(p.landmarkCalls.close, 1);
  // After stop the session is cancelled: no further processing/finalization.
  await p.session.processAvailable();
  await p.session.finalize();
  assert.equal(p.saved.length, 0);
  assert.equal(p.frameSourceCalls.stop, 1);
});

test('duplicate observation prevention: the same stimulus window is persisted only once', async () => {
  const p = createPipeline();
  p.addFrame(STIMULUS_TIME - 500, 1);
  await p.session.start();
  await p.session.processAvailable();
  await p.session.finalize();
  assert.equal(p.saved.length, 1);

  // Same stimulus id twice in the stimulus records.
  const p2 = createPipeline({
    stimulusRecords: [makeStimulusEvent(), makeStimulusEvent({ id: 'stim-1' })],
  });
  p2.addFrame(STIMULUS_TIME - 500, 1);
  await p2.session.start();
  await p2.session.processAvailable();
  assert.equal(p2.saved.length, 1);
});

test('observation window derives from the stimulus epoch timestamp ± config windowMs', async () => {
  const config: Partial<VisionConfig> = { windowMs: { beforeMs: 2000, afterMs: 3000 } };
  const p = createPipeline({ config });
  p.addFrame(STIMULUS_TIME - 1500, 1);
  p.addFrame(STIMULUS_TIME + 2500, 1);
  await p.session.start();
  await p.session.processAvailable();
  assert.equal(p.saved.length, 1);
  const rec = p.saved[0] as Record<string, unknown>;
  assert.equal(rec.stimulusId, 'stim-1');
  assert.equal(rec.windowStart, STIMULUS_TIME - 2000);
  assert.equal(rec.windowEnd, STIMULUS_TIME + 3000);
  assert.equal(rec.validSampleCount, 2);
});
