# Decision Rules — Deterministic Adaptive Learning Engine (Phase 1)

> Status: **Task 4 implemented (2026-12-21)**. The deterministic, explainable,
> rule-based decision engine lives in `src/learning-engine/decision/` and is
> exported from the pure root barrel `src/learning-engine/index.ts`. It is
> independent of React, Electron, DOM and the database, keeps all history in
> memory only, and changes no scoring, UI, audio or DB behaviour. DB
> persistence and runner integration remain later tasks (Task 3B / Task 8).
>
> Task 4 supersedes the Task 0 design rule ids (`R-INV-01`, `R-ACC-*`,
> `R-PRF-*`, `R-LRN-*`, `R-GEN-01`) with the required rule set `R001`–`R014`
> and the seven-level priority order below. The old design vocabulary is
> reconciled in §9; the Task 1 foundation types (`AdaptationDecision`,
> `AdaptationActionType`, `config/RuleConfig.ts`) remain in place but are not
> used as the Task 4 rule contract.
>
> All rules are **deterministic** (pure functions of recorded evidence and
> configurable thresholds). No ML, no probability, no wall-clock read inside a
> rule, no time-derived ability inference. Every rule produces a
> teacher-readable, non-diagnostic reason and structured evidence.

---

## 1. Non-negotiable invariants

These apply before and above every rule:

1. **Determinism.** Equal input snapshot + thresholds + history state always
   yield the same selected rule, action, evidence and configuration. The engine
   injects the timestamp and id generators at its boundary; pure rule
   evaluators never read a clock, random value, DOM, network or database.
2. **No ability inference from time, speech, age or movement.**
   `duration_ms`, response latency, pauses, communication mode/speech ability,
   age/grade/section, head position/movement and diagnoses are never inputs to
   difficulty or assessment decisions. R010 uses a configurable inactivity
   waiting period only to offer help/time/break, never to mark incorrect or
   change difficulty.
3. **No camera tracking.** No camera or sensor pipeline exists. An optional
   research sensor observation (R013) is recorded **only** when explicitly
   enabled in configuration; otherwise it is ignored and never appears in any
   decision evidence. When enabled it never affects assessment, adaptation,
   priority or difficulty.
4. **No diagnosis or labelling.** Reasons describe observable evidence only
   (e.g. "2 consecutive incorrect answers; missed taps, skipped trials and
   accessibility failures excluded").
5. **Assistance is never punished.** Help/listen/replay requests and teacher
   assistance raise support (R003, R006, R009); they never lower expectations or
   mark answers incorrect.
6. **Skips are never incorrect.** Skipped outcomes are excluded from graded
   performance evidence and trigger only a supportive alternative/break offer
   (R012). No penalty is applied.
7. **Accessibility needs and missed taps are not academic failure.** R004
   enlarges targets without reducing academic difficulty; R005 offers
   tap-to-select while preserving the learning objective and scoring. R007
   excludes `SKIPPED`, `UNGRADED`, `MISSED_TAP` and `ACCESSIBILITY_FAILURE`
   from consecutive-incorrect counts.
8. **Student stop/break/mute controls win.** They are the highest precedence
   (R001, R002, R011). Break pauses immediately; stop ends safely without
   marking work incorrect; audio is never unmuted automatically. Immediate
   controls carry no presentation-variable change in this engine (they may
   carry more than one control action if a future rule requires it).
9. **Privacy and explicit sensory preferences outrank teacher overrides.**
   R013 and R011 sit above R014. A teacher override cannot enable audio while
   the student mute is active, and a student stop/break request suppresses any
   override, accessibility, assistance, learning or progression action.
10. **Teacher overrides are authoritative within their scope and approval
    state.** Only an override with `approved: true`, valid single-variable
    configuration and matching session/trial/objective scope is applied;
    unapproved or invalid overrides are logged as `REJECTED`.
11. **One adaptation variable at a time.** A decision changes at most one of
    `targetSize`, `dragMode`, `instructionSupport`, `practiceMode`,
    `difficultyLevel`, `answerCues`, `audioOutput` (exception: immediate
    student controls R001/R002 if more than one control action were ever
    required; today both change zero presentation variables). Competing rules
    are suppressed for this evaluation and logged as `REJECTED`.
12. **High-impact changes are never auto-applied.** `R005` (interaction mode),
    `R006` (instruction support), `R007` (guided practice), `R008` (difficulty)
    and `R009` (guided practice/answer cues) always produce `PROPOSED`
    decisions requiring teacher approval. The mandatory set cannot be removed
    by configuration; configuration may add further high-impact rules.
13. **Scope isolation.** Future events/records (`timestamp`/`recordedAt` >
    `now`), other sessions/students, other trials (for trial-scoped rules) and
    other learning objectives (for objective-scoped rules) are ignored. Results
    are never mixed across unrelated learning objectives.
14. **Learning practice stays separate from formal assessment.** R008 proposes
    at most one approved difficulty step and never changes the assessment set
    or ordering; a separate practice runner is not implemented.
15. **Existing scoring is untouched.** Activity correctness/scoring, reports
    and accuracy calculations are not modified.
16. **Privacy/local-only, no persistence in Task 4.** No student data leaves
    the device; no external AI/ML/network. Decision history is in memory; no
    database tables or IPC methods are added in Task 4.

---

## 2. Decision engine architecture and contracts

### 2.1 Modules (`src/learning-engine/decision/`)

| File | Purpose |
| --- | --- |
| `DecisionTypes.ts` | Rule ids (`R001`–`R014`), `RULE_VERSION = '1.0.0'`, recommended actions, decision statuses, teacher resolution statuses, presentation/adaptation variables + validation helpers, decision-only interaction event types, `TrialHistoryEntry`, `AccessibilitySettings`, `TeacherOverride`, `SensorObservationInput`, `DecisionRecord`, `DecisionResolution`. |
| `DecisionPriority.ts` | `DECISION_PRIORITY_BANDS` / `DECISION_PRIORITY_ORDER` (seven-level precedence), `RULE_PRIORITIES`, `getRulePriority`, `getRulePriorityDescriptor`, `compareDecisionPriority`, `hasHigherPriority`. |
| `DecisionRuleConfig.ts` | Configurable thresholds/policy types, `DEFAULT_DECISION_RULE_CONFIG`, `MANDATORY_HIGH_IMPACT_RULES`, `DEFAULT_HIGH_IMPACT_RULES`, `resolveDecisionRuleConfig`, `getRuleCooldownMs`, `isHighImpactRule`. **Named `DecisionRuleConfig.ts` to avoid colliding with the existing Task 1 `config/RuleConfig.ts`.** |
| `DecisionRules.ts` | Pure `DecisionInput` snapshot shape + pure evaluators for R001–R014, `createRuleEvaluationContext`, `evaluateDecisionRules`, `resolveAccessibilitySettings`, `parseTimestampMs`, `previewConfigurationChange`, `countChangedVariables`. |
| `DecisionHistory.ts` | Append-only in-memory history with separate `PROPOSED`/`APPLIED`/`REJECTED`/`NO_ACTION` accessors, fired-evidence index, per-rule last-fired timestamps/cooldowns, teacher resolution records, rejected-rule lookup, `clear()`. |
| `DecisionEngine.ts` | Stateful facade (history + config + injected clock/id generators): evaluates rules, applies scope/dedupe/cooldown/one-variable/priority/approval policy, returns `DecisionEvaluation`, records history, exposes `approveDecision`/`rejectDecision`/`resolveDecision`. |

`src/learning-engine/index.ts` re-exports all six modules. No React, DOM
runtime, Electron or database imports are added.

### 2.2 Input snapshot (`DecisionInput`)

| Field | Meaning |
| --- | --- |
| `session` | `LearningSession` (state, student id, objective ids, current trial id). |
| `currentTrial` | `ActivityTrial | null` (trial id/objective/phase/status/startedAt). |
| `studentPreferences` | `StudentLearningPreferences` from Task 1 (teacher-maintained; never inferred from demographics). |
| `accessibilitySettings?` | Optional overrides merged over preference-derived accessibility flags. |
| `presentationSettings` | Current presentation/adaptation configuration snapshot (validated). |
| `recentInteractions` | Recent Task 2 `TrackedInteractionEvent`s plus the three decision-only control events (§7). |
| `performanceHistory` | Task 1 `PerformanceRecord`s (objective/trial scoped by rules). |
| `trialHistory?` | `TrialHistoryEntry[]` completed-trial summaries used by R008/R012 (`trialId`, `sessionId`, `objectiveId`, `activityId`, optional `exampleId`, `phase`, `outcome`, `assistanceType`, optional `firstAttemptCorrect`, optional `recordedAt`). |
| `teacherOverrides?` | `TeacherOverride[]` (`overrideId`, `approved`, single-variable `configuration`, optional `reason`, `createdAt`, `active`, `sessionId`, `trialId`, `objectiveId`). |
| `sensorObservation?` | Optional research observation (`observationId`, `sessionId`, optional `trialId`/`objectiveId`, `kind`, `observedAt`); used only by opt-in R013. |
| `thresholds?` | Per-evaluation `DecisionRuleConfigOverrides`, deep-merged over the engine's global config and validated. |
| `now?` | Optional UTC ISO-8601 evaluation timestamp (otherwise the injected engine clock is used). |

The engine never mutates the input objects. It does not keep presentation
configuration state between calls: callers pass the latest effective
configuration into the next evaluation.

### 2.3 Output record (`DecisionRecord`)

Every logged decision includes:

| Field | Meaning |
| --- | --- |
| `decisionId` | `dec_<uuid>` by default (injectable). |
| `ruleId` | `R001`–`R014`, or `NO_ACTION`. |
| `ruleVersion` | `1.0.0`. |
| `sessionId`, `trialId`, `studentId`, `objectiveId` | Context (trial/objective `null` when unavailable). |
| `timestamp` | Evaluation timestamp (UTC ISO-8601). |
| `priority` | Numeric priority used for conflict resolution (higher wins; `NO_ACTION` = 0). |
| `recommendedAction` | Whitelisted action string (see §2.5). |
| `reason` | Teacher-readable, non-diagnostic explanation including evidence counts. |
| `evidence` | Flat structured evidence (`string | number | boolean | null | string[]`); no free text or time-derived ability values. |
| `previousConfiguration` / `proposedConfiguration` | Immutable presentation snapshots. For `REJECTED`/`NO_ACTION`, `proposedConfiguration` equals `previousConfiguration`. For `PROPOSED`/`APPLIED`, the difference is the decision's change (at most one adaptation variable; R013 changes none). |
| `changedVariables` | Adaptation variables differing between previous and proposed. |
| `requiresTeacherApproval` | `true` for high-impact rules (R005–R009 by default/mandatory). |
| `decisionStatus` | `PROPOSED`, `APPLIED`, `REJECTED`, `NO_ACTION`. |
| `evidenceKey` | Stable key used to prevent repeated firing from the same evidence (`null` for `NO_ACTION`). |

`DecisionEvaluation` adds `primaryDecision`, all `decisions` (sorted by
priority descending, then ascending rule id), status-specific arrays
(`appliedDecisions`, `proposedDecisions`, `rejectedDecisions`,
`noActionDecisions`), `effectiveConfiguration` and `timestamp`.

`effectiveConfiguration` reflects **only `APPLIED` decisions** from this
evaluation. A `PROPOSED` decision awaiting teacher approval never changes it;
if a teacher approves later, the caller applies `proposedConfiguration` from
the approved record.

### 2.4 Presentation / adaptation variables

| Variable | Allowed values | Default | Changed by |
| --- | --- | --- | --- |
| `targetSize` | `STANDARD`, `LARGE`, `EXTRA_LARGE` | `STANDARD` | R004 |
| `dragMode` | `DRAG`, `TAP_TO_SELECT` | `DRAG` | R005 |
| `instructionSupport` | `STANDARD`, `SHORTER_MALAYALAM`, `DEMONSTRATION` | `STANDARD` | R006 |
| `practiceMode` | `STANDARD`, `GUIDED_PRACTICE` | `STANDARD` | R007, R009 |
| `difficultyLevel` | positive integer | `1` | R008 (plus optional `maxApprovedDifficultyLevel` ceiling) |
| `answerCues` | `STANDARD`, `REDUCED` | `STANDARD` | R009 |
| `audioOutput` | `ENABLED`, `MUTED` | `ENABLED` | R011, R014 (R014 cannot enable while student mute is active) |

`validatePresentationSettings` and `validateConfigurationChange` reject
unsupported values with `RangeError`. `applyConfigurationChange` returns a new
object (no mutation).

### 2.5 Recommended actions

`PAUSE_SESSION_FOR_BREAK`, `STOP_SESSION_SAFELY`, `OFFER_HINT`,
`OFFER_DEMONSTRATION`, `INCREASE_TARGET_SIZE`, `OFFER_TAP_TO_SELECT`,
`USE_SHORTER_MALAYALAM_INSTRUCTION`, `START_GUIDED_PRACTICE`,
`CONTINUE_GUIDED_PRACTICE`, `OFFER_FRESH_OPPORTUNITY_WITH_REDUCED_CUES`,
`INCREASE_DIFFICULTY_BY_ONE_STEP`, `OFFER_HELP_MORE_TIME_OR_BREAK`,
`RESPECT_AUDIO_MUTE`, `OFFER_ALTERNATIVE_ACTIVITY_OR_BREAK`,
`RECORD_SENSOR_OBSERVATION_ONLY`, `APPLY_TEACHER_OVERRIDE`, `NO_ACTION`.

---

## 3. Priority and conflict resolution

### 3.1 Seven-level precedence (highest first)

| Rank | Band | Score | Rules | Meaning |
| --- | --- | --- | --- | --- |
| 1 | `STUDENT_CONTROL` | 700 | R001 (710), R002 (720) | Student break/stop controls |
| 2 | `PRIVACY_AND_SENSORY_PREFERENCES` | 600 | R011 (610), R013 (610) | Audio mute/never auto-unmute; optional research observation recording |
| 3 | `TEACHER_OVERRIDE` | 500 | R014 (500) | Approved teacher alternative configuration |
| 4 | `ACCESSIBILITY` | 400 | R004 (410), R005 (400) | Target size/spacing; drag accessibility |
| 5 | `ASSISTANCE` | 300 | R003 (310), R006/R009/R010/R012 (300) | Help, instruction support, assisted success, inactivity, skipped activities |
| 6 | `LEARNING_DIFFICULTY` | 200 | R007 (200) | Guided practice after consecutive incorrect answers |
| 7 | `PROGRESSION` | 100 | R008 (100) | Difficulty increase requiring teacher approval |
| — | `NONE` | 0 | NO_ACTION | No rule applied |

Higher numeric priority wins. Equal priorities break deterministically by
ascending rule id (R009 before R010). This ordering intentionally places
teacher overrides **below** student stop/break/mute controls and privacy, and
places accessibility above assistance, learning difficulty and progression.

### 3.2 Engine evaluation flow (`DecisionEngine.evaluate`)

1. Resolve thresholds (`input.thresholds` merged over engine config) and
   validate `presentationSettings` and `now`.
2. Build context: filter `recentInteractions` to valid timestamps at/before
   `now`, same session/student, and compatible objective; sort chronologically
   (stable index tie-break); derive `currentScopeEvents` for the current trial.
   Resolve accessibility settings from preferences + overrides.
3. Evaluate all 14 pure rules in stable rule-id order for the same context.
4. `NOT_APPLICABLE` and `INSUFFICIENT_DATA` evaluations produce no decision
   record; insufficient-data rule ids are listed in the `NO_ACTION` fallback
   evidence when nothing else applies.
5. Rule-level `REJECTED` evaluations are logged as `REJECTED` (e.g. target
   size already at maximum, override unapproved/multi-variable, sensor blocked
   by mute).
6. For `PASSIVE` rules (R013): apply teacher-rejection, duplicate-evidence and
   cooldown checks; if eligible, log as `APPLIED` (observation-only, no
   configuration change).
7. For `CANDIDATE` rules, in order:
   - teacher previously rejected this rule in this session → `REJECTED`;
   - same `evidenceKey` already fired (`APPLIED`/`PROPOSED`) for the rule →
     `REJECTED` ("Same evidence already evaluated...");
   - rule still inside its cooldown window after its last fired decision →
     `REJECTED` with `cooldownRemainingMs`;
   - more than one adaptation variable requested (except immediate controls
     R001/R002) → `REJECTED`;
   - otherwise eligible.
8. Sort eligible candidates by priority (desc), then rule id (asc). Select the
   first only:
   - `PROPOSED` if `requiresTeacherApproval`, else `APPLIED`;
   - if `APPLIED`, `effectiveConfiguration = proposedConfiguration`;
   - every remaining eligible candidate is logged `REJECTED` with reason
     "Suppressed by higher-priority rule ..." and evidence
     `suppressedByRuleId` / `suppressedByDecisionId`; its configuration is not
     changed.
9. If no candidate was selected but a passive R013 record exists, that record
   is the `primaryDecision` (`APPLIED`). If neither exists, a synthetic
   `NO_ACTION` record is logged with `evaluatedRules`,
   `insufficientDataRules` and `appliedAnyChange: false`.
10. Sort the evaluation's decisions by priority desc / rule id asc and append
    them to `DecisionHistory`. Fired-evidence keys and last-fired timestamps
    are updated **only** for `APPLIED`/`PROPOSED` records, so suppressed or
    rejected rules can fire later if evidence/priority changes.

A `DecisionHistory` instance is stateful (dedupe/cooldown/resolutions); the
engine's configuration and clock/id dependencies are injectable for tests.

### 3.3 Cooldowns and duplicate-evidence prevention

- **Duplicate evidence:** each fired decision with a non-null `evidenceKey`
  is stored under `ruleId::evidenceKey`; the same evidence never fires again
  for that rule, even after cooldown.
- **Cooldown:** default `defaultCooldownMs = 60_000` after a rule's last
  `APPLIED`/`PROPOSED` decision. `cooldownOverridesMs` overrides per rule;
  defaults set `0` for immediate/explicit controls R001, R002, R003, R011,
  R014. Cooldown is skipped when the configured value is `0`.
- **Teacher rejection:** if a teacher rejects a `PROPOSED` decision, that rule
  is not proposed again in that session (`isRuleRejectedByTeacher`), even with
  fresh evidence. Rejection is recorded as a resolution, never by mutating the
  original record.
- **Idempotence:** rules whose proposed value already equals the current
  configuration return `REJECTED` / `NOT_APPLICABLE` instead of firing a no-op
  change.

---

## 4. Rules R001–R014

Common conventions:

- "Current trial" means `input.currentTrial` with `status === 'IN_PROGRESS'`
  (and session `ACTIVE` for learning/assistance rules; R001/R002/R011 also
  accept `PAUSED`).
- "Session-level events" = current-trial events plus events with no `trialId`
  when a current trial exists; with no current trial, events scoped to an
  objective in `session.config.learningObjectiveIds` or with no objective.
- Event evidence is restricted to `timestamp <= now`, same session/student,
  and objective compatibility (§3.2 step 2).

| Rule | Priority | Trigger (deterministic) | Recommended action | Configuration change | Approval | Evidence key |
| --- | --- | --- | --- | --- | --- | --- |
| **R001** BREAK | 710 (band 1) | Session `ACTIVE`/`PAUSED`; latest session-level `BREAK_REQUESTED` event exists. | `PAUSE_SESSION_FOR_BREAK` — pause immediately, preserve trial state. | None (`changedVariables: []`). | Auto (`APPLIED`) | `R001:<breakEventId>` |
| **R002** STOP | 720 (band 1) | Session `ACTIVE`/`PAUSED`; latest session-level `SESSION_STOP_REQUESTED` event exists. | `STOP_SESSION_SAFELY` — end safely, never mark work incorrect. | None. Outranks R001 when both exist. | Auto (`APPLIED`) | `R002:<stopEventId>` |
| **R003** HELP | 310 (band 5) | Running trial; at least one `HELP_REQUESTED` in current trial. | `OFFER_HINT`; `OFFER_DEMONSTRATION` if visual demonstration is preferred (`promptSupports.visualDemonstration` or accessibility override) or trial help requests ≥ `help.demonstrationAfterRequests` (default 2). | None; does not change difficulty/scoring. | Auto (`APPLIED`) | `R003:<latestHelpEventId>` |
| **R004** TARGET SIZE | 410 (band 4) | Running trial; ≥ `targetSize.windowSize` (5) `TARGET_SELECTED`/`TARGET_MISSED` events in current trial; in the last 5 at least `missThreshold` (3) are `TARGET_MISSED`. | `INCREASE_TARGET_SIZE`: `STANDARD → LARGE → EXTRA_LARGE` (at `EXTRA_LARGE`: `REJECTED`, no change). Academic difficulty never reduced. | `targetSize` one step up. | Auto (`APPLIED`) | `R004:<trialId>:<windowEventIds>:<missCount>` |
| **R005** DRAG ACCESSIBILITY | 400 (band 4) | Running trial; ≥ `consecutiveFailuresThreshold` (2) `DRAG_COMPLETED`/`DRAG_FAILED` outcomes in current trial and the last 2 are both `DRAG_FAILED`. | `OFFER_TAP_TO_SELECT`; objective and scoring preserved. If already `TAP_TO_SELECT`: `REJECTED`. | `dragMode: 'TAP_TO_SELECT'`. | **Required** (`PROPOSED`) | `R005:<trialId>:<lastAttemptEventIds>` |
| **R006** INSTRUCTION SUPPORT | 300 (band 5) | Running trial; ≥ `replayThreshold` (3) `INSTRUCTION_REPLAYED` events in current trial. | `USE_SHORTER_MALAYALAM_INSTRUCTION` (`SHORTER_MALAYALAM`) or `OFFER_DEMONSTRATION` (`DEMONSTRATION`) when visual demonstration is preferred or already selected. If already at/above proposed level: `REJECTED`. | `instructionSupport`. | **Required** (`PROPOSED`) | `R006:<trialId>:<lastReplayEventId>:<replayCount>` |
| **R007** LEARNING SUPPORT | 200 (band 6) | Running trial; at least `consecutiveIncorrectThreshold` (2) countable graded records for current session/trial/objective; trailing countable outcomes are consecutive `INCORRECT` of length ≥ threshold. Excludes `SKIPPED`, `UNGRADED`, `responseClassification: 'MISSED_TAP'`, `'ACCESSIBILITY_FAILURE'` and future records. | `START_GUIDED_PRACTICE`. If already `GUIDED_PRACTICE`: `REJECTED`. | `practiceMode: 'GUIDED_PRACTICE'`. | **Required** (`PROPOSED`) | `R007:<trialId>:<lastRecordId>:<consecutiveIncorrect>` |
| **R008** PROGRESSION | 100 (band 7) | Running trial; `trialHistory` has ≥ `windowSize` (5) comparable independent trials for the same session/objective (excluding current trial, future entries; phase `INDEPENDENT_PRACTICE`, assistance `NONE`, graded `CORRECT`/`INCORRECT`). Among the last 5, ≥ `requiredIndependentCorrect` (4) are `CORRECT` with `firstAttemptCorrect === true`, spanning ≥ `minDistinctExamples` (2) distinct examples (`exampleId ?? activityId ?? trialId`). If proposed level exceeds `maxApprovedDifficultyLevel`: `REJECTED`. | `INCREASE_DIFFICULTY_BY_ONE_STEP` (by `difficultyStep`, default 1). | `difficultyLevel: current + step`. | **Always required** (`PROPOSED`; mandatory high-impact). | `R008:<objectiveId>:<windowTrialIds>:<correctCount>:<distinctExampleCount>` |
| **R009** ASSISTED SUCCESS | 300 (band 5) | Running trial; latest countable graded record is `CORRECT` with assistance (`assistanceType !== 'NONE'` or `assistanceRequested`). | If `practiceMode !== 'GUIDED_PRACTICE'`: `CONTINUE_GUIDED_PRACTICE`. Else if `answerCues !== 'REDUCED'`: `OFFER_FRESH_OPPORTUNITY_WITH_REDUCED_CUES`. Else `REJECTED` (already configured; fresh opportunity without another variable change). | First `practiceMode: 'GUIDED_PRACTICE'`, later `answerCues: 'REDUCED'` — never both at once. | **Required** (`PROPOSED`) | `R009:<trialId>:<recordId>:GUIDED_PRACTICE` / `...:REDUCED_CUES` |
| **R010** INACTIVITY | 300 (band 5) | Running trial; no current-trial event for ≥ `inactivity.waitingPeriodMs` (30 s), measured from the latest current-trial event timestamp or `trial.startedAt` to `now`. | `OFFER_HELP_MORE_TIME_OR_BREAK`. Never marks the trial/answer incorrect and changes no configuration. | None. | Auto (`APPLIED`) | `R010:<trialId>:<baselineIso>` |
| **R011** AUDIO PREFERENCE | 610 (band 2) | Session `ACTIVE`/`PAUSED`; latest session-level `AUDIO_MUTED`/`AUDIO_UNMUTED` control event is `AUDIO_MUTED`. | `RESPECT_AUDIO_MUTE`; never auto-unmutes. If `audioOutput` is already `MUTED`, remains muted with no change. | `audioOutput: 'MUTED'` only if currently `ENABLED`. | Auto (`APPLIED`) | `R011:<muteEventId>` |
| **R012** SKIPPED ACTIVITIES | 300 (band 5) | Running trial; same-session/objective trial outcomes (excluding current trial/future): when `trialHistory` is non-empty, `SKIPPED` maps to skipped and every other outcome maps to completed; fallback when `trialHistory` is empty/omitted uses distinct `ACTIVITY_SKIPPED`/`ACTIVITY_COMPLETED` events by trial. At least 2 outcomes and the last `consecutiveSkipsThreshold` (2) are skipped. | `OFFER_ALTERNATIVE_ACTIVITY_OR_BREAK`. No penalty, never counted incorrect. | None. | Auto (`APPLIED`) | `R012:<objectiveId>:<skippedTrialIds>` |
| **R013** SENSOR OBSERVATIONS | 610 (band 2) | Session `ACTIVE`; `sensorObservation` supplied; `researchObservation.enabled === true`; valid `observedAt <= now`; same session; scope-compatible objective/trial. When disabled, the observation is ignored entirely and never appears in evidence. | `RECORD_SENSOR_OBSERVATION_ONLY` — research data only. | None; never affects assessment, adaptation, priority or difficulty. | Auto (`APPLIED`, passive/observation-only; primary only when no configuration candidate) | `R013:<observationId>` |
| **R014** TEACHER OVERRIDE | 500 (band 3) | Session `ACTIVE`; matching `teacherOverrides` entry (`active !== false`; defined `sessionId`/`trialId`/`objectiveId` match; `createdAt <= now`); latest matching override. Must have `approved: true`, valid known configuration keys/values, and change exactly one adaptation variable. Zero changes, multiple changes, invalid values, unapproved or out-of-scope are rejected. Cannot set `audioOutput: 'ENABLED'` while student mute is active. | `APPLY_TEACHER_OVERRIDE`. | One approved variable (e.g. `targetSize`, `dragMode`, `instructionSupport`, `practiceMode`, `difficultyLevel`, `answerCues`, `audioOutput: 'MUTED'`). | Auto (`APPLIED`) **only** because the teacher override is already explicitly `approved: true`; otherwise rejected. | `R014:<overrideId>:<variable>:<value>` |

### 4.1 Rule-specific notes

- **R001/R002 priority within band 1:** R002 (stop, 720) outranks R001 (break,
  710). Both suppress lower rules and teacher overrides; they do not alter
  presentation configuration.
- **R003 vs R006:** both can recommend a demonstration when visual
  demonstration is a teacher/profile preference, but R006 changes
  `instructionSupport` (high-impact, proposed) after three replays in a trial,
  whereas R003 only offers in-the-moment help. If both are eligible, R006
  (assistance band 300) vs R003 (310) → R003 wins and R006 is suppressed for
  that evaluation; R006 can fire later after fresh evidence/cooldown.
- **R004 evidence** also records `eligibleInteractionsConsidered`,
  `missCount`, `missThreshold`, `windowSize`, `currentTargetSize`,
  `proposedTargetSize`, `academicDifficultyChanged: false`,
  `lastTargetEventId`. `TARGET_SELECTED` counts as an eligible non-miss
  interaction. Increasing target size/spacing never lowers academic difficulty.
- **R005** only examines drag outcomes in the current trial; a completed drag
  breaks the failure streak. It preserves the same learning objective and
  scoring (`learningObjectivePreserved: true`,
  `academicDifficultyChanged: false`) and is high-impact (teacher approval).
- **R006** counts replays only in the current trial. `useShorterMalayalam` is
  chosen unless visual demonstration is preferred or already configured
  (`DEMONSTRATION`). If `instructionSupport` is already `DEMONSTRATION`, or
  already equal to the proposed level, the rule returns `REJECTED`.
- **R007** countable answers are `CORRECT`/`INCORRECT` records only. A record
  whose `responseClassification` is `MISSED_TAP` or `ACCESSIBILITY_FAILURE` is
  excluded before the consecutive-run scan even when its `outcome` is
  `INCORRECT`; `SKIPPED` and `UNGRADED` are likewise excluded. Evidence lists
  each excluded count separately. `PerformanceTracker.recordOutcome()` accepts
  the optional `responseClassification` and passes it through unchanged.
- **R008** requires explicit `firstAttemptCorrect: true` for "first response
  correct"; a `CORRECT` entry without it counts as a comparable trial but not
  as an independent first-response success. The step size is `difficultyStep`
  (default 1); teacher approval is mandatory even if configuration overrides
  the high-impact list (`MANDATORY_HIGH_IMPACT_RULES`). When the ceiling
  (`maxApprovedDifficultyLevel`) would be exceeded, the rule returns
  `REJECTED` with the level evidence.
- **R009** sequences its two possible changes over separate evaluations with
  fresh evidence/cooldown: first `practiceMode: GUIDED_PRACTICE`, then
  `answerCues: REDUCED`. It never proposes both in one decision. If the latest
  graded answer is unassisted correct, or not correct, it is not applicable.
- **R010** is evaluated only for an `ACTIVE` session with an `IN_PROGRESS`
  trial. An interaction after the waiting period resets the baseline. The
  baseline and elapsed milliseconds are in evidence; no answer/score is
  recorded.
- **R011** is driven by explicit student control events
  (`AUDIO_MUTED`/`AUDIO_UNMUTED`, see §7) and never proposes unmuting. A
  teacher override wanting to enable audio is rejected while the latest mute
  state is active.
- **R012** never counts skips as incorrect and changes no configuration.
  A non-skipped outcome breaks the consecutive skip run. With no
  `trialHistory` entries, `ACTIVITY_SKIPPED`/`ACTIVITY_COMPLETED` events from
  the session (same objective, valid timestamps) provide the fallback
  sequence, ordered by first appearance.
- **R013** is passive and non-blocking: it is recorded as an `APPLIED` decision
  with no changed variables. If another configuration rule is selected, R013
  remains logged as an observation-only record alongside it. When disabled,
  `DecisionInput.sensorObservation` is never copied to evidence and no R013
  record/log exists.
- **R014** considers the last matching override in input order. A teacher
  override can change only one adaptation variable at a time; multi-variable
  overrides are rejected (not partially applied). A teacher rejection of a
  proposed R005–R009 decision prevents that rule being proposed again in that
  session; approval is logged as a separate resolution and the caller applies
  the approved `proposedConfiguration`.

---

## 5. Configurable thresholds and policy defaults

All values live in `DecisionRuleConfig.ts` (`DEFAULT_DECISION_RULE_CONFIG`);
`resolveDecisionRuleConfig(overrides)` deep-merges and validates (invalid
values throw `RangeError`). Per-evaluation `DecisionInput.thresholds` merges
over the engine's global config. These are experimental engineering defaults,
not student-specific constants. The Task 1 `config/RuleConfig.ts` threshold
groups remain a separate foundation for future baseline work and are not read
by the Task 4 engine.

| Config key | Default | Validation | Used by |
| --- | --- | --- | --- |
| `targetSize.windowSize` | `5` | integer ≥ 1 | R004 |
| `targetSize.missThreshold` | `3` | integer 1..windowSize | R004 |
| `dragAccessibility.consecutiveFailuresThreshold` | `2` | integer ≥ 1 | R005 |
| `instructionSupport.replayThreshold` | `3` | integer ≥ 1 | R006 |
| `learningSupport.consecutiveIncorrectThreshold` | `2` | integer ≥ 1 | R007 |
| `progression.windowSize` | `5` | integer ≥ 1 | R008 |
| `progression.requiredIndependentCorrect` | `4` | integer 1..windowSize | R008 |
| `progression.minDistinctExamples` | `2` | integer ≥ 1 | R008 |
| `progression.difficultyStep` | `1` | integer ≥ 1 | R008 |
| `inactivity.waitingPeriodMs` | `30_000` | finite ≥ 0 | R010 |
| `skippedActivities.consecutiveSkipsThreshold` | `2` | integer ≥ 1 | R012 |
| `help.demonstrationAfterRequests` | `2` | integer ≥ 1 | R003 |
| `researchObservation.enabled` | `false` | boolean | R013 (opt-in only) |
| `defaultCooldownMs` | `60_000` | finite ≥ 0 | all fired rules |
| `cooldownOverridesMs` | `{ R001: 0, R002: 0, R003: 0, R011: 0, R014: 0 }` | finite ≥ 0 each | per-rule cooldown |
| `highImpactRules` | `R005, R006, R007, R008, R009` | known rule ids | approval policy (additive to mandatory set) |

`MANDATORY_HIGH_IMPACT_RULES = ['R005','R006','R007','R008','R009']` and
`isHighImpactRule()` always returns `true` for these; `highImpactRules`
configuration can add more rules but cannot remove them.

---

## 6. Approval, teacher override, logging and history semantics

1. Each eligible rule gets `requiresTeacherApproval = isHighImpactRule(...)`.
2. High-impact rules (R005–R009) always produce `decisionStatus: 'PROPOSED'`;
   `effectiveConfiguration` is unchanged until a teacher approves.
   Non-high-impact eligible rules (R001–R004, R010–R014) produce `APPLIED`
   (R014 additionally requires the override's own `approved: true`).
3. `DecisionHistory` stores decisions append-only and exposes:
   `getAll()`, `getDecisionsByStatus(status)`, `getProposedDecisions()`,
   `getAppliedDecisions()`, `getRejectedDecisions()`,
   `getNoActionDecisions()`, `getDecision(id)`,
   `hasFiredEvidence(ruleId, evidenceKey)`,
   `getLastFiredAtMs(ruleId)`, `isInCooldown(ruleId, nowMs, cooldownMs)`.
4. Teacher resolutions are separate append-only records
   (`DecisionResolution`: `resolutionId` `res_<uuid>`, `decisionId`, `status`
   `APPROVED`/`REJECTED`, `resolvedAt`, optional `reason`/`approvedBy`).
   `DecisionEngine.approveDecision`, `rejectDecision` and `resolveDecision`
   (or `DecisionHistory.recordResolution`) create them. Resolution is
   accepted only for an existing `PROPOSED` decision that has not already been
   resolved; otherwise `null` is returned. The original decision is never
   mutated. A teacher rejection suppresses future proposals of that rule in
   that session. Resolution records do not change `effectiveConfiguration` by
   themselves; the caller applies an approved `proposedConfiguration`.
5. Every record (including `REJECTED` and `NO_ACTION`) has a non-empty
   `reason` and structured `evidence`. `NO_ACTION` evidence includes
   `evaluatedRules`, `insufficientDataRules` and `appliedAnyChange: false`.
6. Nothing is persisted to the database in Task 4. The future
   `adaptation_decisions` table (DATA_DICTIONARY §B.9) will map the decision
   record fields; DB persistence and runner wiring belong to Task 3B/Task 8.

---

## 7. Decision-only inputs and additive Task 2 classification

The Task 2 tracked-event catalogue (`TRACKING_EVENT_TYPES`, 18 events) is
unchanged. The decision engine accepts those events plus three
decision-only control event types (`DECISION_ONLY_INTERACTION_TYPES`):

| Decision-only type | Used by | Purpose |
| --- | --- | --- |
| `SESSION_STOP_REQUESTED` | R002 | Explicit student request to stop the session safely. |
| `AUDIO_MUTED` | R011, R014 guard | Explicit student mute control. |
| `AUDIO_UNMUTED` | R011 | Explicit unmute (latest state wins; engine itself never emits unmute). |

`DecisionInteractionEvent` is the Task 2 `TrackedInteractionEvent` shape with
`interactionType` widened to include these three values; a regular
`TrackedInteractionEvent` is assignable unchanged.

Additive Task 1/2 performance change: `PerformanceRecord.responseClassification?`
is `'ANSWER' | 'MISSED_TAP' | 'ACCESSIBILITY_FAILURE'` (omitted = normal
answer). `PerformanceTracker.recordOutcome()` accepts and validates the
optional field and passes it through. It never changes `outcome` or scoring.

---

## 8. Scope, privacy and explicitly prohibited behaviours

**Scope rules**

- Interaction events: valid ISO timestamp, `timestamp <= now`, same
  `sessionId`, same `studentId`; an event with `objectiveId` must match the
  current trial objective (when a trial exists) or a session objective (when
  between trials). Trial-scoped rules (R003–R010, R012) use only events with
  `trialId === currentTrial.id`; R001/R002/R011 use session-level events for
  the current trial or untracked events.
- Performance records (R007, R009): valid `recordedAt <= now`, same
  student/session/trial/objective as the current trial; future, other-trial
  and other-objective records are ignored.
- Trial history (R008, R012): same session and objective, excluding the
  current trial; entries with `recordedAt > now` or invalid timestamps are
  ignored. R008 requires `phase === 'INDEPENDENT_PRACTICE'` and assistance
  `NONE`.
- Teacher overrides (R014): active, approved, in-scope by session/trial/
  objective and `createdAt <= now`.
- Sensor observation (R013): same session, scope-compatible, `observedAt <= now`,
  and only when opt-in `researchObservation.enabled` is true.

**Explicitly prohibited rule behaviours**

- Inferring intelligence, attention, comprehension or ability from response
  time, pauses, speech/communication ability, age, grade, section,
  head/body position, movement or camera data.
- Treating a skipped activity, missed tap, accessibility failure, ungraded
  outcome, help/replay request or accommodation as an incorrect answer.
- Changing difficulty based on speech capability, age, movement or response
  speed alone.
- Automatically applying high-impact changes or increasing difficulty without
  teacher approval.
- Automatically unmuting audio or overriding a student stop/break request.
- Automatically changing an activity's `answer`, correctness logic, scoring,
  report accuracy or question-set order.
- Hardcoding student names, ages, grades, sections or individual assumptions
  in rules/thresholds.
- Sending student data to external services; storing or surfacing sensor
  observations when the optional research setting is disabled.
- Diagnostics or labels (e.g. "low ability", "attention deficit").
- Processing future events, events/records from unrelated trials or objectives,
  or mixing evidence across learning objectives.

---

## 9. Reconciliation with the Task 0 design vocabulary

The Task 0 design document proposed different rule ids and a different
priority/approval model. Task 4 implements the required R001–R014 scope and
seven-level priority order; the older ids are **not implemented** under those
names. Mapping for future work:

| Task 0 design | Status / relationship to Task 4 |
| --- | --- |
| `R-INV-01` (pause/stop/mute suppression) | Split into explicit rules R001 (break/pause), R002 (stop), R011 (mute) and the priority order; each logs a decision record. |
| Teacher override priority 1000 | Superseded: R014 is level 3 (500), below student stop/break and privacy/sensory preferences, above accessibility/assistance/learning/progression. |
| `R-ACC-01` Malayalam first | Remains a profile/accessibility setting (`accessibilitySettings.malayalamFirst`); R006 offers shorter Malayalam instruction. No standalone rule id yet. |
| `R-ACC-02` repeat instruction | Evidence-based replay support is implemented as R006 (3 replays within a trial → shorter Malayalam instruction/demonstration, teacher approval). |
| `R-ACC-03` increase target size | Implemented as R004 (≥3 misses in last 5 eligible target interactions; never reduces academic difficulty). |
| `R-ACC-04` calm mode / `R-ACC-05` no timer | Profile/accessibility settings only in the Task 4 decision engine (full profile storage planned as Task 4B); no standalone rules yet. |
| `R-ACC-06` simplify gesture | Implemented as R005 (2 consecutive failed drags → tap-to-select, objective preserved, teacher approval). |
| `R-ACC-07` communication/response support | Not implemented; communication method is never used to infer ability/difficulty. |
| `R-PRF-01` preferred stimulus / `R-PRF-02` feedback style | Not implemented yet; R011 implements explicit audio mute preference (never auto-unmute). |
| `R-LRN-01` reduce options / `R-LRN-02` chunk task | Not implemented; no option/chunk transformations in Task 4. |
| `R-LRN-03` show example / `R-LRN-04` visual demonstration | Support is split across R003 (help/demonstration offer), R006 (instruction replay → demonstration/shorter Malayalam) and R007/R009 (guided practice). |
| `R-LRN-05` enrichment suggestion | Superseded by R008: after ≥4 independent first-response successes across multiple examples in the last 5 comparable independent trials, propose one difficulty step; always requires teacher approval. |
| `R-LRN-06` / `R-GEN-01` NO_CHANGE | Implemented as `NO_ACTION` fallback plus `INSUFFICIENT_DATA` rule status; insufficient-data rule ids are listed in NO_ACTION evidence. |
| Old threshold table in `config/RuleConfig.ts` | Kept as the Task 1 foundation for future baseline/banding work; Task 4 rules use `DecisionRuleConfig.ts` thresholds (`§5`). |
| Old rolling-baseline bands (`emerging`/`developing`/`secure`) | Future work (Task 5 performance baselines); not part of Task 4 R001–R014. |

Old approval status vocabulary (`AUTO_APPLIED`, `PENDING`, `APPROVED`,
`REJECTED`, `OVERRIDDEN` in Task 1 `AdaptationDecision.ts`) is retained as
foundation type; the Task 4 decision record uses `decisionStatus`
(`PROPOSED`, `APPLIED`, `REJECTED`, `NO_ACTION`) plus separate
`DecisionResolution` (`APPROVED`/`REJECTED`) records.

---

## 10. Tests and verification (Task 4)

- `src/learning-engine/__tests__/decisionEngine.test.ts` — 38 tests:
  - output shape and required fields; seven-level priority order; `NO_ACTION`
    and insufficient data;
  - every rule R001–R014, including Hint vs demonstration, target-size
    window/threshold/maximum, drag failure streaks, instruction replay trial
    scoping, exclusion of missed taps/skips/ungraded/accessibility failures
    from R007, R008 comparable-trial/example/ceiling checks, R009 staged
    guided-practice → reduced-cue sequence, inactivity timing/config, mute
    never auto-unmuted, skipped-activity history and event fallback, R013
    disabled (evidence never contains observation) vs enabled passive
    recording, teacher override approval/validation/scope/single-variable;
  - simultaneous triggers and priority resolution (stop > break > override >
    accessibility > assistance > learning > progression), suppressed rules
    logged as `REJECTED` with suppression evidence, one-variable-at-a-time;
  - teacher override blocked by student mute and losing to break;
  - future events/records and other session/objective/trial isolation;
  - session-level controls between trials;
  - configurable thresholds per engine/per evaluation and validation errors;
  - duplicate-evidence prevention and cooldown timing;
  - separate history logs, teacher approval/rejection resolutions without
    mutation, rejected rules not re-proposed;
  - deterministic equal results across independent engine instances.
- `src/learning-engine/__tests__/performanceTracking.test.ts` includes an
  additive test for `responseClassification` pass-through/validation.
- Full suite: `npm run test:engine` → 92/92 pass; `npm run typecheck`;
  `npx vite build`.

---

## 11. Traceability to Phase 1 objectives

| Phase 1 objective | Where addressed |
| --- | --- |
| 1. Track interaction events | `interaction_events` (DATA_DICTIONARY §B.5), in-memory Task 2 tracking (§D), decision-only control events (§7), Task 3B persistence, Task 8 hooks |
| 2. Track presented stimuli | in-memory Task 3 stimulus tracking (§E), `presented_stimuli` (§B.6), Task 3B, Task 8 |
| 3. Track learning performance | `performance_records` (§B.7), Task 1 `PerformanceRecord`, Task 2 `PerformanceTracker` + `responseClassification`, Task 5 baselines |
| 4. Track assistance requirements | performance `assistanceType`/`assistanceRequested`, R003/R006/R007/R009; assistance never penalized |
| 5. Individual preferences | Task 1 `StudentLearningPreferences` + `AccessibilitySettings`, R003/R006/R011, profile service planned as Task 4B |
| 6. Deterministic decision rules | **Task 4 implemented** `decision/DecisionEngine.ts`, `DecisionRules.ts` (R001–R014) |
| 7. Recommend accessibility adjustments | R004, R005, R006, R003, R010, R012; high-impact proposals require approval |
| 8. Modify approved activity configurations | Task 4 single-variable `PresentationSettings`/`ConfigurationChange`; future renderer/activity transforms Task 7 |
| 9. Record adaptation decisions | in-memory `DecisionHistory` (Task 4); `adaptation_decisions` persistence Task 3B/Task 8 |
| 10. Individual performance baselines | Task 5 (old baseline/banding design; not Task 4) |
| 11. Teacher-readable progress | Task 9 `teacherSummary.ts` + UI/report additions |
| 12. Structured data for future research | Task 10 local anonymised export; R013 opt-in observation only |
