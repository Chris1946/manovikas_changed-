// Task 8B.1 — frame capture source for the live camera pipeline.
//
// Frames are produced from a video element at a configurable rate, kept in
// a bounded queue, and stale frames are dropped. The frame → landmark
// conversion is injected (browser: ImageBitmap; tests: fakes) so Node tests
// do not need DOM APIs.

export interface Frame {
  id: number;
  timestamp: number;
  image: unknown;
}

export interface FrameSource {
  /** Return up to maxCount frames, dropping stale ones. */
  capture(maxCount: number): Promise<Frame[]>;
}

export interface FrameCaptureOptions {
  fps: number;
  maxQueuedFrames: number;
  maxFrameAgeMs: number;
  /** Capture one frame from the video element; null means "no frame". */
  captureFrame: (video: HTMLVideoElement) => Frame | null;
}

export class FrameSource {
  private queue: Frame[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private stopped = false;

  constructor(
    private readonly options: FrameCaptureOptions,
    private readonly video: HTMLVideoElement,
  ) {}

  start(): void {
    if (this.timer) return;
    if(this.stopped) this.queue=[];
    this.stopped=false;
    this.timer = setInterval(() => this.drain(), 1000 / this.options.fps);
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private drain(): void {
    if (this.stopped) return;
    const frame = this.options.captureFrame(this.video);
    if (frame) this.queue.push(frame);
    this.prune();
  }

  /** Drop stale frames and cap the queue (bounded memory). */
  private prune(): void {
    const cutoff = Date.now() - this.options.maxFrameAgeMs;
    this.queue = this.queue.filter((f) => f.timestamp >= cutoff);
    while (this.queue.length > this.options.maxQueuedFrames) {
      this.queue.shift();
    }
  }

  async capture(maxCount: number): Promise<Frame[]> {
    this.prune();
    return this.queue.splice(0, maxCount);
  }
}

/** Create a FrameSource bound to a video element. */
export function createFrameSource(video: HTMLVideoElement, options: FrameCaptureOptions): FrameSource {
  return new FrameSource(options, video);
}
