# Current release · Classroom and administration

Start with [README](../../README.md) for migration and first-time account setup. Teacher access is separate from admin. Camera permissions, research, model data, audio analysis and backups are now under admin. [Read the data specification](../../docs/adaptive-engine/ADMIN_MODEL_DATA.md). Classroom additions include the activity builder, everyday practice, teacher voice attachments, help and real-world observations. All sections below are historical. Earlier demo credentials and menu instructions have been superseded.

# Task 10 · Teacher analytics and research dashboard

Open Learning Insights and select one student. Practice, Skills, Assessments and Research use separate views. See the [teacher walkthrough](TEACHER_INSIGHTS.md) for setup, data limits, permissions and tests. Earlier project notes follow.

## Teacher research schema v1

The teacher-facing projection in electron/lib/teacherResearch.ts applies to both desktop and browser downloads. This replaces the older renderer export format. Internal repository functions still have the older format. JSON has schema manovikas-teacher-v1 and an array called rows. CSV has the same fields in a header row. Empty cells represent unavailable or excluded data.

| Field | Meaning |
| --- | --- |
| participant | Random code scoped to one download |
| kind | sessions, activityTrials, interactionEvents, stimulusEvents, performanceRecords, adaptationDecisions, adaptationOutcomes or studentBaselines |
| session, trial, decision | Within-file links with S, T and D prefixes |
| activity, objective | Handbook codes where available, otherwise within-file A and O links |
| category, outcome, assistance | Allowlisted event, stimulus, rule, action, phase, result or support categories |
| attempt, responseMs, replays | Attempt number, response milliseconds and replay requests when recorded |
| sampleSize, successRate | Baseline sample count and recorded success fraction |

The projection drops raw identifiers, timestamps, input strings, full payloads, contact information, credential fields, teacher notes, consent records, vision summaries and audio assets. No export is automatically started. The newest permission by grant timestamp, with row order for ties, is authoritative. The separate graded reporting system remains identified.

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

# Data Dictionary — Manovikas Adaptive Learning Engine

> Task 8A update. `stimulus_events` AUDIO records may include `content.source: 'AUTO_REPLAY'` for automatic Malayalam instruction replay (`audioAssetId: 'instruction-replay-ml'`, `audioCategory: 'INSTRUCTION'`, `language: 'ml'`). No new table, column or schema migration was added; `source` is stored inside the existing stimulus `content` JSON. Manual replay has no `source`. See ADAPTIVE_NARRATION.md.

> Task 5B is implemented. The performance service uses the existing performance_records and student_baselines tables. success_rate remains unweighted. evidence_json includes weightedRate, weights, recordIds, correct, assistedCount, helpRequestedCount and policy. See OBJECTIVE_BASELINES.md for the gated import and getGradedWindow query.

> Task 4B is complete. The teacher Learning Profile editor uses the existing learning_profiles row. See LEARNING_PROFILE.md for explicit choices, global defaults and review semantics. Live adaptation remains pending.

> Task 3B update. Live capture now writes interaction_events and stimulus_events through the Task 5 bridge. RUNNER_CAPTURE.md supersedes historical statements about pending capture. See that document for event fields, timing, limits and review status.

> Section A documents **existing verified fields** relevant to the adaptive
> engine. Section B records the original design for proposed new fields/tables
> (design reference). Section C documents the **implemented TypeScript domain
> foundation** from Task 1 (`src/learning-engine/`). Section D documents the
> **implemented in-memory interaction tracking layer** from Task 2
> (`src/learning-engine/tracking/`). Section E documents the
> **implemented in-memory educational stimulus tracking layer** from Task 3
> (`StimulusTracker`, `AudioTracker`, `PresentationTracker`). Section F
> documents the **implemented deterministic adaptive decision engine** from
> Task 4 (`src/learning-engine/decision/`, rules R001–R014, in-memory
> decision history). **Task 5** (adaptive persistence integration & research
> export) is implemented: additive tables, a `teacher_observations` view,
> repository methods, Electron IPC/preload/web parity and controlled JSON/CSV
> exports are documented in Section G. Types are SQLite/TypeScript logical
> types; timestamps are ISO-8601 UTC strings; durations are milliseconds unless
> stated.

---

## A. Existing fields (verified in `electron/lib/db.ts`)

### A.1 `students`

| Field | Type | Unit / values | Purpose | Adaptive use |
| --- | --- | --- | --- | --- |
| `id` | TEXT PK | `S-XXXXXXXX` | Stable student identifier | Key for all adaptive records; pseudonymous for research export |
| `name` | TEXT | free text | Display name | Never sent externally; optional de-identification on export |
| `section` | TEXT | free text | Educational/class grouping (not age-based) | Teacher filtering only; **not** an adaptation input by itself |
| `grade` | TEXT | free text | Class/grade label | Display only; **not** an adaptation input by itself |
| `notes` | TEXT | free text | General teacher notes | Read-only context; structured prefs go to new profile tables |
| `folder_name` / `folder_path` | TEXT | virtual/real path | Record folder location | File storage only |
| `created_at` / `updated_at` | TEXT (ISO) | timestamp | Audit | Audit |
| `is_active` | INTEGER | 0/1 | Soft-delete flag | Lists filter on `1` |

### A.2 `activities`

| Field | Type | Unit / values | Purpose | Adaptive use |
| --- | --- | --- | --- | --- |
| `id` | TEXT PK | `builtin-*` or UUID | Activity identifier | Link to objectives/adaptations |
| `category` | TEXT | 8 current categories (see Architecture §1.8) | Library grouping | Fallback mode inference; **to be complemented by curriculum module** |
| `title` | TEXT | free text | Display title | Narration/title |
| `instructions` | TEXT | English text | Instruction | Display/narration fallback |
| `instructions_ml` | TEXT | Malayalam text | Instruction (Malayalam) | **Default student-facing language** |
| `config_json` | TEXT(JSON) | mode + mode-specific keys (see A.3) | Activity definition | Base config for `applyAdaptations()`; never mutated by engine |
| `is_builtin` | INTEGER | 0/1 | Built-in read-only flag | Seeding logic |
| `created_at` / `updated_at` | TEXT (ISO) | timestamp | Audit | Audit |

### A.3 `activities.config_json` / `assessment_questions.config` keys (by `mode`)

| Key | Type | Unit / values | Used by modes | Purpose |
| --- | --- | --- | --- | --- |
| `mode` | string | see Architecture §1.11 | all | Renderer dispatch |
| `prompt`, `prompt_ml` | string | text | identify-*, counting | On-screen question (EN / ML) |
| `options` | array | string or `{label,name,emoji,color,value,name_ml}` | identify-*, counting, identify-color/picture/number/letter | Choices shown |
| `answer` | string / string[] | matches option label / ordered sequence | identify-*, order, counting, fallback | Correctness reference (do not alter adaptively) |
| `count` | number | count | counting | Number of symbols shown |
| `symbol` | string | emoji/char | counting | Symbol to count |
| `items` | array | string or objects | order, group-select, identify | Pool/choices |
| `pairs` | array | `{left,right,leftColor?,rightColor?,leftEmoji?}` | match | Pair definitions |
| `targets` | array | string or `{label,color,...}` | group-select | Selectable cards |
| `selectLabel` / `target` | string | label | group-select | What to select |
| `targetLabel` | string | text | single/double/right-click | Button label |
| `targetText` | string | text | type-target, backspace-fix, free-text (check) | Expected typed text |
| `startText` | string | text | backspace-fix | Initial text |
| `placeholder` | string | text | free-text | Input placeholder |
| `shape` | string | `circle|star|heart|square` | color-shape | Shape to colour |
| `selectLabel` etc. | — | — | — | (as above) |

### A.4 `question_sets` / `question_set_items`

| Field | Type | Unit / values | Purpose |
| --- | --- | --- | --- |
| `question_sets.id` | TEXT PK | UUID | Question set id |
| `question_sets.name`, `description` | TEXT | text | Teacher-facing label/description |
| `question_sets.created_at`, `updated_at` | TEXT (ISO) | timestamp | Audit |
| `question_set_items.id` | TEXT PK | UUID | Item id |
| `question_set_items.question_set_id` | TEXT FK | — | Parent set |
| `question_set_items.activity_id` | TEXT FK | — | Activity reference |
| `question_set_items.position` | INTEGER | 1-based order | Ordering in set |
| `question_set_items.instructions_override` | TEXT | text (currently not surfaced to runner) | Future override support |
| `question_set_items.config_json` | TEXT(JSON) | object (currently not applied to runner config) | Future per-item overrides |

### A.5 `assessments`

| Field | Type | Unit / values | Purpose | Adaptive use |
| --- | --- | --- | --- | --- |
| `id` | TEXT PK | UUID (also folder name) | Session identifier | Group events/decisions per session |
| `student_id` | TEXT FK | `students.id` | Owner | Key |
| `question_set_id` / `question_set_name` | TEXT | references/name | What was run | Context |
| `folder_name` / `folder_path` | TEXT | path | Storage | Files only |
| `status` | TEXT | `not_started`, `in_progress`, `completed` | Session state | Formal assessment context |
| `started_at` | TEXT (ISO) | timestamp or NULL | Session start (set when welcome begins) | Audit (not ability) |
| `ended_at` | TEXT (ISO) | timestamp or NULL | Session end | Audit |
| `planned_duration_minutes` | INTEGER | minutes or NULL | Teacher scheduling hint; never auto-stops | Scheduling only |
| `report_path` | TEXT | path or NULL | Generated DOCX path | Reports |
| `created_at` / `updated_at` | TEXT (ISO) | timestamp | Audit | Audit |

### A.6 `assessment_questions`

| Field | Type | Unit / values | Purpose | Adaptive use |
| --- | --- | --- | --- | --- |
| `id` | TEXT PK | UUID | Level/question instance id | Key for attempts/events |
| `assessment_id` | TEXT FK | — | Parent session | Grouping |
| `question_number` | INTEGER | 1-based | Order in session | Progression |
| `activity_id` | TEXT FK | — | Activity run | Objective lookup |
| `question_set_item_id` | TEXT | item UUID or NULL | Source item | Traceability |
| `folder_path` | TEXT | path | Per-question storage | Files only |
| `status` | TEXT | `pending`, `in_progress`, `attempted`, `completed`, `skipped` | Level state | **`skipped` stays skipped, never incorrect** |
| `total_active_ms` | INTEGER | ms (sum of completed attempt durations) | Effort/pacing record | Reporting only — **not ability** |
| `started_at` / `completed_at` | TEXT (ISO) | timestamp or NULL | Level timing | Reporting |

### A.7 `attempts`

| Field | Type | Unit / values | Purpose | Adaptive use |
| --- | --- | --- | --- | --- |
| `id` | TEXT PK | UUID | Attempt id | Performance record link |
| `assessment_question_id` | TEXT FK | — | Level instance | Key |
| `attempt_number` | INTEGER | 1-based, auto-increment per question | Retry count | Evidence of retries (count only) |
| `started_at` / `completed_at` | TEXT (ISO) | timestamp | Attempt window | Pacing/reporting only |
| `duration_ms` | INTEGER | ms | Active duration excluding pauses | **Never used to infer intelligence/attention/comprehension** |
| `response_text` | TEXT | text / `[Drawing saved]` | Human-readable response | Teacher summary/reports |
| `response_json` | TEXT(JSON) | `{selected, matched, ordered, clicks, text, shapeColor, shape, ...}` | Structured response | Event/performance derivation |
| `drawing_path` | TEXT | path or NULL (Electron) | Saved PNG location | Evidence only |
| `is_correct` | INTEGER | `1` correct, `0` incorrect, `NULL` ungraded | Existing scoring output | Outcome for performance records (do not change scoring) |
| `notes` | TEXT | text or NULL | Reserved | — |

### A.8 `observations`

| Field | Type | Unit / values | Purpose | Adaptive use |
| --- | --- | --- | --- | --- |
| `id` | TEXT PK | UUID | Observation id | Decision evidence |
| `assessment_id` | TEXT FK | — | Session | Grouping |
| `assessment_question_id` | TEXT FK | nullable | Level (null = general session note) | Scope |
| `observation_type` | TEXT | `Independent`, `Verbal assistance`, `Repeated instruction`, `Audio instruction`, `Visual demonstration`, `Physical assistance`, `Teacher guidance`, `Other` | What teacher recorded | Assistance detection (e.g. repeated instruction) |
| `assistance_level` | TEXT | currently same value as `observation_type` | Assistance requirement | Assistance support rules |
| `notes` | TEXT | text | Teacher free note | Teacher-readable context only |
| `created_at` | TEXT (ISO) | timestamp | When recorded | Recency |

### A.9 `settings` (key/value, JSON-encoded values)

| Key | Type | Default | Purpose |
| --- | --- | --- | --- |
| `reduceMotion` | boolean | `false` | Calm display |
| `language` | `'en'\|'ml'\|'both'` | `'ml'` | On-screen instruction language (fresh default since 2026-12-23) |
| `teacherName` | string | `'Teacher'` | Greeting |
| `musicEnabled` | boolean | `false` | Background music (fresh default since 2026-12-23) |
| `soundEffects` | boolean | `false` | SFX (fresh default since 2026-12-23) |
| `voiceNarration` | boolean | `true` | TTS/clips |
| `narrationLanguage` | `'ml'\|'en'\|'both'` | `'ml'` | Narration language (fresh default since 2026-12-23) |
| `autoAdvance` | boolean | `true` | Auto move to next level |
| `mlSpeaker` | `'meera'\|'arjun'` (optional) | absent → `meera` | Bundled offline Malayalam voice pack |
| `mlRate` | number 0.85–1.1 (optional) | absent → `1` | Bundled/system Malayalam speaking pace |

> Existing stored settings rows override these defaults; no preference is
> rewritten on upgrade. Only fresh installs without stored rows see the
> 2026-12-23 defaults.

> Proposed adaptive rule thresholds should live under a new settings key
> (e.g. `adaptiveRuleConfig`, JSON) so they stay configurable through the same
> mechanism.

### A.10 Other existing tables (not adaptive inputs)

- `teachers(id, username, password, display_name, created_at)` — local auth
  only; never include credentials in exports/logs.
- `materials(id, title, subject, topic, type, file_name, stored_path,
  created_at)` — learning resources; not part of adaptive events.

---

## B. Proposed new fields / tables (Task 2 design — design reference; actual schema in Section G)

All new tables are additive (`CREATE TABLE IF NOT EXISTS`); no existing table
is altered or deleted. Every table carries `id TEXT PRIMARY KEY` (UUID) and
`created_at TEXT` ISO timestamp unless noted. The actual Task 5 schema (tables,
view, indexes, repository methods, export and retention controls) is
documented in Section G.

### B.1 `curriculum_objectives` (or static `objectives.ts` catalogue)

| Field | Type | Unit / values | Purpose |
| --- | --- | --- | --- |
| `id` | TEXT PK | e.g. `MATH-COUNT-04` | Stable objective id |
| `module_id` | INTEGER | 1–9 | Curriculum module (see PROJECT_CONTEXT §3) |
| `title_en`, `title_ml` | TEXT | text | Teacher-facing objective (Malayalam required) |
| `description` | TEXT | text | Observable, non-diagnostic criterion |
| `order_index` | INTEGER | ordering | Curriculum sequencing |
| `is_active` | INTEGER | 0/1 | Availability |

### B.2 `activity_objectives`

| Field | Type | Unit / values | Purpose |
| --- | --- | --- | --- |
| `activity_id` | TEXT FK | `activities.id` | Activity |
| `objective_id` | TEXT FK | `curriculum_objectives.id` | Primary objective |
| `is_primary` | INTEGER | 0/1 | Allow multiple demonstration routes per objective |
| `curriculum_module` | INTEGER | 1–9 | Denormalised display/filter |
| PRIMARY KEY | (`activity_id`, `objective_id`) | — | Uniqueness |

### B.3 `student_learning_profiles` (one row per student)

| Field | Type | Unit / values | Purpose |
| --- | --- | --- | --- |
| `student_id` | TEXT PK/FK | `students.id` | Owner |
| `communication_mode` | TEXT | `verbal`, `aided`, `non_verbal`, `unspecified` | Support planning; **never scored as comprehension** |
| `instruction_language` | TEXT | `ml`, `en`, `both` (default `ml`) | Student-facing instruction language |
| `narration_enabled` | INTEGER | 0/1 or NULL (inherit global) | Audio support |
| `narration_language` | TEXT | `ml`, `en`, `both`, NULL | Narration preference |
| `music_preference` | TEXT | `likes`, `dislikes`, `neutral`, `unspecified` | Sensory preference (teacher-entered) |
| `motion_preference` | TEXT | `reduced`, `normal`, `unspecified` | Reduce motion |
| `input_supports_json` | TEXT(JSON) | `{largeTargets, singleTapAlternative, ...}` booleans | Motor accessibility supports |
| `prompt_supports_json` | TEXT(JSON) | `{repeatInstructions, visualDemonstration, ...}` | Instruction supports |
| `teacher_verified` | INTEGER | 0/1 | Only teacher-confirmed data drives rules |
| `notes` | TEXT | text | Non-diagnostic notes |
| `updated_at` | TEXT (ISO) | timestamp | Audit |

### B.4 `student_preferences`

| Field | Type | Unit / values | Purpose |
| --- | --- | --- | --- |
| `student_id` | TEXT FK | — | Owner |
| `preference_type` | TEXT | `colour`, `sound`, `picture`, `character`, `reinforcer`, `other` | Category (from school observation 5) |
| `value` | TEXT | e.g. `red`, `soft chime`, `animals` | Preferred stimulus |
| `source` | TEXT | `teacher`, `observed_suggested` | Provenance (`observed_suggested` needs confirmation) |
| `confidence` | TEXT | `confirmed`, `suggested` | Teacher confirmation state |
| `created_at` | TEXT (ISO) | timestamp | Audit |

### B.5 `interaction_events` (append-only)

| Field | Type | Unit / values | Purpose |
| --- | --- | --- | --- |
| `id` | TEXT PK | UUID | Event id |
| `student_id` | TEXT FK | — | Subject |
| `assessment_id` | TEXT FK nullable | — | Session (nullable for future practice mode) |
| `assessment_question_id` | TEXT FK nullable | — | Level |
| `attempt_id` | TEXT FK nullable | — | Attempt |
| `objective_id` | TEXT nullable | objective id | Learning objective context |
| `event_type` | TEXT | typed catalogue (see below) | What happened |
| `payload_json` | TEXT(JSON) | structured, no raw PII | Event details (e.g. option label, help type) |
| `effective_config_hash` | TEXT nullable | hash | Which adapted config was active |
| `occurred_at` | TEXT (ISO) | timestamp | Event time (ordering only) |

Event catalogue (minimum): `SESSION_STARTED`, `SESSION_PAUSED`, `SESSION_RESUMED`,
`SESSION_COMPLETED`, `SESSION_CANCELLED`, `TRIAL_STARTED`, `TRIAL_COMPLETED`,
`LEVEL_PRESENTED`, `INSTRUCTION_NARRATED`, `INSTRUCTION_REPLAYED`,
`HELP_REQUESTED`, `ATTEMPT_STARTED`, `ATTEMPT_COMPLETED`, `PAUSED`, `RESUMED`,
`STOPPED`, `SKIPPED`, `ROUND_RESET`, `MUSIC_TOGGLED`, `OBSERVATION_ADDED`,
`DECISION_PROPOSED`, `DECISION_APPROVED`, `DECISION_REJECTED`,
`TEACHER_OVERRIDE`, `ASSESSMENT_COMPLETED`; optional renderer-level events
`OPTION_SELECTED`, `PAIR_SELECTED`, `ITEM_PLACED`, `TEXT_ENTERED`,
`COLOUR_PICKED`, `CANVAS_STROKE_STARTED`.
**Authoritative TypeScript catalogues:** Task 1
`INTERACTION_EVENT_TYPES` (`src/learning-engine/types/InteractionEvent.ts`,
Section C.1) extended in Task 2 with the 18 interaction-tracking event types
(`TRACKING_EVENT_TYPES` in `src/learning-engine/types/TrackingEvent.ts`,
Section D). `TrackedInteractionEvent` converts to this `InteractionEvent` shape
via `toInteractionEvent()` and may carry an optional `stimulusId` for Task 3
association (included in flat payload). DB `event_type` persistence, API parity
and production runner capture are **Task 3B** (pending; in-memory Task 2/3
records only until then).
**Not stored:** raw keystroke logs, continuous pointer traces, personal text,
camera data, biometrics.

### B.6 `presented_stimuli` (append-only)

| Field | Type | Unit / values | Purpose |
| --- | --- | --- | --- |
| `id` | TEXT PK | UUID | Stimulus record id |
| `student_id`, `assessment_id`, `assessment_question_id` | TEXT | ids | Context |
| `activity_id` | TEXT | activity id | Source |
| `objective_id` | TEXT | objective id | Learning objective |
| `stimulus_type` | TEXT | `instruction_text`, `narration`, `prompt`, `option_set`, `colour`, `sound`, `image`, `demo` | What was presented |
| `language` | TEXT | `ml`, `en`, `both` | Language of presentation |
| `content_json` | TEXT(JSON) | e.g. `{text, colour, count, optionsShown, aid}` | Snapshot of what the child actually saw/heard |
| `adaptation_decision_id` | TEXT nullable | decision id | Which adaptation caused it |
| `presented_at` | TEXT (ISO) | timestamp | Presentation time |

> **Task 3 update:** in-memory educational stimulus tracking is implemented in
> Section E (`VisualStimulusRecord`, `AudioStimulusRecord`,
> `PresentationConfigChange`, `StimulusInteractionAssociation`). It records
> richer typed fields and config changes without persisting anything. Mapping
> these Section E records into `presented_stimuli` (and persisting Task 2/3
> interaction, stimulus and association records) plus runner/renderer capture
> is **Task 3B**; no DB table/API changes exist yet.

### B.7 `performance_records` (one per attempt or skip-derived observation)

| Field | Type | Unit / values | Purpose |
| --- | --- | --- | --- |
| `id` | TEXT PK | UUID | Record id |
| `student_id`, `assessment_id`, `assessment_question_id`, `attempt_id` | TEXT | ids | Context |
| `objective_id` | TEXT | objective id | Baseline grouping |
| `outcome` | TEXT | `correct`, `incorrect`, `ungraded`, `skipped` | Outcome (skips never incorrect) |
| `assistance_level` | TEXT | observation type / `none` | Support used at time of attempt |
| `attempt_number` | INTEGER | 1-based | Retry count on this level |
| `assistance_requested` | INTEGER | 0/1 | Help/listen request flag (not penalised) |
| `adaptation_decision_ids` | TEXT(JSON array) | decision ids | Adaptations active |
| `recorded_at` | TEXT (ISO) | timestamp | Audit |

### B.8 `student_baselines`

| Field | Type | Unit / values | Purpose |
| --- | --- | --- | --- |
| `id` | TEXT PK | UUID | Baseline snapshot id |
| `student_id`, `objective_id` | TEXT | ids | Key |
| `window_size` | INTEGER | attempts (default 5) | Rolling window config used |
| `sample_size` | INTEGER | graded attempts in window | Evidence count |
| `success_rate` | REAL | 0–1 | Graded correct ÷ graded attempts |
| `band` | TEXT | `emerging`, `developing`, `secure`, `insufficient_data` | Deterministic band (thresholds in DECISION_RULES) |
| `computed_at` | TEXT (ISO) | timestamp | Snapshot time |
| `evidence_json` | TEXT(JSON) | attempt/record ids | Traceability |

### B.9 `adaptation_decisions` (append-only log)

| Field | Type | Unit / values | Purpose |
| --- | --- | --- | --- |
| `id` | TEXT PK | UUID | Decision id |
| `student_id`, `assessment_id`, `assessment_question_id` | TEXT | ids | Context |
| `objective_id` | TEXT nullable | objective id | Context |
| `rule_id` | TEXT | e.g. `R-ACC-02` | Which deterministic rule fired |
| `priority` | INTEGER | higher = more important | Conflict resolution audit |
| `action_type` | TEXT | catalogue action (e.g. `REDUCE_OPTIONS`) | Proposed adjustment |
| `action_params_json` | TEXT(JSON) | e.g. `{maxOptions: 3}` | Parameters |
| `input_snapshot_json` | TEXT(JSON) | counts/bands/events summary (no time-derived ability) | Explainability |
| `explanation` | TEXT | non-diagnostic teacher-readable sentence | Transparency |
| `approval_status` | TEXT | `AUTO_APPLIED`, `PENDING`, `APPROVED`, `REJECTED`, `OVERRIDDEN` | Teacher control |
| `approved_by` | TEXT nullable | teacher id | Audit |
| `applied_config_diff_json` | TEXT(JSON) nullable | before/after subset | What actually changed |
| `decided_at` / `resolved_at` | TEXT (ISO) | timestamps | Audit |

### B.10 `rule_settings` (or settings key `adaptiveRuleConfig`)

| Field | Type | Unit / values | Purpose |
| --- | --- | --- | --- |
| `key` | TEXT PK | threshold/rule name | Configurable parameter |
| `value_json` | TEXT(JSON) | number/boolean/object | Current value |
| `updated_at` | TEXT (ISO) | timestamp | Audit |

Default thresholds are listed in `DECISION_RULES.md` §4.

### B.11 Teacher-rated adaptation usefulness (optional, Task 9)

| Field | Type | Unit / values | Purpose |
| --- | --- | --- | --- |
| `decision_id` | TEXT FK | decision id | Which adaptation |
| `helpfulness` | TEXT | `helpful`, `not_helpful`, `unsure` | Teacher judgement for progress summaries |
| `note` | TEXT | text | Optional note |
| `rated_at` | TEXT (ISO) | timestamp | Audit |

---

## C. Implemented TypeScript domain foundation (Task 1 — `src/learning-engine/`)

> **Status:** Task 1 implemented pure TypeScript contracts and the in-memory
> session/trial lifecycle. Task 2 added the in-memory interaction tracking
> layer (Section D: `types/TrackingEvent.ts`, `config/TrackingConfig.ts`,
> `tracking/*`, optional `react/useInteractionTracker.ts`). Task 3 added the
> in-memory educational stimulus tracking layer (Section E:
> `types/StimulusTracking.ts`, `config/StimulusTrackingConfig.ts`,
> `tracking/StimulusTracker.ts`, `AudioTracker.ts`, `PresentationTracker.ts`,
> optional `integrations/audioNarrationAdapter.ts`). No database tables,
> persistence, production activity wiring, rule evaluation or UI integration
> exists yet (DB persistence/runner capture is Task 3B). Exported from
> `src/learning-engine/index.ts` (React hook and audio/narration adapter
> excluded to keep the root barrel pure); unit tests under
> `src/learning-engine/__tests__/` run with `npm run test:engine`.
> Enum-like unions use UPPER_SNAKE_CASE; DB persistence will define text
> mappings later.

### C.1 Enumerations / string-literal unions

| Type | Allowed values | Notes |
| --- | --- | --- |
| `SessionState` | `IDLE`, `STARTING`, `ACTIVE`, `PAUSED`, `COMPLETED`, `CANCELLED` | Validated by `SESSION_STATE_TRANSITIONS`; terminal states have no outgoing transitions |
| `SessionMode` | `FORMAL_ASSESSMENT`, `PRACTICE` | Practice mode is not implemented yet |
| `ActivityPhase` | `DEMONSTRATION`, `GUIDED_PRACTICE`, `INDEPENDENT_PRACTICE`, `REAL_WORLD_OBSERVATION` | Set per trial; engine default is `INDEPENDENT_PRACTICE` (configurable) |
| `TrialStatus` | `IN_PROGRESS`, `PAUSED`, `COMPLETED`, `CANCELLED` | Paused/resumed with session; open trial closes as `CANCELLED` when session ends/cancels |
| `AssistanceType` | `NONE`, `VERBAL_PROMPT`, `VISUAL_PROMPT`, `DEMONSTRATION`, `DIRECT_ASSISTANCE` | **Separate** from communication methods and accessibility accommodations |
| `CommunicationMethod` | `VERBAL`, `AIDED`, `NON_VERBAL`, `UNSPECIFIED` | Student profile only; never an assistance level or ability judgement |
| `AccessibilityAccommodationType` | `MALAYALAM_FIRST`, `LARGE_TARGETS`, `REDUCED_MOTION`, `CALM_MODE`, `NO_TIMER`, `SINGLE_TAP_ALTERNATIVE`, `VISUAL_DEMONSTRATION`, `REPEATED_INSTRUCTIONS`, `ICON_SUPPORT` | Teacher-approved supports; never academic failure |
| `InstructionLanguage` | `ml`, `en`, `both` | Matches existing app settings values |
| `SensoryPreference` | `LIKES`, `DISLIKES`, `NEUTRAL`, `UNSPECIFIED` | Music/sound preference |
| `MotionPreference` | `REDUCED`, `NORMAL`, `UNSPECIFIED` | Motion preference |
| `PerformanceOutcome` | `CORRECT`, `INCORRECT`, `UNGRADED`, `SKIPPED` | `SKIPPED` never treated as incorrect; ungraded excluded from success rates |
| `StimulusType` | `INSTRUCTION_TEXT`, `NARRATION`, `PROMPT`, `OPTION_SET`, `COLOUR`, `SOUND`, `IMAGE`, `DEMONSTRATION` | Presented stimulus catalogue |
| `AdaptationActionType` | `MALAYALAM_FIRST`, `REPEAT_INSTRUCTION`, `INCREASE_TARGET_SIZE`, `REDUCE_DISTRACTIONS`, `NO_TIMER`, `SIMPLIFY_GESTURE`, `OFFER_RESPONSE_SUPPORT`, `PREFERRED_STIMULUS`, `FEEDBACK_STYLE`, `REDUCE_OPTIONS`, `CHUNK_TASK`, `SHOW_EXAMPLE`, `VISUAL_DEMONSTRATION`, `SUGGEST_ENRICHMENT`, `NO_CHANGE` | Decision outcome vocabulary; no rules implemented |
| `AdaptationApprovalStatus` | `AUTO_APPLIED`, `PENDING`, `APPROVED`, `REJECTED`, `OVERRIDDEN` | Teacher control states |
| `InteractionEventType` | Task 1 list plus Task 2 tracking events in Section D.1: `SESSION_STARTED`, `SESSION_PAUSED`, `SESSION_RESUMED`, `SESSION_COMPLETED`, `SESSION_CANCELLED`, `TRIAL_STARTED`, `TRIAL_COMPLETED`, `LEVEL_PRESENTED`, `INSTRUCTION_NARRATED`, `INSTRUCTION_REPLAYED`, `HELP_REQUESTED`, `ATTEMPT_STARTED`, `ATTEMPT_COMPLETED`, `PAUSED`, `RESUMED`, `STOPPED`, `SKIPPED`, `ROUND_RESET`, `MUSIC_TOGGLED`, `OBSERVATION_ADDED`, `DECISION_PROPOSED`, `DECISION_APPROVED`, `DECISION_REJECTED`, `TEACHER_OVERRIDE`, `ASSESSMENT_COMPLETED`, `OPTION_SELECTED`, `PAIR_SELECTED`, `ITEM_PLACED`, `TEXT_ENTERED`, `COLOUR_PICKED`, `CANVAS_STROKE_STARTED`, `ACTIVITY_STARTED`, `ACTIVITY_COMPLETED`, `TARGET_SELECTED`, `TARGET_MISSED`, `POINTER_DOWN`, `POINTER_UP`, `DRAG_STARTED`, `DRAG_COMPLETED`, `DRAG_FAILED`, `ANSWER_SUBMITTED`, `HINT_PROVIDED`, `BREAK_REQUESTED`, `ACTIVITY_SKIPPED`, `TEACHER_INTERVENTION` | Authoritative append-only catalogue; Task 2 tracking layer emits the 18-type subset in Section D.1 |
| `CurriculumModuleId` | `1`–`9` (derived from `CURRICULUM_MODULES`) | Module titles from `PROJECT_CONTEXT.md` §3 |

### C.2 Implemented interfaces

| Interface | File (under `src/learning-engine/`) | Fields / purpose |
| --- | --- | --- |
| `CurriculumModule` | `types/LearningObjective.ts` | `id`, `titleEn`; `CURRICULUM_MODULES` constant lists all 9 modules |
| `LearningObjective` | `types/LearningObjective.ts` | `id`, `moduleId`, `titleEn`, `titleMl`, `description`, `observableCriteria[]`, `orderIndex`, `isActive` |
| `AccessibilityAccommodation` | `types/StudentLearningProfile.ts` | `type`, `enabled`, `teacherVerified`, `notes?` |
| `PromptSupports` / `InputSupports` | `types/StudentLearningProfile.ts` | `{repeatInstructions, visualDemonstration}` / `{largeTargets, singleTapAlternative, extendedResponseTime}` |
| `StudentLearningPreferences` | `types/StudentLearningProfile.ts` | `instructionLanguage`, `narrationEnabled` (`boolean \| null`), `narrationLanguage`, `musicPreference`, `soundPreference`, `motionPreference`, `prefersTimerHidden`, preferred colours/sounds/pictures/reinforcers, `promptSupports`, `inputSupports`, `notes?` |
| `StudentLearningProfile` | `types/StudentLearningProfile.ts` | `studentId`, `preferences`, `communicationMethod`, `accessibilityAccommodations[]`, `teacherVerified`, `updatedAt?` |
| `SessionConfig` | `types/LearningSession.ts` | `studentId`, `learningObjectiveIds[]`, `mode`, optional `activityIds[]`, `assessmentId`, `plannedDurationMinutes` |
| `LearningSession` | `types/LearningSession.ts` | `id`, `config`, `state`, `currentTrialId`, `trialIds[]`, `createdAt`, `startedAt`, `pausedAt`, `endedAt` |
| `StartTrialInput` / `CompleteTrialInput` | `types/ActivityTrial.ts` | start: optional `phase`, `activityId`, `objectiveId`; complete: optional `assistanceType`, `outcome` |
| `ActivityTrial` | `types/ActivityTrial.ts` | `id`, `sessionId`, `studentId`, `activityId`, `objectiveId`, `phase`, `status`, `assistanceType`, `outcome`, `startedAt`, `pausedAt`, `endedAt` |
| `InteractionEvent` | `types/InteractionEvent.ts` | `id`, `studentId`, `sessionId`, `trialId?`, `objectiveId?`, `type`, `payload` (flat structured record; Task 2 `toInteractionEvent()` includes optional `stimulusId`), `effectiveConfigHash?`, `occurredAt` |
| `StimulusEvent` | `types/StimulusEvent.ts` | `id`, `studentId`, `sessionId`, `trialId?`, `activityId?`, `objectiveId?`, `type`, `language`, `content` (structured record), `adaptationDecisionId?`, `presentedAt`; Task 3 adds typed in-memory records in Section E |
| `PerformanceRecord` | `types/PerformanceRecord.ts` | `id`, `studentId`, `sessionId`, `trialId`, `objectiveId`, `outcome`, `assistanceType`, `attemptNumber`, `isFirstAttempt`, `assistanceRequested`, optional `responseClassification` (`ANSWER` \| `MISSED_TAP` \| `ACCESSIBILITY_FAILURE`; Task 4 additive), `adaptationDecisionIds[]`, `recordedAt` |
| `AdaptationDecision` | `types/AdaptationDecision.ts` | `id`, `studentId`, `sessionId`, `trialId?`, `objectiveId?`, `ruleId`, `priority`, `actionType`, `actionParams`, `inputSnapshot`, `explanation`, `approvalRequired`, `approvalStatus`, `approvedBy?`, `appliedConfigDiff?`, `decidedAt`, `resolvedAt?` (Task 1 foundation type; the Task 4 engine logs `DecisionRecord` in Section F) |
| `EngineConfig` | `config/EngineConfig.ts` | `sessionIdPrefix` (`sess`), `trialIdPrefix` (`trial`), `defaultPhase` (`INDEPENDENT_PRACTICE`), `ruleConfig` |
| `RuleConfig` | `config/RuleConfig.ts` | Typed threshold groups (`baseline`, `assistance`, `motor`, `scaffold`, `adaptation`, `options`, `chunk`, `enrichment`) with defaults from `DECISION_RULES.md` §4; no rule logic |

### C.3 Lifecycle functions and transition rules (in-memory only)

- `LearningEngine` is a thin facade over `SessionManager`; both are pure
  TypeScript (no React/DOM/DB/Electron imports). `uuid` (existing dependency)
  generates `sess_<uuid>` and `trial_<uuid>` identifiers. Optional injected
  `now` and `generateId` dependencies exist for deterministic tests.
- Methods: `startSession(config)`, `startTrial(input?)`, `completeTrial(input?)`,
  `pauseSession()`, `resumeSession()`, `endSession()`, `cancelSession()`, plus
  accessors `getSession()`, `getCurrentTrial()`, `getTrial(id)`,
  `listTrials()`, `getRuleConfig()`.
- Allowed session transitions: `IDLE -> STARTING`, `STARTING -> ACTIVE |
  CANCELLED`, `ACTIVE -> PAUSED | COMPLETED | CANCELLED`, `PAUSED -> ACTIVE |
  COMPLETED | CANCELLED`; `COMPLETED` and `CANCELLED` are terminal. A second
  `startSession` on the same engine is rejected; create a new engine for a new
  session.
- `startSession` synchronously validates `IDLE -> STARTING -> ACTIVE` and
  returns the session in `ACTIVE` with `startedAt` set.
- `pauseSession` requires `ACTIVE` and pauses an open trial; `resumeSession`
  requires `PAUSED` and resumes it. `startTrial`/`completeTrial` require
  `ACTIVE`; at most one trial may be open at a time. `endSession` is allowed
  from `ACTIVE` or `PAUSED` and closes any open trial as `CANCELLED`;
  `cancelSession` is allowed from `STARTING`/`ACTIVE`/`PAUSED` and closes any
  open trial as `CANCELLED`.
- Invalid operations throw `SessionLifecycleError` with a code
  (`SESSION_ALREADY_EXISTS`, `SESSION_NOT_STARTED`, `INVALID_SESSION_STATE`,
  `INVALID_SESSION_TRANSITION`, `ACTIVE_TRIAL_EXISTS`, `NO_ACTIVE_TRIAL`,
  `INVALID_TRIAL_STATE`). Returned session/trial objects and lists are clones,
  so callers cannot mutate internal engine state.
- No timestamps other than lifecycle audit timestamps are collected; no
  duration/response-time logic exists in the Task 1 session lifecycle. Unit
  tests use synthetic IDs only (`TEST-STUDENT-A`, `MATH-COUNT-01`).

---

## D. Implemented interaction tracking layer (Task 2 — `src/learning-engine/`)

> **Status:** implemented as an in-memory, React-independent TypeScript layer
> reusing Task 1 types (`InteractionEvent`, `PerformanceRecord`,
> `AssistanceType`, `PerformanceOutcome`, ID aliases). It is **not** wired
> into production activities and does **not** persist to the database. Task 3
> (Section E) adds an optional `stimulusId` reference on tracked events and
> non-causal associations; DB persistence/runner capture is Task 3B. Unit tests
> live in `__tests__/interactionTracking.test.ts`,
> `__tests__/performanceTracking.test.ts` and `__tests__/stimulusTracking.test.ts`
> (run with `npm run test:engine`).

### D.1 Tracked event catalogue (`TRACKING_EVENT_TYPES`)

All values are members of the Task 1 `InteractionEventType` catalogue.

| Event type (`interactionType`) | Emitted when | Notable fields populated |
| --- | --- | --- |
| `ACTIVITY_STARTED` | `startActivity()`; starts active timing, sets prompt mark to 0 | `activityId`, `objectiveId`, `trialId`, `attemptNumber`, `elapsedTimeMs = 0` |
| `ACTIVITY_COMPLETED` | `completeActivity()` (allowed from ACTIVE or PAUSED) | `elapsedTimeMs`, `assistanceType`, optional `outcome`, `inputMethod` |
| `TARGET_SELECTED` | Pointer press + release on the same `data-target-id` target (no drag) or manual `recordTargetSelected()` | pointer geometry + target fields, `responseLatencyMs`, `assistanceType`, optional `outcome` |
| `TARGET_MISSED` | Background tap, or press/release mismatch (incl. target → background without drag), or manual `recordTargetMissed()` | pointer geometry, target fields of start target when present, `responseLatencyMs` |
| `POINTER_DOWN` | Browser `pointerdown` on attached activity surface (primary pointer) | `inputMethod`, normalized coords, target fields if on a target |
| `POINTER_UP` | Browser `pointerup` on attached activity surface | `inputMethod`, normalized coords, target fields if released on a target |
| `DRAG_STARTED` | First `pointermove` from a target exceeding `dragThresholdPx` (emitted once; further moves are not logged) | source target fields, coords, `inputMethod` |
| `DRAG_COMPLETED` | Drag release lands on any target (resolved via `elementFromPoint` when available) | drop target fields, coords, `responseLatencyMs` |
| `DRAG_FAILED` | Drag release lands on the background | source target fields, release coords, `distanceFromTarget`, `responseLatencyMs` |
| `ANSWER_SUBMITTED` | `recordAnswerSubmitted()` (no answer text accepted/stored) | `responseLatencyMs`, `assistanceType`, optional `outcome`, `inputMethod` |
| `INSTRUCTION_REPLAYED` | `recordInstructionReplayed()` | `elapsedTimeMs` |
| `HELP_REQUESTED` | `recordHelpRequested()`; not penalised | `elapsedTimeMs` |
| `HINT_PROVIDED` | `recordHintProvided()`; defaults `assistanceType` to `VERBAL_PROMPT` and makes it current | `assistanceType`, `elapsedTimeMs` |
| `BREAK_REQUESTED` | `recordBreakRequested()` | `elapsedTimeMs` |
| `ACTIVITY_SKIPPED` | `skipActivity()` (ACTIVE or PAUSED); outcome always `SKIPPED` | `outcome = SKIPPED`, `elapsedTimeMs`; never `INCORRECT` |
| `SESSION_PAUSED` | `recordSessionPaused()`; freezes active timing, cancels any gesture, ignores subsequent events until resume | `elapsedTimeMs` at pause |
| `SESSION_RESUMED` | `recordSessionResumed()`; resumes active timing | `elapsedTimeMs` excluding paused time |
| `TEACHER_INTERVENTION` | `recordTeacherIntervention()`; non-NONE `assistanceType` becomes current | `assistanceType`, optional `outcome` |

Any non-lifecycle event can also be recorded via `track({ interactionType,
... })`; lifecycle events must use their dedicated method. `pointercancel`
clears the in-progress gesture silently; no pointer-move events are ever
recorded.

### D.2 `TrackedInteractionEvent` fields

`TrackedInteractionEvent` extends `Omit<InteractionEvent, 'id' | 'type' |
'payload' | 'occurredAt'>` and adds the Task 2 structured fields. Fields are
omitted when not applicable. `toInteractionEvent(event)` maps it to the Task 1
append-only shape: `eventId → id`, `interactionType → type`,
`timestamp → occurredAt`, and remaining optional fields into flat `payload`.

| Field | Type / unit | Source / meaning |
| --- | --- | --- |
| `eventId` | `string` (`InteractionEventId`) | Generated `evt_<uuid>` by default (configurable prefix); caller may supply one; duplicate ids per tracker are dropped |
| `studentId` | `string` (`StudentId`) | From tracker context (required) |
| `sessionId` | `string` (`SessionId`) | From tracker context (required) |
| `trialId` | `string` (`TrialId`), optional | Context or `startActivity` input |
| `activityId` | `string`, optional | Context or `startActivity` input |
| `objectiveId` | `string` (`ObjectiveId`), optional | Context or `startActivity` input |
| `timestamp` | UTC ISO-8601 string | `new Date().toISOString()` by default (`occurredAt` in mapped event) |
| `elapsedTimeMs` | ms, 2 dp | Active time since `ACTIVITY_STARTED`, excluding paused intervals |
| `interactionType` | `TrackingEventType` | One of the 18 values in D.1 |
| `stimulusId` | string, optional | Reference to a Task 3 stimulus record for association; set per event, via `TrackEventInput.stimulusId`, or `setCurrentStimulusId()`; mapped into `toInteractionEvent().payload.stimulusId` |
| `inputMethod` | `MOUSE` \| `TOUCH` \| `STYLUS` \| `UNKNOWN` | Pointer Events `pointerType`: mouse → MOUSE, touch → TOUCH, pen → STYLUS |
| `targetId` | string, optional | Value of `data-target-id` on the target (source for drag start/fail; drop target for drag completion) |
| `targetWidth` / `targetHeight` | CSS px, 2 dp | Target bounding box at interaction time |
| `normalizedPointerX` / `normalizedPointerY` | 0–1, 4 dp | Pointer position relative to activity bounds (clamped to edges) |
| `distanceFromTarget` | CSS px, 2 dp | Euclidean distance from pointer to target centre |
| `responseLatencyMs` | ms, 2 dp | Active time from prompt mark (`ACTIVITY_STARTED` or `markPromptShown()`) to response event; excludes paused time. Set for `TARGET_SELECTED`, `TARGET_MISSED`, `DRAG_COMPLETED`, `DRAG_FAILED`, `ANSWER_SUBMITTED` |
| `attemptNumber` | positive integer, optional | Context / `startActivity` input / per-event input / `setAttemptNumber()` |
| `assistanceType` | `NONE`, `VERBAL_PROMPT`, `VISUAL_PROMPT`, `DEMONSTRATION`, `DIRECT_ASSISTANCE` | Current assistance for target/drag/answer/activity-end/hint/teacher-intervention events, or explicit input |
| `outcome` | `CORRECT`, `INCORRECT`, `UNGRADED`, `SKIPPED`, optional | Explicit input; `ACTIVITY_SKIPPED` always records `SKIPPED` |
| `effectiveConfigHash` | string, optional | Inherited from Task 1 `InteractionEvent` via context |

**Privacy:** no fields accept free text, answer text, typed characters,
keystrokes, raw pointer trails or continuous move coordinates. Pointer-move
focus/touch data is never stored; only structured geometry at event time.

### D.3 Configuration (`config/TrackingConfig.ts`)

| Key | Default | Purpose |
| --- | --- | --- |
| `eventBufferSize` | `500` | Capacity of the per-tracker `EventBuffer<TrackedInteractionEvent>` (oldest evicted on overflow) |
| `duplicateWindowMs` | `1000` | Monotonic time window in which the same caller-supplied `dedupeKey` is suppressed |
| `dragThresholdPx` | `8` | Pointer travel before a press on a target becomes `DRAG_STARTED` |
| `targetAttribute` | `data-target-id` | Attribute used with `Element.closest()` to discover targets |
| `eventIdPrefix` | `evt` | Prefix for generated event ids (`evt_<uuid>`) |

Optional React adapter (`react/useInteractionTracker.ts`, not exported from
the pure root barrel; import directly if used): creates a tracker for the
session/trial/activity context, attaches it through a `ref` callback, disposes
on unmount and can optionally start the activity on attach. Tracking itself is
independent of React rendering.

### D.4 Buffer, timing and duplicate-prevention semantics

- `EventBuffer<T>` is a fixed-capacity FIFO (`push`, `toArray`, `peekOldest`,
  `drain`, `clear`, `size`, `isFull`, `evictedCount`, optional `onEvict`).
  `InteractionTracker` records `buffer stats` via `getBufferStats()` and
  exposes `getBufferedEvents()` / `drainEvents()` / `clearBuffer()`.
- `InteractionTracker` clock defaults: monotonic `performance.now()` for
  durations and `new Date().toISOString()` (UTC) for stored timestamps; both
  and event-id generation are injectable for deterministic tests.
- Paused intervals are excluded from `elapsedTimeMs` and `responseLatencyMs`.
  While `PAUSED`, student interaction methods and DOM pointer events are
  ignored; `recordSessionResumed()`, `completeActivity()` and `skipActivity()`
  are the only accepted transitions (the latter two use frozen active time).
- Duplicate prevention: repeated `eventId` per tracker is dropped; repeated
  `dedupeKey` within `duplicateWindowMs` is dropped; calling `attach()` with
  the same surface twice is a no-op; the same DOM event object is processed
  at most once; repeated real taps without shared ids/keys are distinct
  events. `startActivity` while ACTIVE/PAUSED and repeated pause/resume are
  no-ops returning `null`.
- Listeners: `attach(surface)` adds `pointerdown`, `pointermove`, `pointerup`
  and `pointercancel` with `{ passive: true }`; `detach()` removes all four
  and cancels any gesture; `dispose()` detaches, clears subscribers and
  buffer, and rejects further `attach()`. Pointer capture is attempted on
  pointerdown and released on up/cancel/pause/end; browser touch implicit
  capture is handled by resolving the release target via
  `ownerDocument.elementFromPoint` (fallback `event.target` only when
  `elementFromPoint` is unavailable).
- `subscribe(listener)` / `onEvent` receive every accepted event
  synchronously; errors in listeners are not caught. The tracking classes
  import no React, DOM runtime values or database code; DOM access is limited
  to the structural `TrackingSurface` supplied to `attach()`.
- `PerformanceTracker` creates Task 1 `PerformanceRecord`s
  (`perf_<uuid>` ids) with 1-based `attemptNumber`, `isFirstAttempt`,
  `assistanceType`, `assistanceRequested`, `adaptationDecisionIds` and UTC
  `recordedAt`. `beginAttempt()` starts/resets per-attempt assistance;
  `recordOutcome()` auto-advances attempts when needed and accepts an optional
  validated `responseClassification` (`ANSWER`, `MISSED_TAP`,
  `ACCESSIBILITY_FAILURE`; omitted when not supplied; Task 4 additive) that is
  passed through unchanged; `recordSkip()` always records `SKIPPED`;
  `observe(interactionTracker)` derives
  `HELP_REQUESTED` / provided-assistance state until unsubscribed. Records
  are in memory (`getRecords()` / `drainRecords()` / `onRecord`) — no DB
  persistence yet.

---

## E. Implemented educational stimulus tracking layer (Task 3 — `src/learning-engine/`)

> **Status:** implemented as an in-memory, React-independent TypeScript layer
> reusing Task 1 types and Task 2 interaction records. It is **not** wired into
> production activities, does **not** persist to the database, and changes no
> existing audio/narration/scoring behaviour. DB persistence and runner/renderer
> capture for Task 2/3 records (originally planned as Task 3) is renamed
> **Task 3B** and remains pending. Unit tests live in
> `__tests__/stimulusTracking.test.ts` (run with `npm run test:engine`).

### E.1 Files, enums and defaults

| File (under `src/learning-engine/`) | Purpose |
| --- | --- |
| `types/StimulusTracking.ts` | Visual/audio records, config/change/association types, `AudioPlaybackDriver` structural port, injectable clock/id dependencies |
| `config/StimulusTrackingConfig.ts` | `StimulusTrackingConfig` + resolver, neutral visual defaults, audio defaults |
| `tracking/StimulusTracker.ts` | Visual stimulus records, hex normalisation, WCAG contrast ratio, visual config changes, bounded buffer, subscriptions, disposal |
| `tracking/AudioTracker.ts` | Audio stimulus records, actual playback lifecycle through `AudioPlaybackDriver`, replay/mute/interruption/narration state, audio config changes, bounded buffer |
| `tracking/PresentationTracker.ts` | Visual prepare → actual-availability lifecycle, audio delegation, configuration-change log, non-causal association with Task 2 interaction events, combined records |
| `integrations/audioNarrationAdapter.ts` | Optional adapter over existing `src/lib/audio.ts` + `src/lib/narration.ts`; **not** exported from the pure root barrel; existing audio/narration files untouched |

| Enum / constant | Allowed values | Notes |
| --- | --- | --- |
| `AUDIO_CATEGORIES` (`AudioCategory`) | `INSTRUCTION`, `NARRATION`, `ANIMAL_SOUND`, `POSITIVE_FEEDBACK`, `GENERAL_FEEDBACK` | Strictly validated; any other value throws `RangeError` |
| `VISUAL_LAYOUT_TYPES` (`VisualLayoutType`) | `SINGLE_TARGET`, `ROW`, `COLUMN`, `GRID`, `STACK`, `FREE`, `UNKNOWN` | Default `UNKNOWN` |
| `ANIMATION_TYPES` (`AnimationType`) | `NONE`, `FADE`, `SLIDE`, `PULSE`, `BOUNCE`, `OTHER` | Default `NONE` |
| `IMAGE_REPRESENTATIONS` (`ImageRepresentation`) | `EMOJI`, `ICON`, `ILLUSTRATION`, `PHOTOGRAPH`, `DRAWING`, `NONE` | Nullable; default `null` |
| `AUDIO_SFX_NAMES` (`AudioSfxName`) | existing `audio.sfx` names: `click`, `pop`, `correct`, `wrong`, `sparkle`, `levelup`, `cheer`, `complete`, `whoosh`, `star`, `paint` | No new or experimental sounds |
| `NARRATION_MODES` (`NarrationModeLike`) | `ml`, `en`, `both` | Matches existing narration modes |
| `CONFIG_CHANGE_SOURCES` (`ConfigChangeSource`) | `TEACHER_SETTING`, `ACTIVITY_CONFIGURATION`, `TEACHER_APPROVED_ADAPTATION` | Only teacher-configured sources; any other source is rejected |
| `CONFIG_CHANGE_SCOPES` (`ConfigChangeScope`) | `VISUAL`, `AUDIO` | |
| `VISUAL_CONFIG_FIELDS` (`VisualConfigField`) | the 17 visual fields in E.2 | Unknown fields rejected |
| `AUDIO_CONFIG_FIELDS` (`AudioConfigField`) | `configuredVolume`, `playbackRate`, `muted`, `narrationEnabled` | Unknown fields rejected |
| `STIMULUS_ASSOCIATION_BASES` (`StimulusAssociationBasis`) | `EXPLICIT_STIMULUS_ID`, `SAME_TRIAL_TIME_WINDOW` | Non-causal link basis |

**`DEFAULT_STIMULUS_TRACKING_CONFIG`** (`config/StimulusTrackingConfig.ts`):
`recordBufferSize: 500`, `stimulusIdPrefix: 'stim'`, `configChangeIdPrefix:
'cfg'`, `associationWindowMs: 60_000` (60 s). Resolver rejects non-positive
buffer size, empty prefixes and negative/non-finite association window.
Generated ids default to `stim_<uuid>` / `cfg_<uuid>` (injectable for tests).

**`DEFAULT_VISUAL_STIMULUS_CONFIG`** — neutral defaults grounded in the
existing app palette (`src/styles/global.css`), never per-student assumptions:
`backgroundColour '#FBF6EF'`, `foregroundColour '#2F3A3A'`, `accentColour
'#F2C98A'`, `themeId 'app-default'`, `imageAssetId null`,
`imageRepresentation null`, `imageWidth null`, `imageHeight null`,
`imagePosition null`, `visibleObjectCount 0`, `targetPosition null`,
`targetSize null`, `layoutType 'UNKNOWN'`, `animationEnabled false`,
`animationType 'NONE'`, `textSize 16`, `language 'both'`.

**`DEFAULT_AUDIO_STIMULUS_SETTINGS`** — mirror existing `AudioEngine`
defaults: `configuredVolume 0.9`, `playbackRate 1`, `muted false`,
`narrationEnabled true`. `playbackRate` is a configured tracking value; the
existing narration service's speech rates were not changed.

### E.2 `VisualStimulusRecord` fields

All 17 requested visual fields are always present. Hex colours are normalised
to uppercase `#RRGGBB`; positions are normalised `{x, y}` with finite values in
`[0, 1]`; unknown keys, unsupported enum values, non-positive sizes/text size
and negative/non-integer object counts throw `RangeError` and emit nothing.
Recorded objects are immutable snapshots (positions are copied).

| Field | Type / unit | Meaning / default |
| --- | --- | --- |
| `stimulusId` | string | Caller-supplied or generated (`stim_<uuid>`); duplicate ids dropped per tracker/presentation |
| `studentId`, `sessionId`, `trialId`, `activityId` | string ids | Required tracking context |
| `objectiveId` | string, optional | Context |
| `effectiveConfigHash` | string, optional | Context |
| `presentationTimestamp` | UTC ISO-8601 | Actual availability time (`markVisualAvailable`/`presentVisual`), not prepare/configured time |
| `backgroundColour` | hex `#RRGGBB` | Default `#FBF6EF` |
| `foregroundColour` | hex `#RRGGBB` | Default `#2F3A3A` |
| `accentColour` | hex `#RRGGBB` | Default `#F2C98A` |
| `contrastRatio` | number 1–21, 2 dp | WCAG relative-luminance ratio between foreground and background (`computeContrastRatio`); descriptive only — never a pass/fail, liking or ability classification |
| `themeId` | non-empty string | Default `app-default` |
| `imageAssetId` | string \| null | Default `null` |
| `imageRepresentation` | `ImageRepresentation` \| null | Default `null` |
| `imageWidth`, `imageHeight` | positive number (px) \| null | Default `null` |
| `imagePosition` | `{x, y}` 0–1 \| null | Default `null` |
| `visibleObjectCount` | non-negative integer | Default `0` |
| `targetPosition` | `{x, y}` 0–1 \| null | Default `null` |
| `targetSize` | positive number (px) \| null | Default `null` |
| `layoutType` | `VisualLayoutType` | Default `UNKNOWN` |
| `animationEnabled` | boolean | Default `false` |
| `animationType` | `AnimationType` | Default `NONE` |
| `textSize` | positive number (px) | Default `16` |
| `language` | `ml` \| `en` \| `both` | Default `both` |

### E.3 `AudioStimulusRecord` fields and playback semantics

| Field | Type / unit | Meaning |
| --- | --- | --- |
| `stimulusId`, `studentId`, `sessionId`, `trialId`, `activityId`, `objectiveId?`, `effectiveConfigHash?` | strings | Same context rules as E.2 |
| `audioAssetId` | non-empty string | Configured asset id (e.g. `sfx:correct`, `narration:phrase:greatJob`, teacher clip id) |
| `audioCategory` | one of the 5 `AudioCategory` values | Strictly validated |
| `playbackStart` | UTC ISO-8601 | Actual driver playback start; for suppressed playback, the suppression timestamp |
| `playbackEnd` | UTC ISO-8601 | Actual completion/interruption time; for suppressed playback, same as start |
| `playbackDurationMs` | ms, 2 dp | Actual monotonic elapsed duration; `0` for suppressed, SFX immediate, or driver-less records |
| `configuredVolume` | 0–1 | Default `0.9`; validated |
| `playbackRate` | positive number | Default `1`; validated |
| `replayCount` | integer ≥ 0 | Earlier accepted play requests for the same `audioAssetId` in the same `sessionId` + `trialId` (first playback `0`; includes suppressed attempts) |
| `muted` | boolean | Configured mute state captured at playback start; `true` means suppressed |
| `interrupted` | boolean | `true` when driver returns failure/rejects, `interruptAudio()`/`interruptAll()` is called, or tracker disposes during playback |
| `narrationEnabled` | boolean | Configured narration setting captured at playback start |

Playback semantics:

- `AudioTracker` delegates playback only through the structural
  `AudioPlaybackDriver` port (`narrate`, `playClip`, `sfx`, `cancelSpeech`),
  satisfied by the existing `audio` singleton. The optional adapter
  (`integrations/audioNarrationAdapter.ts`) binds that singleton and reuses
  existing narration helpers (`roundNarration`, `roundTitle`, `praiseLine`,
  `PHRASES`, `clipBaseFor`) without modifying `src/lib/audio.ts` or
  `src/lib/narration.ts`. Tests use a simulated driver; no audio is generated
  or downloaded.
- A record is emitted once when playback completes, is interrupted/fails, or
  is suppressed. While active, `getActiveAudioPlaybacks()` reports in-flight
  info. `interruptPlayback(id)`/`interruptAll()` call `cancelSpeech()` on the
  driver when narration is active, then finalise with actual elapsed time.
  The `play()` promise resolves with the record (or `null` if disposed or a
  duplicate id).
- **Suppression:** `muted: true` suppresses every category. `narrationEnabled:
  false` suppresses `INSTRUCTION` and `NARRATION` only; non-speech categories
  (`ANIMAL_SOUND`, `POSITIVE_FEEDBACK`, `GENERAL_FEEDBACK`) still play.
  Suppressed requests are recorded with zero duration/same start/end,
  `interrupted: false` and the configured mute/narration flags; no driver call
  occurs and `isAudioStimulusAvailable(record)` returns `false`. Suppressed
  records are retained as configuration evidence but excluded from associations.
- No driver configured: playback immediately produces a zero-duration record
  (simulated/offline use). `sfx()` playback completes immediately through the
  existing service. Disposal interrupts active playback as `interrupted: true`.
- Config changes during playback affect only future playbacks; an active
  playback keeps the settings captured at its start.

### E.4 Presentation lifecycle and configuration changes

- **Visual actual availability:** `helpers` on `PresentationTracker`:
  `prepareVisual(input)` snapshots the resolved configuration (including
  current visual settings) and returns `PreparedVisualPresentation
  {stimulusId, preparedAt, configuration}` without emitting a record;
  `markVisualAvailable(stimulusId)` emits the visual record at the actual
  availability time and removes it from pending; `presentVisual(input)` is the
  prepare + immediate-available convenience; `cancelVisual(id)` drops a
  pending presentation. `getPendingVisualPresentations()` lists pending items.
  A configuration change while a visual is pending affects only subsequent
  preparations, never the prepared snapshot.
- **Projected presentation config** (from `resolveVisualStimulusConfig` /
  `resolveAudioSettings`) is always validated. No experimental colours,
  animations, narration rates or sound names are invented by the tracker; any
  non-default value must be teacher-supplied.
- **`recordConfigurationChange(input)`** applies to future presentations and
  emits an append-only `PresentationConfigChange`:

| Field | Type / meaning |
| --- | --- |
| `changeId` | generated `cfg_<uuid>` |
| `scope` | `VISUAL` \| `AUDIO` |
| `field` | validated `VisualConfigField` or `AudioConfigField` |
| `previousValue`, `newValue` | Normalised before/after values |
| `source` | one of `CONFIG_CHANGE_SOURCES` only |
| `teacherConfigured` | always `true` |
| `studentId`, `sessionId`, `trialId`, `activityId`, `objectiveId?` | Tracking context |
| `timestamp` | UTC ISO-8601 |
| `stimulusId` | optional link to a presented stimulus |

  Unsupported source, unknown field, extra/unknown input keys, unknown scope or
  invalid value throws `RangeError` without mutating configuration; setting the
  same value returns `null`. Already-emitted stimulus records are never mutated.
  `getConfigurationChanges()`, `subscribeConfigChanges()` and `onConfigChange`
  expose changes; `getVisualConfiguration()`/`getAudioConfiguration()` expose
  current settings. There is intentionally no unapproved/experimental config
  source and no student-preference inference.

### E.5 Non-causal association with Task 2 interaction records

- `PresentationTracker.associateInteractions(interactions,
  {associationWindowMs?})` accepts Task 2 `TrackedInteractionEvent` objects.
  `TrackedInteractionEvent`/`TrackEventInput` gained an optional `stimulusId`
  (per event or via `InteractionTracker.setCurrentStimulusId()`), mapped into
  `toInteractionEvent().payload.stimulusId`.
- Only interactions with the same `sessionId` and `trialId` as the
  presentation tracker's context are considered. Matching rules:
  - **Explicit:** if the interaction carries a non-empty `stimulusId`, only
    that stimulus can match (`EXPLICIT_STIMULUS_ID`), and only when it was
    actually available at or before the interaction timestamp. Explicit links
    are not limited by the time window.
  - **Implicit:** otherwise every stimulus actually available in the same
    session/trial with `0 <= interactionTimestamp - availabilityTimestamp <=
    associationWindowMs` matches (`SAME_TRIAL_TIME_WINDOW`); the default window
    is 60,000 ms and can be overridden per call (must be finite, non-negative).
  - Availability timestamp is `presentationTimestamp` for visual records and
    `playbackStart` for audible audio records (available audibility is
    `isAudioStimulusAvailable(record)`; suppressed muted/narration-disabled
    audio is excluded). Missing ids, stimuli not yet available, other
    sessions/trials and interactions outside the implicit window yield no
    association.
- Each match emits a `StimulusInteractionAssociation`:
  `interactionEventId`, `interactionType`, `stimulusId`, `stimulusKind`
  (`VISUAL` \| `AUDIO`), `sessionId`, `trialId`, `stimulusAvailableAt`,
  `interactionTimestamp`, `elapsedSinceAvailabilityMs`, `associationBasis`,
  `causalInference: false`. Results are ordered by availability then
  `stimulusId`.
- **`causalInference` is always `false`.** An association records only that a
  stimulus was available in the same trial at/before the interaction (within
  the window); it never claims the stimulus caused the action, and no
  emotional reaction, attention, ability or colour/sound liking/disliking is
  inferred. When multiple stimuli are available, all are linked without
  choosing a cause.

### E.6 Buffers, disposal, privacy and tests

- `StimulusTracker` and `AudioTracker` each use a bounded `EventBuffer`
  (`recordBufferSize`, default 500) with `getRecords()`, `drainRecords()`,
  `clearBuffer()`, `getBufferStats()`, `onRecord`, `subscribe` and
  `onBufferEvict`. `PresentationTracker` combines them (`getVisualRecords()`,
  `getAudioRecords()`, `getAllRecords()` ordered by actual availability,
  `getStimulusRecord(id)`, `getBufferStats()`, `subscribe`, `onRecord`).
- `dispose()` on any tracker is idempotent, clears buffers/subscribers/pending
  work and stops further recording; an active audio playback is finalised as
  interrupted.
- No microphone input, webcam/camera tracking, network access, external AI/ML,
  emotion detection or preference classification exists in this layer. No
  scoring, database schema, audio/narration playback behaviour or production
  UI changed. All records are in memory only until Task 3B.
- `__tests__/stimulusTracking.test.ts` (16 tests, simulated presentations,
  simulated audio driver and `TestClock`) covers all visual fields/defaults/
  contrast, validation of malformed/unknown/experimental config, prepare vs
  actual availability, config changes from teacher sources only, buffers/
  subscriptions/disposal, all 5 audio categories, replay counts, duplicate
  ids, mute/narration suppression, interruption, driver failures, audio config
  changes, non-causal associations (explicit/implicit/window/trial/session/
  availability/suppressed audio), Task 2 `stimulusId` propagation, and the
  audio/narration adapter outside the pure barrel.

---

## F. Implemented adaptive decision engine (Task 4 — `src/learning-engine/decision/`)

> **Status:** implemented as a deterministic, explainable, rule-based engine
> independent of React, Electron, DOM and the database. It reads Task 1/2/3
> types, evaluates the required rules R001–R014, resolves conflicts by the
> seven-level priority order, enforces one-adaptation-variable-at-a-time,
> duplicate-evidence prevention, configurable cooldowns and teacher-approval
> policy, and keeps decision history in memory only. **Nothing is persisted to
> the database, no UI/runner/activity wiring exists, and scoring is
> unchanged** (persistence/runner integration remains Task 3B / Task 8). Unit
> tests: `__tests__/decisionEngine.test.ts` (38 tests) plus the additive
> `responseClassification` test in `__tests__/performanceTracking.test.ts`;
> `npm run test:engine` runs 92 tests.

### F.1 Files and constants

| File (under `src/learning-engine/`) | Purpose |
| --- | --- |
| `decision/DecisionTypes.ts` | Rule ids/versions, recommended actions, statuses, teacher resolutions, presentation/adaptation settings + validation, decision-only interaction event types, trial history/accessibility/teacher-override/sensor inputs, `DecisionRecord`, `DecisionResolution` |
| `decision/DecisionPriority.ts` | Seven priority bands, per-rule priority scores, descriptors, deterministic comparator |
| `decision/DecisionRuleConfig.ts` | Configurable threshold/policy interfaces, defaults, validation resolver, cooldown lookup, high-impact policy (**named to avoid collision with Task 1 `config/RuleConfig.ts`**) |
| `decision/DecisionRules.ts` | `DecisionInput`, pure rule evaluation context and evaluators R001–R014, `evaluateDecisionRules`, accessibility/timestamp helpers |
| `decision/DecisionHistory.ts` | Append-only in-memory decision log, separate status accessors, fired-evidence index, cooldown timestamps, teacher resolution records |
| `decision/DecisionEngine.ts` | `DecisionEngine` facade with injected clock/id generators; conflict resolution, approval policy, history recording, approve/reject resolution methods |

| Enum / constant | Values |
| --- | --- |
| `DECISION_RULE_IDS` (`DecisionRuleId`) | `R001`–`R014` |
| `RULE_VERSION` | `'1.0.0'` |
| `RECOMMENDED_ACTIONS` (`RecommendedActionType`) | `PAUSE_SESSION_FOR_BREAK`, `STOP_SESSION_SAFELY`, `OFFER_HINT`, `OFFER_DEMONSTRATION`, `INCREASE_TARGET_SIZE`, `OFFER_TAP_TO_SELECT`, `USE_SHORTER_MALAYALAM_INSTRUCTION`, `START_GUIDED_PRACTICE`, `CONTINUE_GUIDED_PRACTICE`, `OFFER_FRESH_OPPORTUNITY_WITH_REDUCED_CUES`, `INCREASE_DIFFICULTY_BY_ONE_STEP`, `OFFER_HELP_MORE_TIME_OR_BREAK`, `RESPECT_AUDIO_MUTE`, `OFFER_ALTERNATIVE_ACTIVITY_OR_BREAK`, `RECORD_SENSOR_OBSERVATION_ONLY`, `APPLY_TEACHER_OVERRIDE`, `NO_ACTION` |
| `DECISION_STATUSES` (`DecisionStatus`) | `PROPOSED`, `APPLIED`, `REJECTED`, `NO_ACTION` |
| `TEACHER_RESOLUTION_STATUSES` | `APPROVED`, `REJECTED` |
| `ADAPTATION_VARIABLES` (`AdaptationVariable`) | `targetSize`, `dragMode`, `instructionSupport`, `practiceMode`, `difficultyLevel`, `answerCues`, `audioOutput` |
| `TARGET_SIZE_LEVELS` | `STANDARD`, `LARGE`, `EXTRA_LARGE` |
| `DRAG_MODES` | `DRAG`, `TAP_TO_SELECT` |
| `INSTRUCTION_SUPPORT_LEVELS` | `STANDARD`, `SHORTER_MALAYALAM`, `DEMONSTRATION` |
| `PRACTICE_MODES` | `STANDARD`, `GUIDED_PRACTICE` |
| `ANSWER_CUE_LEVELS` | `STANDARD`, `REDUCED` |
| `AUDIO_OUTPUT_STATES` | `ENABLED`, `MUTED` |
| `DECISION_ONLY_INTERACTION_TYPES` | `SESSION_STOP_REQUESTED`, `AUDIO_MUTED`, `AUDIO_UNMUTED` (added to `TRACKING_EVENT_TYPES` in `DECISION_INTERACTION_TYPES`; Task 2 catalogue unchanged) |
| `SENSOR_OBSERVATION_KINDS` | `HEAD_POSITION_CHANGE`, `HEAD_MOVEMENT_CHANGE` (used only when opt-in research observation is enabled) |
| `DECISION_PRIORITY_BANDS` | `STUDENT_CONTROL: 700`, `PRIVACY_AND_SENSORY_PREFERENCES: 600`, `TEACHER_OVERRIDE: 500`, `ACCESSIBILITY: 400`, `ASSISTANCE: 300`, `LEARNING_DIFFICULTY: 200`, `PROGRESSION: 100`, `NONE: 0` |

Rule priority scores (`RULE_PRIORITIES`): R002 720, R001 710, R011 610,
R013 610, R014 500, R004 410, R005 400, R003 310, R006 300, R009 300, R010 300,
R012 300, R007 200, R008 100, `NO_ACTION` 0. Ties break by ascending rule id.
`RULE_BAND_BY_RULE` maps each rule to its band
(1 student control: R001/R002; 2 privacy/sensory: R011/R013; 3 teacher override:
R014; 4 accessibility: R004/R005; 5 assistance: R003/R006/R009/R010/R012;
6 learning difficulty: R007; 7 progression: R008).

### F.2 Presentation / adaptation settings

`PresentationSettings extends AdaptationVariables` plus optional
`maxApprovedDifficultyLevel?: number`.

| Field | Type / default | Validation |
| --- | --- | --- |
| `targetSize` | `TargetSizeLevel`, default `STANDARD` | enum membership |
| `dragMode` | `DragMode`, default `DRAG` | enum membership |
| `instructionSupport` | `InstructionSupportLevel`, default `STANDARD` | enum membership |
| `practiceMode` | `PracticeMode`, default `STANDARD` | enum membership |
| `difficultyLevel` | positive integer, default `1` | integer ≥ 1 |
| `maxApprovedDifficultyLevel?` | positive integer, optional | integer ≥ 1 when present |
| `answerCues` | `AnswerCueLevel`, default `STANDARD` | enum membership |
| `audioOutput` | `AudioOutputState`, default `ENABLED` | enum membership |

`DEFAULT_PRESENTATION_SETTINGS` holds these defaults. `ConfigurationChange` is a
discriminated union of single-variable changes. Helpers:
`applyConfigurationChange`, `applyConfigurationChanges`,
`getChangedVariables`, `clonePresentationSettings`,
`validatePresentationSettings`, `validateConfigurationChange`;
`previewConfigurationChange` / `countChangedVariables` are exported from
`DecisionRules.ts`. Unknown/invalid values throw `RangeError`.

### F.3 Decision input (`DecisionInput`)

| Field | Type | Notes |
| --- | --- | --- |
| `session` | `LearningSession` | Current session state/config; used for scope and control-state checks |
| `currentTrial` | `ActivityTrial \| null` | Current trial scope |
| `studentPreferences` | `StudentLearningPreferences` | Preference-derived accessibility defaults; never inferred from demographics |
| `accessibilitySettings?` | `AccessibilitySettingsOverrides` | Merged over derived flags (`malayalamFirst`, `largeTargets`, `singleTapAlternative`, `visualDemonstration`, `repeatedInstructions`, `reducedMotion`, `calmMode`, `noTimer`, `iconSupport`, `extendedResponseTime`) |
| `presentationSettings` | `PresentationSettings` | Validated current configuration snapshot |
| `recentInteractions` | `readonly DecisionInteractionEvent[]` | Task 2 events + three decision-only control events; filtered/sorted by context |
| `performanceHistory` | `readonly PerformanceRecord[]` | Objective/trial scoped by rules; `responseClassification` exclusion in R007 |
| `trialHistory?` | `readonly TrialHistoryEntry[]` | Completed-trial summaries: `trialId`, `sessionId`, `objectiveId`, `activityId`, optional `exampleId`, `phase`, `outcome`, `assistanceType`, optional `firstAttemptCorrect`, optional `recordedAt` |
| `teacherOverrides?` | `readonly TeacherOverride[]` | `overrideId`, `approved`, `configuration` (partial `AdaptationVariables`), optional `reason`, `createdAt`, `active`, `sessionId`, `trialId`, `objectiveId` |
| `sensorObservation?` | `SensorObservationInput` | `observationId`, `sessionId`, optional `trialId`/`objectiveId`, `kind`, `observedAt`; only used by opt-in R013 |
| `thresholds?` | `DecisionRuleConfigOverrides` | Per-evaluation thresholds merged over engine config |
| `now?` | UTC ISO-8601 string | Overrides injected engine clock for the evaluation timestamp |

`DecisionInteractionEvent = Omit<TrackedInteractionEvent,'interactionType'> &
{ interactionType: DecisionInteractionType }`. Context filtering keeps only
valid timestamps `<= now`, same session/student, objective-compatible events,
sorted chronologically (stable input-index tie-break); `currentScopeEvents`
additionally requires `trialId === currentTrial.id`.

### F.4 Output: `DecisionRecord` and `DecisionEvaluation`

`DecisionRecord` fields: `decisionId` (`dec_<uuid>` default, injectable),
`ruleId` (`R001`–`R014` or `NO_ACTION`), `ruleVersion`, `sessionId`, `trialId`
(`TrialId | null`), `studentId`, `objectiveId` (`ObjectiveId | null`),
`timestamp`, `priority`, `recommendedAction`, `reason`, `evidence` (flat
`Record<string, string | number | boolean | null | readonly string[]>`),
`previousConfiguration`, `proposedConfiguration`, `changedVariables`,
`requiresTeacherApproval`, `decisionStatus`, `evidenceKey` (`string | null`).

- For `PROPOSED`/`APPLIED`, `proposedConfiguration` may differ from
  `previousConfiguration` in at most one adaptation variable (R013 differs in
  none). For `REJECTED`/`NO_ACTION`, `proposedConfiguration` equals
  `previousConfiguration` and `changedVariables` is `[]`.
- `requiresTeacherApproval` is `true` for mandatory high-impact rules R005–R009
  and any rules added via config; such rules always produce `PROPOSED`.
  Non-high-impact eligible rules produce `APPLIED`.
- `DecisionEvaluation` contains `primaryDecision`, `decisions` (priority desc
  then rule id asc), `appliedDecisions`, `proposedDecisions`,
  `rejectedDecisions`, `noActionDecisions`, `effectiveConfiguration` (only
  `APPLIED` changes; `PROPOSED` never auto-applied), and `timestamp`.
- `NO_ACTION` fallback record: `ruleId: 'NO_ACTION'`, `priority: 0`,
  `recommendedAction: 'NO_ACTION'`, `requiresTeacherApproval: false`,
  `evidenceKey: null`, evidence `{ evaluatedRules, insufficientDataRules,
  appliedAnyChange: false }`.
- `DecisionResolution`: `resolutionId` (`res_<uuid>` default, injectable),
  `decisionId`, `status` (`APPROVED` | `REJECTED`), `resolvedAt`, optional
  `reason`, optional `approvedBy`.

### F.5 Rule summary

| Rule | Priority | Trigger | `recommendedAction` | Change | Approval |
| --- | --- | --- | --- | --- | --- |
| R001 BREAK | 710 | Session ACTIVE/PAUSED; session-level `BREAK_REQUESTED` | `PAUSE_SESSION_FOR_BREAK` | none | auto (`APPLIED`) |
| R002 STOP | 720 | Session ACTIVE/PAUSED; session-level `SESSION_STOP_REQUESTED` | `STOP_SESSION_SAFELY` | none | auto (`APPLIED`) |
| R003 HELP | 310 | Running trial; `HELP_REQUESTED` in current trial | `OFFER_HINT`; `OFFER_DEMONSTRATION` if visual demonstration preferred or help requests ≥ `help.demonstrationAfterRequests` | none | auto (`APPLIED`) |
| R004 TARGET SIZE | 410 | Running trial; ≥5 `TARGET_SELECTED`/`TARGET_MISSED` events in trial; ≥3 of last 5 are `TARGET_MISSED` | `INCREASE_TARGET_SIZE` (`STANDARD→LARGE→EXTRA_LARGE`; `REJECTED` at maximum) | `targetSize` | auto (`APPLIED`) |
| R005 DRAG ACCESSIBILITY | 400 | Running trial; last 2 of ≥2 `DRAG_COMPLETED`/`DRAG_FAILED` outcomes are failures | `OFFER_TAP_TO_SELECT` (`REJECTED` if already `TAP_TO_SELECT`) | `dragMode: TAP_TO_SELECT` | **required** (`PROPOSED`) |
| R006 INSTRUCTION SUPPORT | 300 | Running trial; ≥3 `INSTRUCTION_REPLAYED` in current trial | `USE_SHORTER_MALAYALAM_INSTRUCTION` or `OFFER_DEMONSTRATION` (preference/current level); `REJECTED` if already at/above | `instructionSupport` | **required** (`PROPOSED`) |
| R007 LEARNING SUPPORT | 200 | Running trial; ≥2 countable graded records in current session/trial/objective; trailing countable `INCORRECT` run ≥2; excludes `SKIPPED`, `UNGRADED`, `MISSED_TAP`, `ACCESSIBILITY_FAILURE`, future | `START_GUIDED_PRACTICE` (`REJECTED` if already `GUIDED_PRACTICE`) | `practiceMode: GUIDED_PRACTICE` | **required** (`PROPOSED`) |
| R008 PROGRESSION | 100 | Running trial; ≥5 comparable independent trials (same session/objective, not current trial, not future, phase `INDEPENDENT_PRACTICE`, assistance `NONE`, graded); ≥4 `CORRECT` with `firstAttemptCorrect === true` among last 5 across ≥2 distinct examples (`exampleId ?? activityId ?? trialId`); ceiling check | `INCREASE_DIFFICULTY_BY_ONE_STEP` (`REJECTED` if above `maxApprovedDifficultyLevel`) | `difficultyLevel += difficultyStep` | **always required** (`PROPOSED`) |
| R009 ASSISTED SUCCESS | 300 | Running trial; latest countable graded record `CORRECT` with assistance (`assistanceType !== NONE` or `assistanceRequested`) | `CONTINUE_GUIDED_PRACTICE` (if practice not guided); else `OFFER_FRESH_OPPORTUNITY_WITH_REDUCED_CUES` (if cues not reduced); else `REJECTED` | first `practiceMode: GUIDED_PRACTICE`, later `answerCues: REDUCED` | **required** (`PROPOSED`) |
| R010 INACTIVITY | 300 | Running trial; `now - max(latest current-trial event timestamp, trial.startedAt) ≥ inactivity.waitingPeriodMs` | `OFFER_HELP_MORE_TIME_OR_BREAK` | none; `markedIncorrect: false` | auto (`APPLIED`) |
| R011 AUDIO PREFERENCE | 610 | Session ACTIVE/PAUSED; latest session-level `AUDIO_MUTED`/`AUDIO_UNMUTED` is `AUDIO_MUTED` | `RESPECT_AUDIO_MUTE` | `audioOutput: MUTED` if `ENABLED`, else none; never unmutes | auto (`APPLIED`) |
| R012 SKIPPED ACTIVITIES | 300 | Running trial; ≥2 same-session/objective trial outcomes (history: `SKIPPED` vs completed = any other outcome; fallback: distinct-trial `ACTIVITY_SKIPPED`/`ACTIVITY_COMPLETED` events) and last 2 skipped | `OFFER_ALTERNATIVE_ACTIVITY_OR_BREAK` | none; `penalized: false` | auto (`APPLIED`) |
| R013 SENSOR OBSERVATIONS | 610 | Session ACTIVE; observation supplied; `researchObservation.enabled === true`; valid `observedAt <= now`; same session; scope-compatible | `RECORD_SENSOR_OBSERVATION_ONLY` | none; `affectsAssessment/Difficulty/Configuration: false`; when disabled the observation is ignored and never in evidence | auto (`APPLIED`, passive) |
| R014 TEACHER OVERRIDE | 500 | Session ACTIVE; latest matching override active, in-scope, `createdAt <= now`; `approved === true`; valid config; exactly one changed variable; cannot enable audio while student mute active | `APPLY_TEACHER_OVERRIDE` | one approved variable | auto (`APPLIED`) because override is pre-approved; otherwise `REJECTED` |

Evidence keys by rule: `R001:<eventId>`, `R002:<eventId>`,
`R003:<latestHelpEventId>`, `R004:<trialId>:<windowEventIds>:<missCount>`,
`R005:<trialId>:<lastAttemptEventIds>`,
`R006:<trialId>:<lastReplayEventId>:<replayCount>`,
`R007:<trialId>:<lastRecordId>:<consecutiveIncorrect>`,
`R008:<objectiveId>:<windowTrialIds>:<correctCount>:<distinctExampleCount>`,
`R009:<trialId>:<recordId>:GUIDED_PRACTICE` /
`...:REDUCED_CUES`, `R010:<trialId>:<baselineIso>`,
`R011:<muteEventId>`, `R012:<objectiveId>:<skippedTrialIds>`,
`R013:<observationId>`, `R014:<overrideId>:<variable>:<value>`.

### F.6 Configurable thresholds and policy (`DecisionRuleConfig.ts`)

`DEFAULT_DECISION_RULE_CONFIG`:

| Key | Default |
| --- | --- |
| `targetSize.windowSize` / `missThreshold` | `5` / `3` |
| `dragAccessibility.consecutiveFailuresThreshold` | `2` |
| `instructionSupport.replayThreshold` | `3` |
| `learningSupport.consecutiveIncorrectThreshold` | `2` |
| `progression.windowSize` / `requiredIndependentCorrect` / `minDistinctExamples` / `difficultyStep` | `5` / `4` / `2` / `1` |
| `inactivity.waitingPeriodMs` | `30_000` |
| `skippedActivities.consecutiveSkipsThreshold` | `2` |
| `help.demonstrationAfterRequests` | `2` |
| `researchObservation.enabled` | `false` |
| `defaultCooldownMs` | `60_000` |
| `cooldownOverridesMs` | `R001: 0, R002: 0, R003: 0, R011: 0, R014: 0` |
| `highImpactRules` | `DEFAULT_HIGH_IMPACT_RULES = ['R005','R006','R007','R008','R009']` |

`MANDATORY_HIGH_IMPACT_RULES` is the same R005–R009 list; `isHighImpactRule`
ORs it with configurable `highImpactRules`, so the mandatory set cannot be
removed. `resolveDecisionRuleConfig(overrides, base)` deep-merges threshold
groups, `cooldownOverridesMs` and high-impact lists and validates (throws
`RangeError` for invalid values or unknown high-impact rule ids).
`getRuleCooldownMs(config, ruleId)` returns the per-rule override or global
default.

### F.7 Engine flow, history, dedupe, cooldown and privacy

- `DecisionEngine(options?)` accepts global `config`, injectable
  `dependencies` (`utcNow`, `generateDecisionId`, `generateResolutionId`) and an
  optional pre-built `history`. `evaluate(input)` does not mutate input;
  returns `DecisionEvaluation` and appends all produced records to
  `DecisionHistory`. Presentation settings are supplied fresh by the caller on
  each evaluation (`effectiveConfiguration` is the caller's next snapshot).
- Selection flow: evaluate all rules; skip `NOT_APPLICABLE`/`INSUFFICIENT_DATA`;
  log rule-level `REJECTED`; for `PASSIVE` (R013) and `CANDIDATE` rules apply
  teacher-rejection check, duplicate-evidence check, cooldown check; candidate
  additionally one-variable gate; choose highest priority (tie rule id) only;
  status `PROPOSED` if high-impact else `APPLIED`; all other eligible
  candidates logged `REJECTED` with `suppressedByRuleId` /
  `suppressedByDecisionId` in evidence; passive R013 becomes primary only when
  no candidate exists; otherwise synthetic `NO_ACTION`.
- `DecisionHistory.record(decision)` appends and, only for
  `APPLIED`/`PROPOSED` with non-null `evidenceKey`, stores
  `ruleId::evidenceKey` in the fired-evidence set and updates the rule's
  last-fired timestamp. `isInCooldown(ruleId, nowMs, cooldownMs)` is true while
  `nowMs - lastFired < cooldownMs` (false when cooldown ≤ 0 or never fired);
  `hasFiredEvidence(ruleId, evidenceKey)` checks exact duplicate evidence.
- Teacher resolutions are separate records; `recordResolution` returns `null`
  for missing/non-`PROPOSED`/already-resolved decisions. A `REJECTED`
  resolution suppresses future proposals of that rule in the same session
  (`isRuleRejectedByTeacher`); an `APPROVED` resolution does not mutate the
  decision or auto-apply configuration (the caller applies
  `proposedConfiguration`). `clear()` resets in-memory history (tests/demo).
- Filtering: future events/records (`timestamp`/`recordedAt`/`createdAt`/
  `observedAt` > `now`) are ignored; R007/R009 use only current
  session/trial/objective performance records; R008/R012 use only same
  session/objective trial history excluding current trial; R001/R002/R011 use
  current-trial or untracked session-level events (or session-objective events
  between trials); R013 requires opt-in and is ignored entirely when disabled
  (never present in any evidence); R008 and R013 never use time/speech/
  movement/age to change difficulty.
- Task 4 scope guard: no database persistence/schema/IPC changes, no UI or
  runner/activity wiring, no scoring changes, no network/external AI/ML/camera
  tracking. In-memory `DecisionRecord` fields map to the proposed
  `adaptation_decisions` table (§B.9) in future persistence work
  (`decisionId`→`id`, `ruleId`, `priority`, `recommendedAction`→`action_type`,
  `evidence`→`input_snapshot_json`, `reason`→`explanation`,
  `previousConfiguration`/`proposedConfiguration`/`changedVariables`→config
  diff, statuses/resolutions→approval audit), but no table or persistence
  exists yet.
- Tests: `__tests__/decisionEngine.test.ts` (38 tests) covers every rule
  R001–R014, required output fields, priority order, simultaneous triggers,
  insufficient data, repeated evidence, cooldown, configurable thresholds,
  teacher override approvals/rejections/scope/single-variable/mute guard,
  skipped-activity history + event fallback, missed-tap/accessibility-failure
  exclusion, one-variable-at-a-time, future/unrelated event and cross-objective
  isolation, separate history logs, R013 opt-in privacy, and determinism.
  `__tests__/performanceTracking.test.ts` adds a `responseClassification`
  pass-through/validation test. Full suite: 92/92 pass.
---

## G. Task 5 — Adaptive persistence integration (implemented)

> Additive migrations in `DB.migrate()` (`electron/lib/db.ts`); repository
> `AdaptiveRepository` (`electron/lib/adaptiveRepository.ts`) with typed
> record/row types in `electron/lib/adaptiveRepositoryTypes.ts`; exposed via
> `adaptive.*` namespace in `electron/preload.ts`, `electron/main.ts`
> (`ipcMain.handle('adaptive:*')`) and mirrored in `src/web/backend.ts`.
> No unrestricted database access is exposed to the renderer.

### G.1 Logical tables

| Table | Purpose | Key constraints / indexes |
| --- | --- | --- |
| `learning_profiles` | student learning profile (communication, narration, preferences/accessibility JSON); research id separate from student name | `research_id` UNIQUE; `student_id` PK |
| `learning_sessions` | adaptive sessions (mode/state/objective/activity id JSON, config JSON, trial link, heartbeat) | `id` PK; indexes on student+started_at, state |
| `activity_trials` | trial lifecycle per session (phase, status, assistance, outcome, attempts, metadata) | indexes on session, student+objective |
| `interaction_events` | append-only interaction event log (event type, payload JSON, config hash, stimulus id, dedupe key) | unique partial index on `dedupe_key` |
| `stimulus_events` | presented stimulus log (stimulus type/language/content JSON, adaptation decision link) | unique partial index on `dedupe_key` |
| `performance_records` | one record per attempt per trial/objective; outcome, assistance, response classification, adaptation decision ids | natural unique `(session_id, trial_id, objective_id, attempt_number)`; dedupe key index |
| `adaptation_decisions` | decision log (rule id/version, priority, action, reason, evidence, config snapshots, status, evidence key) | unique `(session_id, evidence_key, status)` where `evidence_key` not null |
| `adaptation_outcomes` | teacher resolution per decision (status, teacher, reason, observed effect) | unique `(decision_id, outcome_status)`; dedupe key index |
| `student_baselines` | baseline snapshot per student × objective (window size, sample size, success rate, band, evidence) | unique `(student_id, objective_id)` |
| `consent_records` | research consent per student (type, granted, granted by/at, expiry, withdrawal) | unique partial index on `dedupe_key` |
| `teacher_observations` | **view** over existing `observations` joined to `assessments` (adds `student_id` via assessment); no duplicate table |

All tables use `CREATE TABLE IF NOT EXISTS` (additive; existing data preserved).
Foreign key clauses are declared (see each table definition in
`electron/lib/db.ts`); `PRAGMA foreign_keys` is intentionally not enabled
globally to avoid regressing existing delete flows.

### G.2 Required repository methods (`AdaptiveRepository`)

`saveSession`, `saveTrial`, `saveInteractionEvents`, `saveStimulusEvents`,
`saveDecision`, `saveDecisionOutcome`, `getSessionHistory`,
`getObjectiveHistory`, `getStudentBaseline`, `updateStudentBaseline`, plus
`saveLearningProfile`, `getLearningProfile`, `ensureResearchId`,
`getSession`, `getTrial`, `listInteractionEvents`, `listStimulusEvents`,
`getDecision`, `getDecisionOutcome`, `listDecisions`, `listDecisionOutcomes`,
`getRecoverableSession`, `listRecoverableSessions`, `savePerformanceRecord`,
`savePerformanceRecords`, `getPerformanceRecord`, `saveTeacherObservation`,
`listTeacherObservations`, `saveConsentRecord`, `getConsentRecord`,
`listConsentRecords`, `hasResearchConsent`, `listConsentedStudentIds`,
`getRetentionPolicy`, `setRetentionPolicy`, `applyRetentionPolicy`,
`deleteStudentAdaptiveData`, `exportResearchJson`, `exportResearchCsv`,
`getSchemaSummary`.

Duplicate prevention: primary keys and natural/unique keys above; batch
event saves use one transaction with `INSERT OR IGNORE` and report
`{ requested, inserted, skipped }`.

Session recovery: sessions with state `STARTING`/`ACTIVE`/`PAUSED` are
recoverable after restart (`getRecoverableSession` / `listRecoverableSessions`).

Controlled export: `exportResearchJson(options)` /
`exportResearchCsv(options)` require `authorizedBy` (non-empty) and
`consentConfirmed: true`; by default `studentId`, student names, and free
text (`notes`, teacher reason fields) are excluded; records are keyed by
`research_id` (from `learning_profiles`). Opt-in flags `includeStudentIds`
and `includeFreeText` exist; nothing is transmitted automatically.

Retention/deletion: policy stored under settings key
`adaptiveRetentionPolicy` (`interactionEventDays`, `stimulusEventDays`,
`sessionDays`, `decisionDays`, `performanceRecordDays`, `outcomeDays`,
`teacherObservationDays`); `applyRetentionPolicy` deletes rows older than
cutoff and only terminal sessions; `deleteStudentAdaptiveData` removes all
adaptive rows for one student.

### G.3 Tests

`src/learning-engine/__tests__/adaptivePersistence.test.ts` (10 tests:
schema/view/indexes, additive migration + data preservation, session/trial
persistence + recovery, batched event dedupe + rollback, stimulus dedupe,
performance/decision/outcome/baseline idempotency + objective history,
research id separation, consent dedupe, retention pruning, student deletion)
and `src/learning-engine/__tests__/adaptiveExport.test.ts` (3 tests:
export authorization gate, JSON de-identification, CSV de-identification).


## Task 1B.1 — Curriculum catalogue

CatalogueModule uses moduleId 1–9 with nameMl/nameEn and sourceReference (document and 1-based pages). CatalogueObjective extends LearningObjective with primary and supporting skill IDs, prerequisites, response methods, evidence requirements and real-world application. CurriculumActivity refers to handbook IDs. ActivityObjectiveMapping links a technical activity to a handbook activity, primary and secondary objectives, intended skills, source, version and review status. ObjectiveEvidence names one observed skill and keeps communication, response, access and answer assistance separate. ObservableSkill indicators are draft teacher suggestions. Review states are DRAFT, PENDING_TEACHER_REVIEW, APPROVED and ARCHIVED. Unknown legacy mappings produce warnings. The validator checks typed records and Malayalam script presence, not translation quality or untrusted input parsing.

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

AdjustmentPolicy contains mode, enabled support names and approved actions. AdjustmentResult carries config, flags, diff and recommendations. No new stored fields. See ADJUSTMENTS.md.


## Task 8 • 2026-12-22

Teacher decision evidence contains teacher_id, kind and source. CONFIG_CHANGE includes presentation or sessionMuted. No schema changes. See LIVE_RUNNER.md.


## Task 8A — Optional adaptive Malayalam replay

No database schema change. New TypeScript/runtime fields and persisted stimulus content:

| Location | Field | Meaning |
| --- | --- | --- |
| `src/learning-engine/events/EventStore.ts` | `Stimulus.content.source?: 'AUTO_REPLAY'` | Present only on automatic replay audio stimuli; absent on manual replay and other narration |
| `RunnerCapture.autoReplay` | AUDIO stimulus | `audioAssetId: 'instruction-replay-ml'`, `audioCategory: 'INSTRUCTION'`, `language: 'ml'`, `narrationEnabled: true`, `muted: false`, measured playback timing; `interrupted: true` on cancel/failure/unconfirmed playback; no `ASSISTANCE_REQUESTED`/`INSTRUCTION_REPLAYED`/negative/incorrect/answer events |
| `LivePlan.repeatVerified` | boolean | `!!profile.teacherVerified && profile.repeatInstructions === 'yes'`; false in fallback; not persisted |
| `ReplayPolicy` context/result | in-memory only | per-trial key, opt-in flag (session-local, never persisted), eligibility/block reasons, scheduled count, remaining wait; no DB/API writes |
| `audio.narrateWithResult` | result object | `{requested, completed, cancelled, ml: 'clip'|'voice'|'roman'|false, en: boolean}`; `completed` requires confirmed clip end or speech `onend` with unchanged narration epoch; timeout/cancel/voice-disabled returns unconfirmed |

Manual replay remains `ASSISTANCE_REQUESTED` + `INSTRUCTION_REPLAYED` interaction events and `instruction-<language>` audio asset with no `source`. Answers, scores, performance records, baselines and decisions are unchanged. Privacy: no raw audio, student names, answer keys or response text are added; quiet intervals are not stored as confusion/inattention/ability evidence.

Tests: `replayPolicy.test.ts` (14), `autoReplayCapture.test.ts` (5), `audioNarration.test.ts` (5); engine suite 236/236 pass. `scripts/test-live-runner.py` passes the five-level Task 8 scenario, the isolated Task 8A scenario, and the Focus/voice integration scenario. See ADAPTIVE_NARRATION.md.

## Focus UI + offline voice packs — 2026-12-23

No database schema or table change. New persisted settings keys are optional:
`mlSpeaker` (`'meera'|'arjun'`, displayed default `'meera'`) and `mlRate`
(number clamped 0.85–1.1, default `1`) in the existing `settings` key/value
table. Fresh-install defaults changed for `language`, `narrationLanguage`
(both `'ml'`) and `musicEnabled`, `soundEffects` (both `false`); existing
stored rows remain authoritative.

Static bundled assets and code:

| Location | Meaning |
| --- | --- |
| `src/lib/voiceLines.json` | 36 entries keyed by clip id; `{original, spoken}` where `original` is matched to `roundNarration(q).ml` |
| `src/lib/storyLines.json` | 27 chapter entries keyed by `chapter-<lessonId>`; `{original, spoken}` where `original` is the lesson chapter story text |
| `src/lib/lessonLines.json` | 744 lesson-assessment phrase entries keyed by `lesson-<nnnn>`; `{original, spoken}` covering practice introductions, questions, choices, answers, sequence words, hints, goals, play-board cues/descriptions and fixed lesson controls (controls remain in the bank, but automatic narration reads only prompts, choices, hints and feedback); separate from `voiceLines.json` |
| `public/audio/meera/*.mp3`, `public/audio/arjun/*.mp3` | 807 generated clips per voice (36 assessment/phrase clips + 27 chapter stories + 744 lesson-assessment phrases); local only |
| `src/lib/phraseKey.ts` | Sentence splitting and punctuation/emoji-insensitive key used to match lesson text to bundled phrase clips |
| `public/audio/rounds/README.md` | Existing optional teacher recordings; matching `<clipBase>_ml.mp3` / `_en.mp3` still takes priority |
| `src/lib/audio.ts` | `setMalayalam(speaker, rate)`, `hasMalayalamClip(text)`, paced `playClip`; priority teacher recording → bundled pack → system speech; Task 8A `narrateWithResult` result unchanged |
| `src/lib/malayalam.ts` | `speakPlayable` plays bundled Meera/Arjun chapter clips when chapter text is explicitly requested, then sequentially plays lesson phrase clips when every sentence matches `lessonLines.json`, and otherwise falls back to the existing local/offline reader; `AudioAssetRegistry` still analyses the 72 instruction/phrase clips only |
| `src/pages/student/Focus.tsx`, `focus.css`, `scripts/focus/*`, `Manovikas-Preview.html` | Student shell, preview demo and generated offline HTML |
| `scripts/test-live-runner.py` | Scenario 3 stubs `Audio` and `speechSynthesis` in an isolated context to check both voices/rates, mute, replay, pause cancellation, teacher controls/skip, no duplicate speech, local-only requests and persisted preferences |

All playback metadata stays local; bundled audio contains no student or teacher
identifying information. No adaptive event shapes, decisions, scores,
baselines, or database tables were changed by this integration.

## Task 8B — Camera observation records (implemented)

New table (additive): `vision_observations` (id, student_id, session_id,
trial_id, activity_id, research_participant_id, stimulus_id, window_start,
window_end, valid_sample_count, missing_sample_count, mean_yaw, mean_pitch,
mean_roll, orientation_change, movement_magnitude, movement_frequency,
relative_face_size_change, tracking_quality, observation_status,
configuration_version, created_at, updated_at, dedupe_key) with unique
index on `dedupe_key` where not null. Types: `VisionObservationInput` /
`VisionObservationRow` in `electron/lib/adaptiveRepositoryTypes.ts`.
Consent type: `CAMERA_OBSERVATION` (existing `consent_records` table).
Storage is aggregate measurements only (never frames, landmark coordinates,
face embeddings or biometric templates). See `docs/adaptive-engine/CAMERA_OBSERVATION.md`.

