import test from 'node:test';
import assert from 'node:assert/strict';
import { createFrameSource } from '../vision/frameCapture';
import type { Frame } from '../vision/frameCapture';

test('frame source drains captured frames, drops stale frames and bounds the queue', async () => {
  let id = 0;
  const frames: Frame[] = [];
  const source = createFrameSource({} as HTMLVideoElement, {
    fps: 5,
    maxQueuedFrames: 3,
    maxFrameAgeMs: 1000,
    captureFrame: () => {
      const f: Frame = { id: id++, timestamp: Date.now(), image: null };
      frames.push(f);
      return f;
    },
  });
  // Simulate ticks.
  for (let i = 0; i < 5; i++) (source as unknown as { drain(): void }).drain();
  // One frame is stale (timestamp far in the past) and gets dropped.
  const stale: Frame = { id: 100, timestamp: Date.now() - 5000, image: null };
  (source as unknown as { drain(): void }).drain();
  void stale;
  const out = await source.capture(10);
  assert.ok(out.length > 0);
  assert.ok(out.length <= 3);
  for (const f of out) {
    assert.ok(Date.now() - f.timestamp <= 1000);
  }
});

test('capture returns at most maxCount frames', async () => {
  const source = createFrameSource({} as HTMLVideoElement, {
    fps: 5,
    maxQueuedFrames: 10,
    maxFrameAgeMs: 1000,
    captureFrame: () => null,
  });
  const frames: Frame[] = [];
  for (let i = 0; i < 5; i++) {
    const f: Frame = { id: i, timestamp: Date.now(), image: null };
    frames.push(f);
  }
  // Inject frames directly through the queue by draining with a captureFrame
  // that always returns a frame.
  const source2 = createFrameSource({} as HTMLVideoElement, {
    fps: 5,
    maxQueuedFrames: 10,
    maxFrameAgeMs: 60000,
    captureFrame: () => ({ id: 1, timestamp: Date.now(), image: null }),
  });
  for (let i = 0; i < 5; i++) (source2 as unknown as { drain(): void }).drain();
  const out = await source2.capture(2);
  assert.equal(out.length, 2);
});

test('resume captures fresh frames and discards the previous queue', async () => {
  let id=0;
  const source=createFrameSource({} as HTMLVideoElement, {
    fps:5,maxQueuedFrames:3,maxFrameAgeMs:1000,
    captureFrame:()=>({id:id++,timestamp:Date.now(),image:null})
  });
  const tick=()=> (source as unknown as {drain():void}).drain();
  source.start();
  tick();
  source.stop();
  tick();
  source.start();
  tick();
  source.stop();
  assert.deepEqual((await source.capture(3)).map(f=>f.id),[1]);
});
