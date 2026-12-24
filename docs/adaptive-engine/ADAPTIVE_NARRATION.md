# Task 8A • Optional adaptive Malayalam replay

Task 8A adds one optional, session-local automatic replay of the original Malayalam instruction after a quiet interval. It never scores, diagnoses or labels a learner. A quiet pause is only an opportunity to hear the instruction again — never evidence of confusion, inattention or ability.

## Defaults and consent

- **Off by default.** Automatic replay requires both:
  1. a teacher-only, session-local switch in **Teacher tools** → *Automatic Malayalam replay (this session)*, and
  2. a teacher-verified Learning Profile preference `repeatInstructions = yes`.
- The switch is not persisted and is never saved as a student preference. It resets to off on **നിർത്തുക** (Stop), student change and unmount. A browser refresh starts a new session.
- The waiting period uses the existing `DEFAULT_DECISION_RULE_CONFIG.inactivity.waitingPeriodMs` (30 seconds). No new decision engine or threshold was added.
- The waiting period begins only after the original instruction playback is **confirmed complete** and the level splash has closed. A pending promise, timeout, cancellation or missing voice does not count as completion; automatic replay fails quiet and manual controls remain available.
- Manual **വീണ്ടും കേൾക്കുക** remains available whenever narration is enabled, including when automatic replay is unavailable or off. Manual replay remains student-requested assistance.

## Eligibility and playback

Automatic replay is considered only when all of these hold:

- a live, current trial with the activity page visible;
- no student interaction yet on this trial and no manual replay requested;
- effective narration language is Malayalam (`ml`) or bilingual (`both`), with a non-empty Malayalam instruction;
- voice narration is enabled and neither session mute nor a muted profile/plan is active;
- the original instruction was confirmed complete and local Malayalam audio exists (a project recording or a local Malayalam/Indian system voice, including the existing romanised Malayalam fallback);
- the splash screen, pause, Teacher tools drawer and review are closed, and completion/advancement is not in progress.

When eligible, the original Malayalam instruction is replayed **at most once per trial** through existing local clips or Malayalam speech. In bilingual mode the automatic replay speaks Malayalam only; English text is never sent to a Malayalam voice. Overlapping clips are prevented by checking `audio.isNarrating()` at playback time and re-checking the trial identity and every guard. If any guard fails at playback time, playback is skipped quietly.

## Controls and cancellation

- While automatic replay is waiting or speaking, a large accessible stop control labelled **നിർത്തുക** is shown (`aria-label="നിർത്തുക"`). Pressing it cancels the pending replay or active speech immediately, permanently blocks automatic replay for the current trial, turns the session opt-in off and leaves manual replay available.
- Pending automatic replay and automatic speech are cancelled immediately on: answer activity (including *I'm done* and round completion), manual replay, session mute, pause, opening Teacher tools, review, stop, reset, skip, level completion, hidden document/pagehide, navigation/unmount and trial replacement.
- Closing Teacher tools after an untouched trial starts a fresh full waiting period if the trial is still eligible.
- Pause/resume, visibility changes and React StrictMode remounts do not create duplicate timers or duplicate speech. Stale timer callbacks and retired trial keys are ignored by the pure policy.
- Automatic replay is never re-armed for a trial after student interaction or manual replay. Trial replacement retires the previous trial key.

## Recording and privacy

Automatic replay is routed through `RunnerCapture.autoReplay` and recorded only as an **AUDIO stimulus** with:

- `source: 'AUTO_REPLAY'`
- `audioAssetId: 'instruction-replay-ml'`
- `audioCategory: 'INSTRUCTION'`
- `language: 'ml'`
- actual playback timing from the existing presentation tracker

It never logs `ASSISTANCE_REQUESTED`, `INSTRUCTION_REPLAYED`, student replay events, negative signals, incorrect answers or invented completion. Cancellation or unconfirmed playback is marked `interrupted: true`; completion is reported only when `audio.narrateWithResult` confirms the clip ended or speech `onend` fired with the same narration epoch. Manual replay keeps the existing assistance logging (`ASSISTANCE_REQUESTED`, `INSTRUCTION_REPLAYED`) and `instruction-<language>` audio asset. No raw audio, student names, answer keys or response text are added to telemetry. Answers, grades, performance records, baselines and scoring are unchanged.

## Implementation

| File | Change |
| --- | --- |
| `src/learning-engine/services/replayPolicy.ts` | New pure, deterministic `ReplayPolicy` + `replayEligibility` + `AUTO_REPLAY_SOURCE`; injected clock/scheduler, per-trial state, one-play limit, stale-callback and retirement guards |
| `src/lib/audio.ts` | Backwards-compatible `narrateWithResult` result API (`requested`, `completed`, `cancelled`, `ml`, `en`), `canSpeakMalayalam`, `isNarrating`; `say` timeout resolves `false`; `narrate` delegates to the result API |
| `src/lib/narration.ts` | `hasRoundClip(activityId, language)` for local clip availability |
| `src/learning-engine/services/LiveSession.ts` | `LivePlan.repeatVerified` from verified profile `repeatInstructions` |
| `src/learning-engine/events/EventStore.ts` | Optional `source?: 'AUTO_REPLAY'` on stimulus records |
| `src/learning-engine/events/RunnerCapture.ts` | `autoReplay`, `interruptAutoReplay`, audio source propagation; never logs assistance for automatic replay |
| `src/pages/student/ActivityRunnerPage.tsx` | Policy integration, teacher switch, Stop and manual replay controls, cancellation wiring, intro confirmation and Malayalam availability |
| `src/pages/student/student.css` | Large stop control and Teacher tools opt-in panel styling |
| `scripts/test-live-runner.py` | Updated label and a second isolated Chromium scenario for opt-in, drawer cancellation, automatic playback, manual replay, stop cancellation and telemetry; a third isolated scenario (added 2026-12-23) covers Focus UI and bundled Meera/Arjun clips |

No database schema change, no new dependency, no cloud/microphone/camera, no curriculum approval and no new decision engine.

## Tests

- `src/learning-engine/__tests__/replayPolicy.test.ts` (14 tests): default-off, both opt-ins, default waiting period, Malayalam/bilingual/English-only, missing instruction/audio/voice, mute, pause/resume, teacher drawer fresh wait, hidden tab, review/splash/advance, original confirmation ordering, interaction/manual permanent block, once-per-trial, trial replacement/stale callbacks, cancel/reset/dispose, throwing playback callback.
- `src/learning-engine/__tests__/autoReplayCapture.test.ts` (5 tests): `AUTO_REPLAY` stimulus shape and language, no assistance/student replay events, interrupted and unconfirmed playback not fabricated, ignored while paused, manual replay still assistance, identical answers/scores/performance/baselines with and without automatic replay, no student name/answer leakage.
- `src/learning-engine/__tests__/audioNarration.test.ts` (5 tests): confirmed `onend` completion (not promise timing), Malayalam-only never reads English, bilingual voice/language confirmation, cancellation and late `onend`, missing Malayalam voice/roman fallback, local availability checks, voice-disabled result, backwards-compatible `narrate`.
- Engine suite: **236/236** passing (212 before Task 8A + 24 new tests).

## Manual verification

1. Use a synthetic student only. In Learning Profile choose Malayalam, enable *Repeat instructions* and keep narration on; confirm the teacher review checkbox and save.
2. Start a short assessment and keep narration on. Before answering, open **Teacher tools**. Confirm *Automatic Malayalam replay (this session)* is **Off**.
3. Close Teacher tools and wait without touching the activity. No automatic replay should occur while the switch is off.
4. Open Teacher tools, turn the switch **On** and close the drawer. After the 30-second quiet period (measured from confirmed original narration and splash close), one Malayalam replay should play once. A large **നിർത്തുക** control is visible while replay is waiting/speaking. Confirm the instruction is not repeated again on that level.
5. Reopen Teacher tools while a replay is waiting or speaking; automatic speech/pending replay cancels immediately. Close the drawer without touching the activity to start a fresh full wait.
6. Press **നിർത്തുക** while automatic replay is waiting or speaking: it stops immediately, disappears, and the Teacher tools switch is Off. Manual **വീണ്ടും കേൾക്കുക** still works.
7. Press manual **വീണ്ടും കേൾക്കുക** before the automatic wait expires; pending automatic replay cancels and does not return for that level. Manual replay may be used repeatedly.
8. Complete/answer or reset/skip a level and verify no automatic replay is re-armed for that trial. Verify manual replay still logs assistance, while automatic replay logs only an `AUTO_REPLAY` audio stimulus.
9. Check session recording after exit (browser developer check): interaction events have no `ASSISTANCE_REQUESTED` caused by automatic replay, and audio stimuli with `content.source === 'AUTO_REPLAY'` use `instruction-replay-ml`, language `ml`, category `INSTRUCTION`. Interrupted/non-confirmed playback is marked `interrupted: true`.
10. Test mute, pause/resume, hidden tab, Teacher tools review, Reset and navigation with an eligible level to confirm automatic audio cancels and does not overlap.

## Focus UI / bundled voice integration (2026-12-23)

Task 8A's confirmation and cancellation rules are unchanged. The bundled Meera/Arjun clips are now included in the same local Malayalam availability and playback path:

- `refreshMalayalamAvailability` treats a matching `voiceLines.json` entry (`audio.hasMalayalamClip(line.ml)`) as local audio in addition to a round clip or local system voice. Automatic replay therefore can use a bundled clip after the confirmed original instruction, under the same opt-in and guard rules.
- `narrateWithResult` tries a teacher recording `<clipBase>_ml.mp3` first, then the selected bundled clip (speaker + rate), then the existing system-voice/roman fallback. It still reports `ml: 'clip'` only after the clip's `onended` and `cancelled: true` if the narration epoch changes (pause/mute/navigation/teacher opt-out). A clip failure falls through without duplicate speech.
- Manual replay remains legacy `narrate(...)` assistance logging and uses the same clip priority/selected voice/pace through `narrateWithResult`. `say()` safety timeouts still resolve `false`.
- `scripts/test-live-runner.py` Scenario 1 and Scenario 2 remain and pass; Scenario 3 adds isolated synthetic clip/speech checks for both voices/rates, mute, replay, pause cancellation, teacher controls/skip, zero duplicate system speech, local-only requests and saved preferences. Native macOS audible output/pronunciation and real audio-device timing remain untested.

## Browser smoke test

With a clean browser context and synthetic data, run the local Vite server and Playwright script from `LIVE_RUNNER.md`. The second scenario in `scripts/test-live-runner.py` isolates a browser context and stubs only the speech boundary plus the 30-second timer compression so voice selection and timing are deterministic on any machine. It verifies default-off opt-in, drawer cancellation/fresh wait, one confirmed automatic replay, manual replay assistance, stop cancellation, session opt-in reset, Malayalam-only Malayalam voice use and saved `AUTO_REPLAY` stimulus shape. The third scenario stubs the clip/speech boundaries to test the Focus UI and bundled Meera/Arjun packs with both voices and rates, mute, replay, pause cancellation, teacher drawer/skip, no duplicate speech, local-only requests and persisted preferences. All three scenarios pass.

## Limitations

- Local clip files under `public/audio/rounds/` are not shipped; system speech is used. The installed macOS/Chromium Malayalam voice and device volume cannot be verified automatically. The browser test stubs speech; the unit tests stub only the browser speech boundary.
- The waiting period in production is 30 seconds; manual verification needs patience or the automated timer compression in the isolated test.
- Voice availability depends on the operating system/browser; when no Malayalam or Indian fallback voice exists, automatic replay is skipped quietly and manual replay remains.
- No Task 8B/8C/8D/9/10/11 work was started.
