# Current release · Classroom and administration

Start with [README](../../README.md) for migration and first-time account setup. Teacher access is separate from admin. Camera permissions, research, model data, audio analysis and backups are now under admin. [Read the data specification](../../docs/adaptive-engine/ADMIN_MODEL_DATA.md). Classroom additions include the activity builder, everyday practice, teacher voice attachments, help and real-world observations. All sections below are historical. Earlier demo credentials and menu instructions have been superseded.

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

# Architecture — Manovikas (verified) & proposed adaptive-engine extensions

> Focus student UI + offline Meera/Arjun voice integration merged 2026-12-23. `Focus.tsx`/`focus.css` render the student shell; `public/audio/{meera,arjun}` (36 clips each) and `src/lib/voiceLines.json` provide bundled Malayalam narration selected by `Settings.mlSpeaker`/`mlRate` (0.85–1.1×). `src/lib/audio.ts` keeps the Task 8A `narrateWithResult` contract and timeout-must-return-false semantics; priority is teacher `public/audio/rounds/` recording → bundled pack → system speech. Fresh settings default to Malayalam with music/SFX off; stored preferences are retained and no schema changed. See STUDENT_DESIGN.md and PROJECT_STATE.md. On 2026-12-24 the same voice packs were extended with 27 chapter stories (`storyLines.json`) and 744 lesson-assessment phrases per voice (`lessonLines.json`); `voiceLines.json` still holds the original 36 entries used by `AudioAssetRegistry`.

> Task 8A is complete. Optional automatic Malayalam replay uses a pure deterministic ReplayPolicy, a teacher-only session-local opt-in plus verified repeatInstructions=yes, confirmed playback results from `src/lib/audio.ts`, and an AUDIO stimulus with `source: AUTO_REPLAY` through RunnerCapture. Manual replay remains assistance. See ADAPTIVE_NARRATION.md.

> Task 5B is implemented. The performance service uses the existing performance_records and student_baselines tables. success_rate remains unweighted. evidence_json includes weightedRate, weights, recordIds, correct, assistedCount, helpRequestedCount and policy. See OBJECTIVE_BASELINES.md for the gated import and getGradedWindow query.

> Task 4B is complete. The teacher Learning Profile editor uses the existing learning_profiles row. See LEARNING_PROFILE.md for explicit choices, global defaults and review semantics. Live adaptation remains pending.

> Task 3B update. Live capture now writes interaction_events and stimulus_events through the Task 5 bridge. RUNNER_CAPTURE.md supersedes historical statements about pending capture. See that document for event fields, timing, limits and review status.

> Status: **Task 0 audit result** (2026-12-21); **Task 1 learning-engine
> foundation, Task 2 in-memory interaction tracking layer, Task 3 in-memory
> educational stimulus tracking layer and Task 4 in-memory deterministic
> decision engine implemented** under `src/learning-engine/` (see §2.1).
> "Verified" sections describe code in `Manovikas/`. "Planned" sections are
> design proposals only — nothing there is implemented yet.

---

## 1. Verified existing architecture

### 1.1 Technology stack

| Layer | Technology |
| --- | --- |
| Desktop shell | Electron 35 (`electron/main.ts`, `electron/preload.ts`) |
| UI | React 19 + TypeScript, `react-router-dom` 7 (`HashRouter`) |
| Build | Vite 6 (`vite.config.ts`), `tsc` for Electron code |
| Database | `sql.js` (SQLite compiled to WASM) — single `application.db` |
| Reports | `docx` (DOCX generation), CSV export |
| Other deps | `framer-motion`, `uuid` |
| Optional RAG | `src/lib/rag.ts`, `src/lib/ragCore.ts`, `scripts/vectorize.mjs` (offline, no network) |
| Audio | Web Audio API (generated music + SFX) + `speechSynthesis` |

### 1.2 Process / module topology

```
┌──────────────────────────── Electron ────────────────────────────┐
│ main process (electron/main.ts)                                  │
│   • app lifecycle + BrowserWindow (loads Vite dev or dist/)      │
│   • DB = new DB(createNodeStorage(dbFile))   electron/lib/db.ts │
│   • 46 ipcMain.handle(...) handlers = business logic             │
│   • filesystem writes: student/assessment folders, attempt logs, │
│     answer/drawing files, DOCX reports, CSV, backups             │
│   • electron/lib/report.ts → reportDoc.ts (shared DOCX builder)  │
└───────────────▲──────────────────────────────┬──────────────────┘
                │ ipcRenderer.invoke            │ contextBridge
┌───────────────┴──────────────────────────────▼──────────────────┐
│ preload (electron/preload.ts)                                    │
│   exposes window.manovikas: ManovikasAPI (46 methods, typed)     │
└───────────────▲──────────────────────────────────────────────────┘
                │
┌───────────────┴──────────────────────────────────────────────────┐
│ Renderer (src/) — React UI                                       │
│   state/AppContext.tsx  (teacher session, settings, audio sync)  │
│   pages/ + components/  (all screens, calls window.manovikas)    │
│   lib/audio.ts, lib/narration.ts, lib/colors.ts, lib/format.ts   │
└──────────────────────────────────────────────────────────────────┘

Browser mode (development / testing, `npm run dev:web`):
  src/main.tsx → if window.manovikas is missing, `installWebBackend()`
  src/web/backend.ts → same ManovikasAPI shape using the SAME DB class
  with an IndexedDB DBStorage + IndexedDB blob file store + downloads.
```

Key consequence: **business logic lives in two places** — `electron/main.ts`
(handlers) and `src/web/backend.ts` (mirror). Any new API method (e.g. adaptive
engine methods) must be added in **three** places in sync:

1. `electron/preload.ts` (API surface + `ManovikasAPI` type),
2. `electron/main.ts` (IPC handler, real DB/filesystem work),
3. `src/web/backend.ts` (browser mirror, same behaviour),
   plus `src/types/index.ts` for shared types.

Core business logic that does not touch Electron belongs in shared
platform-neutral modules (like `electron/lib/db.ts`, `electron/lib/reportDoc.ts`)
so both modes use one implementation. Note `electron/` files must keep the
CommonJS-compatible `tsconfig.electron.json` build working.

### 1.3 Persistence

- `DB` class (`electron/lib/db.ts`): `init()`, private `persist()` on every
  write, `migrate()` with `CREATE TABLE IF NOT EXISTS` (no migration version
  table; additive-only schema changes are the safe path), `seedDefaultActivities()`
  (refreshes built-in activities on every init), `seedDefaultQuestionSets()`.
- `DBStorage` (`load` / `save` / `locateFile`): Node implementation in
  `electron/lib/storage.ts`; browser implementation in `src/web/backend.ts`
  (IndexedDB DB `manovikas_web`, store `kv` key `application.db`).
- Settings are a key/value table with JSON-encoded values; `getSettings()`
  returns defaults merged with stored keys (`reduceMotion`, `language`,
  `teacherName`, `musicEnabled`, `soundEffects`, `voiceNarration`,
  `narrationLanguage`, `autoAdvance`, optional `mlSpeaker`, `mlRate`). Fresh
  defaults (2026-12-23) are `language: 'ml'`, `narrationLanguage: 'ml'`,
  `musicEnabled: false`, `soundEffects: false`, `voiceNarration: true`,
  `autoAdvance: true`; existing stored rows still override defaults.
- Teacher session is persisted in `localStorage` key `manovikas_teacher`.
- Separate RAG IndexedDB: `manovikas_rag` (store `docs`).

### 1.4 Database tables (verified)

`teachers`, `students`, `materials`, `activities`, `question_sets`,
`question_set_items`, `assessments`, `assessment_questions`, `attempts`,
`observations`, `settings`. Full field lists are in `DATA_DICTIONARY.md`.

Important facts:

- **No adaptive-learning, event, preference, objective, baseline or
  decision-log tables exist yet.**
- **No explicit learning-objective or curriculum-module columns exist** on
  `activities` or `assessment_questions`.
- `students` has only `name`, `section`, `grade`, `notes` (free text) — no
  structured preferences, communication mode or accessibility profile.
- `attempts.is_correct` is nullable; it is `NULL` for ungraded modes
  (free drawing, colour-shape, mouse click practice, free-text without target).
- `observations.assistance_level` stores the same value as `observation_type`
  (the runner writes `obsType` into both).

### 1.5 Routes (`src/App.tsx`)

| Route | Component | Notes |
| --- | --- | --- |
| `/login` | `LoginPage` | local auth via `window.manovikas.login` |
| `/` | `TeacherLayout` + `Dashboard` | protected by `RequireTeacher` |
| `/students` | `StudentsPage` | search/filter/add |
| `/students/:id` | `StudentProfilePage` | profile, assessment history, CSV export |
| `/materials` | `MaterialsPage` | file import list |
| `/smart-search` | `SmartSearchPage` | offline RAG UI |
| `/activities` | `ActivityLibraryPage` | CRUD on activities (JSON config editor) |
| `/question-sets` | `QuestionSetsPage` | ordered activity lists |
| `/assessment-setup` | `AssessmentSetupPage` | pick student + question set, start |
| `/history` | `AssessmentHistoryPage` | per-student sessions |
| `/reports` | `ReportsPage` | report view/DOCX/CSV |
| `/settings` | `SettingsPage` | audio/language/motion/backup |
| `/student/welcome/:assessmentId` | `StudentWelcomePage` | Focus screen; waits for തുടങ്ങാം / Start, marks assessment `in_progress` |
| `/student/run/:assessmentId` | `ActivityRunnerPage` | Focus activity session runner |
| `/student/complete/:assessmentId` | `AssessmentCompletePage` | Focus all-done screen; Teacher button reveals report actions |
| `*` | redirect `/` | |

### 1.6 Application context (`src/state/AppContext.tsx`)

Single React context `AppProvider`: `teacher` (localStorage),
`settings` (loaded via `window.manovikas.settings.get()`), `loading`,
`refreshSettings()`, `updateSetting(key, value)`. Syncs audio engine
configuration, unlocks audio on first pointer/key event, ducks music on tab
visibility change. **No Redux/Zustand** — page-local state is used everywhere
else. Do not add a second global state library.

### 1.7 Student profiles

`students` table + `StudentProfilePage`: name, section, grade, notes, ID
(`S-XXXXXXXX`), folder path, timestamps, `is_active`. On creation Electron
writes `Student_Profile.json` in `Student_Records/<name>_<section>_<id>/`;
browser mode stores the same JSON as an IndexedDB blob. List filters: search,
section, grade. No preferences/baseline UI exists.

### 1.8 Activity library

- 28 built-in activities (`defaultActivities()` in `electron/lib/db.ts`,
  `is_builtin = 1`, refreshed on init) across 8 categories:
  - Computer Awareness (2): identify parts, match parts
  - Mouse Operations (4): single-click, double-click, right-click, group-select
  - Keyboard Operations (6): free-text name, type-target numbers, space bar,
    enter key, backspace fix, small word
  - Colour Activities (5): identify-color, group-select (red hunt), match,
    identify-picture, color-shape (heart)
  - Picture Matching & Identification (2): match, identify-picture
  - Number Activities (3): identify-number, counting, order
  - English Letters & Words (4): identify-letter, match case, order letters,
    type word
  - Drawing & Colouring (2): free-draw, color-shape (circle)
- `Activity` shape: `id, category, title, instructions, instructions_ml,
  config_json (parsed to config), is_builtin, created_at, updated_at`.
- Teachers can create/edit/delete non-builtin activities via a raw JSON config
  editor (`ActivityLibraryPage`).
- **No learning objective / curriculum module fields.**
- **No accessibility/adaptation fields** (font size, target size, coloured
  overlays, prompt repeat, option count, etc. are implicit in each config).

### 1.9 Question sets

`question_sets` + ordered `question_set_items` (activity_id, position,
`instructions_override`, `config_json`). Two seeded sets: "Colours & Fun
(5 rounds)" and "Everyday Skills (8 rounds)". Note: `getQuestionSetItems()`
returns parsed `config` (item config) and `activity_config`, but
`assessments.create` in `electron/main.ts` currently builds the question from
`activity.config_json` and writes `item.config_json` into metadata only —
`assessment_questions` does not store per-item config overrides, and
`getAssessmentQuestions()` returns only the activity's `config`. The
`instructions_override` is also not surfaced by `getAssessmentQuestions()`.

### 1.10 Assessment system & activity runner — how an activity flows today

1. **Setup** — `AssessmentSetupPage` calls `assessments.create({student_id,
   question_set_id, question_set_name, planned_duration_minutes,
   started_at})`.
2. **Creation** — handler (`electron/main.ts`; mirrored in
   `src/web/backend.ts`): checks student, generates assessment id (UUID),
   creates the assessment row with status `not_started`, loops question-set
   items and creates one `assessment_questions` row per item (status
   `pending`, `total_active_ms = 0`, virtual/real `folder_path`), writes
   `Question_Details.json` per question folder, and in Electron writes
   assessment metadata.
3. **Welcome** — `StudentWelcomePage` loads assessment + student, greets with
   `PHRASES.welcome` (mode `'both'`), auto-starts after countdown. `begin()`
   sets assessment status `in_progress` (started_at if missing) and navigates
   to `/student/run/:id`.
4. **Runner load** — `ActivityRunnerPage` loads assessment, student, and
   `assessments.getQuestions(id)` (joined with activity title/category/
   instructions/config). Starts at the first question whose status is not
   `completed`, else the last question.
5. **Level start** — shows splash (`roundTitle` + `roundNarration`), starts
   background music if enabled, narrates after 550 ms with
   `settings.narrationLanguage` and optional clip base
   `public/audio/rounds/<activity_id>`. `autoStartAttempt(q)` reuses an open
   attempt or calls `attempts.start()` which inserts an attempt and sets the
   question status to `in_progress`.
6. **Timing** — UI timer ticks every 250 ms from `attempt.started_at`, minus
   paused time. Pause/resume also cancels speech and ducks/stops music.
7. **Render** — `<ActivityRenderer question={q} disabled={paused||advancing}
   onInteraction={...} onRoundComplete={...} />`. `ActivityRenderer` reads
   `q.config.mode` (fallback `inferMode(category,title)`), keeps all local
   interaction state, plays SFX, and emits `onRoundComplete(result)` **once**
   per level (auto-complete after a short delay, or explicit done for
   free-draw; `manualDone` in the runner uses the imperative `getResult()`).
8. **Answer evaluation** — inside `ActivityRenderer` (`buildResult()` +
   helpers `compare`, `answerMatches`, `matchIsCorrect`, `orderIsCorrect`,
   `groupIsCorrect`). Result `ActivityResult = { response_text?,
   response_json?, drawing_data_url?, is_correct? }`.
9. **Save attempt** — `completeLevel(result)` → `saveResult(result)` →
   `attempts.complete({attempt_id, assessment_question_id, attempt_number,
   completed_at, duration_ms, ...result})`. DB: updates attempt row
   (duration, `response_text`, `response_json` stringified, `drawing_path`,
   `is_correct` 0/1/NULL, notes), adds `duration_ms` to
   `assessment_questions.total_active_ms`, sets question status `attempted`.
   Electron also writes `Answer_Attempt_N.txt`/`Answer.txt`,
   `Drawing_Attempt_N.png`/`Drawing.png`, `Response_Attempt_N.json`/
   `Response.json`, and appends `Attempts_Log.json`.
10. **Complete level** — `assessments.markQuestionStatus(status:'completed')`,
    celebration overlay, praise SFX/narration (`allDone` on last level,
    `super` / `wellDone` if `is_correct === false`), auto-advance after
    2.4 s (3.2 s on last) if `settings.autoAdvance`.
11. **Skip** — `skipLevel()`: saves the open attempt if any, sets question
    status `skipped` (no failure/incorrect marking), moves on.
12. **Finish** — last level → `finishAssessment()`: assessment status
    `completed`, `ended_at` set, `reports.generateDocx()` (errors swallowed),
    navigate to `/student/complete/:id`.
13. **Teacher tools drawer** (in runner) — pause, skip, finish now, exit to
    profile, and **observation** form with assistance types: `Independent`,
    `Verbal assistance`, `Repeated instruction`, `Audio instruction`,
    `Visual demonstration`, `Physical assistance`, `Teacher guidance`,
    `Other` (+ note). Stored via `assessments.saveObservation`.
14. **Reset** — `rendererRef.current.reset()` resets renderer state; the
    current attempt timer keeps running.
15. **Reports** — `AssessmentReportView` loads `assessments.getReport(id)` =
    `{assessment, student, questions(with attempts), observations}` and derives
    progress/attempt/accuracy stats (accuracy only over graded attempts;
    skipped/unfinished counted as unfinished, not wrong). `reportDoc.ts`
    builds the DOCX; `reports.exportCsv` exports per-student attempts.
16. **Browser-mode storage** — `src/web/backend.ts` mirrors steps 2, 9, 12:
    answer/drawing/response files stored as IndexedDB blobs; `openPath` on
    `.docx/.csv/.db` triggers a download.

Notable behavioural details relevant to adaptation:

- Attempts for the same question are unlimited; an unfinished attempt is
  reused (`list.find(!completed_at)`).
- If `settings.autoAdvance` is false, the celebration overlay waits for the
  teacher/child to press "Next activity".
- There is **only one session runner**; "assessment" is the only mode. There
  is no separate practice mode yet.
- Display language (`settings.language`: `en|ml|both`, default `both`) and
  narration language (`settings.narrationLanguage`, default `both`) are global
  teacher settings, not per student.

### 1.11 ActivityRenderer modes & result shapes (verified)

| Mode | Config keys (typical) | Auto-completes | `is_correct` | `response_json` |
| --- | --- | --- | --- | --- |
| `single-click` | `targetLabel` | yes (first click) | undefined | `{clicks}` |
| `double-click` | `targetLabel` | yes (dblclick) | undefined | `{clicks,doubleClicked,rightClicked}` |
| `right-click` | `targetLabel` | yes (contextmenu) | undefined | `{clicks,doubleClicked,rightClicked}` |
| `group-select` | `targets`/`items`, `selectLabel`/`target` | when all matching targets selected | yes (all selected match label) | `{selected:[keys]}` |
| `free-text` | `placeholder` | Enter / done | undefined | `{text}` |
| `type-target` | `targetText` | when text equals target | yes | `{text}` |
| `enter-key` | — | Enter | undefined | `{text, enterPressed}` |
| `backspace-fix` | `startText`, `targetText` | when fixed | yes | `{text}` |
| `match` | `pairs[{left,right,leftColor?,rightColor?,leftEmoji?}]` | when all pairs matched | yes (all pairs exact) | `{matched}` |
| `order` | `items`, `answer[]` | when all placed | yes (sequence equals answer) | `{ordered}` |
| `identify-color` | `prompt`, `prompt_ml`, `options[{name,value,name_ml}]`, `answer` | first selection | yes/no | `{selected}` |
| `identify-picture` | `prompt`, `options[{label,emoji,color}]`, `answer` | first selection | yes/no | `{selected}` |
| `identify` / `identify-number` / `identify-letter` | `prompt`, `options`, `answer` | first selection | yes/no | `{selected}` |
| `counting` | `prompt`, `symbol`, `count`, `options`, `answer` | first selection | yes/no | `{selected, count}` |
| `free-draw` | — | explicit "I'm done" | undefined | — (`drawing_data_url`) |
| `color-shape` | `shape` | first colour tap (after 1.3 s) | undefined | `{shapeColor, shape}` (+ `drawing_data_url`) |
| fallback | `answer` | when typed text equals answer | yes | — |

`onInteraction` fires on clicks/typing/drawing start. `disabled` blocks all
interaction (used for pause/advance states).

### 1.12 Audio and narration services

- `src/lib/audio.ts` — singleton `AudioEngine` (`audio`):
  `configure({music,effects,voice,volume})`, `setMalayalam(speaker, rate)`,
  `hasMalayalamClip(text)`, `unlock()`, `startMusic()`, `stopMusic()`,
  `duckMusic(bool)`, `sfx(name)` (click, pop, correct, wrong, sparkle, levelup,
  cheer, complete, whoosh, star, paint), `cancelSpeech()`,
  `narrateWithResult(line, mode, clipBase?)`, `narrate(...)`,
  `playClip(url, volume, pace)`, `speakEnglish`, `speakMalayalam`,
  `canSpeakMalayalam(text, roman?)`, `isSpeaking()`, `isNarrating()`. For
  Malayalam it tries a teacher recording `<clipBase>_ml.mp3` first, then the
  selected bundled Meera/Arjun pack when the text matches a `voiceLines.json`
  original, then OS voices `ml-IN → hi-IN → en-IN` / romanised fallback.
  `narrateWithResult` reports only clip `onended` or speech `onend` as
  confirmed completion; timeout/cancel resolves unconfirmed and `say()` safety
  timeout returns `false`. `playClip` applies bounded `playbackRate` (0.85–1.1)
  with `preservesPitch`; `cancelSpeech` increments the narration epoch and
  stops both speech and active clips.
- `src/lib/narration.ts` — `PHRASES` (Malayalam + roman + English),
  `ROMAN_BY_ACTIVITY` and `TITLE_ML` maps for the 28 built-in activities,
  `roundNarration(q)` / `roundTitle(q)` builders, `clipBaseFor(activityId)` and
  `hasRoundClip(activityId, language)` (Task 8A).
- `src/lib/voiceLines.json` — 36 captured Malayalam lines (28 built-in
  activities + `phrase-0`…`phrase-7`) keyed by clip id with `{original, spoken}`;
  `public/audio/meera/` and `public/audio/arjun/` hold the matching 36 MP3s per
  voice. `src/pages/student/Focus.tsx`/`focus.css` render the student-facing
  shell; `scripts/focus/build.mjs` embeds both voices into offline
  `Manovikas-Preview.html` (`npm run preview:focus`).
- Runner keeps one visible replay control (`വീണ്ടും കേൾക്കാം` / `Listen again`)
  plus Task 8A **നിർത്തുക** while auto replay waits/plays; teacher drawer holds
  music/pause/skip/review, Task 8A switch and observation. Session mute, pause,
  navigation and narration opt-outs cancel both speech and clips.
- Task 3 `tracking/AudioTracker.ts` observes playback through a structural
  `AudioPlaybackDriver` port and `integrations/audioNarrationAdapter.ts` binds
  the existing `audio` singleton and narration helpers; the adapter is not part
  of the pure root barrel. Task 8A confirmation lives in `audio.narrateWithResult`.

### 1.13 Reporting system

- `src/components/reports/AssessmentReportView.tsx` — visual report (stats:
  total, completed, attemptCount, graded, correct, accuracy %, totalMs,
  percent; per-question expandable attempts, observation list, status pills).
- `electron/lib/reportDoc.ts` (`buildAssessmentDoc`) — shared pure DOCX builder.
  `electron/lib/report.ts` writes it using Node `fs`; browser uses
  `Packer.toBlob` + IndexedDB blob + download.
- CSV export: `DB.exportStudentCsv(studentId)`.
- RAG: `src/lib/rag.ts` indexes activities, question sets, text materials,
  teacher notes and `PROJECT_STATE.md` in IndexedDB `manovikas_rag`; page
  `/smart-search`. Pure core: `src/lib/ragCore.ts`; script
  `npm run rag:vectorize` → `rag/vector-index.json`.

---

## 2. Adaptive-learning extensions

> Tasks are implemented one at a time per `IMPLEMENTATION_PLAN.md`. Follows the
> existing architecture: pure TS domain modules + DB methods, exposed through
> `window.manovikas`, mirrored in the browser backend.

### 2.1 Module layout

**Implemented foundation — Task 1 (`src/learning-engine/`, pure TypeScript, no
React/DOM/DB imports):**

```
src/learning-engine/
  core/
    LearningEngine.ts        public facade + optional clock/id dependencies
    SessionManager.ts        state machine, trial lifecycle, ID generation,
                             transition table + SessionLifecycleError
  types/
    Identifiers.ts           plain-string ID aliases
    StudentLearningProfile.ts preferences, CommunicationMethod,
                             AccessibilityAccommodation (separate from assistance)
    LearningSession.ts       SessionState, SessionMode, SessionConfig, LearningSession
    ActivityTrial.ts         ActivityPhase, TrialStatus, ActivityTrial, inputs
    InteractionEvent.ts      interaction event catalogue + append-only shape
    StimulusEvent.ts         stimulus type catalogue + presented-stimulus shape
    PerformanceRecord.ts     AssistanceType, PerformanceOutcome, PerformanceRecord
    AdaptationDecision.ts    action/approval enums + decision record shape
    LearningObjective.ts     9 CURRICULUM_MODULES + LearningObjective shape
  config/
    EngineConfig.ts          ID prefixes, defaultPhase, ruleConfig reference
    RuleConfig.ts            configurable threshold types + defaults
  index.ts                   barrel exports
  __tests__/sessionLifecycle.test.ts  unit tests (npm run test:engine)
```

`LearningEngine` exposes `startSession`, `startTrial`, `completeTrial`,
`pauseSession`, `resumeSession`, `endSession`, `cancelSession`, plus read
accessors (`getSession`, `getCurrentTrial`, `getTrial`, `listTrials`,
`getRuleConfig`). `SessionManager` owns state and enforces allowed session
transitions (`IDLE -> STARTING -> ACTIVE`, `ACTIVE <-> PAUSED`,
`ACTIVE/PAUSED -> COMPLETED | CANCELLED`; terminal states have no outgoing
transitions). Session IDs (`sess_<uuid>`) and trial IDs (`trial_<uuid>`) are
generated uniquely with the existing `uuid` dependency. Ending/cancelling a
session with an open trial marks that trial `CANCELLED`. Nothing is persisted
or wired to UI yet.

**Implemented interaction tracking — Task 2 (`src/learning-engine/`, pure
TypeScript; optional React adapter separated):**

```
src/learning-engine/
  types/
    InteractionEvent.ts      Task 1 catalogue extended with Task 2 event types
    TrackingEvent.ts         TRACKING_EVENT_TYPES (18), InputMethod,
                             TrackedInteractionEvent, TrackingContext,
                             TrackEventInput, toInteractionEvent()
  config/
    TrackingConfig.ts        buffer size, duplicate window, drag threshold,
                             target attribute, event id prefix + resolver
  tracking/
    EventBuffer.ts           fixed-capacity FIFO buffer with eviction hook
    InteractionTracker.ts    browser Pointer Events (mouse/touch/stylus),
                             normalized coords + target geometry, drag
                             detection, pause-excluded active timing, UTC
                             ISO timestamps, duplicate prevention, listener
                             cleanup, onEvent/subscribe, buffer accessors
    PerformanceTracker.ts    Task 1 PerformanceRecord creation, attempt
                             numbering, assistance state, observe(tracker)
  react/
    useInteractionTracker.ts optional React adapter (tracker lifecycle,
                             surfaceRef attach, dispose on unmount); not
                             exported from the pure root barrel and not wired
                             into production activities
  __tests__/
    helpers/fakeDom.ts       synthetic pointer surface + deterministic clock
    interactionTracking.test.ts  pointer, drag, assistance, pause, dedupe,
                                 buffer and listener tests
    performanceTracking.test.ts  PerformanceRecord, conversion, EventBuffer tests
```

`InteractionTracker` captures the 18 Task 2 events listed in
`DATA_DICTIONARY.md` §D.1 and stores `TrackedInteractionEvent` objects (which
map to Task 1 `InteractionEvent` via `toInteractionEvent()`; an optional
`stimulusId` may be attached for Task 3 association). It is deliberately
independent of React rendering, accepts a structural `TrackingSurface`
(satisfied by `HTMLElement`), logs no pointer-move events and persists nothing.
No production activity, UI, database or IPC code is connected yet.

**Implemented educational stimulus tracking — Task 3 (`src/learning-engine/`,
in memory; optional audio/narration adapter separated):**

```
src/learning-engine/
  types/
    StimulusTracking.ts      VisualStimulusRecord (17 visual fields + context),
                             AudioStimulusRecord (5 audio categories),
                             PresentationConfigChange, PreparedVisualPresentation,
                             StimulusInteractionAssociation, AudioPlaybackDriver,
                             strict visual/audio enum + field catalogues
  config/
    StimulusTrackingConfig.ts defaults (buffer 500, association window 60 s, id
                             prefixes), neutral visual defaults, audio defaults,
                             validated resolver
  tracking/
    StimulusTracker.ts       actual-availability visual records, hex
                             normalisation, WCAG contrastRatio, strict
                             validation, teacher-only visual config changes,
                             bounded buffer, subscriptions, dispose
    AudioTracker.ts          actual playback lifecycle through AudioPlaybackDriver
                             (existing audio service), replay/mute/interruption/
                             narration state, suppressed playback records,
                             audio config changes, bounded buffer
    PresentationTracker.ts   prepareVisual -> markVisualAvailable lifecycle,
                             audio delegation, config-change log, non-causal
                             interaction associations, combined records
  integrations/
    audioNarrationAdapter.ts optional adapter over existing src/lib/audio.ts +
                             src/lib/narration.ts (not exported from the pure
                             root barrel; existing audio code unchanged)
  __tests__/
    stimulusTracking.test.ts 16 tests with simulated presentation/audio driver
```

`StimulusTracker`/`AudioTracker`/`PresentationTracker` record only actually
available stimuli (visual `presentationTimestamp` = mark-available time; audio
`playbackStart` = driver start), validate all configuration against strict
allowed values, reject unknown/experimental fields, log only teacher-configured
changes, and associate stimuli with Task 2 interactions by session/trial/time
window or explicit `stimulusId` with `causalInference: false`. Suppressed audio
(`muted`, or narration disabled for `INSTRUCTION`/`NARRATION`) is recorded as
zero-duration configuration evidence and excluded from associations. Nothing is
persisted, and no production activity, UI, database, IPC or audio/narration
behaviour is changed yet.

**Implemented deterministic decision engine — Task 4 (`src/learning-engine/`,
pure TypeScript, in memory; no React/Electron/DOM/DB imports):**

```
src/learning-engine/
  decision/
    DecisionTypes.ts         rule ids R001–R014, RULE_VERSION, recommended
                             actions, statuses/resolutions, presentation
                             settings + validation/apply helpers, decision-only
                             control event types, trial history/accessibility/
                             teacher override/sensor inputs, decision records
    DecisionPriority.ts      seven priority bands (student control → privacy/
                             sensory → teacher override → accessibility →
                             assistance → learning difficulty → progression),
                             per-rule scores + deterministic comparator
    DecisionRuleConfig.ts    configurable threshold defaults/validation,
                             cooldowns, mandatory high-impact rules R005–R009
                             (named separately from config/RuleConfig.ts)
    DecisionRules.ts         DecisionInput snapshot + pure evaluators
                             R001–R014, scope/accessibility/timestamp helpers
    DecisionHistory.ts       append-only in-memory log, separate status
                             accessors, fired-evidence index, cooldown
                             timestamps, teacher resolution records
    DecisionEngine.ts        stateful facade: filtering, dedupe/cooldown/
                             one-variable/priority/approval resolution,
                             effective configuration, approve/reject/resolve
  __tests__/
    decisionEngine.test.ts   38 tests: every rule, priorities, conflicts,
                             insufficient data, repeats/cooldowns, overrides,
                             accessibility failures, privacy, determinism
```

`DecisionEngine.evaluate(input)` takes the current session/trial, student
preferences/accessibility settings, presentation settings, recent Task 2
interactions (plus decision-only `SESSION_STOP_REQUESTED`/`AUDIO_MUTED`/
`AUDIO_UNMUTED` controls), performance history, optional trial history, teacher
overrides, optional opt-in sensor observation and optional per-evaluation
thresholds. It evaluates R001–R014 and logs every produced record in
`DecisionHistory` as `PROPOSED`, `APPLIED`, `REJECTED` or `NO_ACTION`.
High-impact rules R005–R009 always produce `PROPOSED` decisions and require
teacher approval (configured high-impact rules cannot be removed); only
`APPLIED` decisions modify `effectiveConfiguration`; at most one adaptation
variable changes per evaluation (immediate student controls change none).
Future/unrelated events and records are ignored. `approveDecision`/
`rejectDecision`/`resolveDecision` add separate resolution records without
mutating decisions; a teacher rejection prevents re-proposing that rule in that
session. Nothing is persisted, and no production UI, runner, database, IPC,
audio or scoring code is connected yet.

**Planned extensions (Tasks 1B+ not implemented; Task 5 persistence integration is implemented — see the Task 5 note below):**

```
src/learning-engine/
  curriculum/objectives.ts         objective catalogue + activity mapping (Task 1B)
  events/                          Task 3B: persistence of Task 2 interactions,
                                   Task 3 visual/audio/config-change/association
                                   records and Task 4 decision records + runner/
                                   renderer event capture
  preferences/                     profile/preferences services (Task 4B)
  performance/                     performance records + baseline (Task 5,
                                   extends Task 2 PerformanceTracker)
  adaptations/                     adjustment catalogue + safe activity-config
                                   transforms (Task 7; maps Task 4 presentation
                                   changes to renderer config)
  progress/teacherSummary.ts       teacher-readable summaries (Task 9)
```
New DB access goes through `DB` (`electron/lib/db.ts`) + IPC + preload + web
backend parity. UI consumes a service module, never the rule engine directly.
(The formerly planned `rules/` and `decisions/` directories are superseded:
rule evaluation/history now live in `decision/`, and decision persistence is
available via `AdaptiveRepository`.)

**Task 5 persistence integration (implemented)**

- Additive schema in `DB.migrate()` (`electron/lib/db.ts`) for
  `learning_profiles`, `learning_sessions`, `activity_trials`,
  `interaction_events`, `stimulus_events`, `performance_records`,
  `adaptation_decisions`, `adaptation_outcomes`, `student_baselines`,
  `consent_records` and a `teacher_observations` view over the existing
  `observations` table (no duplicate table). Indexes for common queries;
  unique constraints for event ids, dedupe keys, natural performance keys,
  decision evidence and outcome uniqueness; foreign key clauses declared.
- Repository: `electron/lib/adaptiveRepository.ts` +
  `electron/lib/adaptiveRepositoryTypes.ts` (`AdaptiveRepository`) with the
  required methods (`saveSession`, `saveTrial`,
  `saveInteractionEvents`, `saveStimulusEvents`, `saveDecision`,
  `saveDecisionOutcome`, `getSessionHistory`, `getObjectiveHistory`,
  `getStudentBaseline`, `updateStudentBaseline`) plus profile, performance,
  observation, consent, recovery, retention/deletion, export and schema
  summary methods.
- API surface: `adaptive.*` namespace in `electron/preload.ts`
  (`ManovikasAPI`), `ipcMain.handle('adaptive:*')` handlers in
  `electron/main.ts`, mirrored in `src/web/backend.ts`; renderer gets only
  typed narrow methods (no unrestricted DB access).
- Controlled exports: `exportResearchJson` / `exportResearchCsv` require
  `authorizedBy` and `consentConfirmed: true`; default de-identification
  excludes student ids/names and free text; records keyed by
  `research_id`. Nothing is transmitted or exported automatically.
- Retention: `getRetentionPolicy` / `setRetentionPolicy` /
  `applyRetentionPolicy`; `deleteStudentAdaptiveData`. See
  `DATA_DICTIONARY.md` §G.

### 2.2 Data model (additive tables, see `DATA_DICTIONARY.md` §G)

Task 5 added (all additive `CREATE TABLE IF NOT EXISTS`; no existing table
columns removed/renamed; existing rows untouched):

- `learning_profiles` (per student: communication/narration settings,
  preferences/accessibility JSON; `research_id` unique, separate from
  student name).
- `learning_sessions` (mode/state/objectives/activities/config JSON, trial
  link, heartbeat).
- `activity_trials` (phase, status, assistance, outcome, attempts, metadata).
- `interaction_events` (append-only event log; dedupe key).
- `stimulus_events` (presented stimulus log; dedupe key).
- `performance_records` (one record per attempt per trial/objective).
- `adaptation_decisions` (rule id/version, priority, action, reason,
  evidence, config snapshots, status).
- `adaptation_outcomes` (teacher resolution per decision).
- `student_baselines` (per student × objective baseline snapshot).
- `consent_records` (research consent per student).
- `teacher_observations` (view over existing `observations` joined to
  `assessments`; no duplicate table).

### 2.3 Integration points (ranked by safety/impact)

| # | Integration point | File(s) | Purpose |
| --- | --- | --- | --- |
| I1 | DB schema + methods | `electron/lib/db.ts`, `electron/lib/storage.ts` (no change), `src/web/backend.ts` (parity) | persist events, profiles, decisions, baselines |
| I2 | API surface | `electron/preload.ts`, `electron/main.ts`, `src/web/backend.ts`, `src/types/index.ts` | expose adaptive methods via `window.manovikas.adaptive.*` |
| I3 | Runner lifecycle hooks | `src/pages/student/ActivityRunnerPage.tsx` | emit `LEVEL_PRESENTED`, `INSTRUCTION_REPLAYED`, `ATTEMPT_STARTED`, `ATTEMPT_COMPLETED`, `PAUSED/RESUMED`, `SKIPPED`, `RESET`, `OBSERVATION_ADDED`, `ASSESSMENT_COMPLETED`; call engine before rendering a level |
| I4 | Renderer interaction + effective config | `src/components/activities/ActivityRenderer.tsx` | render from an **effective question config** (base config + approved adaptation); optional `onInteractionEvent` callback for fine-grained events (first tap, selection, pair match, typed char, colour pick, canvas stroke start) without touching existing scoring |
| I5 | Teacher approval & override UI | `ActivityRunnerPage` teacher drawer, `StudentProfilePage` (or new adaptive panel/page), `AssessmentSetupPage` | show recommendations, approve/reject, manual pause/skip, edit preferences |
| I6 | Progress & decision history | `StudentProfilePage.tsx`, `AssessmentReportView.tsx`, `reportDoc.ts` | teacher-readable progress summary, adaptation log, baseline chart/text |
| I7 | Research export | `DB.exportStudentCsv` sibling / `electron/main.ts` reports | anonymised structured export locally |
| I8 | Smart Search (optional later) | `src/lib/rag.ts` | index teacher notes/progress summaries locally; never send student data externally |

### 2.4 Runtime flow (proposed, deterministic)

```
Level start (runner)
  → load base question config + student adaptive profile + baseline + recent events
  → decisionEngine.evaluate(DecisionInput)  (pure rules R001–R014, deterministic, prioritised)
  → log DecisionRecord (Task 4 in-memory history now; adaptation_decisions persistence in Task 3B/Task 8)
  → if rule status is APPLIED → effectiveConfig = evaluation.effectiveConfiguration
    else if PROPOSED → wait for teacher approval (session continues with base config; recommendation visible)
  → record presented_stimuli (what was actually rendered/narrated)
  → ActivityRenderer(effectiveQuestion)
  → events persisted (append-only)
  → on attempt complete → performance_records update → baseline recompute
  → teacher summary available immediately in student profile / report
```

### 2.5 Boundaries and constraints

- **Do not change existing scoring** in `ActivityRenderer.buildResult()` or
  report accuracy calculations. Adaptive logic reads outcomes; it never
  rewrites `is_correct`.
- **Formal assessment vs practice:** existing runner is assessment-based.
  Adaptations that change task difficulty/accessibility should require teacher
  approval during formal assessments; automatic accessibility supports
  (Malayalam-first narration, repeat instruction, larger targets, pause) are
  safe defaults. A separate practice mode is a later task, not part of Phase 1
  unless explicitly scheduled.
- **No time-based inference:** `duration_ms` and `total_active_ms` are recorded
  for reporting/pacing only and must not be used as evidence of intelligence,
  attention or comprehension in any rule.
- **Skips** are recorded as `skipped`, never converted to incorrect or used to
  trigger remediation rules.
- **Assistance** events raise scaffolding support, never lower expectations or
  label the student.
- **Teacher override is authoritative within scope and approval state and is
  logged.** Student stop/break/mute controls and privacy/sensory preferences
  rank above teacher overrides (Task 4 priority bands); an approved
  single-variable override cannot unmute audio while the student mute is active
  or override a stop/break request.
- **Sensitive data stays local.** No network calls; new code must remain
  offline. RAG/exports are local files only.
- **Avoid `any`** in all new code (existing legacy files still contain it).
- **Testing** uses synthetic students (e.g. "Test Child A") only.


## Task 1B.1 — Curriculum catalogue

The pure curriculum registry accepts a typed catalogue snapshot and returns independent copies for authoring. It reuses existing numeric modules and LearningObjective. Technical activity IDs and handbook IDs occupy separate namespaces. getActivitiesByModule returns handbook activities. getActivitiesByObjective and getObjectivesByActivity use technical activities. Lookups include drafts and archived content and must not be used directly for student delivery. This layer does not produce assessment evidence.

## Task 1B.2 draft

handbookDraft() builds an authoring catalogue from handbook.json. Numeric module IDs identify the nine modules. M01A01 identifies a handbook activity and M01A01-O01 its first selected objective. first and last are inclusive PDF pages. hours is the full handbook allocation, not the duration of the draft steps. No runtime mapping or automatic approval.
The expanded draft contains 9 modules, 27 handbook activities, 103 proposed learning objectives, 97 source objective bullet positions, 27 follow-up activities and 27 family participation suggestions. Existing objective ids (e.g. `M01A01-O01`) are preserved. All imported content remains DRAFT; no automatic teacher approval.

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


## Task 7 • 2026-12-22

The adaptations module converts proposed settings to explicit actions. ActivityRenderer accepts optional adjustment inputs. Only the standalone preview supplies them today. See ADJUSTMENTS.md.


## Task 8 • 2026-12-22

LiveSession coordinates RunnerCapture, the decision engine, teacher resolution, Task 7 actions and approved performance evidence. It uses the existing local bridge. See LIVE_RUNNER.md.


## Task 8A • 2026-12-22

Optional adaptive Malayalam replay adds a pure `ReplayPolicy` under `src/learning-engine/services/` (per-trial keys, injected clock/scheduler, one-play limit, stale-callback retirement), `LivePlan.repeatVerified`, `RunnerCapture.autoReplay`/`interruptAutoReplay`, optional `source?: 'AUTO_REPLAY'` on stimulus records, and backwards-compatible audio confirmation (`narrateWithResult`, `canSpeakMalayalam`, `isNarrating`). ActivityRunnerPage hosts the Teacher tools session switch (default off, not persisted), large **നിർത്തുക** stop control while waiting/playing, and manual **വീണ്ടും കേൾക്കുക**. Automatic replay cancels on answer/manual replay/mute/pause/teacher drawer/review/stop/reset/skip/completion/hidden/pagehide/navigation/trial replacement, starts only after a confirmed original instruction and closed splash, and never overlaps clips. It records only an AUDIO stimulus (`instruction-replay-ml`, `INSTRUCTION`, `language: ml`, `source: AUTO_REPLAY`) with confirmed end or `interrupted: true`; no assistance/student replay/negative/incorrect/invented-completion events. Manual replay keeps existing assistance logging. Answers, scores, performance records and baselines are unchanged. No schema change, new dependency, cloud/camera/microphone, new decision engine or curriculum approval. 236 engine tests pass; both Chromium scenarios pass. See ADAPTIVE_NARRATION.md.

## Focus UI + offline voice packs • 2026-12-23

`StudentWelcomePage`, `ActivityRunnerPage` and `AssessmentCompletePage` now use `Focus.tsx`/`focus.css` while retaining Task 7/8/8A runner logic and teacher controls. `ActivityRenderer` accepts optional `focusLanguage` and uses `Picture` for the picture-identification option art, hiding duplicate Selected/replay helper text in Focus mode without changing scoring, assessment lifecycle, event capture or adjustments. `audio.narrateWithResult` keeps the Task 8A API and timeout-must-return-false behavior while adding bundled-pack lookup after teacher `public/audio/rounds/` clips and before system speech; `setMalayalam` persists speaker/pace (`Settings.mlSpeaker`/`mlRate`). Settings defaults in `electron/lib/db.ts` and `src/state/AppContext.tsx` are Malayalam-first with music/SFX off; existing saved rows still win. No schema, dependency, network, camera/microphone or curriculum change. `npm run preview:focus` builds offline `Manovikas-Preview.html`; `scripts/test-live-runner.py` now has three Chromium scenarios, all passing. Native macOS audio/pronunciation and the executable Electron shell remain manual checks. See STUDENT_DESIGN.md and PROJECT_STATE.md.

## Task 8B — Offline camera observation

`src/learning-engine/vision/` holds the framework-agnostic core: `VisionTypes`, `VisionConfig`, `HeadPoseEstimator`, `MovementTracker`, `ObservationQuality`, `ObservationAggregator`, `StimulusAssociation`, `VisionPermissionManager`, plus browser adapters `CameraManager` (video-only `getUserMedia`, lifecycle states, pause/resume, resource release) and `FaceLandmarkerService` (MediaPipe Tasks Vision Face Landmarker with local model `public/models/face_landmarker.task` and local Wasm `public/wasm/`). Head pose is derived from MediaPipe face-landmark anchors (nose 1, forehead 10, chin 152, eyes 33/263) as a planar approximation; measurements and coordinate conventions are documented in `docs/adaptive-engine/CAMERA_OBSERVATION.md`. Aggregates persist to the additive `vision_observations` table via consent-gated repository methods (consent type `CAMERA_OBSERVATION`), exposed through Electron IPC and the browser backend. Only aggregates are stored; frames/landmarks/embeddings are not. Task 8B is observation only: no change to decision rules, scoring, baselines or curriculum.

## Task 8B.1 — Live camera pipeline

`src/learning-engine/vision/frameCapture.ts` (FrameSource: bounded frame queue, stale-frame drop, configurable fps) and `LiveCameraSession.ts` (activation + CAMERA_OBSERVATION consent gate before camera access; sequential one-at-a-time landmark inference; frames with zero/multiple faces produce no sample and raise a multiple-face warning; aggregation over stimulus windows; association; consent-gated persistence via the vision_observations repository) were added. `visionWorker.ts` + `WorkerLandmarker.ts` run MediaPipe Face Landmarker in a dedicated Web Worker using local model/Wasm (no CDN); `assetPaths.ts` resolves asset URLs for browser and file:// (packaged Electron). Teacher Settings Camera observation panel shows model/worker status, fps, observation counts and multiple-face warning. 278 engine tests pass.

### Task 8B.1 final state

`src/pages/student/useCameraObservation.ts` owns the single `LiveCameraSession` used by `ActivityRunnerPage.tsx`: off by default, activation + `CAMERA_OBSERVATION` consent required, status/stop UI, pause/resume wired to activity pause (resume revalidates consent), finalization and cleanup on completion, unmount, deactivation or hidden window, and guards against duplicate sessions and late permission resolution. `stimulusSync.ts` converts persisted stimulus events (ISO `presentedAt`) to epoch-ms refs. `WorkerLandmarker` uses Vite's detected worker pattern (`dist/assets/visionWorker-*.js`), passes resolved local model/Wasm paths to the worker, transfers `ImageBitmap` frames (closed after inference) and treats worker errors as empty detections so the learning runner is never interrupted. The teacher Camera observation panel surfaces camera availability, permission/consent status, model/worker status, FPS, valid/missing observation counts, multiple-face warning and consent-gated start/stop. Library: `@mediapipe/tasks-vision` 1.5.0; assets stay local (no CDN). Verification: 298 engine tests, typecheck, build, verify:all, Chromium smoke scenarios and browser panel/no-consent checks; physical camera checklist is in `CAMERA_OBSERVATION.md`.

