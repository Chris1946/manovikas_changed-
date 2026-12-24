# Current release · Classroom and administration

Start with [README](../../README.md) for migration and first-time account setup. Teacher access is separate from admin. Camera permissions, research, model data, audio analysis and backups are now under admin. [Read the data specification](../../docs/adaptive-engine/ADMIN_MODEL_DATA.md). Classroom additions include the activity builder, everyday practice, teacher voice attachments, help and real-world observations. All sections below are historical. Earlier demo credentials and menu instructions have been superseded.

# Studio update · supervised testing only

Use fictional learners. The existing demo login uses a shared default and stores passwords in plain text. Address authentication and access controls before real student use. This source update contains no database.

- From Start Learning, open Free painting. Choose a blank page or a picture, pick a colour and draw or fill. Undo restores the previous image. Press PNG before closing to keep a standalone copy. Free painting has no student record. In an assessment, Drawing and Colouring wait for a canvas action and Done. The saved picture is ungraded.
- In Curriculum select a lesson and use the Malayalam listen controls for goals, steps, individual objectives and follow-up. Lessons use the local system voice or the bundled synthetic fallback when narration is enabled. Replaying in interactive practice now uses adaptive replay logic. Check pronunciation and volume on the target system. The fallback uses [espeak-ng 1.0.2](https://github.com/ianmarmour/espeak-ng.js) installed by npm, shipped in dist/ml with its GPL-3.0-or-later licence. Review distribution obligations before sharing packaged builds.
- In Settings → Camera observation select a student with documented permission. Test camera checks both the live picture and local model for up to 30 seconds. Stop test releases the device. The test saves nothing. Lesson preview has no camera. In a student session check the status or retry after correcting device access. On Mac check Privacy & Security → Camera for Electron in development or the installed app, then quit and reopen. Test grant, denial, withdrawal and device release on target hardware. No microphone or video recording. Observation summaries never drive grading.
- Run npm run verify:all. Serve dist locally on port 5189 and run python3 scripts/test-studio.py with Playwright and Chromium. This checks non-silent generated audio, denied permission, a synthetic stream through the real model, shutdown, artwork export and both assessment flows. This cannot verify hardware, speech quality or classroom outcomes.

Earlier milestone notes below describe their respective builds.

# Task 10 · Teacher analytics and research dashboard

Open Learning Insights and select one student. Practice, Skills, Assessments and Research use separate views. See the [teacher walkthrough](TEACHER_INSIGHTS.md) for setup, data limits, permissions and tests. Earlier project notes follow.

# Task 9 · Interactive learning

All 27 lessons now open with an interactive stage before the earlier questions. Open Start Learning → select a lesson → Preview lesson. See [the activity guide](INTERACTIVE_LESSONS.md) for controls, examples and limits. The earlier notes below give background.

# Adaptive practice update · 8D and 8E

Open Start Learning for adaptive retries, slower local replay, modelled responses and teacher-reviewed lesson suggestions. [Walkthrough, rules and limitations](PRACTICE_SUPPORT.md). Historical milestone notes below describe prior versions.

# Current release · Manovikas Learning

Read [the handover](../../HANDOVER.md) first. The older milestone notes below are historical.

Start Learning at /learn opens 27 draft practice lessons. HANDBOOK_PRACTICE sessions store entries in resumeState with step, result, time, assisted and elapsed ms. PRACTICE_RESPONSE and TEACHER_OBSERVATION events keep quiz attempts separate from adult observations. Practice never approves a mapping. The lesson player uses src/learning-engine/curriculum/practice.ts and handbook.json.

The student camera hook now starts automatically only with an active per-student grant in supported live sessions. Stop is available during a run. Preview has no capture. Continuous windows in vision_observations include unavailable periods. The continuous-v1-multiple version marks windows without retained pose because multiple people were detected. Deletion triggers remove summaries with their student or session. Physical verification is pending.

---

## Current build · 8C.1

The Focus interface and updated scoring persistence are merged with the uploaded audio work. Open teacher Settings → Audio and Voice Analysis. See docs/adaptive-engine/AUDIO_ANALYSIS.md for data definitions, tests and limits. Browser analysis covered all 72 bundled MP3s. The audio feature does not change grading or voice selection. Task 8D has not started. Earlier progress reports below are historical.

# Progress — Adaptive Learning Engine (Phase 1)

> Living status document. Read all files in `docs/adaptive-engine/` before
> starting a task; update this file (and the other memory docs when design
> facts change) after completing each task.

---

## Current status

| Field | Value |
| --- | --- |
| **Current phase** | Phase 1 — Rule-based adaptive learning engine |
| **Last completed task** | 8C.1 · local audio integration |
| **Active task** | Task 1B.4 — offline feedback form ready, teacher review pending |
| **Next task** | Manual packaged Electron review. Await next assignment. |
| **Last updated** | 2026-12-23 |
| **Application source changed in Task 5?** | Yes — new `electron/lib/adaptiveRepository.ts`, `electron/lib/adaptiveRepositoryTypes.ts`, additive adaptive schema/migrations in `electron/lib/db.ts`, `adaptive:*` IPC handlers in `electron/main.ts`, preload bridge and `src/web/backend.ts` mirror, plus `__tests__/adaptivePersistence.test.ts` and `__tests__/adaptiveExport.test.ts`; no UI, scoring, audio or production activity changes |

---

## Task log

### Task 0 — Architecture audit & project memory — COMPLETE (2026-12-21)

**Scope performed**

- Inspected repository structure, `package.json`, `tsconfig*.json`,
  `vite.config.ts`, `src/App.tsx` routes, `src/state/AppContext.tsx`, all
  teacher/student pages, UI/layout components, report components.
- Inspected `electron/main.ts` IPC handlers, `electron/preload.ts` bridge and
  `ManovikasAPI` type, `electron/lib/db.ts` schema/seeding, `storage.ts`,
  `report.ts`, `reportDoc.ts`, and browser backend `src/web/backend.ts`.
- Traced the complete activity lifecycle: selection → assessment creation →
  welcome → runner load → level start/attempt → `ActivityRenderer` render →
  answer evaluation → `attempts.complete` → file/DB storage →
  `markQuestionStatus` → finish/report generation → report view/DOCX/CSV.
- Inspected student profile, activity library, question sets, assessment
  setup/history, audio engine and narration helpers, colour dictionary,
  reporting and the existing offline RAG integration.
- Identified verified architecture, gaps, and proposed integration points for
  the adaptive engine; wrote six memory documents (no application source
  modifications).

**Key verified findings**

1. **Single runner, assessment-only mode.** There is no separate learning
   practice mode; "assessment" is the only session flow. `assessments` status
   is `not_started | in_progress | completed`; question status is
   `pending | in_progress | attempted | completed | skipped`.
2. **Two backend implementations must stay in sync.** Business logic lives in
   `electron/main.ts` (46 `ipcMain.handle` handlers) and is mirrored in
   `src/web/backend.ts`; API surface is declared in `electron/preload.ts`
   (`window.manovikas`). Any new adaptive method must be added to preload +
   Electron main + web backend (+ shared types).
3. **DB is additive-friendly sql.js.** `DB.migrate()` uses
   `CREATE TABLE IF NOT EXISTS` with no version table; no adaptive/event/
   preference/baseline/decision tables exist yet. Existing tables: `teachers`,
   `students`, `materials`, `activities`, `question_sets`,
   `question_set_items`, `assessments`, `assessment_questions`, `attempts`,
   `observations`, `settings`.
4. **No learning-objective or curriculum-module metadata.** Built-in
   activities use 8 technical categories and carry no explicit curriculum
   module (1–9) or learning objective. This is the gap Task 1B addresses.
5. **Student profiles are minimal.** Only `name`, `section`, `grade`, `notes`
   (free text) plus folder/timestamps/active flag; no structured preferences,
   communication mode or accessibility supports.
6. **Scoring lives inside `ActivityRenderer`.** `buildResult()` and helpers
   (`compare`, `answerMatches`, `matchIsCorrect`, `orderIsCorrect`,
   `groupIsCorrect`) produce `ActivityResult { response_text?,
   response_json?, drawing_data_url?, is_correct? }`. `is_correct` is
   `undefined`/`NULL` for ungraded modes. Adaptive logic must read outcomes
   without altering scoring.
7. **Stimulus timing/observer gaps.** `attempts` stores duration and response
   JSON; `observations` stores teacher-recorded assistance types
   (`Independent`, `Verbal assistance`, `Repeated instruction`,
   `Audio instruction`, `Visual demonstration`, `Physical assistance`,
   `Teacher guidance`, `Other`) with `assistance_level` currently equal to
   `observation_type`. No append-only interaction-event log, no presented-
   stimulus record, and no decision log exist yet.
8. **Runner is the lifecycle hub.** `ActivityRunnerPage` owns splash/narration,
   attempt start/reuse, timer, pause/resume (cancels speech, ducks/stops
   music), skip (never marks incorrect), reset, auto-advance, finish, teacher
   drawer and observation form. It is the primary integration point for
   events, engine calls and approval UI.
9. **Audio/narration is local.** `src/lib/audio.ts` singleton uses Web Audio
   for music/SFX and `speechSynthesis` with OS voices (`ml-IN → hi-IN → en-IN`,
   romanised fallback); optional rounds clips under `public/audio/rounds/`.
   `src/lib/narration.ts` holds Malayalam/roman/English phrases and
   activity titles/romanisation. Global settings control language
   (`en|ml|both`), narration language (`ml|en|both`), music/SFX/voice/motion
   and autoAdvance — not per student yet.
10. **Reporting is shared and non-destructive.** `AssessmentReportView` loads
    `assessments.getReport(id)` and computes stats (accuracy only over graded
    attempts; skipped/unfinished not counted wrong). DOCX built by pure
    `electron/lib/reportDoc.ts`, written by `report.ts` in Electron and via
    IndexedDB blob download in web mode. CSV via `DB.exportStudentCsv`.
11. **Question-set item overrides are not yet surfaced to the runner.**
    `assessments.create` builds each `assessment_questions` row from the
    activity's config; item-level `config_json` / `instructions_override` are
    not returned by `getAssessmentQuestions()`. Relevant when considering
    per-item objective/adaptation context later.
12. **Browser mode uses the same DB class.** `src/main.tsx` installs
    `installWebBackend()` when `window.manovikas` is absent; sql.js WASM URL is
    resolved via `?url` passed to `DBStorage.locateFile`; IndexedDB databases
    `manovikas_web` and `manovikas_rag` are separate from Electron user data.

**Best integration points identified**

| Order | Point | Files | Purpose |
| --- | --- | --- | --- |
| 1 | DB schema/methods | `electron/lib/db.ts` (+ web backend parity) | append-only adaptive tables, profiles, baselines, decisions |
| 2 | API surface | `electron/preload.ts`, `electron/main.ts`, `src/web/backend.ts`, `src/types/index.ts` | expose `window.manovikas.adaptive.*` |
| 3 | Runner lifecycle | `src/pages/student/ActivityRunnerPage.tsx` | emit events, evaluate engine before level, persist decisions/stimuli, approval UI in teacher drawer |
| 4 | Renderer effective config | `src/components/activities/ActivityRenderer.tsx` | render from effective config + optional fine-grained `onInteractionEvent` prop; scoring untouched |
| 5 | Preference/profile UI | `src/pages/teacher/StudentProfilePage.tsx` | teacher-maintained learning profile/preferences, confirmed vs suggested |
| 6 | Progress & decision history | `StudentProfilePage.tsx`, `AssessmentReportView.tsx`, `reportDoc.ts` | teacher-readable summaries, baselines, adaptation log (additive) |
| 7 | Research export | `DB` query helper, `electron/main.ts`, web backend, settings/reports page | local anonymised CSV/JSON |
| 8 | Optional RAG | `src/lib/rag.ts` | local indexing of summaries later; no external calls |

**Files created in Task 0**

- `docs/adaptive-engine/PROJECT_CONTEXT.md`
- `docs/adaptive-engine/ARCHITECTURE.md`
- `docs/adaptive-engine/IMPLEMENTATION_PLAN.md`
- `docs/adaptive-engine/DATA_DICTIONARY.md`
- `docs/adaptive-engine/DECISION_RULES.md`
- `docs/adaptive-engine/PROGRESS.md`

**Application files modified in Task 0**

- None. (Pre-existing uncommitted changes from the earlier browser-port/RAG
  work remain in the working tree and were not touched: `electron/lib/db.ts`,
  `electron/lib/report.ts`, `electron/main.ts`, `package.json`,
  `package-lock.json`, `src/App.tsx`, `src/components/layout/TeacherLayout.tsx`,
  `src/main.tsx`, `tsconfig.json`, plus untracked `PROJECT_STATE.md`,
  `electron/lib/reportDoc.ts`, `electron/lib/storage.ts`, `rag/`, `scripts/`,
  `src/lib/rag.ts`, `src/lib/ragCore.ts`,
  `src/pages/teacher/SmartSearchPage.tsx`, `src/pages/teacher/smart-search.css`,
  `src/vite-env.d.ts`, `src/web/`.)

**Tests executed (Task 0)**

| Check | Command | Result |
| --- | --- | --- |
| Renderer TypeScript | `npx tsc --noEmit` | PASS (exit 0) |
| Electron TypeScript | `npx tsc -p tsconfig.electron.json --noEmit` | PASS (exit 0) |
| Production build | `npx vite build` | PASS (exit 0; built in ~677 ms) |

No application logic changed, so no behavioural/Playwright test was required
for Task 0. Task 0 changed only Markdown documentation.

---

### Task 1 — Foundational learning engine architecture & domain types — COMPLETE (2026-12-21)

**Scope performed**

- Created the modular adaptive learning engine foundation under
  `src/learning-engine/`, following the existing TypeScript conventions
  (strict types, union constants, no `any` in new code, pure domain layer with
  no React/DOM/DB/Electron imports).
- Defined strongly typed contracts for:
  1. student learning preferences and profile (including communication methods
     and accessibility accommodations, kept separate from assistance types),
  2. session configuration,
  3. activity trial lifecycle,
  4. student interaction events (append-only shape + event catalogue),
  5. educational stimulus events (presented stimuli shape + catalogue),
  6. learning performance / performance records,
  7. assistance levels (`NONE`, `VERBAL_PROMPT`, `VISUAL_PROMPT`,
     `DEMONSTRATION`, `DIRECT_ASSISTANCE`),
  8. adaptation decisions (action/approval statuses + explainable record shape),
  9. curriculum learning objectives (`CURRICULUM_MODULES` 1–9 +
     `LearningObjective`).
- Supported values:
  - session states: `IDLE`, `STARTING`, `ACTIVE`, `PAUSED`, `COMPLETED`,
    `CANCELLED`;
  - activity phases: `DEMONSTRATION`, `GUIDED_PRACTICE`,
    `INDEPENDENT_PRACTICE`, `REAL_WORLD_OBSERVATION`;
  - assistance types as listed above.
- Implemented deterministic in-memory lifecycle in `SessionManager`, exposed
  through `LearningEngine`:
  - `startSession(config)`, `startTrial(input?)`, `completeTrial(input?)`,
    `pauseSession()`, `resumeSession()`, `endSession()`, `cancelSession()`;
  - read accessors: `getSession()`, `getCurrentTrial()`, `getTrial(id)`,
    `listTrials()`, `getRuleConfig()`;
  - transition validation via `SESSION_STATE_TRANSITIONS` /
    `isValidSessionTransition()`; invalid operations throw
    `SessionLifecycleError` with a typed code;
  - unique IDs generated with existing `uuid` dependency (`sess_<uuid>`,
    `trial_<uuid>`); optional injected `now`/`generateId` for deterministic
    tests;
  - pause/resume synchronises the open trial; at most one open trial;
    ending/cancelling a session closes an open trial as `CANCELLED`;
    terminal states reject all further lifecycle mutations.
- Kept `STARTING` as a validated synchronous preparation transition
  (`IDLE -> STARTING -> ACTIVE`) completed inside `startSession()` before it
  returns `ACTIVE` (documented in ARCHITECTURE/DATA_DICTIONARY).
- Added configurable `RuleConfig` threshold types/defaults from
  `DECISION_RULES.md` §4 and `EngineConfig` (ID prefixes, default phase, rule
  config reference). No rule evaluation, adaptation transforms, event
  tracking/persistence or UI integration was implemented.
- Added `src/learning-engine/__tests__/sessionLifecycle.test.ts` (16 tests,
  synthetic IDs only) and `scripts/test-learning-engine.mjs` (bundles tests
  with existing esbuild, runs Node's built-in `node:test` runner).
- No database schema/query changes; no UI routes/components/context changes.

**Files created (Task 1)**

- `src/learning-engine/core/LearningEngine.ts`
- `src/learning-engine/core/SessionManager.ts`
- `src/learning-engine/types/Identifiers.ts`
- `src/learning-engine/types/LearningObjective.ts`
- `src/learning-engine/types/StudentLearningProfile.ts`
- `src/learning-engine/types/PerformanceRecord.ts`
- `src/learning-engine/types/ActivityTrial.ts`
- `src/learning-engine/types/InteractionEvent.ts`
- `src/learning-engine/types/StimulusEvent.ts`
- `src/learning-engine/types/AdaptationDecision.ts`
- `src/learning-engine/types/LearningSession.ts`
- `src/learning-engine/config/EngineConfig.ts`
- `src/learning-engine/config/RuleConfig.ts`
- `src/learning-engine/index.ts`
- `src/learning-engine/__tests__/sessionLifecycle.test.ts`
- `scripts/test-learning-engine.mjs`

**Application files modified (Task 1)**

- `package.json` — added `"test:engine": "node scripts/test-learning-engine.mjs"`
  (no dependencies added).

**Documentation updated (Task 1)**

- `docs/adaptive-engine/PROJECT_CONTEXT.md` — Task 1B reference + foundation
  status note.
- `docs/adaptive-engine/ARCHITECTURE.md` — implemented `src/learning-engine/`
  module layout, lifecycle/transition summary, planned extension paths.
- `docs/adaptive-engine/IMPLEMENTATION_PLAN.md` — Task 1 replaced with completed
  foundation task; original curriculum taxonomy/activity metadata moved to
  **Task 1B**; subsequent dependency/path references updated.
- `docs/adaptive-engine/DATA_DICTIONARY.md` — new Section C documenting all
  implemented Task 1 types/unions/lifecycle; approval status values aligned.
- `docs/adaptive-engine/DECISION_RULES.md` — foundation status, Task 1B
  reference, assistance/communication/accommodation separation note, approval
  status casing.
- `docs/adaptive-engine/PROGRESS.md` — this update.
- `PROJECT_STATE.md` — handoff status, file map, test status and next adaptive
  task updated; `npm run rag:vectorize` regenerated `rag/vector-index.json` +
  `rag/README.md` (73 documents / ~1348 chunks).

**Tests executed (Task 1)**

| Check | Command | Result |
| --- | --- | --- |
| Renderer TypeScript | `npx tsc --noEmit` | PASS (exit 0) |
| Electron TypeScript | `npx tsc -p tsconfig.electron.json --noEmit` | PASS (exit 0) |
| Engine unit tests | `npm run test:engine` | PASS (16/16 tests, exit 0) |
| Production build | `npx vite build` | PASS (exit 0) |

Engine unit tests cover: required state/phase/assistance values; transition
table; session creation/uniqueness/config clone; double-start rejection;
pre-start operation rejection; trial lifecycle + unique IDs + single open
trial; all four phases; pause/resume sync + invalids; pause/resume without a
trial; end/cancel closing open trials; terminal-state rejection; custom config
and injected clock/ID dependencies. No UI/Playwright test was needed because
no UI/DB code changed.

---

### Task 2 — Interaction tracking system (in-memory tracking layer) — COMPLETE (2026-12-21)

**Scope performed**

- Added a reusable, React-independent interaction tracking layer inside
  `src/learning-engine/`, reusing Task 1 types (`InteractionEvent`,
  `PerformanceRecord`, `AssistanceType`, `PerformanceOutcome`, ID aliases).
- Understood "Task 2" for this request as the tracking layer only: no
  production activity wiring, no database persistence, no UI integration and
  no decision rules.
- Extended the Task 1 `INTERACTION_EVENT_TYPES` catalogue with the new event
  types and defined `TRACKING_EVENT_TYPES` (18 events):
  `ACTIVITY_STARTED`, `ACTIVITY_COMPLETED`, `TARGET_SELECTED`, `TARGET_MISSED`,
  `POINTER_DOWN`, `POINTER_UP`, `DRAG_STARTED`, `DRAG_COMPLETED`,
  `DRAG_FAILED`, `ANSWER_SUBMITTED`, `INSTRUCTION_REPLAYED`, `HELP_REQUESTED`,
  `HINT_PROVIDED`, `BREAK_REQUESTED`, `ACTIVITY_SKIPPED`, `SESSION_PAUSED`,
  `SESSION_RESUMED`, `TEACHER_INTERVENTION`.
- Created `TrackedInteractionEvent` with all requested fields where applicable:
  `eventId`, `studentId`, `sessionId`, `trialId`, `activityId`, `objectiveId`,
  `timestamp`, `elapsedTimeMs`, `interactionType`, `inputMethod`, `targetId`,
  `targetWidth`, `targetHeight`, `normalizedPointerX`, `normalizedPointerY`,
  `distanceFromTarget`, `responseLatencyMs`, `attemptNumber`,
  `assistanceType`, `outcome`, plus inherited `effectiveConfigHash`.
  `toInteractionEvent()` maps it to the Task 1 append-only `InteractionEvent`.
- `tracking/EventBuffer.ts`: generic fixed-capacity FIFO buffer with
  configurable capacity, eviction callback, `drain`/`clear`/stats.
- `tracking/InteractionTracker.ts`:
  - browser Pointer Events (`pointerdown`/`pointermove`/`pointerup`/
    `pointercancel`) on a structural `TrackingSurface` (HTMLElement-compatible
    and testable without jsdom); mouse/touch/stylus mapped to
    `MOUSE`/`TOUCH`/`STYLUS` (`UNKNOWN` fallback); primary pointer only;
    pointer capture attempted and released;
  - `performance.now()` default monotonic clock for durations; UTC ISO-8601
    timestamps for storage; injectable clock/id dependencies for tests;
  - paused time excluded from `elapsedTimeMs` and `responseLatencyMs`; events
    ignored while paused; pause/resume cancel/restore safely; completing or
    skipping while paused uses frozen active time;
  - coordinates normalized relative to activity bounds (clamped 0–1);
    `distanceFromTarget` in CSS px to target centre;
  - no pointer-move events logged: `pointermove` only detects the single
    `DRAG_STARTED` threshold crossing; drag completion/failure resolved via
    `ownerDocument.elementFromPoint` when available (handles touch implicit
    capture);
  - duplicate prevention: duplicate event ids dropped, same `dedupeKey`
    suppressed for `duplicateWindowMs` (default 1000 ms), same surface attach
    is a no-op, same DOM event object processed once, repeated real taps
    remain separate events;
  - configurable drag threshold (8 px), target attribute (`data-target-id`),
    event buffer size (500), event id prefix (`evt`);
  - explicit methods for every event plus `track()`, `markPromptShown()`,
    `setAssistanceType()`, `setAttemptNumber()`, `subscribe()`, `onEvent`,
    `attach()`/`detach()`/`dispose()`;
  - privacy: no API accepts or stores free text, keystrokes or continuous
    pointer traces.
- `tracking/PerformanceTracker.ts`: builds Task 1 `PerformanceRecord`s with
  1-based attempt numbers, `isFirstAttempt`, assistance state,
  `assistanceRequested`, outcome (skips always `SKIPPED`), decision-id array
  copy and UTC timestamp; supports `beginAttempt()`, `recordOutcome()`,
  `recordSkip()`, direct assistance state and `observe(tracker)` to derive
  help/assistance state from tracked events. In memory only.
- `react/useInteractionTracker.ts`: optional React adapter (tracker
  lifecycle, `surfaceRef` attachment, dispose on unmount, optional
  `startOnAttach`); not exported from the pure root barrel and not wired into
  production activities.
- Updated `scripts/test-learning-engine.mjs` to discover and bundle all
  `src/learning-engine/__tests__/*.test.ts` files.

**Files created (Task 2)**

- `src/learning-engine/types/TrackingEvent.ts`
- `src/learning-engine/config/TrackingConfig.ts`
- `src/learning-engine/tracking/EventBuffer.ts`
- `src/learning-engine/tracking/InteractionTracker.ts`
- `src/learning-engine/tracking/PerformanceTracker.ts`
- `src/learning-engine/react/useInteractionTracker.ts`
- `src/learning-engine/__tests__/helpers/fakeDom.ts`
- `src/learning-engine/__tests__/interactionTracking.test.ts`
- `src/learning-engine/__tests__/performanceTracking.test.ts`

**Application files modified (Task 2)**

- `src/learning-engine/types/InteractionEvent.ts` — added Task 2 event types
  to `INTERACTION_EVENT_TYPES`.
- `src/learning-engine/index.ts` — exports Task 2 types/config/tracking.
- `scripts/test-learning-engine.mjs` — discovers all engine test files.
- No production pages/components, DB schema, IPC/preload/backend or
  `package.json` changes.

**Documentation updated (Task 2)**

- `docs/adaptive-engine/DATA_DICTIONARY.md` — new Section D (tracking events,
  field dictionary, config, buffer/timing/dedupe semantics); interaction
  event catalogue and Section C status aligned.
- `docs/adaptive-engine/PROGRESS.md` — this update.
- `docs/adaptive-engine/ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md`,
  `PROJECT_CONTEXT.md`, `PROJECT_STATE.md` — status/layout references updated
  and handoff vector index regenerated.

**Tests executed (Task 2)**

| Check | Command | Result |
| --- | --- | --- |
| Renderer TypeScript | `npx tsc --noEmit` | PASS (exit 0) |
| Electron TypeScript | `npx tsc -p tsconfig.electron.json --noEmit` | PASS (exit 0) |
| Engine unit tests | `npm run test:engine` | PASS (37/37 tests, exit 0) |
| Production build | `npx vite build` | PASS (exit 0) |

Task 2 tests cover: correct target selection (geometry/normalized coords/
latency/input methods), missed target (background tap + target-to-background),
repeated interactions (3 taps + repeated help), drag failure (single
`DRAG_STARTED`, no move trace, touch capture), drag completion, assistance
propagation + observed assistance in `PerformanceTracker`, paused session
(events ignored, latency excludes pause, completing from pause), duplicate
prevention (event ids, dedupeKey, duplicate attach, repeated taps still
distinct), configurable buffer capacity/eviction, listener cleanup/dispose,
activity complete/skip terminal behaviour, restart activity, Task 1
`InteractionEvent` conversion, PerformanceTracker attempts/skips/overrides,
and EventBuffer FIFO behaviour. Synthetic fixtures only.

---

### Task 3 — Educational stimulus tracking (in-memory layer) — COMPLETE (2026-12-21)

**Scope performed**

- Added in-memory educational stimulus tracking inside the existing learning
  engine; no persistence, production activity wiring, scoring changes, network
  access, microphone input or webcam tracking.
- `types/StimulusTracking.ts` + `config/StimulusTrackingConfig.ts`:
  - `VisualStimulusRecord` with all requested fields: `stimulusId`,
    `sessionId`, `trialId`, `activityId`, `presentationTimestamp`,
    `backgroundColour`, `foregroundColour`, `accentColour`, `contrastRatio`,
    `themeId`, `imageAssetId`, `imageRepresentation`, `imageWidth`,
    `imageHeight`, `imagePosition`, `visibleObjectCount`, `targetPosition`,
    `targetSize`, `layoutType`, `animationEnabled`, `animationType`,
    `textSize`, `language` (plus `studentId`, optional `objectiveId`,
    `effectiveConfigHash`).
  - `AudioStimulusRecord` with `audioAssetId`, `audioCategory`,
    `playbackStart`, `playbackEnd`, `playbackDurationMs`,
    `configuredVolume`, `playbackRate`, `replayCount`, `muted`,
    `interrupted`, `narrationEnabled` (plus context fields).
  - Strict enums: 5 `AUDIO_CATEGORIES` (`INSTRUCTION`, `NARRATION`,
    `ANIMAL_SOUND`, `POSITIVE_FEEDBACK`, `GENERAL_FEEDBACK`), visual layout/
    animation/image enums, existing `AUDIO_SFX_NAMES` only,
    `CONFIG_CHANGE_SOURCES` limited to `TEACHER_SETTING`,
    `ACTIVITY_CONFIGURATION`, `TEACHER_APPROVED_ADAPTATION`.
  - Neutral defaults grounded in existing app palette (`#FBF6EF`, `#2F3A3A`,
    `#F2C98A`, `app-default`, `textSize 16`, `language both`, etc.) and
    existing audio defaults (`configuredVolume 0.9`, `playbackRate 1`,
    `muted false`, `narrationEnabled true`). `StimulusTrackingConfig` defaults:
    `recordBufferSize 500`, `associationWindowMs 60_000`, id prefixes
    `stim`/`cfg`; resolver validates values.
  - Strict field/value/unknown-key validation throws `RangeError` and emits
    nothing; experimental colours/sounds are not accepted.
- `tracking/StimulusTracker.ts`:
  - Records visual stimuli only when actually available (`present()`), with
    WCAG relative-luminance `contrastRatio` computed from foreground/background
    hex (descriptive only, no preference/pass-fail inference), normalised
    `#RRGGBB` colours, copied/normalised positions, immutable snapshots,
    duplicate-id rejection, bounded `EventBuffer`, `onRecord`/`subscribe`,
    `applyConfigurationChange()` for teacher-configured visual fields,
    `getConfigChanges()`/`subscribeConfigChanges()`, `dispose()`.
- `tracking/AudioTracker.ts`:
  - Reuses existing audio/narration services non-invasively through a narrow
    structural `AudioPlaybackDriver` port (`narrate`, `playClip`, `sfx`,
    `cancelSpeech`) satisfied by `src/lib/audio.ts` singleton; no changes to
    `src/lib/audio.ts` or `src/lib/narration.ts` playback behaviour.
  - `play()` records actual `playbackStart`/`playbackEnd`/monotonic
    `playbackDurationMs` when playback completes, is interrupted, fails or is
    suppressed; replay count scoped per session + trial + `audioAssetId`;
    `interruptPlayback()`/`interruptAll()` cancel speech via driver for
    narration; driver rejection/false and disposal mark `interrupted: true`.
  - `muted: true` suppresses all categories; `narrationEnabled: false`
    suppresses only `INSTRUCTION`/`NARRATION`; suppressed requests are recorded
    as zero-duration with configured flags, no driver call, and
    `isAudioStimulusAvailable() === false`. Non-speech categories still play.
  - Audio config changes affect only future playbacks; active playback keeps
    settings captured at start. No driver -> immediate zero-duration record.
- `tracking/PresentationTracker.ts`:
  - Visual lifecycle distinguishes configured/pending from actual availability:
    `prepareVisual()` snapshots configuration without emitting;
    `markVisualAvailable(id)` records actual availability time;
    `presentVisual()` convenience; `cancelVisual()`; pending snapshot is not
    mutated by later config changes.
  - Delegates audio playback/interruption, combines visual+audio records
    ordered by availability, exposes buffer stats/subscriptions/config changes.
  - `recordConfigurationChange()` logs append-only `PresentationConfigChange`
    records during activity (`teacherConfigured: true`, context, timestamp,
    optional stimulusId, previous/new normalised value) only for teacher-
    controlled sources; rejects unknown fields/extra keys/unsupported
    scope/source or invalid value; unchanged value returns `null`; changes
    apply to future presentations and never mutate emitted records.
  - `associateInteractions()` links Task 2 `TrackedInteractionEvent`s to
    actually available same-session/trial stimuli:
    explicit `stimulusId` links only that available stimulus
    (`EXPLICIT_STIMULUS_ID`, no window limit); otherwise all available stimuli
    within the configurable window (`SAME_TRIAL_TIME_WINDOW`, default 60 s);
    suppressed audio excluded; availability must precede interaction
    timestamp; `causalInference` always `false`; no emotion, attention,
    preference or colour/sound-liking inference; multiple available stimuli
    all linked without choosing a cause.
- Task 2 additive change: `TrackedInteractionEvent`/`TrackEventInput` gained
  optional `stimulusId`; `InteractionTracker.setCurrentStimulusId()` and
  per-event override; `toInteractionEvent()` includes `payload.stimulusId`.
- `integrations/audioNarrationAdapter.ts` (optional, **not** exported from the
  pure root barrel): wraps existing `audio` singleton for `AudioPlaybackDriver`
  and provides helpers for existing SFX/narration/phrase/praise/clip inputs
  and category mapping; uses existing narration helpers unchanged.
- `index.ts` exports Task 3 types/config/tracking; React hook and audio/narration
  adapter stay outside the pure barrel.

**Files created (Task 3)**

- `src/learning-engine/types/StimulusTracking.ts`
- `src/learning-engine/config/StimulusTrackingConfig.ts`
- `src/learning-engine/tracking/StimulusTracker.ts`
- `src/learning-engine/tracking/AudioTracker.ts`
- `src/learning-engine/tracking/PresentationTracker.ts`
- `src/learning-engine/integrations/audioNarrationAdapter.ts`
- `src/learning-engine/__tests__/stimulusTracking.test.ts`

**Application files modified (Task 3)**

- `src/learning-engine/types/TrackingEvent.ts` — optional `stimulusId` on
  tracked events/input and mapped payload.
- `src/learning-engine/tracking/InteractionTracker.ts` — `stimulusId`
  validation/pass-through and `setCurrentStimulusId()`.
- `src/learning-engine/index.ts` — exports Task 3 types/config/tracking.
- No production pages/components, `src/lib/audio.ts`, `src/lib/narration.ts`,
  DB schema, IPC/preload/backend, `package.json` or scoring changes.

**Documentation updated (Task 3)**

- `docs/adaptive-engine/DATA_DICTIONARY.md` — new Section E (visual/audio
  records, defaults, playback/suppression semantics, config changes,
  non-causal association, buffers/privacy); Sections B.5/B.6/C/D aligned
  (persistence/runner capture renamed Task 3B).
- `docs/adaptive-engine/IMPLEMENTATION_PLAN.md` — Task 3 = stimulus tracking
  complete; persistence & runner capture renamed Task 3B; dependencies updated.
- `docs/adaptive-engine/ARCHITECTURE.md`, `PROJECT_CONTEXT.md`,
  `DECISION_RULES.md`, `PROGRESS.md`, `PROJECT_STATE.md` — status/module/
  traceability references updated; RAG index regenerated.

**Tests executed (Task 3)**

| Check | Command | Result |
| --- | --- | --- |
| Renderer TypeScript | `npx tsc --noEmit` | PASS (exit 0) |
| Electron TypeScript | `npx tsc -p tsconfig.electron.json --noEmit` | PASS (exit 0) |
| Engine unit tests | `npm run test:engine` | PASS (53/53 tests, exit 0) |
| Production build | `npx vite build` | PASS (exit 0) |

Task 3 adds 16 stimulus-tracking tests (simulated presentations, simulated
audio driver, deterministic clock): all visual fields/defaults/contrast,
malformed/unknown/experimental validation, prepare vs actual availability,
teacher-only config changes, buffers/subscriptions/disposal, all 5 audio
categories with actual timing, replay counts, duplicate ids, invalid audio
inputs, muted/narration suppression, interruption/speech cancellation, driver
failure, forward-only audio config changes, offline no-driver recording,
disposal finalisation, bounded buffers, non-causal associations (explicit,
implicit window, time ordering, before-availability, other trial/session,
unknown id, suppressed audio, window overrides), Task 2 `stimulusId`
propagation/conversion, and the non-invasive audio/narration adapter outside
the pure barrel. Synthetic fixtures only.

---

### Task 4 — Deterministic adaptive decision engine — COMPLETE (2026-12-21)

**Scope performed**

- Implemented a deterministic, explainable, rule-based decision engine under
  `src/learning-engine/decision/`, independent of React, Electron, DOM and the
  database. It consumes Task 1/2/3 contracts, evaluates the required rules
  R001–R014 as pure functions, resolves conflicts with a seven-level priority
  order, enforces one-adaptation-variable-at-a-time, duplicate-evidence
  prevention, configurable cooldowns, scope isolation and teacher-approval
  policy, and logs all decisions in memory with separate
  `PROPOSED`/`APPLIED`/`REJECTED`/`NO_ACTION` accessors.
- `decision/DecisionTypes.ts`: `DECISION_RULE_IDS` (`R001`–`R014`),
  `RULE_VERSION = '1.0.0'`, recommended actions, decision statuses,
  `PRESENTATION/ADAPTATION_VARIABLES` (`targetSize`, `dragMode`,
  `instructionSupport`, `practiceMode`, `difficultyLevel`, `answerCues`,
  `audioOutput`), `PresentationSettings`/`ConfigurationChange` validation and
  immutable apply helpers, decision-only interaction events
  (`SESSION_STOP_REQUESTED`, `AUDIO_MUTED`, `AUDIO_UNMUTED`), `TrialHistoryEntry`,
  `AccessibilitySettingsOverrides`, `TeacherOverride`, `SensorObservationInput`,
  `DecisionRecord`, `DecisionResolution`.
- `decision/DecisionPriority.ts`: priority bands
  `STUDENT_CONTROL 700`, `PRIVACY_AND_SENSORY_PREFERENCES 600`,
  `TEACHER_OVERRIDE 500`, `ACCESSIBILITY 400`, `ASSISTANCE 300`,
  `LEARNING_DIFFICULTY 200`, `PROGRESSION 100`, `NONE 0`; per-rule scores
  (R002 720 > R001 710 > R011/R013 610 > R014 500 > R004 410 > R005 400 >
  R003 310 > R006/R009/R010/R012 300 > R007 200 > R008 100) and deterministic
  comparator (priority desc, then ascending rule id).
- `decision/DecisionRuleConfig.ts` (named to avoid collision with Task 1
  `config/RuleConfig.ts`): validated defaults/overrides for every threshold
  (`targetSize` 5-window/3-misses, drag 2 consecutive failures, instruction 3
  replays, learning support 2 consecutive incorrect, progression 5-window/4
  independent first-response correct/2 distinct examples/step 1, inactivity
  30 s, skipped 2 consecutive, help demonstration after 2 requests, opt-in
  research observation off), `defaultCooldownMs = 60_000` with per-rule
  overrides (0 for R001/R002/R003/R011/R014), and high-impact policy.
  `MANDATORY_HIGH_IMPACT_RULES = R005–R009` cannot be overridden to auto-apply;
  configuration may add more high-impact rules.
- `decision/DecisionRules.ts`: pure `DecisionInput` evaluation context and
  evaluators for every rule:
  - R001 BREAK / R002 STOP — session-level `BREAK_REQUESTED` /
    `SESSION_STOP_REQUESTED`; immediate safe pause/stop, no presentation
    change, student controls outrank everything.
  - R011 AUDIO PREFERENCE — latest `AUDIO_MUTED`/`AUDIO_UNMUTED`; mute always
    respected, never auto-unmuted; R014 cannot enable audio while muted.
  - R013 SENSOR OBSERVATIONS — opt-in research record only; ignored entirely
    when disabled; never affects assessment, difficulty or configuration.
  - R014 TEACHER OVERRIDE — latest in-scope approved single-variable override
    applied; unapproved/multi-variable/invalid/no-op rejected.
  - R004 TARGET SIZE — ≥3 misses in last 5 target interactions →
    `STANDARD→LARGE→EXTRA_LARGE` (rejected at maximum), never reduces
    academic difficulty.
  - R005 DRAG ACCESSIBILITY — 2 consecutive drag failures → tap-to-select,
    learning objective/scoring preserved, requires approval.
  - R003 HELP — hint, or demonstration when preferred/after repeated help in
    the trial; never penalised.
  - R006 INSTRUCTION SUPPORT — 3 replays in current trial → shorter Malayalam
    instruction or demonstration, requires approval.
  - R007 LEARNING SUPPORT — 2 trailing consecutive countable incorrect
    answers (excludes `SKIPPED`, `UNGRADED`, `MISSED_TAP`,
    `ACCESSIBILITY_FAILURE`, future records) → guided practice, requires
    approval.
  - R008 PROGRESSION — ≥4 independent first-response correct in last 5
    comparable independent-practice trials across ≥2 distinct examples →
    +1 difficulty step, always requires approval and respects optional ceiling.
  - R009 ASSISTED SUCCESS — assisted correct answer → guided practice or fresh
    opportunity with reduced cues (separate evaluations, never both at once),
    requires approval.
  - R010 INACTIVITY — configurable waiting period → offer help/more time/break,
    never marks incorrect.
  - R012 SKIPPED ACTIVITIES — 2 consecutive skips → alternative activity/break,
    never penalises; uses `trialHistory` or same-objective skipped/completed
    events fallback.
- `decision/DecisionHistory.ts`: append-only in-memory history with separate
  status getters, fired-evidence index (`ruleId::evidenceKey`), per-rule
  last-fired cooldown timestamps, teacher resolution records (no mutation of
  original decisions) and per-session teacher-rejection lookup.
- `decision/DecisionEngine.ts`: stateful facade with injectable clock/id
  generators; filters events/records by valid timestamp ≤ `now`, same session/
  student and compatible objective/trial; skips future/unrelated evidence and
  cross-objective mixing; applies teacher-rejection, duplicate-evidence,
  cooldown and one-variable gates; selects at most one configuration-changing
  candidate (highest priority) and logs suppressed candidates as `REJECTED`
  with `suppressedByRuleId`/`suppressedByDecisionId`; only `APPLIED` decisions
  affect `effectiveConfiguration`; `PROPOSED` high-impact decisions never
  auto-apply; returns a synthetic `NO_ACTION` record when nothing applies;
  exposes `approveDecision`, `rejectDecision`, `resolveDecision`. A teacher
  rejection prevents re-proposing that rule in that session.
- Additive Task 1/2 support: optional
  `PerformanceRecord.responseClassification?: 'ANSWER' | 'MISSED_TAP' |
  'ACCESSIBILITY_FAILURE'` accepted/validated/passed through by
  `PerformanceTracker.recordOutcome()` without changing outcome/scoring.
- Re-exported all Task 4 modules from `src/learning-engine/index.ts`.
- **No UI, database persistence/schema/IPC, production activity/runner wiring,
  scoring changes, audio/narration changes, network, external AI/ML, microphone
  input or camera tracking. No `any` in new code.** Persistence of decisions
  and runner integration remain Task 3B/Task 8.

**Files created (Task 4)**

- `src/learning-engine/decision/DecisionTypes.ts`
- `src/learning-engine/decision/DecisionPriority.ts`
- `src/learning-engine/decision/DecisionRuleConfig.ts`
- `src/learning-engine/decision/DecisionRules.ts`
- `src/learning-engine/decision/DecisionHistory.ts`
- `src/learning-engine/decision/DecisionEngine.ts`
- `src/learning-engine/__tests__/decisionEngine.test.ts` (38 tests)

**Application files modified (Task 4)**

- `src/learning-engine/types/PerformanceRecord.ts` — additive optional
  `responseClassification`.
- `src/learning-engine/tracking/PerformanceTracker.ts` — validates and passes
  through optional `responseClassification`.
- `src/learning-engine/__tests__/performanceTracking.test.ts` — one additive
  test for `responseClassification`.
- `src/learning-engine/index.ts` — exports Task 4 modules.
- No production pages/components, DB schema, IPC/preload/backend,
  `package.json`, audio or scoring changes.

**Documentation updated (Task 4)**

- `docs/adaptive-engine/DECISION_RULES.md` — rewritten as the implemented
  R001–R014 specification (invariants, inputs/outputs, priorities, rules,
  thresholds, approval/history semantics, privacy/scope, Task 0 vocabulary
  reconciliation, tests, traceability).
- `docs/adaptive-engine/DATA_DICTIONARY.md` — new Section F (decision files,
  enums, presentation settings, inputs, records/evaluation/resolution, rule
  summary, config thresholds, engine/history/privacy semantics), Section C
  `PerformanceRecord`/`AdaptationDecision` and Section D
  `PerformanceTracker` aligned, header updated.
- `docs/adaptive-engine/IMPLEMENTATION_PLAN.md` — Task 4 decision engine marked
  complete; old Task 4 renamed Task 4B; Task 6 rule-engine core marked
  superseded by Task 4; dependencies updated.
- `docs/adaptive-engine/ARCHITECTURE.md`, `PROJECT_CONTEXT.md`,
  `PROGRESS.md`, `PROJECT_STATE.md` — status/module/traceability references
  updated; RAG index regenerated.

**Tests executed (Task 4)**

| Check | Command | Result |
| --- | --- | --- |
| Renderer + Electron TypeScript | `npm run typecheck` | PASS (exit 0) |
| Engine unit tests | `npm run test:engine` | PASS (92/92 tests, exit 0) |
| Production build | `npx vite build` | PASS (exit 0) |

Task 4 adds 38 decision-engine tests (deterministic synthetic fixtures/clock,
injected ids): every rule R001–R014, required output fields, priority order
and simultaneous triggers (stop > break > override > accessibility >
assistance > learning > progression), one-variable-at-a-time, `NO_ACTION` and
insufficient-data cases, repeated evidence/cooldown/configurable thresholds,
future/other-session/other-objective/other-trial filtering, between-trial
session controls, skipped activities and event fallback, missed-tap/
accessibility-failure exclusion from R007, teacher override
approval/validation/scope/mute guard, teacher rejection preventing
re-proposal without mutating decisions, R013 opt-in privacy, separate history
logs, and determinism across engine instances. Plus one additive
`responseClassification` test in performance tracking (53 prior + 38 + 1 =
92 total).

---

### Task 5 — Adaptive persistence integration & research export — COMPLETE (2026-12-21)

**Scope performed**

- Added additive `CREATE TABLE IF NOT EXISTS` / `CREATE VIEW IF NOT EXISTS`
  migrations in `DB.migrate()` for the required logical entities
  (`learning_profiles`, `learning_sessions`, `activity_trials`,
  `interaction_events`, `stimulus_events`, `performance_records`,
  `adaptation_decisions`, `adaptation_outcomes`, `student_baselines`,
  `consent_records`) plus a `teacher_observations` view over the existing
  `observations` table (no duplicate table). Indexes for common queries;
  unique constraints for event ids, dedupe keys, natural performance keys,
  decision evidence and outcome uniqueness; foreign key clauses declared
  (not globally enabled).
- Added `electron/lib/adaptiveRepositoryTypes.ts` (typed records/rows) and
  `electron/lib/adaptiveRepository.ts` (`AdaptiveRepository`) with the
  required methods (`saveSession`, `saveTrial`,
  `saveInteractionEvents`, `saveStimulusEvents`, `saveDecision`,
  `saveDecisionOutcome`, `getSessionHistory`, `getObjectiveHistory`,
  `getStudentBaseline`, `updateStudentBaseline`) plus profile, performance,
  observation, consent, recovery, retention/deletion, export and schema
  summary methods. Batch event writes are single transactions with
  `INSERT OR IGNORE`; duplicate ids/dedupe keys/natural keys are rejected;
  recoverable sessions (STARTING/ACTIVE/PAUSED) support restart recovery.
- Exposed via `adaptive.*` namespace in `electron/preload.ts`
  (`ManovikasAPI`), `ipcMain.handle('adaptive:*')` handlers in
  `electron/main.ts`, and mirrored in `src/web/backend.ts`; no
  unrestricted DB access to the renderer.
- Controlled research export: `exportResearchJson` / `exportResearchCsv`
  require `authorizedBy` (non-empty) and `consentConfirmed: true`;
  default de-identification excludes student ids/names and free text,
  records keyed by `research_id`.
- Retention: policy in settings key `adaptiveRetentionPolicy`
  (`getRetentionPolicy`, `setRetentionPolicy`, `applyRetentionPolicy`);
  `deleteStudentAdaptiveData` for per-student deletion.

**Files created**

- `electron/lib/adaptiveRepository.ts`
- `electron/lib/adaptiveRepositoryTypes.ts`
- `src/learning-engine/__tests__/adaptivePersistence.test.ts`
- `src/learning-engine/__tests__/adaptiveExport.test.ts`
- `src/learning-engine/__tests__/helpers/adaptiveTestDb.ts`

**Application files modified**

- `electron/lib/db.ts`, `electron/main.ts`, `electron/preload.ts`,
  `src/web/backend.ts`, `src/types/index.ts`,
  `scripts/test-learning-engine.mjs` (external sql.js for the
  persistence tests).

**Tests executed (Task 5)**

| Check | Command | Result |
| --- | --- | --- |
| Renderer + Electron TypeScript | `npm run typecheck` | PASS (exit 0) |
| Engine unit tests | `npm run test:engine` | PASS (105/105 tests, exit 0) |
| Production build | `npx vite build` | PASS (exit 0) |

**Documentation updated (Task 5)**

- `docs/adaptive-engine/DATA_DICTIONARY.md` — header note + Section G
  (actual tables, `teacher_observations` view, indexes, repository
  methods, export/retention semantics).
- `docs/adaptive-engine/IMPLEMENTATION_PLAN.md` — new Task 5 section;
  old Task 5 renamed Task 5B; Task 2B marked superseded.
- `docs/adaptive-engine/ARCHITECTURE.md`, `PROJECT_CONTEXT.md`,
  `Manovikas/PROJECT_STATE.md` — Task 5 status/traceability.

---

### Task 1B.1 — Curriculum foundation — COMPLETE

Added curriculum/catalogue.ts and curriculum/index.ts in src/learning-engine,
the engine barrel export and __tests__/curriculum.test.ts. The catalogue has
9 modules and 27 draft skill categories. No handbook activity import, live
mapping, scoring, storage or UI changes. Typecheck and npm run build passed.
npm run test:engine passed 121/121 including 16 new synthetic tests.

## Task 1B.2 — Curriculum draft expansion — COMPLETE

Task 1B.2 expanded draft import passes typecheck, build and 130 tests. The
expanded draft contains 9 modules, 27 handbook activities, 103 proposed
learning objectives, 97 source objective bullet positions, 27 follow-up
activities and 27 family participation suggestions. Existing objective ids
(e.g. `M01A01-O01`) are preserved. All imported content remains DRAFT; no
automatic teacher approval. Teacher verification of the expanded draft is
pending. See `HANDBOOK_REVIEW.md`.

## Pending tasks

| Task | Title | Depends on | Status |
| --- | --- | --- | --- |
| Task 1B | Curriculum objective taxonomy & activity metadata | Tasks 0, 1 | In progress. 1B.1 and 1B.2 complete (expanded draft: 103 proposed objectives, 97 bullet positions); teacher verification pending. |
| Task 2B | Adaptive data schema, DB methods & API parity (originally planned as Task 2) | Tasks 0, 1, 1B | Superseded by Task 5 (implemented schema, repository, IPC/preload/web parity) |
| Task 3B | Event persistence & runner event capture (originally planned as Task 3; persists Task 2 interactions + Task 3 stimuli/config changes/associations, wires runner/renderer hooks) | Tasks 2, 2B, 3 | Complete |
| Task 4 | Deterministic adaptive decision engine (in-memory rules R001–R014; originally planned as Task 6 — implemented 2026-12-21) | Task 1 (Task 2/3 records reusable as evidence) | **Complete** |
| Task 4B | Student preference & accessibility profile (originally planned as Task 4) | Task 2B | Complete |
| Task 5 | Adaptive persistence integration & research export (schema, repository, IPC/preload/web parity, controlled export, retention) | Tasks 0–4 (existing DB) | **Complete** |
| Task 5B | Performance records & individual baselines (extends Task 2 `PerformanceTracker`) | Tasks 2B, 3, 3B | Complete |
| Task 6 | Deterministic rule engine core | Superseded by executed Task 4 | No separate work (see `IMPLEMENTATION_PLAN.md`) |
| Task 7 | Accessibility adjustment catalogue & approved config changes | Tasks 1B, 4 | Complete |
| Task 8 | Runner integration, decision log & teacher intervention | Tasks 3B, 4, 4B, 5, 7 | Complete |
| Task 8A | Optional adaptive Malayalam replay (teacher opt-in + verified repeat preference, once per trial, AUTO_REPLAY stimulus) | Tasks 8, 4B | Complete |
| Task 9 | Teacher-readable progress information | Tasks 5, 8 | Pending |
| Task 10 | Structured local research export | Tasks 3B, 5, 8 | Pending |
| Task 11 | Automated tests with synthetic fixtures & regression checks | Tasks 1B–10 (incl. 3B, 4, 4B) | Pending |
| Task 12 | Documentation, threshold review & handoff | Tasks 1B–11 | Pending |

---

## Task 8A • 2026-12-22 • Optional adaptive Malayalam replay — COMPLETE

Added pure deterministic `ReplayPolicy` (`src/learning-engine/services/replayPolicy.ts`) with injected clock/scheduler, per-trial keys, one-play limit, stale-callback retirement, both opt-ins (teacher-only session-local switch in Teacher tools + teacher-verified `repeatInstructions = yes`), Malayalam/bilingual-only eligibility, local audio availability, original-playback confirmation, visible/untouched/pause/teacher-drawer/review/advance guards, permanent block after interaction/manual replay and stop block. Waiting period uses `DEFAULT_DECISION_RULE_CONFIG.inactivity.waitingPeriodMs` (30 s). `src/lib/audio.ts` adds backwards-compatible `narrateWithResult`, `canSpeakMalayalam` and `isNarrating`; speech completion is confirmed by `onend`, never by a resolved void promise or timeout, and English is never sent to a Malayalam voice. `LiveSession` exposes `repeatVerified`; `RunnerCapture` records automatic replay only as an AUDIO stimulus with `source: AUTO_REPLAY` (`instruction-replay-ml`, `INSTRUCTION`, `language: ml`), marks cancellation/unconfirmed playback interrupted, and never logs `ASSISTANCE_REQUESTED`/student replay events/negative signals/incorrect answers/invented completion; manual replay remains assistance. `ActivityRunnerPage` integrates the Teacher tools switch (default off, not persisted), large accessible **നിർത്തുക** stop control while waiting/playing, manual **വീണ്ടും കേൾക്കുക**, cancellation on answer/manual replay/mute/pause/drawer/review/stop/reset/skip/completion/hidden/pagehide/navigation/trial replacement, fresh wait after drawer closes, session opt-in reset on stop/student change/unmount, StrictMode-safe cancellation and no duplicate timers. Answers, scores, performance records and baselines are invariant (synthetic test). No schema change, new dependency, cloud/camera/microphone, new decision engine or curriculum approval.

Tests: 24 new deterministic tests — `replayPolicy.test.ts` (14), `autoReplayCapture.test.ts` (5), `audioNarration.test.ts` (5); engine suite **236/236 pass**. `npm run verify:all` passed (Vite chunk-size warning only). Chromium `scripts/test-live-runner.py` passed both scenarios: five-level Task 8 live runner (manual replay label updated to **വീണ്ടും കേൾക്കുക**) and isolated Task 8A opt-in/drawer-cancellation/confirmed automatic replay/manual replay/stop cancellation/opt-in reset/AUTO_REPLAY stimulus; scenario 2 stubs only the browser speech boundary and compresses the 30 s timer in its isolated context. Native macOS Malayalam voice/device volume and local clip playback remain manual checks; no `public/audio/rounds` clips are shipped. See `ADAPTIVE_NARRATION.md` and `LIVE_RUNNER.md`.

---

Student-facing Focus UI and offline Meera/Arjun voice packs were integrated on 2026-12-23. This library integration preserved Task 7, Task 8 and Task 8A; it is not a new adaptive-engine task. 236 engine tests pass and three Chromium scenarios pass (Task 8, Task 8A, Focus/voice integration). Native macOS audio/pronunciation and the Electron shell remain manual checks. Integration stopped after verification and RAG vectorisation; no commit or push. Details in `PROJECT_STATE.md`, `START-HERE.md`, `STUDENT_DESIGN.md`, `ADAPTIVE_NARRATION.md` and `LIVE_RUNNER.md`.

## Known issues / risks / open questions

1. **Curriculum module ↔ activity mapping needs school confirmation.** Built-in
   activities use technical categories; the mapping to the nine curriculum
   modules/objectives (Task 1B) should be treated as an editable catalogue
   requiring school validation, not a final curriculum decision. Task 1
   provides the `LearningObjective` / `CurriculumModuleId` types only.
2. **Formal assessment is the only existing mode.** Difficulty-changing
   adaptations need teacher approval by design. A separate practice mode is
   out of scope unless scheduled later; do not silently implement it in
   Phase 1.
3. **Renderer support limits adaptation scope.** Some modes (double/right
   click, drag-precision, free-text, drawing) have no alternative-response
   mechanism today; Task 7 must only advertise transformations the renderer
   can honour and fall back to teacher recommendations otherwise.
4. Runner capture is live. See RUNNER_CAPTURE.md for delivery limits and the separate, pending decision integration.
5. **Question-set item overrides are currently ignored by the runner.**
   If objective metadata or adaptation context is later attached per item,
   verify `assessments.create` / `getAssessmentQuestions` handling without
   changing existing assessment data.
6. **Dual backend parity risk.** Every new IPC method must be mirrored in
   `src/web/backend.ts`; forgetting this makes Electron and browser behave
   differently. Keep shared logic platform-neutral where possible.
7. **No migration version table.** New tables/columns must be additive and
   idempotent (`CREATE TABLE IF NOT EXISTS` / safe column checks); never drop
   or rewrite existing student data.
8. **Pause/resume timing.** The runner subtracts paused time client-side; keep
   any new event capture from altering timer behaviour or using timing as
   ability evidence.
9. **Task 1/Task 2/Task 3/Task 4 engine layers are in-memory only.**
   `src/learning-engine/` types exist; `LearningEngine`/`SessionManager` manage
   session/trial state; `InteractionTracker`/`PerformanceTracker`/`EventBuffer`
   capture interaction and performance events; `StimulusTracker`,
   `AudioTracker` and `PresentationTracker` capture visual/audio stimuli,
   actual availability, teacher-configured presentation changes and non-causal
   stimulus–interaction associations; `DecisionEngine`/`DecisionRules` evaluate
   R001–R014 and keep `DecisionHistory` in memory. Event capture is live via Task 3B.
   Profiles are saved via Task 4B. Baselines are available through Task 5B. Adjustment
   catalogue (Task 7), decision integration (Task 8) and optional adaptive Malayalam
   replay (Task 8A) are complete. `STARTING` is currently a validated synchronous step
   inside `startSession` (`IDLE -> STARTING -> ACTIVE` before returning), not
   an externally paused preparation state. Interaction tracking resolves
   targets through `data-target-id` attributes and
   `ownerDocument.elementFromPoint`; wiring those attributes and Task 3
   presentation/audio tracker calls into production activities belongs to the
   runner integration task, not Task 3. The decision engine's thresholds live
   in `decision/DecisionRuleConfig.ts`; the Task 1 `config/RuleConfig.ts`
   thresholds remain a separate foundation and are not read by Task 4 rules.
   The engine does not hold presentation configuration between calls: callers
   pass the latest effective configuration snapshot with each `DecisionInput`,
   and `effectiveConfiguration` reflects only `APPLIED` decisions from that
   evaluation (`PROPOSED` high-impact changes await teacher approval).
10. **Task 3 audio tracking is a non-invasive wrapper; Task 8A added playback
   confirmation.** `AudioTracker` delegates actual playback only through the
   structural `AudioPlaybackDriver` (`narrate`/`playClip`/`sfx`/`cancelSpeech`),
   and the optional adapter in `integrations/audioNarrationAdapter.ts` binds the
   existing `audio` singleton; the adapter is not exported from the pure engine
   barrel. Task 8A added the backwards-compatible `narrateWithResult` result API
   (`requested`/`completed`/`cancelled`/`ml`/`en`), `canSpeakMalayalam`,
   `isNarrating`, epoch checks and `onend`-confirmed speech (safety timeout is
   not completion); legacy `narrate` still resolves `Promise<void>`. Do not
   infer completion from a resolved promise or change existing playback
   behaviour without an explicit task.
11. **RAG handoff index staleness.** `PROJECT_STATE.md` is embedded by the RAG
    sync and exported to `rag/vector-index.json` via `npm run rag:vectorize`.
    After completing future tasks, update `PROJECT_STATE.md` and re-run that
    script.

---

## Resume checklist for the next LLM

1. Read all six files in `docs/adaptive-engine/` in this order:
   `PROJECT_CONTEXT.md` → `ARCHITECTURE.md` → `IMPLEMENTATION_PLAN.md` →
   `DATA_DICTIONARY.md` → `DECISION_RULES.md` → `PROGRESS.md`.
2. Inspect git status and preserve unrelated changes.
3. Run npm run typecheck and npm run test:engine (236 tests as of Task 8A).
4. Continue Task 1B.2 only after checking the handbook pages. Keep drafts distinct
   from reviewed content. Reuse the existing numeric module IDs.
5. Update the documentation, run the build and regenerate the handoff index.

## Task 1B.3 — Activity to curriculum objective mapping

Added src/learning-engine/curriculum/activityMappings.ts (draft mappings
between 28 built-in software activities and the 103 proposed curriculum
objectives), activityCapabilities.ts (capability tags for the 28 built-in
activities) and mappingResolver.ts (lookups: getCompatibleActivitiesForObjective,
getObjectivesForActivity, getActivitiesForModule, getActivitiesForSkill,
getActivityCapabilities, getUnmappedObjectives, getUnmappedActivities,
getObjectivesRequiringNewRenderers, getTeacherObservedObjectives and
getMappingCoverageReport). Each mapping carries suitability (DIRECT,
CONFIGURABLE, TEACHER_OBSERVED, NEW_RENDERER_REQUIRED), justification,
confidence and DRAFT review status. Coverage: 1 direct objective, 3
configurable, 9 teacher-observed, 1 new renderer required and 89 unmapped
objectives; 5 of 28 software activities mapped. All mappings remain DRAFT;
no automatic teacher approval; no student activity selection is performed.
See docs/adaptive-engine/ACTIVITY_MAPPING_REPORT.md.

## Task 1B.3A — Educational mapping architecture repair

Removed the speculative activity-to-objective mappings from Task 1B.3: no
built-in activity is claimed to deliver a curriculum objective without
curriculum-specific content. Replaced regex-based classification with
explicit reviewed recommendations for all 103 objectives in
`src/learning-engine/curriculum/objectiveClassifications.ts` (12 match,
12 choice, 7 order, 60 teacher-observed, 12 new tool). Delivery is recorded
separately from evidence: configurable templates are distinguished from
teacher-observed evidence and renderer gaps, and configurable rows record
whether they assess the objective (28) or only practise the skill (3).
`activityCapabilities.ts` now carries explicit compatibility metadata for the
28 built-in activities (technical category, renderer capabilities and a
`requiresCurriculumContent` flag). The validator no longer conflates an empty
`supportedActivityTypes` list with compatibility: it reports separate
`objective not in activity`, `activity type not supported` and
`missing curriculum content` errors, so a mapping validates only with an
explicit activity-type claim and reviewed content. All classifications remain
DRAFT and authoring-only. Coverage is 0/103 objectives with an actual mapping.
See `ACTIVITY_MAPPING_REPORT.md` and `Manovikas-Mapping-Review.md`.

## Task 1B.3B — Reusable educational activity templates

Added src/learning-engine/templates/ with configuration-driven templates:
matching (alternative answers, optional dragging only), selection (single,
multiple, picture/object/sound and unscored preference), sequencing (multiple
accepted orderings, undo, reset, guided next step) and guided off-screen
activities (materials, steps, skip/pause/repeat, teacher observation).
TemplateConfigBase supports the required common fields including Malayalam
content, evidence requirements and draft status. TemplateRegistry provides
registerTemplate, getTemplateById, getTemplatesForObjective (from explicit
classifications only), getSupportedTemplates, getTemplateCapabilities,
getRendererCompatibility and createActivityInstance with injectable
randomness. Adaptations from the decision engine are validated: high-impact
changes require approval, dragging is never required, answers are never
revealed, and the objective/evidence are preserved. Draft templates are never
published. The current ActivityRenderer.tsx supports only a subset, so
renderer compatibility is reported separately from template capability.
161 engine tests pass. See ACTIVITY_TEMPLATE_GUIDE.md.

## Task 1B.4 • Review preparation only

Offline staff form and reproducible generator added. All 103 proposals remain drafts, with zero activated mappings. Four new tests cover source joins, review state, export shape and invalid feedback. See TEACHER_REVIEW.md. Staff decisions remain pending.

## Task 3B • Local runner event capture complete

170 engine tests passed, including five new tests. TypeScript and production build passed. Browser smoke tests confirmed auto-advance, skip, exit and persisted reload. The build emits a bundle size warning. Native macOS Electron verification remains separate. See RUNNER_CAPTURE.md. Next engineering work is Task 4B. Teacher review remains open.

## Task 4B • Teacher-maintained profiles complete

See LEARNING_PROFILE.md. StudentProfilePage now hosts a confirmed per-student editor using the existing dual-mode bridge. No live adaptations. TypeScript and build passed with a Vite bundle-size warning. All 177 engine tests passed. Browser checks passed. Compiled Electron handlers were checked with simulated IPC. Native desktop verification remains separate. Next is Task 5B with synthetic objective fixtures while 1B.4 teacher review continues. Do not count unmapped trials as evidence for an objective.

## Task 5B • Performance records and individual baselines complete

The service, approved evidence checks, rolling baseline, synthetic backfill tests, bounded database query and offline demo are implemented. See OBJECTIVE_BASELINES.md. No live mappings activated. TypeScript, build and 189 engine tests passed. Existing Vite bundle warning remains. Browser bridge and simulated Electron IPC checked. Next engineering work is Task 7.


## Task 7 • 2026-12-22

Task 7 complete. The adjustment catalogue and renderer preview are ready. 205 engine tests passed. Task 8 will connect decisions to the live runner and add teacher controls. Curriculum verification remains pending. See ADJUSTMENTS.md.


## Task 8 • 2026-12-22

Task 8 complete. Live decision logging, profile supports and teacher controls are connected. 212 engine tests and a five-level Chromium session passed. Curriculum approval remains pending. Next is Task 8A, optional Malayalam replay. See docs/adaptive-engine/LIVE_RUNNER.md.

## Task 8A • 2026-12-22

Task 8A complete. Optional automatic Malayalam replay is off by default, requires the Teacher tools session switch plus verified repeat preference, plays once after the existing 30 s inactivity threshold and confirmed original narration, cancels on all listed actions, and records only an `AUTO_REPLAY` audio stimulus. Manual replay remains assistance; scores/baselines unchanged. 236 engine tests and both Chromium scenarios passed. See ADAPTIVE_NARRATION.md.

## Focus student UI + offline voice packs • 2026-12-23

Merged the supplied Focus student design and bundled Meera/Arjun Malayalam voice packs without replacing newer Task 7/8/8A logic. Added 36 MP3s per voice, `voiceLines.json`, Focus components/CSS, Focus preview scripts and `preview:focus`, and updated settings/audio/renderer pages. `narrateWithResult` keeps the Task 8A result/cancellation API and timeout-must-return-false semantics; teacher recordings in `public/audio/rounds/` still take priority, then bundled clips keyed by original Malayalam text, then system speech. Fresh settings favour Malayalam with music/SFX off; saved preferences remain; no schema change, dependency addition, network, camera or microphone use.

Verification: `npm run typecheck`; `npm run test:engine` 236/236; `npm run build`; `npm run verify:all`; `npm run preview:focus`; standalone preview `file://` offline smoke checks; Chromium `scripts/test-live-runner.py` all three scenarios (Task 8, Task 8A, Focus/voice). Scenario 3 verifies both voices and rates, mute, manual replay, pause clip cancellation, teacher drawer/switch/Skip, no duplicate speech, local-only requests and persisted preferences. Native macOS audible playback/pronunciation, real audio timing, a real teacher MP3 fixture and the executable Electron shell remain manual checks. See `STUDENT_DESIGN.md` and `PROJECT_STATE.md`. Stopped after integration; no commit or push.

## Task 8B • 2026-12-23 — Offline camera observation

Core engine under `src/learning-engine/vision/` (types, config, head pose estimation from MediaPipe face landmarks, movement tracking, observation quality, aggregation, stimulus association, camera manager, MediaPipe Face Landmarker adapter, consent gate), `@mediapipe/tasks-vision` dependency, local model `public/models/face_landmarker.task` and local Wasm files `public/wasm/`. Persistence: additive `vision_observations` table, consent-gated `AdaptiveRepository.saveVisionObservation/getVisionObservation/listVisionObservations/deleteVisionObservation`, Electron IPC + browser backend exposure; teacher Settings gained a Camera observation panel. Live MediaPipe frame wiring and a dedicated Web Worker remain manual/unwired. Details: `docs/adaptive-engine/CAMERA_OBSERVATION.md`. 269 engine tests pass (33 new vision tests); typecheck/build/verify:all pass.

## Task 8B.1 • 2026-12-23 — Live camera pipeline

Phase 1 fixed the tsconfig `baseUrl` deprecation (alias `@/* -> ./src/*` kept and probe-verified; TypeScript 5.9.3). Phase 2 verified the local MediaPipe assets (model `public/models/face_landmarker.task`, Wasm `public/wasm/`, no CDN use; file:// resolution via `assetPaths.ts`). Phase 3 added `frameCapture.ts` (bounded queue, stale drop, configurable fps), `LiveCameraSession.ts` (activation + consent gate, one-at-a-time inference, multiple-face suspension, aggregation, stimulus association, consent-gated persistence), `stimulusSync.ts` (ISO `presentedAt` → epoch ms) and the dedicated Web Worker (`visionWorker.ts` + `WorkerLandmarker.ts`, bundled as a separate Vite chunk, local model/Wasm paths resolved by the main thread, worker errors mapped to empty detections). Phase 4 wired `useCameraObservation` into `ActivityRunnerPage.tsx` (optional, off by default, explicit activation, visible camera state and stop control, pause stops capture, resume revalidates consent, completion/unmount/hidden cleanup, duplicate-instance and late-permission guards). Phase 6 revalidates consent before every persistence and discards unauthorized observations; aggregates only. Phase 7 extended the teacher Camera observation panel with camera availability, permission/consent status, model/worker status, FPS, valid/missing counts, multiple-face warning and start/stop controls. Phase 8: 298 engine tests pass (27 new), including full-pipeline and resilience/offline/non-interference tests. Verified: typecheck, build, verify:all exit 0, Chromium smoke PASS, browser checks for panel/no-consent/no-camera. Manual macOS physical checklist and automated-vs-physical distinction in `docs/adaptive-engine/CAMERA_OBSERVATION.md`.


## Task 8B.3 • 2026-12-23 — Application quality audit and critical interaction repair

Completed the student-facing validation/interaction audit and repair. Added pure
`src/lib/activityValidation.ts` (statuses, feedback lines, policy evaluation for
all 18 modes incl. multi-answer, match, order, group-select, text, teacher-observed,
missing keys) and `src/lib/questionLifecycle.ts` (transition graph, generation
tokens, double-submit and stale-callback guards). Rewrote
`ActivityRenderer.tsx` so wrong/partial learning answers persist as separate
retry attempts and keep the question visible with inline feedback; removed
auto-completion on wrong identify/counting/match/order/group-select and on
colour click. `ActivityRunnerPage.tsx` now persists every attempt row, shows
inline status-specific feedback without the old blocking celebration modal,
enables Next at terminal states, guards auto-advance/pause-resume, delegates
manual Done to the renderer's shared validation, and closes adaptive evidence
with all attempts. Fixed `completeAttempt` tri-state (`null`/undefined stays
unset), `getAssessmentQuestions` question-set config/instruction override,
report/CSV/docx result labels, multi-attempt `RunnerCapture`/`LiveSession`
evidence and `verifyLink`, and `tapPractice` single-tap evaluation. Verification:
`npm run typecheck`; `test:engine` 320/320 (22 new regression tests); `build`;
`verify:all`; Chromium live-runner 3/3 scenarios; new
`scripts/test-activity-quality.py` passed all 30 questions / 31 checkpoints
covering all 28 built-ins plus multi-select and strict-assessment configs.
Historical legacy rows are left untouched with risks documented. See
`UI_QUALITY_AUDIT.md` and `PROJECT_STATE.md`. Stopped after 8B.3; no Task 8C, no
commit or push.



