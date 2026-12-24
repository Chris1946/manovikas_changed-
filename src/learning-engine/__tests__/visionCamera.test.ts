import test from 'node:test';
import assert from 'node:assert/strict';
import { CameraManager } from '../vision/CameraManager';
import type { MediaStreamLike, VideoElementLike } from '../vision/CameraManager';

function fakeTrack() {
  const track = { enabled: true, stopped: false, stop() { track.stopped = true; } };
  return track;
}

function makeStream(videoTracks: ReturnType<typeof fakeTrack>[]) {
  return {
    getTracks: () => videoTracks,
    getVideoTracks: () => videoTracks,
    getAudioTracks: () => [],
  } as unknown as MediaStreamLike;
}

function makeVideo() {
  return {
    srcObject: null,
    play: async () => {},
    pause() {},
  } as unknown as VideoElementLike;
}

test('start requests a 640x480 video-only constraint and reaches ACTIVE', async () => {
  const constraintsSeen: unknown[] = [];
  const stream = makeStream([fakeTrack()]);
  const mgr = new CameraManager({
    getUserMedia: async (c) => {
      constraintsSeen.push(c);
      return stream;
    },
    videoElementFactory: makeVideo,
  });
  await mgr.start();
  assert.equal(mgr.getCameraStatus().state, 'ACTIVE');
  const c = constraintsSeen[0] as { video?: { width?: number; height?: number }; audio?: unknown };
  assert.ok(c.video && c.video.width === 640 && c.video.height === 480);
  assert.equal(c.audio, undefined);
  mgr.stop();
  assert.equal(mgr.getCameraStatus().state, 'DISABLED');
});

test('pause disables video tracks, resume re-enables', async () => {
  const tracks = [fakeTrack()];
  const stream = makeStream(tracks);
  const mgr = new CameraManager({
    getUserMedia: async () => stream,
    videoElementFactory: makeVideo,
  });
  await mgr.start();
  mgr.pause();
  assert.equal(mgr.getCameraStatus().state, 'PAUSED');
  assert.equal(tracks[0].enabled, false);
  mgr.resume();
  assert.equal(tracks[0].enabled, true);
  mgr.stop();
});

test('permission denial rejects and records PERMISSION_DENIED', async () => {
  const mgr = new CameraManager({
    getUserMedia: async () => {
      throw new Error('denied');
    },
  });
  await assert.rejects(() => mgr.start());
  assert.equal(mgr.getCameraStatus().state, 'PERMISSION_DENIED');
});

test('checkCameraAvailability is a static function', () => {
  assert.equal(typeof CameraManager.checkCameraAvailability, 'function');
});

test('start without getUserMedia option and no navigator reports UNAVAILABLE', async () => {
  const mgr = new CameraManager({});
  await assert.rejects(() => mgr.start());
  assert.equal(mgr.getCameraStatus().state, 'UNAVAILABLE');
});

test('stop releases camera tracks', async () => {
  const tracks = [fakeTrack()];
  const stream = makeStream(tracks);
  const mgr = new CameraManager({
    getUserMedia: async () => stream,
    videoElementFactory: makeVideo,
  });
  await mgr.start();
  mgr.stop();
  assert.equal((tracks[0] as { stopped?: boolean }).stopped, true);
  assert.equal(mgr.getCameraStatus().state, 'DISABLED');
});
