// Task 8B.1 — live camera observation session orchestration.
//
// Wires CameraManager, FrameSource, a landmark runner (MediaPipe in a Web
// Worker in the browser; injectable in tests), observation conversion,
// aggregation, stimulus association and consent-gated persistence.

import type { CameraManager as CameraManagerType } from './CameraManager';
import type { FrameSource } from './frameCapture';
import type { HeadPoseSample, StimulusEventRef } from './VisionTypes';
import type { VisionConfig } from './VisionConfig';
import type { CameraConsentChecker } from './VisionPermissionManager';
import { ensureCameraObservationConsent } from './VisionPermissionManager';
import { extractFrameMeasurements } from './HeadPoseEstimator';
import { aggregateObservation, type AggregateObservationInput } from './ObservationAggregator';
import { associateObservations } from './StimulusAssociation';
import { resolveVisionConfig } from './VisionConfig';

export interface LandmarkFrameDetection {
  frameTimestamp: number;
  /** one entry per detected face; each entry is the landmark array */
  faces: unknown[][];
}

export interface LandmarkRunner {
  init(): Promise<void>;
  detect(image: unknown): Promise<LandmarkFrameDetection>;
  close(): Promise<void>;
}

export interface LiveCameraSessionDeps {
  cameraManager: CameraManagerType;
  frameSource: FrameSource;
  landmarkRunner: LandmarkRunner;
  consentChecker: CameraConsentChecker;
  stimulusProvider: () => StimulusEventRef[] | Promise<StimulusEventRef[]>;
  sessionId: string;
  studentId: string;
  /** Explicit activation is required before the session starts. */
  activated: boolean;
  config?: Partial<VisionConfig>;
  hasCalibration: boolean;
  repository?: {
    saveVisionObservation(record: Record<string, unknown>): unknown;
    listVisionObservations?(studentId?: string, limit?: number): unknown[];
  };
  onStatus?: (status: LiveCameraSessionStatus) => void;
}

export interface LiveCameraSessionStatus {
  state: 'ACTIVE' | 'PAUSED' | 'STOPPED';
  fps: number;
  validObservationCount: number;
  missingObservationCount: number;
  multipleFaceWarning: boolean;
  cameraState?: string;
  modelReady?: boolean;
  workerReady?: boolean;
}

export interface PersistenceResult {
  inserted: boolean;
  observationId?: string;
}

export type VisionRepository = {
  saveVisionObservation(record: Record<string, unknown>): unknown;
};

function isPointLike(p: unknown): p is { x: number; y: number; z?: number; visibility?: number } {
  return Boolean(p && typeof (p as { x?: unknown }).x === 'number');
}

/** Convert one landmark frame detection into HeadPoseSample(s).
 *  Frames with zero or multiple faces produce invalid samples. */
export function frameToSamples(frame: { id: number; timestamp: number }, detection: LandmarkFrameDetection, config: VisionConfig): HeadPoseSample[] {
  // Zero or multiple faces: no sample is produced (measurements are
  // suspended for those frames; the session flags a multiple-face warning).
  if (detection.faces.length !== 1) return [];
  const landmarks = detection.faces[0] as unknown[];
  const points = landmarks.filter(isPointLike);
  const measurements = extractFrameMeasurements(points as never[], config.resolution ? { width: config.resolution.width, height: config.resolution.height } : { width: 640, height: 480 });
  const pose = measurements.pose;
  const valid = pose !== null && pose.yaw !== undefined && pose.pitch !== undefined && pose.roll !== undefined;
  return [
    {
      timestamp: frame.timestamp,
      yaw: valid ? pose.yaw : null,
      pitch: valid ? pose.pitch : null,
      roll: valid ? pose.roll : null,
      faceCount: 1,
      landmarkConfidence: measurements.landmarkConfidence,
      valid,
      relativeFaceSize: measurements.relativeFaceSize,
      normalizedHorizontal: measurements.normalizedHorizontal,
      normalizedVertical: measurements.normalizedVertical,
    },
  ];
}

export class LiveCameraSession {
  private running = false;
  private starting = false;
  private paused = false;
  private samples: HeadPoseSample[] = [];
  private stimuli: StimulusEventRef[] = [];
  private processedStimulusIds = new Set<string>();
  private config: VisionConfig;
  private hasCalibration: boolean;
  private repo?: VisionRepository;
  private status: LiveCameraSessionStatus;

  constructor(private readonly deps: LiveCameraSessionDeps) {
    this.config = resolveVisionConfig(deps.config);
    this.hasCalibration = deps.hasCalibration;
    this.repo = deps.repository;
    this.status = {
      state: 'STOPPED',
      fps: this.config.processingRate,
      validObservationCount: 0,
      missingObservationCount: 0,
      multipleFaceWarning: false,
    };
  }

  async start(): Promise<void> {
    if (this.running || this.starting) throw new Error('LiveCameraSession already running');
    if (!this.deps.activated) throw new Error('Camera observation activation required');
    // Consent gate: no camera access without consent.
    const consented = await ensureCameraObservationConsent(this.deps.consentChecker, this.deps.studentId);
    if (!consented) throw new Error('Camera observation consent required');
    this.starting = true;
    let cameraStarted = false;
    let frameSourceStarted = false;
    try {
      await this.deps.cameraManager.start();
      cameraStarted = true;
      await this.deps.frameSource.start();
      frameSourceStarted = true;
      await this.deps.landmarkRunner.init();
    } catch (err) {
      // Fail cleanly: release whatever was already started.
      this.starting = false;
      if (frameSourceStarted) this.deps.frameSource.stop();
      if (cameraStarted) this.deps.cameraManager.stop();
      throw err;
    }
    this.starting = false;
    this.running = true;
    this.pushStatus();
  }

  async pause(): Promise<void> {
    if (!this.running) return;
    await this.deps.frameSource.stop();
    this.deps.cameraManager.pause();
    this.paused = true;
    this.pushStatus();
  }

  async resume(): Promise<void> {
    if (!this.running) return;
    const consented = await ensureCameraObservationConsent(this.deps.consentChecker, this.deps.studentId);
    if (!consented) throw new Error('Camera observation consent required');
    if (this.paused) {
      await this.deps.frameSource.start();
      this.deps.cameraManager.resume();
      this.paused = false;
    }
    this.pushStatus();
  }

  async stop(): Promise<void> {
    if (!this.running) return;
    this.deps.frameSource.stop();
    this.deps.cameraManager.stop();
    await this.safeCloseRunner();
    this.running = false;
    this.pushStatus();
  }

  /** Process all currently available frames and finalize closed windows. */
  async processAvailable(): Promise<void> {
    if (!this.running || this.paused) return;
    // Pull frames one at a time so the queue stays bounded.
    for (let remaining=8;remaining>0 && this.running && !this.paused;remaining--) {
      const frames = await this.deps.frameSource.capture(1);
      if (!frames.length) break;
      for (const frame of frames) {
        // A frame whose inference fails yields no sample; the
        // pipeline continues with the remaining frames.
        const detection = await this.deps.landmarkRunner.detect(frame.image).catch(() => null);
        if (!this.running || this.paused) return;
        if (!detection) continue;
        const samples = frameToSamples(frame, detection, this.config);
        this.samples.push(...samples);
        if(this.samples.length>600) this.samples.splice(0,this.samples.length-600);
        if (detection.faces.length > 1) this.status.multipleFaceWarning = true;
      }
    }
    await this.finalize();
    if(this.running) this.pushStatus();
  }

  async finalize(): Promise<void> {
    // After stop() the session is cancelled: no further observation
    // finalization (samples are discarded with the session).
    if (!this.running) return;
    const stimuli = await this.loadStimuli();
    for (const stimulus of stimuli) {
      if (this.processedStimulusIds.has(stimulus.stimulusId)) continue;
      const window = stimulusWindow(stimulus, this.config);
      const inWindow = this.samples.filter((s) => s.timestamp >= window.start && s.timestamp <= window.end);
      if (!inWindow.length) continue;
      const input: AggregateObservationInput = {
        observationId: `obs-${stimulus.stimulusId}`,
        sessionId: this.deps.sessionId,
        trialId: null,
        activityId: null,
        researchParticipantId: null,
        stimulusId: stimulus.stimulusId,
        windowStart: window.start,
        windowEnd: window.end,
        samples: inWindow,
        config: this.config,
        hasCalibration: this.hasCalibration,
      };
      const record = aggregateObservation(input);
      const assoc = associateObservations([record], [stimulus], this.config);
      // Phase 6: revalidate consent immediately before persistence. An
      // observation whose consent has been withdrawn/expired is discarded.
      const consented = await ensureCameraObservationConsent(this.deps.consentChecker, this.deps.studentId);
      if (!consented) continue;
      if (assoc.length && this.repo) {
        // The persisted record carries the student id (required by the
        // repository) and a dedupe key so the same stimulus/window is
        // never saved twice.
        const persisted = {
          ...(record as unknown as Record<string, unknown>),
          studentId: this.deps.studentId,
          dedupeKey: record.observationId,
        } as unknown as Record<string, unknown>;
        const res = await this.repo.saveVisionObservation(persisted);
        if ((res as PersistenceResult)?.observationId) {
          this.status.validObservationCount++;
          if (typeof record.missingSampleCount === 'number') {
            this.status.missingObservationCount += record.missingSampleCount;
          }
        }
      }
      // Drop processed samples to keep memory bounded.
      this.samples = this.samples.filter((s) => s.timestamp > window.end);
      this.processedStimulusIds.add(stimulus.stimulusId);
    }
  }

  private async loadStimuli(): Promise<StimulusEventRef[]> {

    const raw = await this.deps.stimulusProvider();
    this.stimuli = raw;
    return raw;
  }

  getStatus(): LiveCameraSessionStatus {
    return { ...this.status };
  }

  private pushStatus(): void {
    this.status = { ...this.status, state: this.running ? (this.paused ? 'PAUSED' : 'ACTIVE') : 'STOPPED' };
    this.syncCameraState();
    this.deps.onStatus?.({...this.status});
  }

  /** Mirror the camera manager state into the session status (if wired). */
  private syncCameraState(): void {
    try {
      const info = this.deps.cameraManager?.getCameraStatus?.();
      if (info && typeof (info as { state?: unknown }).state === 'string') {
        this.status.cameraState = (info as { state: string }).state;
      }
    } catch {
      // Camera status probing is best-effort; never crash the pipeline.
    }
  }

  /** Await landmarkRunner.close() without assuming it returns a promise. */
  private async safeCloseRunner(): Promise<void> {
    const result: unknown = this.deps.landmarkRunner.close();
    if (result && typeof (result as { catch?: unknown }).catch === 'function') {
      await (result as Promise<void>).catch(() => undefined);
    }
  }
}

export function stimulusWindow(stimulus: StimulusEventRef, config: VisionConfig): { start: number; end: number } {
  const cfg = resolveVisionConfig(config);
  return {
    start: stimulus.timestamp - cfg.windowMs.beforeMs,
    end: stimulus.timestamp + cfg.windowMs.afterMs,
  };
}
