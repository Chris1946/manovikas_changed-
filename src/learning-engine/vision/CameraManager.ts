// Task 8B — camera management adapter (DOM boundary injected for tests).
//
// Only video is requested: getUserMedia is called with a video-only
// constraint. Microphone access is never requested.

import type { CameraState, CameraStatusInfo } from './VisionTypes';

export interface CameraTrackLike {
  enabled: boolean;
  stop(): void;
}

export interface MediaStreamLike {
  getTracks(): CameraTrackLike[];
  getVideoTracks(): CameraTrackLike[];
  getAudioTracks(): CameraTrackLike[];
}

export interface VideoElementLike {
  srcObject: MediaStreamLike | null;
  play(): Promise<void> | void;
  pause(): void;
}

export interface CameraManagerOptions {
  resolution?: { width: number; height: number };
  getUserMedia?: (constraints: MediaStreamConstraints) => Promise<MediaStreamLike>;
  videoElementFactory?: () => VideoElementLike;
}

function defaultGetUserMedia(constraints: MediaStreamConstraints): Promise<MediaStreamLike> {
  const nav = (globalThis as { navigator?: Navigator }).navigator;
  if (!nav?.mediaDevices?.getUserMedia) {
    return Promise.reject(new Error('getUserMedia is not available'));
  }
  return nav.mediaDevices.getUserMedia(constraints) as Promise<MediaStreamLike>;
}

function defaultVideoElementFactory(): VideoElementLike {
  const doc = (globalThis as { document?: Document }).document;
  if (!doc?.createElement) throw new Error('document.createElement is not available');
  return doc.createElement('video') as unknown as VideoElementLike;
}

export class CameraManager {
  private state: CameraState = 'DISABLED';
  private stream: MediaStreamLike | null = null;
  private video: VideoElementLike | null = null;
  private readonly options: CameraManagerOptions;
  private cancelled = false;

  constructor(options: CameraManagerOptions = {}) {
    this.options = options;
  }

  /** Whether getUserMedia exists (camera availability probe). */
  static checkCameraAvailability(): boolean {
    const nav = (globalThis as { navigator?: Navigator }).navigator;
    return Boolean(nav?.mediaDevices?.getUserMedia);
  }

  getCameraStatus(): CameraStatusInfo {
    return { state: this.state };
  }

  async start(): Promise<void> {
    if (this.state !== 'DISABLED') return;
    this.cancelled = false;
    if (!this.options.getUserMedia && !CameraManager.checkCameraAvailability()) {
      this.state = 'UNAVAILABLE';
      throw new Error('Camera unavailable');
    }
    this.state = 'REQUESTING_PERMISSION';
    try {
      const getUserMedia = this.options.getUserMedia ?? defaultGetUserMedia;
      const resolution = this.options.resolution ?? { width: 640, height: 480 };
      const stream = await getUserMedia({
        video: { width: resolution.width, height: resolution.height },
      } as MediaStreamConstraints);
      if (this.cancelled) {
        // stop() was called while the permission request was pending.
        for (const track of stream.getTracks()) {
          try { track.stop(); } catch { /* ignore */ }
        }
        this.state = 'DISABLED';
        return;
      }
      this.stream = stream;
      this.video = this.options.videoElementFactory ? this.options.videoElementFactory() : defaultVideoElementFactory();
      this.video.srcObject = stream;
      this.state = 'INITIALIZING';
      await this.video.play();
      if(this.cancelled)return;
      this.state = 'ACTIVE';
    } catch (error) {
      this.stop();
      this.state = 'PERMISSION_DENIED';
      throw Object.assign(new Error('Camera permission denied or unavailable'),{name:error instanceof Error?error.name:'Error'});
    }
  }

  stop(): void {
    this.cancelled = true;
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
    }
    if (this.video) {
      this.video.srcObject = null;
      this.video.pause();
    }
    this.stream = null;
    this.video = null;
    this.state = 'DISABLED';
  }

  pause(): void {
    if (!this.stream || !this.video) return;
    for (const track of this.stream.getVideoTracks()) {
      try {
        track.enabled = false;
      } catch {
        // ignore
      }
    }
    this.video.pause();
    this.state = 'PAUSED';
  }

  resume(): void {
    if (!this.stream || !this.video) return;
    for (const track of this.stream.getVideoTracks()) {
      try {
        track.enabled = true;
      } catch {
        // ignore
      }
    }
    const playResult = this.video.play();
    if (playResult && typeof (playResult as Promise<void>).catch === 'function') {
      (playResult as Promise<void>).catch(() => {
        // ignore
      });
    }
    this.state = 'ACTIVE';
  }

  /** Release all camera tracks and reset to DISABLED. */
  releaseCameraResources(): void {
    this.stop();
  }
}

export function cameraMessage(error:unknown){
 switch(error instanceof Error?error.name:''){
 case 'NotAllowedError':case 'SecurityError':return 'Camera access denied. On Mac, allow Electron, Manovikas or your browser in System Settings → Privacy & Security → Camera, then quit and reopen the app.'
 case 'NotFoundError':return 'No camera found. Connect a camera and retry.'
 case 'NotReadableError':case 'AbortError':return 'Camera could not start. Close other camera apps and retry.'
 default:return 'Camera unavailable. Check device access and retry. Learning can continue.'
 }
}
