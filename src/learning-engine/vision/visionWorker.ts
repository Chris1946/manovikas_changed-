// Task 8B.1 — dedicated Web Worker entry for MediaPipe Face Landmarker.
//
// The worker loads the locally bundled model (public/models/face_landmarker.task)
// and the locally copied Wasm fileset (public/wasm) — no CDN access.
// Frames (ImageBitmap) are posted from the main thread; landmark results
// are posted back, keyed by frame id.

/// <reference lib="webworker" />
import { FilesetResolver, FaceLandmarker } from '@mediapipe/tasks-vision';

let landmarker: FaceLandmarker | null = null;
let filesetPromise: Promise<unknown> | null = null;
// Resolved by the main thread (handles both http and packaged file://).
let modelAssetPath = '/models/face_landmarker.task';
let wasmBasePath = '/wasm';

async function ensureLandmarker(): Promise<FaceLandmarker> {
  if (landmarker) return landmarker;
  if (!filesetPromise) {
    filesetPromise = FilesetResolver.forVisionTasks(wasmBasePath,true);
  }
  const fileset = (await filesetPromise) as Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>;
  landmarker = await FaceLandmarker.createFromOptions(fileset, {baseOptions:{modelAssetPath},numFaces:2});
  return landmarker;
}

self.onmessage = async (event: MessageEvent) => {
  const data = event.data as {
    type?: string;
    id?: number;
    image?: unknown;
    modelAssetPath?: string;
    wasmBasePath?: string;
  };
  if (data.type === 'init') {
    if (typeof data.modelAssetPath === 'string' && data.modelAssetPath) modelAssetPath = data.modelAssetPath;
    if (typeof data.wasmBasePath === 'string' && data.wasmBasePath) wasmBasePath = data.wasmBasePath;
    return;
  }
  const { id, image } = data as { id: number; image: ImageBitmap };
  try {
    const task = await ensureLandmarker();
    const result = await task.detect(image);
    const faces = (result.faceLandmarks || []).map((face: Array<{ x: number; y: number; z: number; visibility: number }>) =>
      face.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility })),
    );
    (self as unknown as Worker).postMessage({ id, faces });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: String(err) });
  } finally {
    // Release the transferred frame bitmap promptly.
    if (image && typeof (image as { close?: unknown }).close === 'function') {
      try {
        (image as ImageBitmap).close();
      } catch {
        // ignore
      }
    }
  }
};
