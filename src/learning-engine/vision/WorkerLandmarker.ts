// Task 8B.1 — adapter that runs the landmarker inside a dedicated Web Worker.
// In tests, an injected createWorker can replace this.

import type {
  LandmarkFrameDetection,
  LandmarkRunner,
} from './LiveCameraSession';
import { resolveModelAssetPath, resolveWasmBasePath } from './assetPaths';

export interface WorkerLandmarkerOptions {
  strict?: boolean;
  modelAssetPath?: string;
  wasmBasePath?: string;
  createWorker?: (url: URL, options: WorkerOptions) => Worker;
}

type PendingResult = { id: number; faces?: unknown[][]; error?: string };

function isImageBitmapLike(image: unknown): boolean {
  return (
    typeof image === 'object' &&
    image !== null &&
    typeof (image as { close?: unknown }).close === 'function'
  );
}

export class WorkerLandmarker implements LandmarkRunner {
  private worker: Worker | null = null;
  private pending = new Map<number, (result: PendingResult) => void>();
  private failed = false;
  private nextId = 1;

  constructor(private readonly options: WorkerLandmarkerOptions = {}) {}

  async init(): Promise<void> {
    if (this.worker) return;
    // Vite statically detects `new Worker(new URL(...))` and emits the
    // worker as a separate bundle. Tests can inject createWorker instead.
    this.failed = false;
    this.worker = this.options.createWorker
      ? this.options.createWorker(
          new URL('./visionWorker.ts', import.meta.url),
          { type: 'module' },
        )
      : new Worker(new URL('./visionWorker.ts', import.meta.url), {
          type: 'module',
        });
    this.worker.onmessage = (event: MessageEvent) => {
      const data = event.data as PendingResult & { id: number };
      const resolve = this.pending.get(data.id);
      if (resolve) {
        this.pending.delete(data.id);
        if (data.error) resolve({ id: data.id, error: data.error });
        else resolve({ id: data.id, faces: data.faces });
      }
    };
    // Worker-level failure: settle all pending detections as empty so the
    // pipeline degrades to "no observation" instead of hanging or crashing.
    this.worker.onerror = () => {
      this.failed = true;
      const pending = Array.from(this.pending.values());
      this.pending.clear();
      for (const resolve of pending) resolve({ id: 0, error: 'worker error' });
    };
    const modelAssetPath = resolveModelAssetPath(
      this.options.modelAssetPath ?? '/models/face_landmarker.task',
    );
    const wasmBasePath = resolveWasmBasePath(
      this.options.wasmBasePath ?? '/wasm',
    );
    this.worker.postMessage({ type: 'init', modelAssetPath, wasmBasePath });
  }

  async detect(image: unknown): Promise<LandmarkFrameDetection> {
    const worker = this.worker;
    if (this.failed && this.options.strict)
      throw Error('Camera worker unavailable');
    if (!worker)
      return Promise.reject(new Error('WorkerLandmarker not initialised'));
    // The worker works on ImageBitmap frames (transferable). DOM sources
    // such as a playing HTMLVideoElement are snapshotted first; when no
    // ImageBitmap API exists (tests) the image is forwarded as-is.
    let payload: unknown = image;
    let transfer: Transferable[] = [];
    if (
      !isImageBitmapLike(image) &&
      typeof createImageBitmap === 'function' &&
      image
    ) {
      try {
        const bitmap = await createImageBitmap(image as ImageBitmapSource);
        payload = bitmap;
        transfer = [bitmap];
      } catch {
        if (this.options.strict) throw Error('No video frame');
        return { frameTimestamp: Date.now(), faces: [] };
      }
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = this.options.strict
        ? setTimeout(() => {
            this.pending.delete(id);
            reject(Error('Camera model timeout'));
          }, 15000)
        : undefined;
      this.pending.set(id, (result) => {
        clearTimeout(timer);
        if (result.error) {
          if (this.options.strict) {
            reject(Error(result.error));
            return;
          }
          resolve({ frameTimestamp: Date.now(), faces: [] });
          return;
        }
        resolve({
          frameTimestamp: Date.now(),
          faces: (result.faces || []) as unknown[][],
        });
      });
      const current = this.worker;
      if (current) {
        try {
          current.postMessage({ id, image: payload }, transfer);
        } catch (err) {
          clearTimeout(timer);
          this.pending.delete(id);
          if (transfer.length) (payload as ImageBitmap).close();
          reject(err);
        }
      } else {
        clearTimeout(timer);
        this.pending.delete(id);
        if (transfer.length) (payload as ImageBitmap).close();
        resolve({ frameTimestamp: Date.now(), faces: [] });
      }
    });
  }

  async close(): Promise<void> {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    const pending = Array.from(this.pending.values());
    this.pending.clear();
    for (const resolve of pending) resolve({ id: 0, error: 'worker closed' });
  }
}
