import {
  CameraManager,
  cameraMessage,
  type VideoElementLike,
} from '../../learning-engine/vision/CameraManager';
import { WorkerLandmarker } from '../../learning-engine/vision/WorkerLandmarker';
import React, { useEffect, useState } from 'react';
import { useApp } from '../../state/AppContext';
import type { Student, ConsentRecordRow } from '../../types';
import { resolveVisionConfig } from '../../learning-engine/vision/VisionConfig';
import { resolveModelAssetPath } from '../../learning-engine/vision/assetPaths';

const purpose = 'CAMERA_OBSERVATION';

function active(row?: ConsentRecordRow) {
  return (
    !!row?.granted && Date.parse(row.grantedAt)<=Date.now() &&
    !row.withdrawnAt &&
    (!row.expiresAt || Date.parse(row.expiresAt) > Date.now())
  );
}
async function latest(studentId: string) {
  const rows: ConsentRecordRow[] =
    await window.manovikas.adaptive.listConsentRecords(studentId);
  return rows.find(
    (r) => r.studentId === studentId && r.consentType === purpose,
  );
}

export default function CameraObservationPanel() {
  const { teacher } = useApp();
  const [students, setStudents] = useState<Student[]>([]);
  const [id, select] = useState('');
  const [row, setRow] = useState<ConsentRecordRow>();
  const [expires,expiry]=useState('')
  const [confirmed, confirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [msg, message] = useState('');
  const [model, check] = useState('Checking…');
  useEffect(() => {
    window.manovikas.students
      .list({})
      .then(setStudents)
      .catch(() => message('Could not load students.'));
    fetch(resolveModelAssetPath('/models/face_landmarker.task'))
      .then((r) => check(r.ok ? 'Available' : 'Unavailable'))
      .catch(() => check('Could not verify'));
  }, []);
  useEffect(() => {
    let ignore = false;
    if (id)
      latest(id)
        .then((r) => {
          if (!ignore) {
            setRow(r);
            setReady(true);
          }
        })
        .catch(() => {
          if (!ignore) message('Could not check consent.');
        });
    return () => {
      ignore = true;
    };
  }, [id]);
  const granted = ready && active(row);
  async function record(grant: boolean) {
    if (!teacher || !id || !ready || busy || (grant && !confirmed)) return;
    const until=grant&&expires?new Date(expires+'T23:59:59.999'):null
    if(until&&!(until.getTime()>Date.now())){message('Choose a current or future expiry date.');return}
    setTesting(false);
    setBusy(true);
    try {
      await window.manovikas.adaptive.saveConsentRecord({
        studentId: id,
        consentType: purpose,
        granted: grant,
        grantedBy: teacher.id,expiresAt:until?.toISOString()??null,
        withdrawnAt: grant ? null : new Date().toISOString(),
      });
      const next = await latest(id);
      setRow(next);
      if (!next || active(next) !== grant) throw Error();
      confirm(false);
      message(
        grant
          ? 'Consent recorded. Camera starts during authorised activities.'
          : 'Consent withdrawn.',
      );
    } catch {
      message('Could not confirm the change. Check consent before use.');
      setReady(false);
    } finally {
      setBusy(false);
    }
  }
  const [testing, setTesting] = useState(false);
  React.useEffect(() => {
    if (!testing || !granted || !id) return;
    let ended = false,
      checking = false,
      frames = 0,
      timer = 0;
    const video = document.querySelector<HTMLVideoElement>('#camera-check')!;
    const camera = new CameraManager({
      videoElementFactory: () => video as unknown as VideoElementLike,
    });
    const worker = new WorkerLandmarker({ strict: true });
    const hidden = () => {
      if (document.hidden) finish('Test stopped when window was hidden.');
    };
    const monitor = window.setInterval(async () => {
      if (ended || checking) return;
      checking = true;
      try {
        if (!active(await latest(id)) && !ended) {
          setReady(false);
          finish('Permission ended. Reselect the student.');
        }
      } catch {
        finish('Cannot confirm camera permission.');
      } finally {
        checking = false;
      }
    }, 500);
    const expiry = window.setTimeout(
      () =>
        finish(
          frames
            ? 'Test complete. Camera released.'
            : 'Camera timed out. Check access and local model files.',
        ),
      30000,
    );
    function close() {
      ended = true;
      clearInterval(monitor);
      clearTimeout(expiry);
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', hidden);
      camera.stop();
      void worker.close();
    }
    function finish(text: string) {
      if (ended) return;
      close();
      setTesting(false);
      message(text);
    }
    document.addEventListener('visibilitychange', hidden);
    async function tick() {
      if (ended) return;
      try {
        if (video.readyState >= 2 && video.videoWidth) {
          const result = await worker.detect(video);
          if (ended) return;
          frames++;
          message(
            'Model running · ' +
              frames +
              ' frames · ' +
              (result.faces.length === 1
                ? 'One face detected'
                : result.faces.length
                  ? 'Multiple faces. Use one participant.'
                  : 'No face detected'),
          );
        }
        timer = window.setTimeout(tick, 300);
      } catch {
        finish(
          'Video opened but local analysis failed. Check model and Wasm files.',
        );
      }
    }
    async function run() {
      message('Checking camera access…');
      if (!active(await latest(id)) || document.hidden) {
        finish('Camera permission or visible window required.');
        return;
      }
      if (ended) return;
      await camera.start();
      if (ended) return;
      if (video.srcObject instanceof MediaStream)
        for (const t of video.srcObject.getVideoTracks())
          t.onended = () => finish('Camera disconnected.');
      message('Video ready. Loading local model…');
      await worker.init();
      void tick();
    }
    void run().catch((err) => finish(cameraMessage(err)));
    return close;
  }, [testing, granted, id]);
  return (
    <section className="card card-pad" aria-label="Camera settings">
      <h3>Camera observation</h3>
      <p>
        With documented permission, observation starts automatically in learning
        and assessment sessions. Use Stop camera to turn it off for the session.
      </p>
      <label>
        Student for camera consent
        <select
          className="select"
          value={id}
          disabled={busy}
          onChange={(e) => {
            setTesting(false);
            setReady(false);
            confirm(false);
            setRow(undefined);
            message('');
            expiry('');select(e.target.value);
          }}
        >
          <option value="">Choose a student</option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} · {s.id}
            </option>
          ))}
        </select>
      </label>
      {id && ready && (
        <div className="field">
          <p>
            Consent status ·{' '}
            {granted
              ? 'Granted'
              : row?.withdrawnAt
                ? 'Withdrawn'
                : row?.expiresAt
                  ? 'Expired'
                  : 'No active permission'}
          </p>
          {granted ? (
            <div className="row wrap">
              <button
                className="btn btn-secondary"
                onClick={() => {
                  if (testing) message('Camera released.');
                  setTesting(!testing);
                }}
                disabled={busy}
              >
                {testing ? 'Stop test' : 'Test camera'}
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => record(false)}
                disabled={busy}
              >
                Withdraw consent
              </button>
            </div>
          ) : (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={busy}
                  onChange={(e) => confirm(e.target.checked)}
                />{' '}
                I have verified documented camera permission for this student.
              </label>
              <label>Permission expires (optional)<input type="date" className="input" value={expires} onChange={e=>expiry(e.target.value)}/></label>
              <button
                style={{ marginTop: 12 }}
                className="btn btn-secondary"
                disabled={!confirmed || busy}
                onClick={() => record(true)}
              >
                Record consent
              </button>
            </>
          )}
        </div>
      )}
      {testing && granted && (
        <div>
          <video
            id="camera-check"
            muted
            playsInline
            style={{
              width: 320,
              maxWidth: '100%',
              background: '#222',
              borderRadius: 14,
            }}
          />
          <p>Local preview · stops after 30 seconds · nothing saved</p>
        </div>
      )}
      <p role="status">{msg}</p>
      <details>
        <summary>Camera diagnostics</summary>
        <p>
          Camera API ·{' '}
          {typeof navigator.mediaDevices?.getUserMedia === 'function'
            ? 'Available'
            : 'Unavailable'}{' '}
          · Local model · {model}
        </p>
        <p>
          Target processing FPS · {resolveVisionConfig().processingRate}. Live
          counts appear during the diagnostic. No video or microphone recordings are
          saved.
        </p>
      </details>
    </section>
  );
}
