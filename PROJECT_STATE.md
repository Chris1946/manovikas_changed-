# Current release · Classroom and administration

Start with [README](README.md) for migration and first-time account setup. Teacher access is separate from admin. Camera permissions, research, model data, audio analysis and backups are now under admin. [Read the data specification](docs/adaptive-engine/ADMIN_MODEL_DATA.md). Classroom additions include the activity builder, everyday practice, teacher voice attachments, help and real-world observations. All sections below are historical. Earlier demo credentials and menu instructions have been superseded.

# Studio update · supervised testing only

Use fictional learners. The existing demo login uses a shared default and stores passwords in plain text. Address authentication and access controls before real student use. This source update contains no database.

- From Start Learning, open Free painting. Choose a blank page or a picture, pick a colour and draw or fill. Undo restores the previous image. Press PNG before closing to keep a standalone copy. Free painting has no student record. In an assessment, Drawing and Colouring wait for a canvas action and Done. The saved picture is ungraded.
- In Curriculum select a lesson and use the Malayalam listen controls for goals, steps, individual objectives and follow-up. Lessons use the local system voice or the bundled synthetic fallback when narration is enabled. Replaying in interactive practice now uses adaptive replay logic. Check pronunciation and volume on the target system. The fallback uses [espeak-ng 1.0.2](https://github.com/ianmarmour/espeak-ng.js) installed by npm, shipped in dist/ml with its GPL-3.0-or-later licence. Review distribution obligations before sharing packaged builds.
- In Settings → Camera observation select a student with documented permission. Test camera checks both the live picture and local model for up to 30 seconds. Stop test releases the device. The test saves nothing. Lesson preview has no camera. In a student session check the status or retry after correcting device access. On Mac check Privacy & Security → Camera for Electron in development or the installed app, then quit and reopen. Test grant, denial, withdrawal and device release on target hardware. No microphone or video recording. Observation summaries never drive grading.
- Run npm run verify:all. Serve dist locally on port 5189 and run python3 scripts/test-studio.py with Playwright and Chromium. This checks non-silent generated audio, denied permission, a synthetic stream through the real model, shutdown, artwork export and both assessment flows. This cannot verify hardware, speech quality or classroom outcomes.

Earlier milestone notes below describe their respective builds.

# Task 10 · Teacher analytics and research dashboard

Open Learning Insights and select one student. Practice, Skills, Assessments and Research use separate views. See the [teacher walkthrough](docs/adaptive-engine/TEACHER_INSIGHTS.md) for setup, data limits, permissions and tests. Earlier project notes follow.

# Task 9 · Interactive learning

All 27 lessons now open with an interactive stage before the earlier questions. Open Start Learning → select a lesson → Preview lesson. See [the activity guide](docs/adaptive-engine/INTERACTIVE_LESSONS.md) for controls, examples and limits. The earlier notes below give background.

# Adaptive practice update · 8D and 8E

Open Start Learning for adaptive retries, slower local replay, modelled responses and teacher-reviewed lesson suggestions. [Walkthrough, rules and limitations](docs/adaptive-engine/PRACTICE_SUPPORT.md). Historical milestone notes below describe prior versions.

# Current release · Manovikas Learning

Read [the handover](HANDOVER.md) first. The older milestone notes below are historical.

Start Learning at /learn opens 27 draft practice lessons. HANDBOOK_PRACTICE sessions store entries in resumeState with step, result, time, assisted and elapsed ms. PRACTICE_RESPONSE and TEACHER_OBSERVATION events keep quiz attempts separate from adult observations. Practice never approves a mapping. The lesson player uses src/learning-engine/curriculum/practice.ts and handbook.json.

The student camera hook now starts automatically only with an active per-student grant in supported live sessions. Stop is available during a run. Preview has no capture. Continuous windows in vision_observations include unavailable periods. The continuous-v1-multiple version marks windows without retained pose because multiple people were detected. Deletion triggers remove summaries with their student or session. Physical verification is pending.

---

## Current build · 8C.1

The Focus interface and updated scoring persistence are merged with the uploaded audio work. Open teacher Settings → Audio and Voice Analysis. See docs/adaptive-engine/AUDIO_ANALYSIS.md for data definitions, tests and limits. Browser analysis covered all 72 bundled MP3s. The audio feature does not change grading or voice selection. Task 8D has not started. Earlier progress reports below are historical.

# Manovikas — Project State & Handoff

> **Read this first.** This file is the single source of truth for where work
> stopped. It is imported into the app's on-device RAG index (`project:state`)
> and can be retrieved by asking Smart Search: *"What is the current project
> state?"* Keep it updated at the end of every work session.

- **Last updated:** 2026-12-23
- **Repo:** `/Users/chris/Documents/manovikasSRP/Manovikas`
- **Stack:** Electron 35 + Vite 6 + React 19 + TypeScript + sql.js (SQLite/WASM)
- **Product:** offline-first, child-friendly learning & individual assessment app
  for Manovikas Special School, Sasthamcotta (English + Malayalam).
- **Default login:** `teacher` / `manovikas`

---

## 1. Where we stopped (current status)

**Task 8B.3 complete (2026-12-23): application quality audit and critical interaction repair.** All 28 built-in activities across 8 categories and all 18 renderer modes were audited end-to-end, with Chromium regression covering 30 question instances (28 built-ins + multi-select and strict-assessment item configs). New pure modules `src/lib/activityValidation.ts` and `src/lib/questionLifecycle.ts` define statuses (`CORRECT`, `INCORRECT`, `PARTIALLY_CORRECT`, `UNANSWERED`, `SKIPPED`, `INVALID_CONFIGURATION`, `PENDING_TEACHER_REVIEW`), feedback policy, missing-key handling and guarded question transitions. Incorrect/partial learning answers now show gentle inline corrective feedback (and `നമുക്ക് ഒരുമിച്ച് ചെയ്യാം` after repeated difficulty), keep the question visible, persist each retry as its own attempt row and never auto-advance; correct answers show positive feedback and only then advance. Teacher-observed/creative activities stay `PENDING_TEACHER_REVIEW`; missing keys become `INVALID_CONFIGURATION` (choice/match/order/group) or teacher review (text). Assessment configs can withhold feedback/retry without changing truthful grading. Fixed DB `completeAttempt` tri-state, question-set item config/instruction overrides, CSV/report/docx result labels, multi-attempt adaptive evidence verification, pause/resume auto-advance handling, `tapPractice` single-tap evaluation and the blocking celebration overlay. Verification: `npm run typecheck`, `npm run test:engine` 320/320 (22 new), `npm run build`, `npm run verify:all`, `scripts/test-live-runner.py` (3 scenarios), `scripts/test-activity-quality.py` (30 questions / 31 checkpoints, 44 persisted attempt rows verified) all pass. Historical legacy data was not modified; remediation risks are documented in `docs/adaptive-engine/UI_QUALITY_AUDIT.md`. Stopped after Task 8B.3; Task 8C not started, no commit or push.

**Focus student UI + offline Meera/Arjun voice packs integrated (2026-12-23).** The downloaded student redesign is merged into this project without replacing Task 7/8/8A logic. Added 36 offline Malayalam MP3s under `public/audio/meera/` and 36 under `public/audio/arjun/`, `src/lib/voiceLines.json` (36 original-to-spoken entries), `src/pages/student/Focus.tsx` + `focus.css`, `scripts/focus/*`, generated `Manovikas-Preview.html`, and `npm run preview:focus`. Fresh settings now default to Malayalam (`language: 'ml'`, `narrationLanguage: 'ml'`) with music/SFX off; stored preferences and teacher recordings in `public/audio/rounds/` are preserved. Teacher Settings adds **Malayalam voice** (Meera/Arjun) and **Speaking pace** (0.85–1.1×), persisted as optional `mlSpeaker`/`mlRate`; `AppContext` syncs them to `audio.setMalayalam`. `narrateWithResult` keeps its Task 8A result/cancellation API and timeout-must-return-false semantics, checks a teacher custom `_ml.mp3` first, then the bundled pack keyed by original Malayalam text, then existing system speech. Student mute, pause, navigation and teacher narration opt-outs cancel bundled clips as well as speech. The Focus welcome waits for Start; completion reveals the teacher/report actions; the runner keeps one replay control (`വീണ്ടും കേൾക്കാം` / `Listen again`), the Task 8A **നിർത്തുക** stop control and all teacher drawer controls. No database schema change, dependency change, scoring/lifecycle change, network call, camera or microphone use. `npm run typecheck`, `test:engine` (236/236), `build`, `verify:all`, `preview:focus`, standalone preview offline smoke checks and all three Chromium scenarios pass (Task 8, Task 8A, Focus voice integration). Native macOS audio/pronunciation and the executable Electron shell were not manually verified. Stop after integration; no commit or push.

Task 8A complete. Optional automatic Malayalam instruction replay is implemented and off by default. It requires both a teacher-only session-local switch in Teacher tools and a teacher-verified `repeatInstructions = yes` profile, waits the existing 30-second inactivity threshold after confirmed original narration, plays at most once per trial, uses only local Malayalam/bilingual narration, cancels on all listed actions, shows a large **നിർത്തുക** stop control while waiting/playing, retains manual **വീണ്ടും കേൾക്കുക**, and records only an AUDIO stimulus with `source: AUTO_REPLAY` (never assistance, negative signals, incorrect answers or invented completion). Manual replay remains assistance; answers, scores, performance records and baselines are unchanged. 236 engine tests pass (212 + 24 new) and both Chromium scenarios pass (Task 8 live runner and Task 8A opt-in/cancellation/manual replay). No schema change, new dependency, cloud/mic/camera or curriculum approval. Curriculum approval remains pending. See docs/adaptive-engine/ADAPTIVE_NARRATION.md and LIVE_RUNNER.md.

Task 8 complete. Live decision logging, profile supports and teacher controls are connected. 212 engine tests and a five-level Chromium session passed (preserved and still passing). See docs/adaptive-engine/LIVE_RUNNER.md.

Task 7 complete. The adjustment catalogue and renderer preview are ready. 205 engine tests passed. Task 8 has since connected the runner. Curriculum verification remains pending.

Task 5B complete. The performance service and synthetic demo are ready. 189 engine tests pass. No live curriculum scoring. See docs/adaptive-engine/OBJECTIVE_BASELINES.md.

Task 4B complete. Teachers can save Learning Profile choices. 177 engine tests pass. See docs/adaptive-engine/LEARNING_PROFILE.md. Teacher curriculum review continues.

Task 3B complete. Local event capture is live. 170 engine tests pass. See docs/adaptive-engine/RUNNER_CAPTURE.md. 

Task 1B.4 review form prepared. Staff feedback pending. See docs/adaptive-engine/TEACHER_REVIEW.md. The review milestone passed 165 tests. No automatic approval.

Task 1B.1 complete. Numeric modules, Malayalam titles, 27 draft skill categories and authoring registry validated. Task 1B.2 expanded draft import passes typecheck, build and 130 tests: 9 modules, 27 handbook activities, 103 proposed learning objectives, 97 source objective bullet positions, 27 follow-up activities and 27 family participation suggestions. Existing objective ids are preserved; all imported content remains DRAFT; no automatic teacher approval. Task 1B.3 mapping architecture repaired in Task 1B.3A: the speculative mappings were removed and all 103 objectives now have explicit DRAFT classification recommendations (12 match, 12 choice, 7 order, 60 teacher-observed, 12 new tool) with compatibility metadata for the 28 built-in activities and validator separation of activity-type and curriculum-content claims. No activity mapping is active (0% coverage); teacher verification is pending. Task 1B.3B added reusable activity templates (matching, selection, sequencing, guided) with a registry, configuration validator, adaptation checks and renderer-compatibility reporting; 161 engine tests pass. Templates are authoring-only and never auto-published. See HANDBOOK_REVIEW.md and docs/adaptive-engine/ACTIVITY_MAPPING_REPORT.md.

**Status: browser port complete and verified; on-device RAG pipeline implemented
and wired into the UI; adaptive learning engine Phase 1 Tasks 1–5 complete
(Task 1 foundation, Task 2 in-memory interaction tracking layer, Task 3 in-memory
educational stimulus tracking layer, Task 4 in-memory deterministic decision
engine, Task 5 adaptive persistence integration & research export) —
`src/learning-engine/` (typed domain contracts, session/trial lifecycle,
Pointer Events tracking, event buffer, performance tracker, optional React
hook, visual/audio stimulus trackers, presentation lifecycle/config
changes/non-causal associations, deterministic rules R001–R014, priority/
conflict resolution, approval policy, in-memory decision history, adaptive
DB persistence in `electron/lib/adaptiveRepository.ts`; 125 passing unit
tests); runner capture live, decision integration live (Task 8), optional adaptive Malayalam replay live (Task 8A).**
Project docs + code vectorised into a portable index for handoff; Task 8A is complete and the next adaptive engineering task is Task 9 (teacher review continues separately); same-scope event persistence and runner capture is Task 3B; remaining browser/RAG items are optional polish (§6).

Done and tested in a real (headless Chromium) browser:

1. The Electron-only app now runs in a normal browser at `http://localhost:5173/`
   with a full drop-in backend for `window.manovikas`.
2. Database persists across reloads (IndexedDB) — verified.
3. Login, students, assessments, attempts, observations, reports (DOCX/CSV)
   all work in the browser — verified end to end.
4. RAG pipeline: chunking, 384-dim hashed-TF vectorisation, IndexedDB index,
   hybrid retrieval, extractive answers, teacher notes, and automatic indexing
   of activities / question sets / text materials / this project-state file.
5. New teacher page **Smart Search** (`/#/smart-search`) exposes the RAG
   pipeline with stats, answer + citations, retrieved context, note management
   and re-index button. Verified in the browser: 32 documents / 61 chunks after
   sync (28 activities, 2 question sets, 1 project doc, notes), teacher note
   added via UI is retrieved immediately, answers cite sources, index survives
   reload, zero console errors.
6. **Vectorised handoff for any LLM:** `npm run rag:vectorize` writes
   `rag/vector-index.json` (all key project docs + this file → chunks + 384-dim
   vectors) and `rag/README.md` (schema + how to query). Re-run after editing
   this file or the code.
7. **Adaptive learning engine foundation (Phase 1 Task 1):** new pure-TS module
   `src/learning-engine/` with strongly typed contracts (student preferences,
   communication method + accessibility accommodations separated from
   assistance types, sessions, trials, interaction events, stimuli,
   performance, adaptation decisions, curriculum objectives), configurable rule
   config types/defaults, and validated session/trial lifecycle
   (`startSession`, `startTrial`, `completeTrial`, `pauseSession`,
   `resumeSession`, `endSession`, `cancelSession`) with unique IDs. No UI, DB,
   tracking or decision rules.
8. **Adaptive learning engine interaction tracking (Phase 1 Task 2):** added
   `tracking/` under `src/learning-engine/`:
   - `types/TrackingEvent.ts` — 18 tracking event types (extending Task 1
     `INTERACTION_EVENT_TYPES`), `InputMethod` (mouse/touch/stylus),
     `TrackedInteractionEvent` (event/session/trial/activity/objective ids,
     UTC timestamp, elapsed time, pointer/target geometry normalized to
     activity bounds, response latency, attempt number, assistance, outcome)
     and `toInteractionEvent()` mapping to Task 1 `InteractionEvent`.
   - `config/TrackingConfig.ts` — configurable buffer size (500), duplicate
     window (1000 ms), drag threshold (8 px), target attribute
     (`data-target-id`), id prefix.
   - `tracking/InteractionTracker.ts` — browser Pointer Events
     (`pointerdown`/`move`/`up`/`cancel`) on an attached surface, `performance.now()`
     durations, UTC ISO storage timestamps, pause-excluded latency, drag
     start/complete/fail, single drag-start per gesture (no pointer-move log),
     duplicate prevention (ids, dedupe keys, duplicate attach, same DOM event),
     listener cleanup, `onEvent`/`subscribe`, `attach`/`detach`/`dispose`.
   - `tracking/EventBuffer.ts` — fixed-capacity FIFO buffer with eviction.
   - `tracking/PerformanceTracker.ts` — Task 1 `PerformanceRecord` creation,
     1-based attempts, assistance state derived from observed tracker events;
     skips never become `INCORRECT`.
   - `react/useInteractionTracker.ts` — optional React adapter (not exported
     from the pure barrel, not wired into activities).
   Unit tests: `npm run test:engine` (37/37 pass at Task 2; now 53 total after
   Task 3; Node test runner + esbuild, synthetic pointer surface/clock). No UI,
   DB persistence, production activity wiring or decision rules. Memory docs:
   `docs/adaptive-engine/` (read `PROGRESS.md` first).
9. **Adaptive learning engine stimulus tracking (Phase 1 Task 3):** added
   in-memory educational stimulus tracking under `src/learning-engine/`:
   - `types/StimulusTracking.ts` — `VisualStimulusRecord` with all 17 requested
     visual fields (`stimulusId`, `sessionId`, `trialId`, `activityId`,
     `presentationTimestamp`, `backgroundColour`, `foregroundColour`,
     `accentColour`, `contrastRatio`, `themeId`, `imageAssetId`,
     `imageRepresentation`, `imageWidth`, `imageHeight`, `imagePosition`,
     `visibleObjectCount`, `targetPosition`, `targetSize`, `layoutType`,
     `animationEnabled`, `animationType`, `textSize`, `language` + context);
     `AudioStimulusRecord` (`audioAssetId`, `audioCategory`, `playbackStart`,
     `playbackEnd`, `playbackDurationMs`, `configuredVolume`, `playbackRate`,
     `replayCount`, `muted`, `interrupted`, `narrationEnabled` + context);
     `PresentationConfigChange`, `PreparedVisualPresentation`,
     `StimulusInteractionAssociation`, strict enums (5 `AUDIO_CATEGORIES`,
     layout/animation/image/narration/SFX names, teacher-only
     `CONFIG_CHANGE_SOURCES`) and structural `AudioPlaybackDriver`.
   - `config/StimulusTrackingConfig.ts` — defaults (buffer 500, `stim`/`cfg`
     prefixes, 60 s association window), neutral visual defaults in existing
     app palette, audio defaults matching `AudioEngine`; validated resolver.
   - `tracking/StimulusTracker.ts` — visual records only at actual
     availability, normalised `#RRGGBB`, WCAG `contrastRatio`, strict
     validation (unknown/experimental rejected), teacher-only visual config
     changes, bounded buffer, subscriptions, disposal.
   - `tracking/AudioTracker.ts` — delegates playback to existing audio service
     through `AudioPlaybackDriver`; actual timing, replay counts, duplicate-id
     rejection, mute/narration suppression (zero duration, excluded from
     associations), interruption/failure/disposal marked interrupted,
     forward-only config changes; no changes to `src/lib/audio.ts` or
     `src/lib/narration.ts` behaviour.
   - `tracking/PresentationTracker.ts` — `prepareVisual` snapshot vs
     `markVisualAvailable` actual availability, `presentVisual`,
     `cancelVisual`, audio delegation/interruption,
     `recordConfigurationChange` append-only log, `associateInteractions`
     (explicit `stimulusId` or same session/trial + availability + window;
     `causalInference: false` always).
   - Additive Task 2 change: optional `stimulusId` on tracked interaction
     events/input and `InteractionTracker.setCurrentStimulusId()`.
   - `integrations/audioNarrationAdapter.ts` — optional non-invasive adapter
     over existing `audio`/narration helpers, not exported from pure barrel.
   - Tests: `__tests__/stimulusTracking.test.ts` (16 tests with simulated
     presentations/audio driver/`TestClock`); total suite 53/53 pass.
   No UI, DB persistence, production activity wiring, scoring changes, network,
   microphone input or webcam tracking. DB persistence + runner/renderer capture
   for Task 2/3 records is renamed **Task 3B**.
10. **Adaptive learning engine deterministic decision engine (Phase 1 Task 4):**
    added in-memory, explainable, rule-based decisions under
    `src/learning-engine/decision/`:
    - `DecisionTypes.ts` — rule ids `R001`–`R014`, `RULE_VERSION = '1.0.0'`,
      recommended actions, `PROPOSED`/`APPLIED`/`REJECTED`/`NO_ACTION`
      statuses, `APPROVED`/`REJECTED` teacher resolutions, adaptation
      variables (`targetSize`, `dragMode`, `instructionSupport`, `practiceMode`,
      `difficultyLevel`, `answerCues`, `audioOutput`) with validated immutable
      change helpers, decision-only control events (`SESSION_STOP_REQUESTED`,
      `AUDIO_MUTED`, `AUDIO_UNMUTED`; Task 2's 18 events unchanged),
      `TrialHistoryEntry`, accessibility overrides, `TeacherOverride`,
      `SensorObservationInput`, `DecisionRecord`.
    - `DecisionPriority.ts` — higher-wins bands: student control 700 >
      privacy/sensory 600 > teacher override 500 > accessibility 400 >
      assistance 300 > learning difficulty 200 > progression 100 > none 0;
      per-rule scores (R002 720, R001 710, R011/R013 610, R014 500, R004 410,
      R005 400, R003 310, R006/R009/R010/R012 300, R007 200, R008 100) with
      ascending rule-id tie-break.
    - `DecisionRuleConfig.ts` (distinct from Task 1 `config/RuleConfig.ts`) —
      configurable validated thresholds/defaults: R004 ≥3 misses in last 5;
      R005 2 consecutive drag failures; R006 3 replays in trial; R007 2
      consecutive countable incorrect; R008 ≥4 independent first-response
      correct in last 5 comparable trials across ≥2 distinct examples;
      R010 30 s inactivity; R012 2 consecutive skips; R003 demonstration after
      2 help requests; R013 opt-in only (default off); default cooldown 60 s
      with 0 for R001/R002/R003/R011/R014. Mandatory high-impact rules
      R005–R009 always require teacher approval and cannot be overridden to
      auto-apply.
    - `DecisionRules.ts` — pure evaluators for R001 BREAK, R002 STOP, R003 HELP,
      R004 TARGET SIZE (never reduces academic difficulty), R005 DRAG
      ACCESSIBILITY (tap-to-select preserving objective), R006 INSTRUCTION
      SUPPORT, R007 LEARNING SUPPORT (excludes skipped/ungraded/missed
      taps/accessibility failures), R008 PROGRESSION (+1 difficulty, teacher
      approval, multiple examples), R009 ASSISTED SUCCESS (guided practice →
      fresh opportunity/reduced cues), R010 INACTIVITY (never marks incorrect),
      R011 AUDIO PREFERENCE (never auto-unmute), R012 SKIPPED ACTIVITIES
      (never penalised), R013 SENSOR OBSERVATIONS (research record only,
      ignored entirely when disabled, no assessment/difficulty effect),
      R014 TEACHER OVERRIDE (approved, in-scope, single-variable; cannot
      enable audio while muted).
    - `DecisionHistory.ts` — append-only in-memory log with separate status
      accessors, fired-evidence dedupe, per-rule cooldown timestamps, teacher
      resolution records without mutating decisions, per-session
      teacher-rejection lookup.
    - `DecisionEngine.ts` — stateful facade with injectable clock/id
      generators: ignores future/unrelated/cross-objective events and records,
      enforces one-adaptation-variable-at-a-time, selects at most one
      configuration-changing candidate (suppressed rules logged `REJECTED` with
      suppression evidence), only `APPLIED` decisions affect
      `effectiveConfiguration`, `PROPOSED` high-impact changes are never
      auto-applied, synthesises `NO_ACTION` with `evaluatedRules`/
      `insufficientDataRules`, supports approve/reject/resolve.
    - Additive Task 1/2 change: optional `PerformanceRecord.responseClassification`
      (`ANSWER`/`MISSED_TAP`/`ACCESSIBILITY_FAILURE`) validated and passed
      through by `PerformanceTracker.recordOutcome()` without changing
      outcome/scoring.
    - Tests: `__tests__/decisionEngine.test.ts` (38 tests) plus one additive
      `responseClassification` test in `performanceTracking.test.ts`; full
      suite **92/92 pass**.
    No UI, DB persistence/schema/API, runner/production activity wiring, scoring
    changes, audio/narration changes, network, external AI/ML, microphone input
    or camera tracking. No `any` in new code. Old "Student preference profile"
    is now Task 4B; old Task 6 rule-engine core is superseded by Task 4.

Task 8A (optional adaptive Malayalam replay) is complete per `docs/adaptive-engine/ADAPTIVE_NARRATION.md` and `IMPLEMENTATION_PLAN.md`. The next adaptive engineering task is Task 9; teacher curriculum review continues separately. Optional browser/RAG polish remains in §6.

---

## 2. What was done in this session

### A. Run the app in a browser (no Electron)

The renderer used to call `window.manovikas`, exposed only by
`electron/preload.ts`. In a browser that object does not exist, so the app
crashed at startup. Fix: a browser backend that mirrors the IPC API.

| File | Change |
| --- | --- |
| `src/web/backend.ts` | **New.** Full browser implementation of the `ManovikasAPI`: sql.js DB persisted to IndexedDB (`manovikas_web`), virtual file store in IndexedDB, materials via file picker, DOCX/CSV generation via `docx` `Packer.toBlob`, downloads instead of `shell.openPath`. |
| `src/main.tsx` | Bootstraps `installWebBackend()` when `window.manovikas` is missing, then renders React. Electron path unchanged. |
| `electron/lib/db.ts` | **Refactor.** No longer imports `fs`/`path`/`Buffer`. Constructor now takes a `DBStorage` (`load`/`save`/`locateFile`), so the same DB class runs in Node and the browser. Added `exportSnapshot()` for backups. |
| `electron/lib/storage.ts` | **New.** `createNodeStorage(file)` — the Electron filesystem-backed `DBStorage`. |
| `electron/main.ts` | Uses `new DB(createNodeStorage(getAppPaths().dbFile))`. |
| `electron/lib/reportDoc.ts` | **New.** Pure `buildAssessmentDoc(data)` (no `fs`), shared by Electron and browser. |
| `electron/lib/report.ts` | Now a thin Node wrapper: build doc → `Packer.toBuffer` → write file. |
| `tsconfig.json` | Added `esModuleInterop` + `allowSyntheticDefaultImports` (needed for `sql.js`/`docx` default imports). |
| `src/vite-env.d.ts` | **New.** `/// <reference types="vite/client" />` for `?url` / `?raw` imports. |
| `package.json` | Added scripts `dev:web` (`vite --open`) and `build:web` (`vite build`). |

Browser-mode behaviour notes:

- Virtual paths are rooted at `/Manovikas_Data/...`.
- Generated reports/exports download to the browser's Downloads folder.
- "Open folder" actions show a toast: browser data lives in IndexedDB, not on disk.
- **Settings → Create Backup** downloads a `.db` snapshot.
- Browser data is per-origin; it is separate from the Electron `userData` folder.

### B. On-device RAG pipeline (`src/lib/rag.ts`)

100% offline, no network calls, works in both browser and Electron renderer.

**Stages**

1. **Ingest** — activities, question sets, text learning materials and teacher
   notes become plain-text documents.
2. **Chunk** — sentence-aware chunks, ~480 chars with ~80 chars overlap
   (`chunkText`).
3. **Vectorise** — 384-dimensional hashed bag-of-words vector per chunk
   (unigrams + bigrams, sublinear TF, L2-normalised, feature hashing).
4. **Store** — docs + vectors in IndexedDB database `manovikas_rag`, store
   `docs` (keyPath `id`). Content hashes skip unchanged documents.
5. **Retrieve** — hybrid score: `0.6 * cosine + 0.32 * query-term coverage +
   exact-phrase bonus + title bonus`, max 2 chunks per document, top-K.
6. **Generate** — default is an offline extractive answer (best matching
   sentences); a custom generator can be plugged in:
   `answerQuestion(query, { generator })`, and `buildRagPrompt()` produces a
   ready-to-use prompt for a local LLM.

**Pure core** (`src/lib/ragCore.ts`, no DOM/IndexedDB imports): `EMBED_DIM`,
`CHUNK_MAX_CHARS`, `CHUNK_OVERLAP_CHARS`, `tokenize`, `embed`, `chunkText`,
`cosineSimilarity`, `contentHash`. Shared by the app and the Node script.

**Public API** (`src/lib/rag.ts`, re-exports the core): `tokenize`, `embed`,
`chunkText`, `indexDocument`, `removeDocument`, `clearIndex`, `listDocuments`,
`getIndexStats`, `search`, `answerQuestion`, `buildRagPrompt`,
`syncAppContent`, `buildChunks`, `contentHash`, types `RagDoc`, `RagDocSummary`,
`RagChunk`, `RagSearchResult`, `RagAnswer`, `RagGenerator`.

**Extractive answer rule:** sentences are scored by query-token coverage plus
a rank bonus; only sentences scoring at least `max(topScore * 0.6, 0.3)` are
used (max 3), so unrelated text from lower-ranked docs does not leak in.

**Portable vector index (handoff for any LLM):** `scripts/vectorize.mjs`
(`npm run rag:vectorize`) bundles `ragCore.ts` with esbuild, reads
`PROJECT_STATE.md`, `package.json`, `vite.config.ts`, `src/**`, `electron/**`,
`scripts/**`, `docs/**`, and writes `rag/vector-index.json`
(schema `manovikas-rag-vector-index/v1`, documents → chunks → text + vector,
plus `summary.state` = all chunks of this file) and `rag/README.md`.
The index is generated, not hand-edited — re-run the script after changes.

**Auto-sync** (`syncAppContent`) indexes:

- every activity (`activity:<id>`) — title, category, instructions (EN + ML),
  flattened config text;
- every question set (`questionset:<id>`) — name, description, rounds, items;
- text learning materials (`material:<id>`) — `.txt/.md/.markdown/.csv/.json/.html/.xml/.log`;
- **this file** (`project:state`) — so any LLM/teacher can retrieve "where we
  stopped". It is re-vectorised automatically whenever this document changes.

Stale auto-generated documents are removed on sync; teacher notes are kept.

**UI:** `src/pages/teacher/SmartSearchPage.tsx` (+ `smart-search.css`), route
`/smart-search`, sidebar entry **Smart Search**. Shows document/chunk counts,
search + answer + citations, retrieved context, note creation/removal, and a
re-index button. It syncs once on mount.

### C. Adaptive learning engine foundation (Task 1)

- **Location:** `src/learning-engine/` — pure TypeScript, no React/DOM/DB/
  Electron imports. Barrel export `src/learning-engine/index.ts`.
- **Core:** `core/LearningEngine.ts` (facade), `core/SessionManager.ts`
  (validated state machine + trial lifecycle, `SessionLifecycleError`,
  `SESSION_STATE_TRANSITIONS`, `isValidSessionTransition`).
- **Types:** `types/Identifiers.ts`, `LearningObjective.ts`,
  `StudentLearningProfile.ts`, `LearningSession.ts`, `ActivityTrial.ts`,
  `InteractionEvent.ts`, `StimulusEvent.ts`, `PerformanceRecord.ts`,
  `AdaptationDecision.ts`.
- **Config:** `config/EngineConfig.ts`, `config/RuleConfig.ts` (threshold
  types/defaults from `DECISION_RULES.md`; no rule logic yet).
- **States/phases/assistance:** `IDLE|STARTING|ACTIVE|PAUSED|COMPLETED|
  CANCELLED`; `DEMONSTRATION|GUIDED_PRACTICE|INDEPENDENT_PRACTICE|
  REAL_WORLD_OBSERVATION`; `NONE|VERBAL_PROMPT|VISUAL_PROMPT|DEMONSTRATION|
  DIRECT_ASSISTANCE`. `CommunicationMethod` and `AccessibilityAccommodation`
  are separate profile types. Session IDs `sess_<uuid>`, trial IDs
  `trial_<uuid>` via existing `uuid`.
- **Tests:** `src/learning-engine/__tests__/sessionLifecycle.test.ts` +
  `scripts/test-learning-engine.mjs` → `npm run test:engine` (esbuild bundles
  TS, Node built-in test runner; synthetic IDs only).
- **Memory/handoff docs:** `docs/adaptive-engine/{PROJECT_CONTEXT,
  ARCHITECTURE,IMPLEMENTATION_PLAN,DATA_DICTIONARY,DECISION_RULES,PROGRESS}.md`.
- **Scope guard:** no UI integration, no database schema/API change, no event
  tracking, no decision rules, no assessment scoring changes.

### D. Adaptive interaction tracking layer (Task 2)

- **Location:** `src/learning-engine/tracking/` (+ `types/TrackingEvent.ts`,
  `config/TrackingConfig.ts`, optional `react/useInteractionTracker.ts`).
  Pure TypeScript core; no React/DOM-runtime/DB/Electron imports. Root barrel
  `src/learning-engine/index.ts` exports the new types/config/tracking classes
  (the React hook is imported directly so the barrel stays pure).
- **Events:** `TRACKING_EVENT_TYPES` (18, all members of the extended Task 1
  `INTERACTION_EVENT_TYPES`): `ACTIVITY_STARTED`, `ACTIVITY_COMPLETED`,
  `TARGET_SELECTED`, `TARGET_MISSED`, `POINTER_DOWN`, `POINTER_UP`,
  `DRAG_STARTED`, `DRAG_COMPLETED`, `DRAG_FAILED`, `ANSWER_SUBMITTED`,
  `INSTRUCTION_REPLAYED`, `HELP_REQUESTED`, `HINT_PROVIDED`,
  `BREAK_REQUESTED`, `ACTIVITY_SKIPPED`, `SESSION_PAUSED`, `SESSION_RESUMED`,
  `TEACHER_INTERVENTION`.
- **`TrackedInteractionEvent`:** `eventId`, `studentId`, `sessionId`, `trialId`,
  `activityId`, `objectiveId`, `timestamp` (UTC ISO-8601), `elapsedTimeMs`,
  `interactionType`, `inputMethod` (`MOUSE`/`TOUCH`/`STYLUS`/`UNKNOWN`),
  `targetId`, `targetWidth`, `targetHeight`, `normalizedPointerX/Y`
  (activity-relative 0–1), `distanceFromTarget` (CSS px), `responseLatencyMs`,
  `attemptNumber`, `assistanceType`, `outcome`, `effectiveConfigHash`.
  `toInteractionEvent()` maps to the Task 1 append-only `InteractionEvent`.
- **`InteractionTracker`:** browser Pointer Events (`pointerdown`/`pointermove`/
  `pointerup`/`pointercancel`) on a `TrackingSurface`; mouse/touch/pen mapped
  to input methods; primary pointer only; target resolution via
  `data-target-id`; drag threshold (default 8 px) emits one `DRAG_STARTED`
  (no pointer-move logging); release target resolved via
  `elementFromPoint`; monotonic `performance.now()` timing (injectable);
  paused intervals excluded from `elapsedTimeMs`/`responseLatencyMs`; events
  ignored while paused; `completeActivity()`/`skipActivity()` allowed from
  paused state; duplicate prevention (event ids, `dedupeKey` within
  `duplicateWindowMs`, duplicate attach, same DOM event object); listeners
  removed on `detach()`/`dispose()`; configurable buffer capacity (default
  500) with `getBufferedEvents()`/`drainEvents()`/`getBufferStats()`;
  `onEvent` + `subscribe()`; no free text/keystrokes/traces accepted.
- **`EventBuffer<T>`:** generic fixed-capacity FIFO buffer with optional
  `onEvict` callback, `toArray`/`peekOldest`/`drain`/`clear`, `size`/`isFull`/
  `evictedCount`.
- **`PerformanceTracker`:** builds Task 1 `PerformanceRecord`s in memory with
  1-based attempt numbers, `isFirstAttempt`, `assistanceType`,
  `assistanceRequested`, `adaptationDecisionIds`, UTC `recordedAt`;
  `beginAttempt()`, `recordOutcome()`, `recordSkip()` (always `SKIPPED`, never
  `INCORRECT`), direct assistance state, and `observe(interactionTracker)` to
  derive help/assistance state from tracked events.
- **React adapter:** `react/useInteractionTracker.ts` creates/disposes the
  tracker, exposes `surfaceRef` for attaching an activity container, can
  start the activity on attach. Not wired into production activities.
- **Config defaults:** `eventBufferSize: 500`, `duplicateWindowMs: 1000`,
  `dragThresholdPx: 8`, `targetAttribute: 'data-target-id'`,
  `eventIdPrefix: 'evt'`.
- **Tests:** `__tests__/interactionTracking.test.ts`,
  `__tests__/performanceTracking.test.ts`, `__tests__/helpers/fakeDom.ts`
  (synthetic pointer surface + deterministic clock, no jsdom) → `npm run
  test:engine` runs all `*.test.ts` files (37 tests at Task 2; 53 total after
  Task 3).
- **Scope guard:** no production activity wiring, no DB persistence/schema/API
  change, no UI integration, no network/AI/ML/camera tracking, no scoring
  changes, no decision rules.

### E. Adaptive educational stimulus tracking layer (Task 3)

- **Location:** `src/learning-engine/tracking/{StimulusTracker,AudioTracker,
  PresentationTracker}.ts`, `types/StimulusTracking.ts`,
  `config/StimulusTrackingConfig.ts`, optional
  `integrations/audioNarrationAdapter.ts` (outside the pure root barrel).
  Root `src/learning-engine/index.ts` exports Task 3 types/config/trackers.
- **Visual records:** all 17 requested fields recorded only when actually
  available (`present()` / `markVisualAvailable()`); `presentationTimestamp`
  is mark-available time; colours normalised `#RRGGBB`; WCAG relative-luminance
  `contrastRatio` (2 dp, descriptive only); strict validation of fields/values
  and rejection of unknown/experimental keys; immutable snapshots; duplicate
  ids rejected.
- **Audio records:** known fields strictly validated; 5 categories
  (`INSTRUCTION`, `NARRATION`, `ANIMAL_SOUND`, `POSITIVE_FEEDBACK`,
  `GENERAL_FEEDBACK`); actual `playbackStart`/`playbackEnd`/monotonic
  `playbackDurationMs`; `replayCount` counts prior accepted requests per
  session+trial+asset; `muted` suppresses all categories and
  `narrationEnabled:false` suppresses instruction/narration only — suppressed
  requests recorded zero-duration without driver calls and
  `isAudioStimulusAvailable() === false`; driver failure/rejection,
  interruption and disposal mark `interrupted: true`; active playback keeps
  start settings. Reuses existing `audio`/narration services non-invasively;
  existing playback behaviour unchanged.
- **Presentation lifecycle & config changes:** `prepareVisual()` snapshots
  configuration without emitting; later config changes never mutate pending or
  emitted records; `recordConfigurationChange()` logs append-only
  `PresentationConfigChange` (`teacherConfigured: true`) only for
  `TEACHER_SETTING`, `ACTIVITY_CONFIGURATION` or
  `TEACHER_APPROVED_ADAPTATION` sources and valid fields; rejects unknown/
  experimental sources/fields/extra keys; same value returns `null`.
- **Associations:** `associateInteractions()` links Task 2
  `TrackedInteractionEvent`s (optional `stimulusId`,
  `InteractionTracker.setCurrentStimulusId()`, included in
  `toInteractionEvent().payload.stimulusId`) only to actually available stimuli
  in the same session+trial: explicit `stimulusId` (no window) or all available
  stimuli within `associationWindowMs` (default 60 s, override validated).
  Suppressed audio and not-yet-available stimuli excluded; `causalInference`
  always `false`; no emotion/attention/ability/colour-or-sound preference
  inference; multiple available stimuli all linked without choosing a cause.
- **Buffers/disposal:** bounded `EventBuffer` (default 500) per tracker,
  subscriptions, stats, drain/clear, idempotent `dispose()` (interrupts active
  audio as interrupted).
- **Tests:** `__tests__/stimulusTracking.test.ts` (16 tests; simulated
  presentations, simulated audio driver, `TestClock`); full suite 53/53 pass.
- **Scope guard:** in memory only; no DB persistence/schema/API change, no
  production activity/runner wiring, no UI integration, no changes to
  `src/lib/audio.ts`/`src/lib/narration.ts`, no scoring changes, no network/
  external AI/ML, no microphone input, no webcam tracking. Persistence + runner
  capture is **Task 3B**.

### F. Adaptive deterministic decision engine (Task 4)

- **Location:** `src/learning-engine/decision/{DecisionTypes,DecisionPriority,
  DecisionRuleConfig,DecisionRules,DecisionHistory,DecisionEngine}.ts`; root
  `src/learning-engine/index.ts` exports all Task 4 modules. Pure TypeScript
  with no React/Electron/DOM/database imports.
- **Rules implemented (R001–R014):** BREAK, STOP, HELP, TARGET SIZE, DRAG
  ACCESSIBILITY, INSTRUCTION SUPPORT, LEARNING SUPPORT, PROGRESSION, ASSISTED
  SUCCESS, INACTIVITY, AUDIO PREFERENCE, SKIPPED ACTIVITIES, SENSOR
  OBSERVATIONS, TEACHER OVERRIDE — full conditions/actions/priorities in
  `docs/adaptive-engine/DECISION_RULES.md` and `DATA_DICTIONARY.md` §F.
- **Priority order (higher wins; tie by ascending rule id):** student
  stop/break controls 700 (R002 720, R001 710) > privacy & sensory preferences
  600 (R011 610, R013 610) > teacher override 500 (R014) > accessibility 400
  (R004 410, R005 400) > assistance 300 (R003 310, R006/R009/R010/R012 300)
  > learning difficulty 200 (R007) > progression 100 (R008) > `NO_ACTION` 0.
- **Policy:** one adaptation variable at a time (immediate student controls
  change none); high-impact rules R005–R009 always `PROPOSED` requiring teacher
  approval (mandatory, config may add more but not remove); `APPLIED` decisions
  alone affect `effectiveConfiguration`; duplicate evidence, per-rule cooldown,
  teacher rejection and scope isolation (future/other session/student/trial/
  objective ignored; no cross-objective mixing) enforced; `NO_ACTION` logs
  evaluated/insufficient-data rule ids; separate proposed/applied/rejected/
  no-action history accessors; resolution records never mutate decisions.
- **Privacy/safety invariants:** no timing/speech/age/movement inference of
  ability or difficulty; skips/missed taps/accessibility failures/ungraded
  outcomes/help requests never counted incorrect; audio never auto-unmuted;
  stop/break suppress overrides and adaptations; R013 sensor observation only
  when explicitly opted in (otherwise ignored and never in evidence) and never
  affects assessment/difficulty.
- **Task 1/2 additive change:** optional
  `PerformanceRecord.responseClassification?: 'ANSWER' | 'MISSED_TAP' |
  'ACCESSIBILITY_FAILURE'`, validated/passed through by
  `PerformanceTracker.recordOutcome()`; R007 excludes missed taps and
  accessibility failures.
- **Tests:** `__tests__/decisionEngine.test.ts` (38 tests) + additive
  `responseClassification` test in `performanceTracking.test.ts` → full suite
  92/92 pass.
- **Scope guard:** in memory only; no DB persistence/schema/API/IPC change, no
  UI/runner/production activity wiring, no scoring or audio/narration changes,
  no network/external AI/ML/microphone/camera tracking.

---

## 3. How to run

```bash
cd /Users/chris/Documents/manovikasSRP/Manovikas
npm install            # once

npm run dev:web        # browser: Vite dev server on http://localhost:5173/ (opens browser)
npm run dev            # Electron dev (Vite + Electron window) — unchanged
npm run typecheck      # renderer + electron TypeScript checks
npm run test:engine    # adaptive learning engine unit tests (Node test runner)
npm run build          # Electron build (tsc electron + vite build)
npm run build:web      # browser production build into dist/
npm run rag:vectorize  # rebuild rag/vector-index.json + rag/README.md (portable handoff index)
```

The dev server started during this session was running at
`http://localhost:5173/` (`npx vite --port 5173 --strictPort`).

**Testing in a browser (Playwright)** used the cached Chromium at
`~/Library/Caches/ms-playwright` and the npx-installed Playwright package.
Verified: login, dashboard, all teacher pages, student/assessment API flow,
DOCX download (`Assessment_Report.docx`), CSV export, reload persistence, zero
console errors.

---

## 4. File map (new/changed this session)

```
Manovikas/
├─ PROJECT_STATE.md                 ← this handoff file (also RAG-indexed)
├─ rag/
│  ├─ vector-index.json             GENERATED portable vector index (82 docs / 1623 chunks)
│  └─ README.md                     GENERATED schema + usage for any LLM
├─ scripts/
│  ├─ vectorize.mjs                 NEW  Node script → rag/ (npm run rag:vectorize)
│  └─ test-learning-engine.mjs      engine unit-test runner (discovers all tests)
├─ docs/adaptive-engine/            Task 0/1/2/3/4 memory docs (context, architecture,
│                                         plan, data dictionary, rules, progress)
├─ package.json                     + dev:web / build:web / rag:vectorize / test:engine scripts
├─ tsconfig.json                    + esModuleInterop
├─ electron/
│  ├─ main.ts                       uses createNodeStorage(...)
│  └─ lib/
│     ├─ db.ts                      platform-neutral DBStorage refactor
│     ├─ storage.ts                 NEW  Node/Electron DB storage
│     ├─ report.ts                  thin Node DOCX writer
│     └─ reportDoc.ts               NEW  pure DOCX builder (shared)
└─ src/
   ├─ main.tsx                      installs web backend when needed
   ├─ vite-env.d.ts                 NEW  vite client types
   ├─ App.tsx                       + /smart-search route
   ├─ components/layout/TeacherLayout.tsx  + Smart Search nav item
   ├─ lib/ragCore.ts                NEW  pure chunking/embedding core (shared)
   ├─ lib/rag.ts                    NEW  RAG pipeline: IndexedDB index, search, sync
   ├─ learning-engine/              pure-TS adaptive engine (Tasks 1–4)
   │  ├─ core/                      LearningEngine, SessionManager
   │  ├─ types/                     profiles, sessions, trials, events, performance,
   │  │                             decisions, objectives, identifiers,
   │  │                             TrackingEvent.ts (Task 2),
   │  │                             StimulusTracking.ts (Task 3)
   │  ├─ config/                    EngineConfig, RuleConfig, TrackingConfig,
   │  │                             StimulusTrackingConfig
   │  ├─ tracking/                  EventBuffer, InteractionTracker,
   │  │                             PerformanceTracker (Task 2); StimulusTracker,
   │  │                             AudioTracker, PresentationTracker (Task 3)
   │  ├─ decision/                  DecisionTypes, DecisionPriority,
   │  │                             DecisionRuleConfig, DecisionRules,
   │  │                             DecisionHistory, DecisionEngine (Task 4)
   │  ├─ integrations/              audioNarrationAdapter.ts (Task 3 optional adapter)
   │  ├─ react/                     useInteractionTracker.ts (optional adapter)
   │  ├─ index.ts
   │  └─ __tests__/                 sessionLifecycle.test.ts,
   │                                interactionTracking.test.ts,
   │                                performanceTracking.test.ts,
   │                                stimulusTracking.test.ts,
   │                                decisionEngine.test.ts (Task 4),
   │                                helpers/fakeDom.ts
   ├─ web/backend.ts                NEW  browser ManovikasAPI
   └─ pages/teacher/
      ├─ SmartSearchPage.tsx        NEW  RAG UI
      └─ smart-search.css           NEW  styles
```

**Focus/voice integration additions (2026-12-23):** `public/audio/meera/*.mp3` and
`public/audio/arjun/*.mp3` (36 each), `public/favicon.svg`,
`src/lib/voiceLines.json`, `src/pages/student/Focus.tsx`,
`src/pages/student/focus.css`, `scripts/focus/{build.mjs,demo.tsx,demo.css}`,
generated `Manovikas-Preview.html`; modified `src/lib/audio.ts`,
`src/state/AppContext.tsx`,
`src/types/index.ts`, `electron/lib/db.ts` (settings defaults only, no schema),
`src/pages/teacher/SettingsPage.tsx`, `src/pages/student/{StudentWelcomePage,ActivityRunnerPage,AssessmentCompletePage}.tsx`,
`src/components/activities/ActivityRenderer.tsx`, `scripts/test-live-runner.py`,
`scripts/adjustment-preview/build.mjs`, `package.json` (`preview:focus`) and
`index.html` (local icon link). Existing `src/pages/student/student.css`,
`src/lib/narration.ts`, `EventStore.ts`, `RunnerCapture.ts`, `LiveSession.ts`
and `public/audio/rounds/README.md` were retained rather than overwritten.

---

## 5. Test status

- `npx tsc --noEmit` — clean.
- `npx tsc -p tsconfig.electron.json --noEmit` — clean.
- `npx vite build` — succeeds; emits `sql-wasm-*.wasm`, `backend-*.js` chunk.
- Browser E2E (Playwright/Chromium): login ✔, create student ✔, create
  assessment (8 questions) ✔, attempt + observation ✔, report data ✔,
  DOCX generation + download ✔, CSV export ✔, IndexedDB persistence across
  reload ✔, all pages render ✔, no console/page errors ✔.
- RAG checks (Playwright + API, all passing):
  - auto-sync → 28 activities + 2 question sets + `project:state` indexed
    (31 docs / 60 chunks; +1 doc per note);
  - `"Which activity practises colours?"` → answer from Colours activities +
    question set, cited sources;
  - `"What is the current project state?"` → `Project State & Handoff` is the
    top source;
  - teacher note added via the Smart Search UI → answer comes from the note,
    source `Calming corner`, survives reload;
  - `npm run rag:vectorize` → regenerated portable index → `rag/vector-index.json`
    (includes adaptive-engine docs + `src/learning-engine/`, Tasks 1–3;
    document/chunk counts in the generated README).
- Adaptive engine (Task 1): `npx tsc --noEmit` clean;
  `npx tsc -p tsconfig.electron.json --noEmit` clean; `npm run test:engine` →
  16/16 tests pass; `npx vite build` succeeds (no UI/DB changes).
- Adaptive interaction tracking (Task 2): `npx tsc --noEmit` clean;
  `npx tsc -p tsconfig.electron.json --noEmit` clean; `npm run test:engine` →
  37/37 tests pass (16 lifecycle + 15 interaction tracking + 6 performance
  tracking); `npx vite build` succeeds (no UI/DB/production-activity changes).
- Adaptive stimulus tracking (Task 3): `npm run typecheck` clean (renderer +
  electron); `npm run test:engine` → 53/53 tests pass (16 lifecycle + 15
  interaction tracking + 6 performance tracking + 16 stimulus tracking);
  `npx vite build` succeeds (no UI/DB/audio-playback/production-activity
  changes).
- Adaptive deterministic decision engine (Task 4): `npm run typecheck` clean
  (renderer + electron); `npm run test:engine` → 92/92 tests pass (53 prior +
  38 decision engine + 1 additive `responseClassification` performance test);
  `npx vite build` succeeds (no UI/DB/audio-playback/scoring/production-activity
  changes).
- Task 7/8/8A (2026-12-22): `npm run typecheck` clean; `npm run test:engine` →
  236/236 pass (212 before 8A + 14 replay-policy + 5 auto-replay capture + 5
  audio-confirmation tests). `npm run verify:all` (typecheck, engine tests,
  build, demo baseline, adjustment preview build) passed. Chromium smoke
  `scripts/test-live-runner.py` passed both the five-level Task 8 scenario and
  the isolated Task 8A scenario (opt-in, drawer cancellation/fresh wait,
  confirmed auto replay, manual replay assistance, stop cancellation/session
  opt-in reset, Malayalam voice-only speech, persisted `AUTO_REPLAY` stimulus).
  The browser scenario stubs only the speech boundary and compresses the 30 s
  timer in its isolated context. Native macOS voice/device audio and local
  clip playback remain manual checks. Vite emits its existing chunk-size
  warning.
- Focus UI + offline voice packs (2026-12-23): `npm run typecheck` clean;
  `npm run test:engine` → 236/236 pass; `npm run build` passed (Vite emits the
  existing chunk-size warning); `npm run verify:all` passed; `npm run
  preview:focus` regenerated `Manovikas-Preview.html`; adjustment preview
  regenerated. `scripts/test-live-runner.py` passed all three Chromium
  scenarios. Scenario 3 (isolated context, synthetic clip/speech stub) verified
  fresh settings, Arjun 0.9× and Meera 1.1× teacher previews, Arjun 0.9× runner
  intro and manual replay, mute, pause cancelling an active bundled clip,
  teacher drawer/auto-replay switch/Skip, Meera 1.1× runner intro, zero
  duplicate system speech, all requests local to the dev server, and saved
  voice/rate preferences across reload. Scenario 1 re-verified teacher
  Approve/Reject/Override/mute/replay/pause/skip and Scenario 2 re-verified
  Task 8A. Both standalone HTML previews loaded from `file://` with external
  network blocked and no errors. Native macOS audible output, pronunciation,
  real audio-device timing, Electron shell and a real teacher MP3 fixture
  remain manual/unverified.
- Task 8B — offline camera observation (2026-12-23): `npm run typecheck`
  clean; `npm run test:engine` → 269/269 pass (236 previous + 33 new
  vision/persistence tests); `npm run build` passed (Vite chunk-size
  warning only); `npm run verify:all` passed. Chromium smoke
  `scripts/test-live-runner.py` unchanged (three scenarios). Vision tests
  use synthetic landmarks and mocked camera streams only. Model asset
  `public/models/face_landmarker.task` (~3.76 MB) and local Wasm files
  `public/wasm/`; dependency `@mediapipe/tasks-vision` ^1.5.0. Live
  MediaPipe frame wiring and a dedicated Web Worker remain manual/unverified.

---

## 6. Next steps (in priority order)

0. **Student Focus UI + offline voice pack integration complete (2026-12-23);
   stop after integration.** The next adaptive engineering task is still
   **Task 9 (teacher-readable progress)** or the next assigned prompt — follow
   `docs/adaptive-engine/IMPLEMENTATION_PLAN.md` + `PROGRESS.md`; read all
   adaptive-engine docs first. Tasks 1–8A plus Focus/voice integration are
   complete (236 engine tests; three Chromium scenarios passing). Task 1B
   curriculum mapping teacher review remains open (all shipped mappings stay
   unapproved). Task 8B/8C/8D and Tasks 9–11 were not started. The old Task 6
   rule-engine core is superseded by Task 4.
1. **Visual QA of Smart Search** with realistic school data (long notes,
   Malayalam text, many activities) and tune chunk size / score weights if
   needed.
2. **PDF material indexing** — currently only text-like files are indexed.
   Add `pdfjs-dist` and extract text in `syncAppContent` for `.pdf` materials
   (keep it lazy-loaded so startup stays fast).
3. **Optional local LLM generator** — pass a `RagGenerator` to
   `answerQuestion` (e.g. a bundled small model or an on-prem server) for
   abstractive answers. The retrieval half is already done and
   `buildRagPrompt` is ready.
4. **Backup/restore of the RAG index** — include `manovikas_rag` documents in
   Settings backup, or add export/import JSON.
5. **Auto-index on change** — trigger `syncAppContent()` after adding a
   material/activity/question set instead of only on Smart Search mount.
6. **Electron smoke test** — `npm run typecheck && npm run build && npm start`
   to confirm the refactored DB storage and report split behave identically.
7. Consider surfacing "Ask" on the student side later (strictly teacher-only
   for now; child-facing UI is unchanged).

---

## 7. Decisions & gotchas (important for the next LLM)

- **Do not break Electron.** Shared modules (`electron/lib/db.ts`,
  `reportDoc.ts`) must stay free of Node-only imports. Node-specific code goes
  in `electron/lib/storage.ts` / `report.ts`.
- **Offline-first is a hard requirement.** No network calls in the app; RAG
  embeddings are computed locally with feature hashing (no model download).
- **sql.js WASM in Vite** is loaded via
  `import sqlWasmUrl from 'sql.js/dist/sql-wasm.wasm?url'` and passed through
  `DBStorage.locateFile`. Keep that pattern for new browser entry points.
- **Two IndexedDB databases:** `manovikas_web` (DB snapshot in `kv`, file blobs
  in `files`) and `manovikas_rag` (documents + vectors in `docs`). Changing
  their shape requires a version bump and `onupgradeneeded` migration.
- **Persistence timing:** DB saves are serialised through a promise chain in
  `src/web/backend.ts`; IndexedDB writes are asynchronous, so avoid relying on
  an immediate read-after-write from a *different* tab.
- **Downloads in browser:** DOCX/CSV go through an `<a download>` click in
  `openPath`; popup blockers are avoided by not using `window.open` for those.
- **Types:** `ManovikasAPI` comes from `electron/preload.ts` (type-only import,
  erased at runtime). Keep the browser backend shape in sync when adding IPC
  methods.
- **The RAG index contains this file.** After changing it, open Smart Search
  (or call `syncAppContent()`) so `project:state` is re-vectorised. The
  in-app index re-hashes documents on sync, so edits are picked up
  automatically.
- **Keep `src/lib/ragCore.ts` dependency-free** (no DOM, no IndexedDB, no app
  imports) — it is bundled by both Vite (app) and `scripts/vectorize.mjs`
  (Node). Change embedding parameters there once; both sides stay in sync.
- **Adaptive engine is pure TS foundation + in-memory tracking/decision only.**
  `src/learning-engine/` root barrel has no React/DOM-runtime/DB/Electron
  imports; keep it platform-neutral and avoid `any`. Task 2/Task 3 trackers,
  Task 4 `DecisionEngine`/`DecisionHistory` and `RuleConfig`/`DecisionRuleConfig`
  thresholds are in memory only — do not add DB calls or UI imports without
  following the next adaptive task in `docs/adaptive-engine/IMPLEMENTATION_PLAN.md`.
  Task 3 `AudioTracker` reuses existing audio/narration services through
  `AudioPlaybackDriver` and the optional `integrations/audioNarrationAdapter.ts`;
  never change `src/lib/audio.ts`/`src/lib/narration.ts` playback behaviour just
  to improve tracking (timestamps are captured around existing service calls).
  Task 4 thresholds live in `decision/DecisionRuleConfig.ts` (Task 1
  `config/RuleConfig.ts` is a separate foundation and not read by the decision
  engine). High-impact rules R005–R009 must always produce `PROPOSED` decisions
  and can never be configured to auto-apply; keep the Task 2 18-event catalogue
  unchanged (stop/mute are decision-only types in `DecisionTypes.ts`). The
  engine is stateless about presentation configuration between calls —
  callers pass the latest effective snapshot in `DecisionInput`, and only
  `APPLIED` decisions modify `effectiveConfiguration`. Update the six memory
  docs after each adaptive task.
- **After editing this file or the code, run `npm run rag:vectorize`** so
  `rag/vector-index.json` (the portable handoff index) is current. It is a
  generated artefact; never hand-edit it.
- **Context-window safety:** if a session is about to run out of tokens, the
  next LLM only needs this file (plus `rag/README.md` and
  `rag/vector-index.json` if it wants semantic search) to resume. Update §1
  ("Where we stopped") before ending a session.

---

## 8. Quick context for a fresh LLM session

**User goal sequence:** (1) run the Electron app in the browser; (2) implement
a RAG pipeline; (3) vectorise everything and keep a handoff so any LLM knows
where work stopped; (4) build the rule-based adaptive learning engine Phase 1
one task at a time (Tasks 0–8A complete, including optional adaptive Malayalam
replay; Task 1B.4 teacher curriculum review continues separately; event
persistence + runner capture renamed Task 3B; student preference profile is
Task 4B); (5) merge the student Focus UI and offline Meera/Arjun voice packs
complete, 2026-12-23.

**State:** browser port + RAG + handoff verified; adaptive foundation through
Task 8A plus Focus UI/offline voice integration complete
(`src/learning-engine/`, 269 unit tests; live runner, teacher controls,
optional automatic Malayalam replay and bundled Meera/Arjun clips working in
Chromium; answers/scores/baselines unchanged; curriculum mappings still
unapproved). Handoff = this file, vectorised in-app as `project:state` and
exported to `rag/vector-index.json` via `npm run rag:vectorize`. Adaptive
memory lives in `docs/adaptive-engine/` (start with `ADAPTIVE_NARRATION.md` and
`LIVE_RUNNER.md`; voice design/attribution in `STUDENT_DESIGN.md`). Start by
reading §1 and `PROGRESS.md`, run
`npm run typecheck && npm run test:engine`, then continue Task 9 or the next
assigned prompt; do not start 8B/8C/8D or Tasks 9+ unless requested.

## Task 8B — offline camera observation • 2026-12-23

Core engine implemented under `src/learning-engine/vision/` (types, config, head pose estimation from MediaPipe face landmarks, movement tracking, observation quality, aggregation, stimulus association, camera manager, MediaPipe Face Landmarker adapter, consent gate). Added the `@mediapipe/tasks-vision` dependency, the local model `public/models/face_landmarker.task` (~3.76 MB) and local Wasm files `public/wasm/`. Aggregate observation persistence added: additive `vision_observations` table in `electron/lib/db.ts`, `AdaptiveRepository.saveVisionObservation/getVisionObservation/listVisionObservations/deleteVisionObservation` (consent-gated by a `CAMERA_OBSERVATION` consent record, dedupe by `dedupeKey`), exposed via Electron IPC and the browser backend; teacher Settings gained a Camera observation panel. Live MediaPipe frame wiring and a dedicated Web Worker are adapter-level/manual. Details: `docs/adaptive-engine/CAMERA_OBSERVATION.md`. No frames/landmarks/embeddings are persisted; no camera/microphone use beyond video; no change to scoring/decisions. Verification: `npm run typecheck`, `npm run test:engine` 269/269 (33 new vision tests), `npm run build`, `npm run verify:all`. See `PROJECT_STATE.md`.

## Task 8B.1 — live camera pipeline integration • 2026-12-23

Phase 1 done: `baseUrl` removed from `tsconfig.json` (alias `@/* -> ./src/*` preserved and probe-verified); TypeScript 5.9.3. Phase 2 verified: `@mediapipe/tasks-vision` 1.5.0, local model `public/models/face_landmarker.task`, local Wasm `public/wasm/`, no CDN references; `file://` asset path resolution added (`assetPaths.ts`). Phase 3–6: `frameCapture.ts` (bounded queue, stale drop, configurable fps), `LiveCameraSession.ts` (activation + consent gate before camera access, one-at-a-time inference, multiple-face suspension, aggregation, stimulus association, consent revalidation before persistence, resource cleanup), `stimulusSync.ts` (ISO `presentedAt` → epoch-ms refs), `visionWorker.ts` + `WorkerLandmarker.ts` (dedicated Web Worker bundled by Vite; worker gets resolved local model/Wasm paths; worker errors map to empty detections), `assetPaths.ts`. Phase 4: `src/pages/student/useCameraObservation.ts` wired into `ActivityRunnerPage.tsx` — optional, off by default, explicit activation, visible camera state/stop control, pause stops capture, resume revalidates consent, completion/unmount/hidden finalize and release resources, duplicate-instance and late-permission guards. Phase 7: Teacher Settings Camera observation panel shows camera availability, permission/consent status, model/worker status, FPS, valid/missing observation counts, multiple-face warning and consent-gated start/stop. Phase 8: 298 engine tests pass (27 new: frame capture, live session, stimulus sync, full pipeline, resilience/offline/non-interference). Verified: typecheck, test:engine 298/298, build, verify:all exit 0, Chromium smoke scenarios PASS, newer browser checks (panel fields, local model/Wasm served, no getUserMedia without consent). Physical camera testing remains manual; checklist in `docs/adaptive-engine/CAMERA_OBSERVATION.md`.


## Task 8B.3 — application quality audit and critical interaction repair • 2026-12-23

Audited student runner, renderer, validation, lifecycle, adaptive evidence, attempt persistence, reports and exports. Confirmed and fixed 17 defects including: wrong identify/counting answers auto-completing and being praised; missing answer keys not handled explicitly; text Enter bypassing validation; match/order/group-select completing on wrong combinations; `color-shape` auto-completing on click; teacher-observed modes lacking review status; stale completion timers/double submission; attempt creation race; `completeAttempt` converting null to incorrect; ignored question-set item config overrides; retry evidence lost by single-attempt capture/link checks; missing result labels in CSV/report/docx; pause/resume losing auto-advance; `tapPractice` single-tap being scored as unanswered; retry rows overwriting history; blocking celebration overlay hiding the question. Added `src/lib/activityValidation.ts`, `src/lib/questionLifecycle.ts`, rewritten `src/components/activities/ActivityRenderer.tsx`, refactored `src/pages/student/ActivityRunnerPage.tsx`, multi-attempt support in `src/learning-engine/events/RunnerCapture.ts`, `performance/service.ts`, `services/LiveSession.ts`, tri-state and item-config fixes in `electron/lib/db.ts`, report result labels in `AssessmentReportView.tsx`/`reportDoc.ts`, inline feedback CSS in `focus.css`. Regression tests: `src/learning-engine/__tests__/activityValidation.test.ts` (22 tests, engine total 320) and `scripts/test-activity-quality.py` (all 28 built-ins + 2 config variants). `scripts/test-live-runner.py` Scenario 1 updated for wrong→feedback→retry→correct and persisted `[0,1]`. Full details, inventory, remaining issues and historical data risk: `docs/adaptive-engine/UI_QUALITY_AUDIT.md`. Stopped after 8B.3; no 8C, no commit/push.
