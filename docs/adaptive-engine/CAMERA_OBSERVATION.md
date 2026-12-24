# Current release · Classroom and administration

Start with [README](../../README.md) for migration and first-time account setup. Teacher access is separate from admin. Camera permissions, research, model data, audio analysis and backups are now under admin. [Read the data specification](../../docs/adaptive-engine/ADMIN_MODEL_DATA.md). Classroom additions include the activity builder, everyday practice, teacher voice attachments, help and real-world observations. All sections below are historical. Earlier demo credentials and menu instructions have been superseded.

# Current release · Manovikas Learning

Read [the handover](../../HANDOVER.md) first. The older milestone notes below are historical.

Start Learning at /learn opens 27 draft practice lessons. HANDBOOK_PRACTICE sessions store entries in resumeState with step, result, time, assisted and elapsed ms. PRACTICE_RESPONSE and TEACHER_OBSERVATION events keep quiz attempts separate from adult observations. Practice never approves a mapping. The lesson player uses src/learning-engine/curriculum/practice.ts and handbook.json.

The student camera hook now starts automatically only with an active per-student grant in supported live sessions. Stop is available during a run. Preview has no capture. Continuous windows in vision_observations include unavailable periods. The continuous-v1-multiple version marks windows without retained pose because multiple people were detected. Deletion triggers remove summaries with their student or session. Physical verification is pending.

---

# Camera Observation (Task 8B) — offline, privacy-preserving head-pose/movement observation

Status: implemented core (engine + persistence) in this session; runtime
camera integration (live MediaPipe detection wired to the runner) is
adapter-level and manual. The application must work with camera observation
disabled; camera permission denial never changes scores or activities.

## 1. Architecture

New module: `src/learning-engine/vision/`

| File | Responsibility |
| --- | --- |
| `VisionTypes.ts` | Shared types: `CameraState`, `ObservationStatus`, `HeadPoseSample`, `ObservationRecord`, `StimulusEventRef`, `ObservationAssociation`, `CameraConsentResult` |
| `VisionConfig.ts` | Defaults and clamping: resolution 640×480, processing rate clamped to 5–10 FPS (default 5), max simultaneous inference 1, single-participant observation, smoothing alpha, quality thresholds, observation windows (`windowMs.before/after`) |
| `HeadPoseEstimator.ts` | Landmark → yaw/pitch/roll, frame-normalised positions, relative face size, landmark visibility, angle smoothing |
| `MovementTracker.ts` | Tracks smoothed head orientation over time: movement magnitude (RMS of per-axis orientation deltas) and movement frequency (significant orientation changes per elapsed second) |
| `ObservationQuality.ts` | Quality checks: no face, multiple faces, insufficient landmark confidence, unstable tracking, insufficient valid samples, excessive frame delay, calibration unavailable. Invalid observations are `UNKNOWN`/`UNAVAILABLE`; missing data is never replaced with zero |
| `ObservationAggregator.ts` | Aggregates in-window valid samples into strongly typed `ObservationRecord` (all Task 8B fields; nullable where unavailable) |
| `StimulusAssociation.ts` | Associates observations with stimulus events using epoch-ms timestamps and configurable before/after windows |
| `CameraManager.ts` | Camera lifecycle adapter: `start/stop/pause/resume/getCameraStatus/checkCameraAvailability/releaseCameraResources`; states `DISABLED, REQUESTING_PERMISSION, INITIALIZING, ACTIVE, PAUSED, UNAVAILABLE, PERMISSION_DENIED, ERROR`; requests video only (never microphone) |
| `FaceLandmarkerService.ts` | MediaPipe Tasks Vision Face Landmarker adapter using the local model asset and local Wasm fileset; injectable landmarker for tests |
| `VisionPermissionManager.ts` | Consent gate for the `CAMERA_OBSERVATION` consent type |

Browser/Electron wiring (preload, web backend, teacher Settings section) reuses
the existing IPC/repository patterns. Camera lifecycle methods are adapter
methods; no runner hook is active yet (see §7).

## 2. Model and dependency versions

- npm dependency: `@mediapipe/tasks-vision` `^1.5.0`
- Model: `public/models/face_landmarker.task` (float16, ~3.76 MB; sha256
  `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff`)
- Local Wasm files: copied from the installed package into `public/wasm/`
  (vision + mask tracker wasm/module files). The adapter resolves the Wasm
  fileset from `/wasm` and the model from `/models/face_landmarker.task`.

## 3. Camera permissions

- `getUserMedia` is called with a video-only constraint (`{ video: { width: 640, height: 480 } }`).
- No microphone access is requested at any point.
- Camera is disabled by default. It starts only through an explicit start
  (e.g. a future observation session). Pause/resume toggle video track
  `enabled`; stop releases all tracks. When the app window is hidden, the
  session must stop observation (no automatic hidden activation).

## 4. Consent requirements

- A student must have a `consent_records` row with
  `consent_type = 'CAMERA_OBSERVATION'`, `granted = 1`, not withdrawn and
  not expired.
- Teacher activation alone is not sufficient.
- Persistence of aggregate observations re-checks consent at the trusted
  boundary (`AdaptiveRepository.assertCameraObservationConsent`).
- The application works with camera observation disabled; denial never
  changes scores, decisions, or activities.

## 5. Measurement definitions

Head pose is estimated from MediaPipe FaceMesh landmark anchors
(nose 1, forehead 10, chin 152, left eye outer 33, right eye outer 263)
using the ear/eye axis and forehead/chin axis (planar approximation of the
3D head pose). Angles are in degrees (yaw/pitch/roll). Limitations: this is
an engineering default, not a medical measurement; a full PnP solve would
need camera intrinsics.

Measurements (all in `HeadPoseSample` / aggregate record):

1. Face presence — `faceCount > 0` for a frame.
2. Head yaw / pitch / roll — from landmark angles, smoothed (EMA).
3. Normalised horizontal position — mean landmark x mapped to [-1, 1]
   relative to frame centre.
4. Normalised vertical position — mean landmark y mapped to [-1, 1].
5. Relative face size — (chin.y − forehead.y) / frame height; **not** a
   physical distance without calibration.
6. Orientation change — max per-axis yaw/pitch/roll delta between
   consecutive valid samples (degrees).
7. Movement magnitude — RMS of per-axis orientation deltas between
   consecutive tracked samples.
8. Movement frequency — significant orientation changes per elapsed
   second (max axis delta above `unstableTrackingThresholdDeg`).
9. Tracking confidence — mean visibility of the pose anchor landmarks.
10. Valid observation duration — `validSampleCount` samples in the window.
11. Missing observation duration — expected frames in the window minus
    valid samples.
12. Timestamp — sample timestamps are epoch ms.
13. Quality — status `VALID`/`UNKNOWN`/`UNAVAILABLE` per
    `ObservationQuality`.
14. Frame-level face count, landmark confidence.

Explicitly not implemented: facial recognition, identity matching,
emotion classification, confusion detection, attention scoring,
intelligence estimation, disability classification, diagnostic
predictions, eye-contact scoring. Looking away is not disengagement.

If multiple faces are visible, the observation is suspended/flagged
(`MULTIPLE_FACES`) because only single-participant observation is
supported.

## 6. Privacy safeguards

- Only aggregate `ObservationRecord` values are persisted (new additive
  `vision_observations` table). Camera frames, images, landmark
  coordinates, face embeddings and biometric templates are never stored.
- Temporary samples are kept in bounded memory only (movement tracker
  history capped at 600 samples).
- No network transmission of camera data; no camera feed is shown during
  regular student activities; pose statistics are not shown to students.
- Research export remains disabled for vision observations.

## 7. Stimulus association

Observations are associated with stimulus/interaction events by epoch-ms
time: stimulus window = stimulus timestamp ± `windowMs` (default ±1000 ms).
Supported stimulus types include `NARRATION`, `INSTRUCTION_REPLAYED`,
`AUTO_REPLAY`, `ACTIVITY_STARTED`, `ACTIVITY_COMPLETED`,
`ANSWER_SUBMITTED`, `COLOUR`/`COLOUR_PICKED`, `IMAGE`/`PICTURE`,
`ASSISTANCE_REQUESTED`, `TEACHER_ASSISTANCE`, etc. Association records
temporal overlap only; no causation is inferred.

## 8. Database integration

- Additive migration in `electron/lib/db.ts`: `vision_observations`
  table + `idx_vision_observations_dedupe` unique index.
- `AdaptiveRepository` methods: `saveVisionObservation` (consent-gated,
  dedupe by `dedupeKey`), `getVisionObservation`, `listVisionObservations`,
  `deleteVisionObservation`.
- Exposed through Electron IPC (`adaptive:saveVisionObservation`,
  `adaptive:getVisionObservation`, `adaptive:listVisionObservations`,
  `adaptive:deleteVisionObservation`) and the browser backend.

## 9. Performance and safety requirements

- Max simultaneous inference: 1 (configurable).
- Processing rate: 5–10 FPS (default 5).
- Camera failure never crashes a learning session (state `UNAVAILABLE`/
  `PERMISSION_DENIED`).
- Pause/resume, stop, navigation and consent withdrawal stop observation
  and release camera resources.
- No change to adaptive decision rules; Task 8B is observation only.

## 10. Testing

Synthetic landmarks and mocked camera streams (Node tests under
`src/learning-engine/__tests__/vision*.test.ts`): head pose math,
movement magnitude/frequency, quality checks, aggregation, stimulus
association, camera lifecycle (video-only constraints, pause/resume,
permission denial), consent gate, MediaPipe adapter mapping, and
persistence (consent required, dedupe, list/get/delete).
Real camera testing is manual (see §11).

## 11. Manual testing procedure

1. On a Mac with a camera, run the app (`npm run dev:web`), open
   Settings → Camera observation panel and grant the
   `CAMERA_OBSERVATION` consent for the student.
2. Start an observation session (teacher tools / a future VisionSession
   control). Confirm the camera feed is not displayed during student
   activities.
3. With a person in frame, confirm single-face detection and aggregated
   measurements (yaw/pitch/roll, movement) in the vision observation
   records; verify no duplicate records and that deleting a record
   removes it.
4. Withdraw consent and confirm persistence of existing records is not
   blocked (records already saved stay; new saves are rejected).
5. Deny camera permission and confirm the app, scoring and activities
   still work normally.

## 12. Open items

- Live MediaPipe detection loop (frame pull from a video element) and the
  runner hook that associates observations with stimulus events are
  adapter-level; wire them when a supervised device is available.
- A dedicated Web Worker for MediaPipe inference has not been added yet
  (documented limitation).

## Task 8B.1 — live pipeline integration (2026-12-23)

Phase 1–2 are complete: `baseUrl` removed from `tsconfig.json` (alias kept as
`@/* -> ./src/*`, verified with a probe import); `@mediapipe/tasks-vision` 1.5.0
is installed; the model (`public/models/face_landmarker.task`) and Wasm files
(`public/wasm/`) are local, with no CDN references in `src`/`electron`.
Packaged Electron (`file://`) asset paths are resolved via `assetPaths.ts`.

New runtime pieces:

- `frameCapture.ts` — `FrameSource`: captures frames from a video element at
  the configured fps (default 5), bounded queue (`maxQueuedFrames`) and
  stale-frame dropping (`maxFrameAgeMs`). Frame → landmark conversion is
  injectable.
- `LiveCameraSession.ts` — orchestrates CameraManager + FrameSource +
  LandmarkRunner, validates activation and `CAMERA_OBSERVATION` consent
  before any camera access, processes frames sequentially (one inference at
  a time), converts detections to `HeadPoseSample`s (frames with zero or
  multiple faces produce no sample; multiple-face frames set a warning),
  aggregates observation windows around stimulus timestamps, associates
  observations with stimuli, and persists via the consent-gated repository.
  `start/pause/resume/stop` manage camera/frame source/landmarker cleanup.
- `visionWorker.ts` + `WorkerLandmarker.ts` — dedicated Web Worker entry
  that loads the local model/Wasm and runs `FaceLandmarker.detect` on
  ImageBitmap frames; results are relayed by frame id.
- `assetPaths.ts` — resolves `/models/...` and `/wasm/...` for browser and
  `file://` (packaged Electron) contexts.

Tests (synthetic data, mocked camera/frame/landmark boundaries): frame
capture queue/stale drop, live session processing, consent missing,
duplicate start, multiple faces, and stop cleanup. Count: 298 engine tests
pass.

Teacher Settings gained the Camera observation diagnostics (model, worker,
FPS, observation counts, multiple-face warning).

## Task 8B.1 — automated vs physical verification (manual macOS checklist)

Automated verification (all commands run from the project root):

- `npm run typecheck` — clean (tsconfig `baseUrl` deprecation resolved; alias `@/* -> ./src/*` preserved).
- `npm run test:engine` — all engine tests pass (synthetic data; no physical camera needed).
- `npm run build`, `npm run verify:all` — pass.
- `scripts/test-live-runner.py` — Chromium smoke scenarios pass (live runner, Task 8A, Focus/voice).
- RAG index regenerated (`npm run rag:vectorize`).

Manual macOS checklist (physical verification; run on macOS with a camera):

1. Start the app (`npm run dev` or packaged Electron). Open the teacher Settings → Camera observation panel.
2. Confirm the panel shows: camera availability, permission status, consent status, local model loading status, dedicated worker status, actual processing FPS (5), valid/missing observation counts, multiple-face warning, and start/stop controls.
3. Grant camera permission when prompted; confirm the camera-active indicator appears in the student activity runner only after the user explicitly activates the camera observation feature AND the `CAMERA_OBSERVATION` consent exists.
4. With the consent missing, start attempts must fail without touching the camera.
5. Pause the activity: frame capture stops and resources are released; resume revalidates consent.
6. Stop the camera observation: camera stream, frame queue, and Web Worker are terminated; observation windows finalize on completion/cancellation.
7. With one face visible, head-pose samples are produced and aggregated per stimulus window (Malayalam narration, instruction repetition, sound, image, colour, activity transitions). With 0 or 2+ faces, no sample is produced for those frames and the multiple-face warning is set.
8. Consent withdrawal stops observations immediately; no unauthorized observation is persisted.
9. Check the packaged Electron build (file://) loads the local model and Wasm without network access; block network in the browser to confirm no CDN usage.

### Final 8B.1 implementation notes

- **Student runner integration** (`src/pages/student/useCameraObservation.ts`
  + `ActivityRunnerPage.tsx`): optional and off by default; explicit
  activation toggle; `CAMERA_OBSERVATION` consent checked before camera
  access; visible camera state text, observation counts and an accessible
  "Stop camera observation" button; pausing the activity stops frame capture
  and resuming revalidates consent; completion/cancellation (`finishAssessment`),
  unmount, deactivation and hidden-window events finalize eligible
  observations and release camera/frame/worker resources; duplicate session
  creation is guarded; a stop during a pending permission/consent request
  prevents late activation (the camera request is cancelled and any just-
  started session is stopped).
- **Stimulus sync**: `stimulusSync.ts` converts persisted `StimulusEvent`
  records (ISO `presentedAt`) to epoch-ms `StimulusEventRef`s, sorted
  monotonically, preserving stimulus ids and mapping stimulus types.
- **Worker**: `WorkerLandmarker` uses Vite's statically detected
  `new Worker(new URL('./visionWorker.ts', import.meta.url), { type: 'module' })`
  pattern (emitted as `dist/assets/visionWorker-*.js`); it forwards the
  resolved local model/Wasm paths in an `init` message (browser `/models`,
  `/wasm`; packaged `file://` resolved against the document URL), snapshots
  the video element to an `ImageBitmap` (transferred to the worker and closed
  after inference), and maps worker errors to empty detections so a failed
  worker never crashes the learning runner.
- **Teacher Settings panel**: camera availability, permission status
  (Permissions API probe / camera test), consent status (including
  withdrawn/expired), camera active state, model loading status (local
  asset fetch), worker status, processing FPS from `VisionConfig`, valid and
  missing observation counts, multiple-face warning, and start/stop controls
  disabled until consent exists and the teacher explicitly activates the
  session; consent withdrawal stops the worker immediately.
- **Resilience tests** (`visionResilience.test.ts`, `visionLivePipeline.test.ts`):
  worker init/detection failure, camera disconnection (no frames with
  UNAVAILABLE camera state), duplicate init guard, worker error/close
  settlement, offline asset resolution (browser, packaged `file://`, local
  model/Wasm files present, no CDN references), aggregate-only persistence
  and unchanged learning decisions/graded windows after saving vision
  observations.
- **Verification (automated)**: `npm run typecheck` clean; `npm run
  test:engine` 298/298; `npm run build` OK (worker chunk emitted); `npm run
  verify:all` exit 0; Chromium smoke scenarios PASS (live runner, Task 8A
  auto-replay, Focus/voice). Browser checks confirmed the teacher panel
  renders all diagnostic fields and the local model/Wasm are served (HTTP
  200, model 3,758,596 bytes), the student toggle is off by default, and
  activating it without consent shows "Camera observation consent required"
  with zero `getUserMedia` calls. RAG index regenerated after docs updates.
