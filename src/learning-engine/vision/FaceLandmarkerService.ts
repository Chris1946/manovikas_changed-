// Task 8B — MediaPipe Tasks Vision Face Landmarker adapter.
//
// The real implementation loads the locally bundled model
// (public/models/face_landmarker.task) and the locally copied Wasm files
// (public/wasm). Tests inject a fake landmarker so no model/Wasm is needed.

import type { Point } from './VisionTypes';

export interface MediaPipeLandmark extends Point {
  visibility: number;
}

export interface FrameDetection {
  frameTimestamp: number;
  /** one entry per detected face */
  faces: MediaPipeLandmark[][];
}

export interface FaceLandmarkerLike {
  detect(image: unknown): Promise<{ faceLandmarks: MediaPipeLandmark[][] }>;
}

export interface FaceLandmarkerServiceOptions {
  modelAssetPath: string;
  wasmBasePath?: string;
  /** injectable landmarker factory (tests) */
  createLandmarker?: (modelAssetPath: string) => Promise<FaceLandmarkerLike>;
}

export class FaceLandmarkerService {
  private landmarker: FaceLandmarkerLike | null = null;
  private readonly options: FaceLandmarkerServiceOptions;

  constructor(options: FaceLandmarkerServiceOptions) {
    this.options = options;
  }

  /** Initialise the MediaPipe Face Landmarker from the local model asset. */
  async init(): Promise<void> {
    if (this.landmarker) return;
    if (this.options.createLandmarker) {
      this.landmarker = await this.options.createLandmarker(this.options.modelAssetPath);
      return;
    }
    // Default: resolve local Wasm files, then create the landmarker from the
    // local model path. Loaded dynamically so Node tests never pull the
    // MediaPipe bundle.
    const mp = await import('@mediapipe/tasks-vision');
    const fileset = await mp.FilesetResolver.forVisionTasks(this.options.wasmBasePath || '/wasm');
    const landmarker = await mp.FaceLandmarker.createFromModelPath(fileset, this.options.modelAssetPath);
    this.landmarker = landmarker as unknown as FaceLandmarkerLike;
  }

  /** Detect faces on the current frame of a video element. */
  async detect(video: HTMLVideoElement): Promise<FrameDetection> {
    if (!this.landmarker) throw new Error('FaceLandmarkerService not initialised');
    const result = await this.landmarker.detect(video);
    const faces = result.faceLandmarks.map((face) =>
      face.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility })),
    );
    return { frameTimestamp: Date.now(), faces };
  }

  async close(): Promise<void> {
    // MediaPipe task runners are closed by the library; nothing else to do.
    this.landmarker = null;
  }
}
