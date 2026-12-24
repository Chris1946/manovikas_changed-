# Project Context — Manovikas Adaptive Learning Engine

> Task 5B is implemented. The performance service uses the existing performance_records and student_baselines tables. success_rate remains unweighted. evidence_json includes weightedRate, weights, recordIds, correct, assistedCount, helpRequestedCount and policy. See OBJECTIVE_BASELINES.md for the gated import and getGradedWindow query.

> Task 4B is complete. The teacher Learning Profile editor uses the existing learning_profiles row. See LEARNING_PROFILE.md for explicit choices, global defaults and review semantics. Live adaptation remains pending.

> Task 3B update. Live capture now writes interaction_events and stimulus_events through the Task 5 bridge. RUNNER_CAPTURE.md supersedes historical statements about pending capture. See that document for event fields, timing, limits and review status.

> Phase 1 memory document. Read this together with the other files in
> `docs/adaptive-engine/` before starting any implementation task.

---

## 1. Project purpose

**Manovikas** is an offline-first educational desktop/web application for
**Manovikas Special School, Sasthamcotta, Kerala, India**. It is designed for
**neurodivergent students** attending a special education school.

The application currently provides:

- a student register with individual profiles,
- a library of reusable learning activities,
- reusable question sets,
- guided, auto-running activity sessions ("assessments") with Malayalam audio,
  music, visual feedback and a child-friendly interface,
- teacher observations and assistance logging during a session,
- automatic per-question timing/attempt recording,
- DOCX/CSV reports and per-student assessment history,
- an offline "Smart Search" (RAG) over activities, materials and notes.

We are extending the application with a **rule-based adaptive learning engine**.
The initial implementation must use **deterministic rules only**. Machine
learning is explicitly a future phase and must not be implemented now.

---

## 2. School observations (design inputs)

Collected during a school visit. These are **design inputs, not assumptions
about any individual student**. The engine must never hardcode student-specific
assumptions; every adjustment must be based on recorded evidence for that
student.

1. Students are not grouped exclusively by age.
2. Students within the same educational group demonstrate different learning
   and interaction abilities.
3. Some students communicate verbally while others require alternative
   communication methods.
4. Students solve identical puzzles using different approaches.
5. Students respond differently to colours, sounds, pictures and instructions.
6. Some students require repeated instructions.
7. Some students experience difficulty with precise motor interactions.
8. English comprehension is limited among the students observed.
9. All student-facing instructions must initially be in Malayalam.
10. Assessments must be based on curriculum learning objectives.

---

## 3. Educational objectives — nine curriculum modules

Every educational activity must have a specific **learning objective**. The
system must support different ways to practise and demonstrate the same
learning objective where appropriate.

| # | Curriculum module |
| --- | --- |
| 1 | Language development |
| 2 | Environmental awareness |
| 3 | Mathematical development |
| 4 | Social skills |
| 5 | Health and daily living |
| 6 | Vocational skills |
| 7 | Art and creativity |
| 8 | Physical and motor development |
| 9 | Technological skills |

**Gap identified in the current app:** built-in activities are grouped into
8 technical categories (Computer Awareness, Mouse Operations, Keyboard
Operations, Colour Activities, Picture Matching & Identification, Number
Activities, English Letters & Words, Drawing & Colouring) and carry no explicit
learning-objective or curriculum-module metadata. Bridging this is Task 1B in
`IMPLEMENTATION_PLAN.md`.

---

## 4. Phase 1 system objective

Build a **modular adaptive learning system** that can:

1. Track student interaction events.
2. Track presented educational stimuli.
3. Track learning performance.
4. Track assistance requirements.
5. Maintain individual student preferences.
6. Execute deterministic decision rules.
7. Recommend accessibility adjustments.
8. Modify approved activity configurations.
9. Record adaptation decisions.
10. Maintain individual performance baselines.
11. Generate teacher-readable progress information.
12. Prepare structured data for future research.

Task 5 added adaptive persistence integration: additive schema in
`electron/lib/db.ts`, repository `AdaptiveRepository`
(`electron/lib/adaptiveRepository.ts`), `adaptive.*` IPC/preload/web
parity, controlled JSON/CSV research export (authorization + consent
required; student ids/names and free text excluded by default) and
configurable retention/deletion controls. See
`DATA_DICTIONARY.md` §G and `ARCHITECTURE.md`.

---

## 5. Development constraints (hard rules)

- Inspect the existing implementation before writing code; reuse existing
  components, services and database systems.
- Do not rewrite the entire application.
- Do not change unrelated features.
- Do not redesign the existing interface unless required by the current task.
- Do not assume file paths; do not invent existing functions or database
  tables; do not introduce duplicate state management systems.
- Do not install unnecessary dependencies.
- Do not introduce a Python backend unless explicitly required in a future task.
- **Do not implement machine learning.**
- **Do not implement camera tracking** in the initial phases.
- **Do not change existing assessment scoring.**
- **Do not delete existing student data.**
- **Do not use real student data for automated testing.** Use synthetic
  fixtures only.
- Follow existing TypeScript conventions; avoid the `any` type in new code
  (legacy code still contains `any`; do not spread it further).
- Use small, reusable functions; keep business logic separate from UI
  components.
- Use configurable thresholds; do not hardcode student-specific assumptions.
- Use local storage through the existing persistence architecture (sql.js
  database behind `window.manovikas`; every IPC method must be mirrored in the
  browser backend — see `ARCHITECTURE.md`).
- Work one task at a time from `IMPLEMENTATION_PLAN.md`; update `PROGRESS.md`
  and the other memory documents after each completed task.

---

## 6. Educational and privacy rules (non-negotiable)

- **Never infer intelligence from response time.**
- **Never infer comprehension from speech ability.**
- **Never infer attention from head position.**
- **Never diagnose a student.**
- **Never punish students for requesting assistance.**
- **Never classify skipped activities as incorrect answers.**
- **Never treat accessibility accommodations as academic failure.**
- Always support teacher intervention (approve / override / pause / stop).
- Always respect student stop, pause and mute actions.
- Keep student information local. **Never send student details to external AI
  APIs.**
- Keep **learning practice separate from formal assessment**.

---

## 7. Runtime environment (verified)

- Electron 35 desktop app (Windows packaging configured via electron-builder)
  and a browser mode (`npm run dev:web`) added for development/testing.
- React 19 + TypeScript + Vite 6 + `react-router-dom` 7 (`HashRouter`).
- Local SQLite (sql.js/WASM) database, file-backed in Electron
  (`electron/lib/db.ts` + `electron/lib/storage.ts`) and IndexedDB-backed in
  the browser (`src/web/backend.ts`).
- No network calls in the app; narration uses OS speech voices + optional
  bundled audio clips.
- Default teacher login: `teacher` / `manovikas`.
- Data files (Electron): `userData/Manovikas_Learning_App/` with
  `Database/application.db`, `Student_Records/`, `Learning_Materials/`,
  `Backups/`, `Assets/`.
- Adaptive learning engine foundation (Task 1): `src/learning-engine/` —
  pure TypeScript domain types, configurable threshold types, and
  session/trial lifecycle.
- Interaction tracking layer (Task 2, in memory only): `tracking/` under
  `src/learning-engine/` — `InteractionTracker` (Pointer Events for mouse/
  touch/stylus, normalized coords, drag detection, pause-excluded latency,
  duplicate prevention, configurable `EventBuffer`, listener cleanup),
  `PerformanceTracker` (Task 1 `PerformanceRecord` creation, attempts,
  assistance, optional `responseClassification`) and an optional React adapter
  in `react/useInteractionTracker.ts`.
- Educational stimulus tracking layer (Task 3, in memory only):
  `StimulusTracker`, `AudioTracker` and `PresentationTracker` under
  `src/learning-engine/tracking/` record visual/audio stimuli at actual
  availability, teacher-configured presentation changes and non-causal
  associations with Task 2 interactions; an optional audio/narration adapter
  reuses existing audio services non-invasively.
- Deterministic adaptive decision engine (Task 4, in memory only):
  `src/learning-engine/decision/` — `DecisionTypes`, `DecisionPriority`,
  `DecisionRuleConfig`, `DecisionRules`, `DecisionHistory`, `DecisionEngine`
  implement rules R001–R014 with configurable thresholds, seven-level priority
  resolution, one-adaptation-variable-at-a-time, cooldowns/dedupe, scope
  isolation, teacher approval/override/resolution and separate
  proposed/applied/rejected/no-action logs. Pure TypeScript independent of
  React/Electron/DOM/DB; high-impact changes are proposed (never auto-applied).
- Session capture, profiles, baseline service and adjustment preview are available. Task 8 connects live decisions.

See `ARCHITECTURE.md` for the full verified architecture and
`DATA_DICTIONARY.md` for existing and proposed data fields.


## Task 8 • 2026-12-22

Live teacher controls are available. Automatic voice replay remains pending. See LIVE_RUNNER.md.
