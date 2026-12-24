import test from 'node:test';
import assert from 'node:assert/strict';
import { FaceLandmarkerService } from '../vision/FaceLandmarkerService';

function fakeLandmarker(frames: unknown[][]) {
  return {
    detect: async () => ({ faceLandmarks: frames }),
  };
}

test('detect maps MediaPipe landmark output to FrameDetection', async () => {
  const fake = fakeLandmarker([
    [
      { x: 0.5, y: 0.5, z: 0, visibility: 1 },
      { x: 0.4, y: 0.5, z: 0, visibility: 1 },
    ],
  ]);
  const service = new FaceLandmarkerService({
    modelAssetPath: 'fake.task',
    createLandmarker: async () => fake as never,
  });
  await service.init();
  const frame = await service.detect({} as HTMLVideoElement);
  assert.equal(frame.faces.length, 1);
  assert.equal(frame.faces[0].length, 2);
  assert.equal(frame.faces[0][0].visibility, 1);
  await service.close();
});

test('detect before init throws', async () => {
  const service = new FaceLandmarkerService({ modelAssetPath: 'fake.task' });
  await assert.rejects(() => service.detect({} as HTMLVideoElement));
});
