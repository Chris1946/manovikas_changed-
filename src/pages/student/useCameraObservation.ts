import { useEffect, useRef, useState } from 'react';
import type { ConsentRecordRow } from '../../types';
import {
  CameraManager,
  cameraMessage,
  type VideoElementLike,
} from '../../learning-engine/vision/CameraManager';
import { WorkerLandmarker } from '../../learning-engine/vision/WorkerLandmarker';
import { frameToSamples } from '../../learning-engine/vision/LiveCameraSession';
import { aggregateObservation } from '../../learning-engine/vision/ObservationAggregator';
import { resolveVisionConfig } from '../../learning-engine/vision/VisionConfig';
import type { HeadPoseSample } from '../../learning-engine/vision/VisionTypes';

type Options = {
  sessionId?: string;
  studentId?: string;
  trialId?: string;
  activityId?: string;
};
type Status = {
  state: string;
  fps: number;
  validObservationCount: number;
  missingObservationCount: number;
  multipleFaceWarning: boolean;
};
export type CameraObservationApi = ReturnType<typeof useCameraObservation>;

export function useCameraObservation({
  sessionId,
  studentId,
  trialId,
  activityId,
}: Options) {
  const [attempt, retry] = useState(0);
  const [intent, request] = useState<'auto' | 'on' | 'off'>('auto');
  const [paused, setPaused] = useState(false);
  const [status, update] = useState<Status | null>(null);
  const [error, report] = useState('');
  const dispose = useRef<() => void>(() => {});
  const boundary = useRef<(trial?: string, activity?: string) => void>(
    () => {},
  );
  const context = useRef({ trialId, activityId });
  useEffect(() => {
    context.current = { trialId, activityId };
    boundary.current(trialId, activityId);
  }, [trialId, activityId]);
  useEffect(() => {
    update(null);
    report('');
    if (
      !studentId ||
      !sessionId ||
      paused ||
      intent === 'off' ||
      document.hidden
    )
      return;
    const api = window.manovikas.adaptive;
    const cfg = resolveVisionConfig();
    const fps = cfg.processingRate;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    const camera = new CameraManager({
      videoElementFactory: () => video as unknown as VideoElementLike,
    });
    const worker = new WorkerLandmarker({ strict: true });
    let closed = false,
      active = false,
      checking = false,
      busy = false,
      start = 0,
      valid = 0,
      missing = 0,
      multiple = false;
    let interval = 0,
      watch = 0,
      timeout = 0;
    let samples: HeadPoseSample[] = [];
    let current = context.current;
    function display(state: string) {
      if (!closed)
        update({
          state,
          fps,
          validObservationCount: valid,
          missingObservationCount: missing,
          multipleFaceWarning: multiple,
        });
    }
    function flush(end: number) {
      if (!active || end <= start) return;
      const id = 'continuous-' + sessionId + '-' + start;
      const summary = aggregateObservation({
        sessionId: sessionId!,
        observationId: id,
        ...current,
        windowStart: start,
        windowEnd: end,
        samples,
        hasCalibration: false,
        config: cfg,
      });
      const affected = samples.some((s) => s.faceCount > 1);
      if (affected) {
        // Do not retain any pose from a window with another participant.
        Object.assign(
          summary,
          aggregateObservation({
            sessionId: sessionId!,
            observationId: id,
            ...current,
            windowStart: start,
            windowEnd: end,
            samples: [],
            hasCalibration: false,
            config: cfg,
          }),
        );
      }
      multiple = affected;
      if (summary.validSampleCount === 0) {
        summary.movementMagnitude = null;
        summary.movementFrequency = null;
      }
      valid += summary.validSampleCount;
      missing += summary.missingSampleCount;
      start = end;
      samples = [];
      void api
        .saveVisionObservation({
          ...summary,
          studentId: studentId!,
          dedupeKey: id,
          configurationVersion: affected
            ? 'continuous-v1-multiple'
            : 'continuous-v1',
        })
        .catch(() => fail('Could not save observation. Camera stopped.'));
      display('ACTIVE');
    }
    function close() {
      if (closed) return;
      closed = true;
      clearInterval(interval);
      clearInterval(watch);
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', hide);
      camera.stop();
      void worker.close();
      if (active) flush(Date.now());
      active = false;
      boundary.current = () => {};
    }
    function fail(reason: string) {
      if (closed) return;
      close();
      update(null);
      report(reason);
    }
    function hide(event: Event) {
      if (document.hidden || event?.type === 'pagehide') {
        close();
        request('off');
        update(null);
      }
    }
    dispose.current = close;
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', hide);
    async function authorised() {
      return api.cameraAllowed(studentId!)
    }
    async function tick() {
      if (closed || !active || document.hidden) return;
      const now = Date.now();
      while (now - start >= 1000 && now - start < 60000) flush(start + 1000);
      if (now - start >= 60000) flush(now);
      if (busy || !video.videoWidth || video.readyState < 2) return;
      busy = true;
      const captured = current;
      try {
        const result = await worker.detect(video);
        if (closed || captured !== current || now < start) return;
        const frame = frameToSamples(
          { id: now, timestamp: now },
          result,
          cfg,
        )[0];
        if (frame) samples.push(frame);
        else
          samples.push({
            timestamp: now,
            valid: false,
            faceCount: result.faces.length,
            landmarkConfidence: null,
            relativeFaceSize: null,
            normalizedHorizontal: null,
            normalizedVertical: null,
            yaw: null,
            pitch: null,
            roll: null,
          });
      } catch {
        fail('Local camera analysis unavailable.');
      } finally {
        busy = false;
      }
    }
    async function launch() {
      if (!(await authorised())) {
        if (!closed && intent === 'on')
          report(
            'Camera observation consent required. Ask an administrator to record camera permission for this student, then press Retry camera.',
          );
        return;
      }
      if (closed || document.hidden) return;
      display('STARTING');
      watch = window.setInterval(async () => {
        if (checking || closed) return;
        checking = true;
        try {
          if (!(await authorised())) fail('Camera permission ended.');
        } catch {
          fail('Camera permission unavailable.');
        } finally {
          checking = false;
        }
      }, 500);
      timeout = window.setTimeout(
        () => fail('Camera startup timed out.'),
        30000,
      );
      await camera.start();
      if (closed) return;
      const stream = video.srcObject;
      if (stream instanceof MediaStream)
        for (const track of stream.getVideoTracks())
          track.onended = () => fail('Camera disconnected.');
      await worker.init();
      if (closed) return;
      clearTimeout(timeout);
      start = Date.now();
      active = true;
      current = context.current;
      boundary.current = (trialId, activityId) => {
        flush(Date.now());
        current = { trialId, activityId };
      };
      display('ACTIVE');
      interval = window.setInterval(() => void tick(), 1000 / fps);
      void tick();
    }
    void launch().catch((err) => fail(cameraMessage(err)));
    return close;
  }, [studentId, sessionId, intent, attempt, paused]);
  function stop() {
    dispose.current();
    request('off');
    update(null);
    report('');
  }
  return {
    activated: !!status || intent === 'on',
    cameraActive: status?.state === 'ACTIVE',
    status,
    error,
    pause() {
      dispose.current();
      setPaused(true);
    },
    resume() {
      setPaused(false);
    },
    stop,
    setActivated(next: boolean) {
      if (!next) stop();
      else {
        report('');
        retry((x) => x + 1);
        request('on');
      }
    },
  };
}
