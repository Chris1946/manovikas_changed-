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

# Implementation Plan — Rule-Based Adaptive Learning Engine (Phase 1)

> Execute **one task at a time** in order. Finish a task, update
> `PROGRESS.md` (and the other memory docs if design facts changed), run type
> checks/build/tests, then stop. Do not pull future-phase work forward.
>
> Legend: **Depends on** = tasks that must be complete first.
> Every task must preserve existing behaviour and Electron/browser parity.

---

## Task 0 — Architecture audit & project memory (COMPLETE)

- Inspect repo, routes, components, context, Electron main/preload, DB,
  student profiles, activity library, runner, renderer, assessment system,
  audio/narration, reporting.
- Trace activity selection → render → answer → evaluation → storage.
- Identify integration points; write the six `docs/adaptive-engine/` files.
- **No application source changes.**

---

## Task 1 — Foundational learning engine architecture & domain types (COMPLETE)

**Goal:** create the pure, strongly typed TypeScript foundation for the
adaptive learning engine without UI/database/tracking/decision-rule
integration.

- Created `src/learning-engine/` with `core/` (`LearningEngine.ts`,
  `SessionManager.ts`), `types/` (`Identifiers.ts`, `LearningObjective.ts`,
  `StudentLearningProfile.ts`, `LearningSession.ts`, `ActivityTrial.ts`,
  `InteractionEvent.ts`, `StimulusEvent.ts`, `PerformanceRecord.ts`,
  `AdaptationDecision.ts`), `config/` (`EngineConfig.ts`, `RuleConfig.ts`),
  `index.ts`, and unit tests under `__tests__/sessionLifecycle.test.ts`.
- Strongly typed contracts for student learning preferences, session
  configuration, activity trial lifecycle, interaction events, stimulus
  events, performance, assistance levels, adaptation decisions and curriculum
  learning objectives.
- Session states: `IDLE`, `STARTING`, `ACTIVE`, `PAUSED`, `COMPLETED`,
  `CANCELLED`. Activity phases: `DEMONSTRATION`, `GUIDED_PRACTICE`,
  `INDEPENDENT_PRACTICE`, `REAL_WORLD_OBSERVATION`. Assistance types: `NONE`,
  `VERBAL_PROMPT`, `VISUAL_PROMPT`, `DEMONSTRATION`, `DIRECT_ASSISTANCE`.
  Communication methods and accessibility accommodations are separate types.
- `LearningEngine` / `SessionManager` implement `startSession()`,
  `startTrial()`, `completeTrial()`, `pauseSession()`, `resumeSession()`,
  `endSession()`, `cancelSession()`, validate transitions, and generate unique
  `sess_<uuid>` / `trial_<uuid>` identifiers.
- Added `npm run test:engine` (`scripts/test-learning-engine.mjs`) using
  Node's built-in test runner + esbuild; 16 tests cover valid/invalid
  transitions and lifecycle paths.
- **No UI integration, database changes, event tracking or decision rules.**
- **Depends on:** Task 0.
- **Acceptance:** `npm run typecheck`, `npm run test:engine`, and
  `npm run build:web` pass.

---

## Task 2 — Interaction tracking system (in-memory tracking layer) — COMPLETE (2026-12-21)

**Goal:** reusable, React-independent interaction tracking inside the existing
learning engine, reusing Task 1 types; no production activity wiring and no
database persistence.

- Added `types/TrackingEvent.ts` (`TRACKING_EVENT_TYPES` — 18 events,
  `INPUT_METHODS`, `TrackedInteractionEvent`, `TrackingContext`,
  `TrackEventInput`, `toInteractionEvent()`), `config/TrackingConfig.ts`
  (configurable buffer size, dedupe window, drag threshold, target attribute,
  id prefix), `tracking/EventBuffer.ts` (fixed-capacity FIFO with eviction),
  `tracking/InteractionTracker.ts` (browser Pointer Events for mouse/touch/
  stylus, `performance.now()` durations, UTC ISO-8601 storage timestamps,
  normalized activity-relative coordinates, target dimensions/distance,
  pause-excluded latency, no pointer-move logging, duplicate prevention,
  listener cleanup, buffer + `onEvent`/`subscribe`) and
  `tracking/PerformanceTracker.ts` (Task 1 `PerformanceRecord` creation with
  attempt numbering, assistance state and observed tracker events). Optional
  React adapter `react/useInteractionTracker.ts` (not exported from the pure
  root barrel, not wired into activities).
- Extended Task 1 `INTERACTION_EVENT_TYPES` with the new tracking event
  values; exported Task 2 types/config/tracking from
  `src/learning-engine/index.ts`.
- Tests (`__tests__/interactionTracking.test.ts`,
  `__tests__/performanceTracking.test.ts`, synthetic helpers in
  `__tests__/helpers/fakeDom.ts`): correct target selection, missed target,
  repeated interactions, drag failure/completion, assistance, paused session,
  duplicate prevention, buffer capacity/eviction, listener cleanup, activity
  end/skip/restart, Task 1 event conversion, performance records. Runner
  `scripts/test-learning-engine.mjs` now discovers all engine test files.
- **No UI integration, database persistence/schema changes, production
  activity wiring, network/external AI/ML/camera tracking, or scoring changes.**
- **Depends on:** Task 1.
- **Acceptance:** `npm run typecheck`, `npm run test:engine` (37 tests) and
  `npx vite build` pass.

---

## Task 3 — Educational stimulus tracking (in-memory layer) — COMPLETE (2026-12-21)

**Goal:** track presented visual and audio stimuli, their actual availability,
teacher-configured presentation changes and non-causal association with Task 2
interaction records — in memory only, inside the existing learning engine.

- Added `types/StimulusTracking.ts`: `VisualStimulusRecord` (all requested
  fields: `stimulusId`, `sessionId`, `trialId`, `activityId`,
  `presentationTimestamp`, `backgroundColour`, `foregroundColour`,
  `accentColour`, `contrastRatio`, `themeId`, `imageAssetId`,
  `imageRepresentation`, `imageWidth`, `imageHeight`, `imagePosition`,
  `visibleObjectCount`, `targetPosition`, `targetSize`, `layoutType`,
  `animationEnabled`, `animationType`, `textSize`, `language`, plus context),
  `AudioStimulusRecord` (`audioAssetId`, `audioCategory`, `playbackStart`,
  `playbackEnd`, `playbackDurationMs`, `configuredVolume`, `playbackRate`,
  `replayCount`, `muted`, `interrupted`, `narrationEnabled`),
  `PresentationConfigChange`, `PreparedVisualPresentation`,
  `StimulusInteractionAssociation`, strict enum/field catalogues, 5
  `AUDIO_CATEGORIES`, existing `AUDIO_SFX_NAMES` only, teacher-only
  `CONFIG_CHANGE_SOURCES`, and structural `AudioPlaybackDriver` port.
- Added `config/StimulusTrackingConfig.ts`: defaults (500-record buffer,
  `stim`/`cfg` prefixes, 60 s association window), neutral visual defaults in
  the existing app palette, audio defaults matching `AudioEngine`; validated
  resolver.
- Added `tracking/StimulusTracker.ts` (visual records only when actually
  available, normalised `#RRGGBB` colours, WCAG `contrastRatio`, strict
  validation rejecting unknown/experimental fields, teacher-only visual config
  changes, bounded buffer, subscriptions, disposal).
- Added `tracking/AudioTracker.ts` (reuses existing audio/narration services
  through `AudioPlaybackDriver`; actual start/end/duration, replay counts,
  duplicate-id rejection, muted/narration suppression with zero duration and
  `isAudioStimulusAvailable() === false`, interruption/failure/disposal marked
  `interrupted: true`, forward-only config changes; no changes to
  `src/lib/audio.ts`/`src/lib/narration.ts` playback behaviour).
- Added `tracking/PresentationTracker.ts` (`prepareVisual` snapshot vs
  `markVisualAvailable` actual availability, `presentVisual`, `cancelVisual`,
  audio play/interrupt delegation, `recordConfigurationChange` append-only
  log, non-causal `associateInteractions` using explicit `stimulusId` or same
  trial + availability + window with `causalInference: false`).
- Additive Task 2 change: optional `stimulusId` on
  `TrackedInteractionEvent`/`TrackEventInput` (mapped into
  `toInteractionEvent().payload.stimulusId`), and
  `InteractionTracker.setCurrentStimulusId()`.
- Optional `integrations/audioNarrationAdapter.ts` binds existing `audio` and
  narration helpers unchanged; **not** exported from the pure root barrel.
  Root `index.ts` exports Task 3 types/config/tracking.
- Tests (`__tests__/stimulusTracking.test.ts`, 16 tests, simulated
  presentations/audio driver/clock): all visual fields/defaults/contrast,
  validation, actual availability lifecycle, teacher-only config changes,
  buffers/disposal, 5 audio categories, replay, suppression, interruption,
  driver failure, config changes, non-causal associations, Task 2 id
  propagation, adapter boundary.
- **No UI integration, database persistence/schema changes, production
  activity wiring, scoring changes, audio/narration behaviour changes, network,
  microphone input or webcam tracking.**
- **Depends on:** Task 1, Task 2.
- **Acceptance:** `npm run typecheck`, `npm run test:engine` (53 tests) and
  `npx vite build` pass.

---

## Task 4 — Deterministic adaptive decision engine (in-memory) — COMPLETE (2026-12-21)

**Goal:** deterministic, explainable, rule-based decision engine independent of
React/Electron/DOM/DB, implementing rules R001–R014 with configurable
thresholds, priority conflict resolution, approval policy and in-memory
history.

- Added `src/learning-engine/decision/`:
  - `DecisionTypes.ts` — rule ids `R001`–`R014`, `RULE_VERSION = '1.0.0'`,
    recommended actions, decision statuses, teacher resolution statuses,
    presentation/adaptation variables + validated immutable change helpers,
    decision-only interaction event types (`SESSION_STOP_REQUESTED`,
    `AUDIO_MUTED`, `AUDIO_UNMUTED`; Task 2's 18-event catalogue unchanged),
    `TrialHistoryEntry`, `AccessibilitySettingsOverrides`, `TeacherOverride`,
    `SensorObservationInput`, `DecisionRecord`, `DecisionResolution`.
  - `DecisionPriority.ts` — seven-level priority bands (student control 700 >
    privacy/sensory 600 > teacher override 500 > accessibility 400 >
    assistance 300 > learning difficulty 200 > progression 100 > none 0),
    per-rule scores and deterministic comparator (priority desc, rule id asc).
  - `DecisionRuleConfig.ts` (named to avoid collision with Task 1
    `config/RuleConfig.ts`) — validated configurable threshold defaults and
    overrides: target size 3 misses/5 window, drag 2 consecutive failures,
    instruction 3 replays, learning support 2 consecutive incorrect,
    progression 4/5 independent first-response correct across ≥2 distinct
    examples with step 1, inactivity 30 s, skipped 2 consecutive, help
    demonstration after 2 requests, opt-in research observation off, default
    cooldown 60 s with per-rule overrides, and mandatory high-impact rules
    R005–R009 (cannot be overridden to auto-apply).
  - `DecisionRules.ts` — pure `DecisionInput` snapshot and pure evaluators for
    R001–R014: BREAK, STOP, HELP, TARGET SIZE (never reduces academic
    difficulty), DRAG ACCESSIBILITY (tap-to-select, objective preserved),
    INSTRUCTION SUPPORT, LEARNING SUPPORT (excludes missed taps, skips,
    ungraded and accessibility failures), PROGRESSION (+1 difficulty, teacher
    approval, distinct examples), ASSISTED SUCCESS (guided practice → fresh
    opportunity/reduced cues), INACTIVITY (never marks incorrect), AUDIO
    PREFERENCE (mute respected, never auto-unmute), SKIPPED ACTIVITIES (never
    penalised), SENSOR OBSERVATIONS (opt-in research record only, never
    affects assessment/difficulty), TEACHER OVERRIDE (approved, in-scope,
    single-variable; cannot enable audio while muted).
  - `DecisionHistory.ts` — append-only in-memory log with separate status
    accessors, fired-evidence index, per-rule cooldown timestamps, teacher
    resolution records (original decisions never mutated) and per-session
    teacher-rejection lookup.
  - `DecisionEngine.ts` — stateful facade with injectable clock/id generators;
    scope filtering (future/unrelated events and records ignored, no
    cross-objective mixing), teacher-rejection/dedupe/cooldown/one-variable
    gates, at-most-one configuration-changing candidate per evaluation (others
    logged `REJECTED` with suppression evidence), `PROPOSED` high-impact
    decisions never auto-applied, `NO_ACTION` fallback, separate
    proposed/applied/rejected/no-action logs, approve/reject/resolve methods.
- Additive Task 1/2 change: optional
  `PerformanceRecord.responseClassification?: 'ANSWER' | 'MISSED_TAP' |
  'ACCESSIBILITY_FAILURE'` accepted/validated/passed through by
  `PerformanceTracker.recordOutcome()`; no outcome/scoring changes.
- Exported all Task 4 modules from `src/learning-engine/index.ts`.
- Tests (`__tests__/decisionEngine.test.ts`, 38 tests; plus one additive
  `responseClassification` test in `__tests__/performanceTracking.test.ts`):
  every rule R001–R014, required output fields, priority order/simultaneous
  triggers, one-variable-at-a-time, `NO_ACTION`/insufficient data, repeated
  evidence/cooldowns/configurable thresholds, future/other-session/objective/
  trial filtering, between-trial controls, skipped activities and fallback,
  missed-tap/accessibility-failure exclusion, teacher override
  approval/rejection/scope/mute guard, R013 opt-in privacy, history logs and
  determinism.
- **No UI integration, database persistence/schema/IPC changes, production
  activity/runner wiring, scoring changes, audio/narration changes, network,
  external AI/ML, microphone input or webcam tracking.**
- **Depends on:** Task 1 (Task 2/Task 3 records reusable as evidence).
- **Acceptance:** `npm run typecheck`, `npm run test:engine` (92 tests) and
  `npx vite build` pass; `DECISION_RULES.md`/`DATA_DICTIONARY.md` §F document
  the implemented rules and fields.

---

## Task 5 — Adaptive persistence integration & research export (COMPLETE)

**Goal:** integrate the adaptive learning engine with the existing local
persistence architecture (existing sql.js DB; no second database), with safe
additive migrations for the required logical entities, repository methods,
Electron preload/IPC + browser parity, controlled research export and
retention/deletion controls.

- Added additive `CREATE TABLE IF NOT EXISTS` / `CREATE VIEW IF NOT EXISTS`
  migrations in `DB.migrate()` (`electron/lib/db.ts`) for
  `learning_profiles`, `learning_sessions`, `activity_trials`,
  `interaction_events`, `stimulus_events`, `performance_records`,
  `adaptation_decisions`, `adaptation_outcomes`, `student_baselines`,
  `consent_records` and a `teacher_observations` view over the existing
  `observations` table (no duplicate table). Indexes for common queries;
  unique constraints for event ids, dedupe keys, natural performance keys,
  decision evidence and outcome uniqueness; foreign key clauses declared
  (not globally enabled to avoid regressing existing flows).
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
  `electron/main.ts`, and mirrored in `src/web/backend.ts`; the renderer
  gets only typed narrow methods (no unrestricted DB access).
- Controlled research export: `exportResearchJson` / `exportResearchCsv`
  require `authorizedBy` (non-empty) and `consentConfirmed: true`; by
  default student ids/names and free text are excluded and records are
  keyed by `research_id` (from `learning_profiles`); opt-in
  `includeStudentIds` / `includeFreeText`. Nothing is transmitted or
  exported automatically.
- Retention: policy in settings key `adaptiveRetentionPolicy`
  (`getRetentionPolicy`, `setRetentionPolicy`, `applyRetentionPolicy`);
  `deleteStudentAdaptiveData` for per-student deletion.
- Tests: `src/learning-engine/__tests__/adaptivePersistence.test.ts` (10)
  and `adaptiveExport.test.ts` (3); full suite 105/105 pass.
- Docs: `DATA_DICTIONARY.md` §G; `PROGRESS.md` task log; `ARCHITECTURE.md`.
- **No UI, runner wiring, scoring changes, audio/narration changes,
  network, external AI/ML, camera tracking, or Task 1B/3B/4B/5B work.**

---

## Task 1B — Curriculum objective taxonomy & activity metadata (IN PROGRESS)

- **1B.1 complete** — src/learning-engine/curriculum/ contains the draft skill registry, bilingual modules and validation.
- **1B.2 complete** — Task 1B.2 expanded draft import passes typecheck, build and 130 tests. The expanded draft contains 9 modules, 27 handbook activities, 103 proposed learning objectives, 97 source objective bullet positions, 27 follow-up activities and 27 family participation suggestions. All imported content remains DRAFT; no automatic teacher approval. Teacher verification is pending. See `HANDBOOK_REVIEW.md`.
- **1B.3 in progress** — 1B.3A repaired the mapping architecture: speculative mappings removed, explicit DRAFT classifications for all 103 objectives (12 match, 12 choice, 7 order, 60 teacher-observed, 12 new tool), compatibility metadata and validator separation of activity type/content claims. Teacher review pending. See `ACTIVITY_MAPPING_REPORT.md`.
- **1B.3B complete** — reusable configuration-driven templates (matching, selection, sequencing, guided) with registry, validation, adaptation support and renderer compatibility reporting; 161 engine tests pass. See `ACTIVITY_TEMPLATE_GUIDE.md`.
- **1B.3 pending** — map the separate built-in activity list to objectives.
- **1B.4 in progress** — offline review form ready (TEACHER_REVIEW.md) — validate mappings with teachers. The parent task stays open until acceptance criteria are met.
- **7B planned** — dedicated Malayalam practice mode with separate history.
- **8B planned** — first complete Malayalam activity, Maniyan’s Journey.

**Goal:** give every activity a curriculum module (1–9) and a specific
learning objective, with support for multiple activities per objective.

- Define the 9 curriculum modules and an objective catalogue (ids, title EN,
  title ML, module, description, observable criteria) in
  `src/learning-engine/curriculum/catalogue.ts` (static TS data — no DB table
  needed unless teacher editing is required; provide lookups). Reuse the
  `LearningObjective` / `CURRICULUM_MODULES` types from Task 1.
- Map all 28 built-in activities to modules + objectives (e.g. colour
  identify → Mathematical/Environmental/Early concepts as appropriate per
  school curriculum input; keep mapping in one editable catalogue file and
  label it as requiring school confirmation).
- Add optional `learning_objective_id` and `curriculum_module` fields to
  activity configs/metadata (backward compatible: fall back to a catalogue
  lookup by activity id; teacher-created activities without objective are
  flagged "objective not set", not blocked).
- Teacher UI: show objective/module on Activity Library cards, allow setting it
  when creating/editing an activity (small form fields beside the JSON editor).
- Add types (no `any`), using existing `ObjectiveId` / `CurriculumModuleId`.
- **Depends on:** Task 0, Task 1.
- **Acceptance:** every built-in activity resolves to a module + objective;
  existing activities render unchanged; typecheck/build pass.
- **Likely files:** `src/learning-engine/curriculum/catalogue.ts`,
  `src/types/index.ts`, `src/pages/teacher/ActivityLibraryPage.tsx`,
  `src/pages/student/ActivityRunnerPage.tsx` (display only), maybe
  `electron/lib/db.ts`/`src/web/backend.ts` only if a column is added.

---

## Task 2B — Adaptive data schema, DB methods & API parity (PENDING — originally planned as Task 2)

> Superseded by executed Task 5 for the implemented adaptive schema,
> repository and IPC/preload/web parity; see Task 5 below and Section G of
> `DATA_DICTIONARY.md`.

**Goal:** persistent, additive storage for adaptive data through the existing
`DB`/`window.manovikas` architecture.

- Add `CREATE TABLE IF NOT EXISTS` statements in `DB.migrate()` for:
  `student_learning_profiles`, `student_preferences`, `interaction_events`,
  `presented_stimuli`, `performance_records`, `student_baselines`,
  `adaptation_decisions` (exact fields in `DATA_DICTIONARY.md`).
- Add small `DB` methods (insert/query/list; parameterised SQL only) with
  typed payloads; keep existing methods untouched.
- Add `adaptive.*` namespace to `electron/preload.ts` (`ManovikasAPI`),
  `electron/main.ts` IPC handlers, and `src/web/backend.ts` mirror.
- Extend/reuse the shared TS types under `src/learning-engine/types/` and
  barrel `src/learning-engine/index.ts` (created in Task 1); re-export any
  renderer-facing types from `src/types/index.ts` if needed.
- Add configurable threshold defaults (e.g. `adaptiveRuleSettings`) in the
  existing `settings` key/value mechanism or a dedicated config module;
  `RuleConfig.ts` already holds the typed defaults from Task 1.
- **Depends on:** Task 0, Task 1, Task 1B for objective ids.
- **Acceptance:** tables created on fresh and existing DBs without data loss;
  CRUD works identically in Electron and browser; existing flows unaffected;
  typecheck (renderer + electron) and build pass.
- **Likely files:** `electron/lib/db.ts`, `electron/preload.ts`,
  `electron/main.ts`, `src/web/backend.ts`,
  `src/learning-engine/types/*.ts`, `src/learning-engine/index.ts`,
  `src/types/index.ts`, `src/types/global.d.ts` (no change expected).

---

## Task 3B — Event persistence & runner event capture (COMPLETE)

See RUNNER_CAPTURE.md. The existing stimulus_events table serves the planned presented_stimuli role.

> Persists the in-memory Task 2 interaction tracking layer (`InteractionTracker`,
> `EventBuffer`, `PerformanceTracker`) and Task 3 stimulus tracking layer
> (`StimulusTracker`, `AudioTracker`, `PresentationTracker`, config changes and
> associations) instead of introducing a second event model. Task 3 itself is
> complete as the in-memory educational stimulus tracking layer.

**Goal:** append-only, privacy-safe event and stimulus capture with persistence.

- Implement `interaction_events`, `presented_stimuli` and persistence mapping
  for Task 3 visual/audio records, configuration changes and associations in
  `src/learning-engine/events/` with a small service API
  (`recordInteraction(event)`, `recordStimulus(record)`, list/query by
  student/assessment/level), persisting `TrackedInteractionEvent` →
  `toInteractionEvent()` output and `VisualStimulusRecord` /
  `AudioStimulusRecord` / `PresentationConfigChange` /
  `StimulusInteractionAssociation` through the Task 2B DB methods.
- Event catalogue (typed union): `LEVEL_PRESENTED`,
  `INSTRUCTION_NARRATED`, `INSTRUCTION_REPLAYED`, `ASSISTANCE_REQUESTED`
  (help/listen/repeat), `ATTEMPT_STARTED`, `ATTEMPT_COMPLETED`, `PAUSED`,
  `RESUMED`, `STOPPED`, `SKIPPED`, `ROUND_RESET`, `MUSIC_TOGGLED`,
  `OBSERVATION_ADDED`, `TEACHER_OVERRIDE`, `ASSESSMENT_COMPLETED`;
  renderer-level optional events (`OPTION_SELECTED`, `PAIR_SELECTED`,
  `ITEM_PLACED`, `TEXT_ENTERED`, `COLOUR_PICKED`, `CANVAS_STROKE_STARTED`).
- Never store raw keystroke streams or unnecessary personal data; store
  structured `payload_json`, timestamps (ISO), objective id, effective config
  hash, attempt id when available.
- Wire capture into `ActivityRunnerPage` lifecycle (existing hooks only;
  do not alter scoring/auto-advance behaviour), `ActivityRenderer` optional
  `onInteractionEvent` prop for mode-specific events, and Task 3 presentation
  lifecycle calls around rendering/audio without changing existing
  audio/narration playback behaviour.
- Buffer/queue writes so UI is never blocked; failures are logged, not thrown
  into the child's session.
- **Depends on:** Task 2, Task 2B, Task 3.
- **Acceptance:** a synthetic session produces the expected event/stimulus
  sequence; stop/pause/mute actions are recorded; no existing behaviour or
  scoring changes; no console errors.
- **Likely files:** `src/learning-engine/events/*.ts`,
  `src/pages/student/ActivityRunnerPage.tsx`,
  `src/components/activities/ActivityRenderer.tsx` (additive prop only).

---

## Task 4B — Student preference & accessibility profile (COMPLETE)

See LEARNING_PROFILE.md for the implementation and checks.

**Goal:** structured, teacher-maintained individual profile (no assumptions).

- Implement profile/preferences storage (Task 2B tables) and service:
  communication mode (verbal / aided / non-verbal / unspecified),
  instruction language preference (default Malayalam), narration preference,
  preferred colours/sounds/pictures/reinforcers, music/sound tolerance,
  motion preference, input/motor supports (large targets, single-tap
  alternative), prompt/repetition preference, teacher notes.
- UI: "Learning Profile" panel/tab in `StudentProfilePage` (inline form, not a
  redesign), with explicit "not set/unknown" states and clear non-diagnostic
  wording. Observations suggested by rules are always teacher-confirmed before
  becoming preferences.
- Defaults come from global settings, never inferred from demographics/age.
- **Depends on:** Task 2B (Tasks 2 and 3 records available as future
  evidence-based suggestions).
- **Acceptance:** profile persists and reloads per student in both modes;
  students without profiles behave exactly as before; existing student data
  untouched.
- **Likely files:** `src/learning-engine/preferences/*.ts`,
  `src/pages/teacher/StudentProfilePage.tsx`.

---

## Task 5B — Performance records & individual baselines (COMPLETE)

See OBJECTIVE_BASELINES.md. No automatic backfill or live scoring.

**Goal:** objective-level performance evidence and rolling baselines.

- Service that converts recorded attempts/assistance into
  `performance_records` per student × objective × attempt:
  outcome (`correct | incorrect | ungraded | skipped`), assistance level used,
  first-try flag, attempt number on that level, adaptation context
  (decision ids applied).
- `baseline.ts`: rolling-window baseline per student × objective with
  configurable window size (e.g. last 5 graded attempts), minimum sample size
  (e.g. 3), success-rate banding (`emerging / developing / secure`), recency
  weighting (deterministic), and baseline snapshot persistence in
  `student_baselines`.
- Explicit rule: time/duration is stored for reporting only and is **not** an
  input to baseline or ability logic; skips are excluded; ungraded attempts do
  not count as wrong; assistance does not reduce the outcome to failure.
- Backfill helper (idempotent) to compute baselines from existing assessment
  history using synthetic tests only.
- **Depends on:** Tasks 2B, 3, 3B (extends Task 2 `PerformanceTracker`).
- **Acceptance:** unit-testable pure functions; deterministic outputs for
  synthetic fixtures; existing reports unchanged.
- **Likely files:** `src/learning-engine/performance/*.ts`.

---

## Task 6 — Deterministic rule engine core (SUPERSEDED by executed Task 4)

> The deterministic rule-engine core was implemented early as **Task 4**
> (`src/learning-engine/decision/{DecisionEngine,DecisionRules,DecisionPriority,
> DecisionHistory,DecisionRuleConfig,DecisionTypes}.ts`, rules R001–R014,
> priority/conflict resolution, cooldowns, dedupe, approval policy and
> in-memory history). No separate Task 6 implementation is required. Any future
> rule/threshold extensions should extend `decision/DecisionRules.ts` /
> `decision/DecisionRuleConfig.ts` within the relevant later task (Task 7/8)
> rather than creating a second `rules/` engine.

- Original scope (retained for reference): pure, testable rule evaluation with
  priorities and explanations, declarative rule set implementing
  `DECISION_RULES.md` with configurable thresholds (no student-specific
  constants), non-diagnostic teacher-readable reasons.
- **Depends on:** —
- **Status:** superseded by Task 4 (complete 2026-12-21).

---

## Task 7 — Accessibility adjustment catalogue & approved config changes

**Status** — Complete for isolated configuration and rendering. See ADJUSTMENTS.md.

**Goal:** safe, whitelisted transformations of activity configuration.

- `adaptations/catalogue.ts`: named adjustments with action types and allowed
  config transforms, e.g.:
  - `MALAYALAM_FIRST` (default instruction/narration language),
  - `REPEAT_INSTRUCTION` (extra narration replay + persistent Listen button),
  - `REDUCE_OPTIONS` (show fewer options from existing `options`),
  - `INCREASE_TARGET_SIZE` / `SIMPLIFY_GESTURE` (single-tap alternative for
    right-click/double-click practice, larger hit areas),
  - `VISUAL_DEMONSTRATION` (show example/ghost cue before attempt),
  - `CHUNK_TASK` (fewer pairs/items per round),
  - `REDUCE_DISTRACTIONS` (calm mode: lower motion, music off),
  - `PROVIDE_EXTRA_TIME_OR_NO_TIMER` (hide/count-up timer, no time pressure).
- `applyConfig.ts`: pure function `applyAdaptations(baseConfig, actions)`
  returning a new effective config + diff; **allow-list only**, never mutates
  base activity config, never changes `answer`/scoring keys, never removes
  options needed to preserve the learning objective unless the rule explicitly
  selects a scaffolded variant.
- Each adaptation records whether teacher approval is required
  (formal assessment: difficulty-changing ones require approval; accessibility
  supports can auto-apply if teacher enabled them in profile/settings).
- Update `ActivityRenderer` to honour the new effective-config flags
  (additive, optional props/config keys; default behaviour identical); map the
  Task 4 `PresentationSettings`/`ConfigurationChange` variables
  (`targetSize`, `dragMode`, `instructionSupport`, `practiceMode`,
  `difficultyLevel`, `answerCues`, `audioOutput`) to whitelisted activity
  transforms without touching `answer`/scoring keys.
- **Depends on:** Tasks 1, 4.
- **Acceptance:** with no adaptations, rendered output and scoring are
  byte-for-byte equivalent to current behaviour; synthetic tests for each
  transform; accessibility flags never alter `is_correct` computation.
- **Likely files:** `src/learning-engine/adaptations/*.ts`,
  `src/components/activities/ActivityRenderer.tsx`.

---

## Task 8 — Runner integration, decision log & teacher intervention

**Status** — Complete. See LIVE_RUNNER.md.

**Goal:** run the engine inside the live session with teacher control.

- Before each level: assemble `RuleInput`, call rule engine, persist
  `adaptation_decisions`, auto-apply only approved/auto-eligible actions,
  compute `effectiveQuestion` for `ActivityRenderer`, record presented
  stimuli (narration language, prompt, options shown, aids enabled).
- Teacher drawer: show active adaptations + next recommendation with
  **Approve / Reject / Override**; manual overrides logged with
  `teacher_id`, timestamp, reason; always available pause/skip/stop/finish.
- After attempt/level completion: write performance records, refresh
  baseline, show nothing child-facing that labels ability; keep existing
  celebration/auto-advance/scoring logic untouched.
- Respect stop/pause/mute: no narration/advance/adaptation prompts while
  paused; mute suppresses audio-related adaptations; student "Listen again"
  requests are assistance events, never negative signals.
- Per-session adaptation limits and cooldowns from thresholds.
- **Depends on:** Tasks 3B, 4, 4B, 5, 7.
- **Acceptance:** end-to-end synthetic session in browser mode via headless
  test: decisions logged, effective config applied, teacher override wins,
  skipped ≠ incorrect, original scoring unchanged, no console errors.
- **Likely files:** `src/pages/student/ActivityRunnerPage.tsx`,
  `src/learning-engine/services/*.ts`, `src/components/activities/ActivityRenderer.tsx`,
  maybe `src/pages/teacher/StudentProfilePage.tsx` (recent decisions).

---

## Task 8A — Optional Malayalam replay

**Status** — Complete. See ADAPTIVE_NARRATION.md.

- Pure deterministic `ReplayPolicy` (`src/learning-engine/services/replayPolicy.ts`) with injected clock/scheduler, per-trial key, default off, teacher-only session-local opt-in plus verified `repeatInstructions = yes`, existing 30 s `DEFAULT_DECISION_RULE_CONFIG.inactivity.waitingPeriodMs`, once-per-trial limit, Malayalam/bilingual-only eligibility and all live/visibility/pause/drawer/review/advance/audio guards.
- Backwards-compatible playback confirmation in `src/lib/audio.ts` (`narrateWithResult`, `canSpeakMalayalam`, `isNarrating`); completion requires clip end or speech `onend`, never a resolved void promise; safety timeout is unconfirmed; English is never read through a Malayalam voice.
- `LivePlan.repeatVerified`; `RunnerCapture.autoReplay`/`interruptAutoReplay` records only an AUDIO stimulus with `source: AUTO_REPLAY`, `instruction-replay-ml`, `INSTRUCTION`, language `ml`; no `ASSISTANCE_REQUESTED`, student replay events, negative signals, incorrect answers or invented completion. Manual replay stays assistance.
- `ActivityRunnerPage`: Teacher tools switch initially off and not persisted; large accessible **നിർത്തുക** stop control (resets session opt-in, blocks current trial); retains manual **വീണ്ടും കേൾക്കുക**; cancels pending/automatic speech on answer activity, manual replay, mute, pause, Teacher tools, review, stop, reset, skip, completion, hidden document/pagehide, navigation/unmount and trial replacement; fresh full wait after drawer closes; StrictMode/stale-callback safe; session opt-in resets on stop/student change/unmount; no rearm after answer/manual replay.
- Tests: `replayPolicy.test.ts` (14), `autoReplayCapture.test.ts` (5), `audioNarration.test.ts` (5); suite 236/236 pass; score/baseline invariance; `verify:all` and both Chromium scenarios pass. No schema change, new dependency, cloud/camera/microphone, new decision engine or curriculum approval.
- No Task 8B/8C/8D or Task 9+ work started.

## Task 9 — Teacher-readable progress information

**Goal:** turn baselines/decisions/events into plain-language progress views.

- `progress/teacherSummary.ts`: pure builders producing:
  objective-level status (emerging/developing/secure with evidence counts),
  assistance patterns (e.g. repeated-instruction trend), preferred
  stimuli/approaches observed, adaptations used and their teacher-rated
  helpfulness, "what to try next" suggestions in non-diagnostic language.
- UI: section/panel in `StudentProfilePage` (and compact block in
  `AssessmentReportView`/DOCX optional via `reportDoc.ts` additive section).
- Explicitly avoid deficit/diagnostic language; state evidence counts and
  "teacher review needed" markers.
- **Depends on:** Tasks 5, 8.
- **Acceptance:** summary renders for students with no data (empty state) and
  with synthetic data; existing report layout intact; DOCX still generates in
  both modes.
- **Likely files:** `src/learning-engine/progress/teacherSummary.ts`,
  `src/pages/teacher/StudentProfilePage.tsx`,
  `src/components/reports/AssessmentReportView.tsx`,
  `electron/lib/reportDoc.ts` (additive only).

---

## Task 10 — Structured local research export

**Goal:** prepare anonymised, structured data for future research (local only).

- Export CSV/JSON (via existing export pattern + browser download) with
  events, stimuli, decisions, performance records, baselines keyed by
  pseudonymous student id; optional de-identification option (strip names).
- No network; explicit teacher/institution consent notice in UI text.
- **Depends on:** Tasks 3B, 5, 8.
- **Acceptance:** export works in Electron and browser mode; schema documented
  in `DATA_DICTIONARY.md`; no external requests.
- **Likely files:** `electron/lib/db.ts` (query helper),
  `electron/main.ts`, `electron/preload.ts`, `src/web/backend.ts`,
  `src/pages/teacher/SettingsPage.tsx` or `ReportsPage.tsx`.

---

## Task 11 — Automated tests with synthetic fixtures & regression checks

**Goal:** protect behaviour and rules.

- Add lightweight test script(s) runnable with Node/Vite tooling already
  present (no heavy new deps unless justified) covering: chunk of pure modules
  (objectives lookup, rule engine, baseline, applyConfig, teacher summary),
  DB migration smoke on a temporary DB, and browser-mode smoke via existing
  Playwright setup where practical.
- Synthetic students/data only (e.g. "Test Child A", "Test Child B"); never
  real student data.
- Regression: existing flow (login → student → assessment → attempts →
  report DOCX/CSV) still passes; typecheck renderer + electron; `vite build`.
- **Depends on:** Tasks 1B–10 (can be added incrementally alongside each).
- **Acceptance:** documented test command; all tests green.
- **Likely files:** `scripts/` or `src/learning-engine/**/*.test.ts`,
  documentation updates.

---

## Task 12 — Documentation, threshold review & handoff

- Update all `docs/adaptive-engine/` files (data dictionary for any new
  fields, rules/thresholds actually implemented, progress).
- Walk through a synthetic demo flow; confirm privacy/educational rules
  checklist item by item.
- Update `PROJECT_STATE.md` and run `npm run rag:vectorize`.
- **Depends on:** Tasks 1B–11.
- **Acceptance:** docs consistent with code; handoff index regenerated.

---

## Dependency summary

```
T0 ─▶ T1 ─┬▶ T2 (interaction tracking) ─▶ T3 (stimulus tracking) ─────────────┐
          ├▶ T4 (decision engine, complete) ─────────────────────────────────┤
          └▶ T1B ─▶ T2B (schema) ─┬▶ T3B (persistence + runner capture) ─▶ T5 ┤
                                  └▶ T4B ─────────────────────────────────────┴▶ T7 ─▶ T8 ─▶ T9 ─▶ T10 ─▶ T11 ─▶ T12
```

(Arrows mean "precedes"; Task 4 (decision engine) was executed early after
Task 3 and is independent of DB persistence; Task 4B is the originally planned
student preference & accessibility profile. Task 6 (originally "Deterministic
rule engine core") is superseded by executed Task 4. Task 1B is the curriculum
taxonomy/activity metadata work moved from the original Task 1 slot after the
foundational architecture task. Task 2 is the in-memory interaction tracking
layer (completed 2026-12-21). Task 3 is the in-memory educational stimulus
tracking layer (completed 2026-12-21). The originally planned Task 2 (DB
schema/API parity) is now Task 2B; the originally planned Task 3 (event
persistence + runner capture, persisting Task 2 interactions and Task 3
stimuli/config changes/associations) is now Task 3B.)

## Out of scope for Phase 1 (do not start)

- Machine learning / statistical models / LLM-based adaptation.
- Camera or sensor tracking.
- Python backend.
- External AI APIs or any network data transfer.
- Rewriting assessment scoring or the interface.
- Deleting or migrating away existing student data.

## Historical Task 1B.3 snapshot, superseded by 1B.3A

The following counts are obsolete. Use ACTIVITY_MAPPING_REPORT.md for current coverage.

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

## Task 8B — Offline camera observation (implemented 2026-12-23)

Implemented under `src/learning-engine/vision/` (core engine + browser
adapters), with the `@mediapipe/tasks-vision` dependency, local model
`public/models/face_landmarker.task` and local Wasm `public/wasm/`. Aggregate
observations persist to the additive `vision_observations` table through
consent-gated repository methods and IPC. Details and limitations in
`docs/adaptive-engine/CAMERA_OBSERVATION.md`. Live MediaPipe frame wiring and
a dedicated Web Worker remain manual/unwired.

### Task 8B.1 completion note (2026-12-23)

The live pipeline is now wired end to end: `frameCapture.ts` → `LiveCameraSession.ts` → dedicated Web Worker (`visionWorker.ts` + `WorkerLandmarker.ts`) → aggregation/association → consent-gated repository, with `useCameraObservation.ts` integrating the lifecycle into `ActivityRunnerPage.tsx` (optional, off by default, consent + explicit activation, pause/stop/cleanup, late-permission handling) and stimulus timestamps synced via `stimulusSync.ts`. The teacher Settings Camera observation panel shows all Phase 7 diagnostics and start/stop controls. Automated coverage: 298 engine tests including full-pipeline and resilience/offline/non-interference tests; typecheck, build, `verify:all`, and Chromium smoke scenarios pass. Physical macOS camera verification remains manual and is listed in `docs/adaptive-engine/CAMERA_OBSERVATION.md`.

