# Task 3B • Local assessment event capture

Each mounted assessment creates a RUNNER session on the first level. Each level gets a fresh trial linked to the existing question and attempt when available. A reopened assessment starts another observation session and can reference an existing attempt. The continued flag distinguishes resumed attempts. The persistence-only phase ASSESSMENT avoids making unsupported claims about independence. A skipped or unfinished trial has CANCELLED status. Exiting records STOPPED and cancels the capture session without changing the original assessment. Teacher Finish can end a session with an unfinished trial. A completed attempt alone does not mean a completed objective.

## Data flow

ActivityRenderer emits optional action types and validated hex colours. ActivityRunnerPage observes existing lifecycle callbacks. RunnerCapture uses InteractionTracker, toInteractionEvent and PresentationTracker. EventStore batches up to 40 records or 180 ms and serializes writes through the existing adaptive bridge. Session and trial changes drain pending batches. One retry uses the same IDs. Persistent failure logs a generic warning. Hard termination can lose buffered events or an in-flight disk write. No new tables or IPC endpoints.

The existing interaction_events and stimulus_events tables are the storage targets. Both use UTC times and a shared per-run sequence for ties. listRunnerEvents(port, studentId, assessmentId?, level?) filters the most recent 100 sessions and reads up to 5000 rows per stream per session. Check possiblyTruncated before analysis. Level is the stored question number. Local IDs remain linkable. The normal retention and export controls still apply.

## Interpretation

- A runner action and its lower-level tracker event can describe the same action. Count PAUSED, RESUMED and OPTION_SELECTED once. Do not add SESSION_PAUSED, SESSION_RESUMED or TARGET_SELECTED as extra user actions.
- ATTEMPT_COMPLETED.durationMs comes from the existing timer. TARGET_SELECTED.responseLatencyMs is available after a visual prompt mark and excludes pauses. Neither timing measures attention.
- VISUAL samples visible controls, CSS workspace colours before compositing, font size and the palette after the splash. This is a sample, not a screenshot or gaze measurement. No student-facing colours are changed.
- AUDIO observes the existing narration promise, requested language and suppression or interruption. Task 8A's backwards-compatible `narrateWithResult` confirms clip end or speech `onend` and records cancellation/unconfirmed playback as interrupted, including automatic replay stimuli tagged `content.source = 'AUTO_REPLAY'` (`instruction-replay-ml`, `INSTRUCTION`, `language: ml`). Automatic replay never adds `ASSISTANCE_REQUESTED`, student replay events or negative signals; manual replay keeps the existing assistance logging. Audio records still cannot establish audibility or distinguish which voice actually played. They exclude background music waveforms and short sound effects. MUSIC_TOGGLED and CONFIG_CHANGE record the music setting separately. No microphone or camera access. If adding optional MP3s, restart Vite or rebuild so the recording list refreshes.
- ASSOCIATION links a tracker response to a stimulus by ID or time. It never establishes causality or a preference. A replay request is not evidence of difficulty. A teacher observation event records only that a note was saved.
- TEXT_ENTERED occurs once per trial. The adaptive stream contains no answer text, notes, pointer traces or drawing images. The original assessment continues to store its own normal answers and reports. No new automatic export or upload. Use synthetic data for verification.
- All objective IDs remain empty because there are no approved mappings. No changes to scoring, adaptation, student profiles, or teacher review decisions.

## Verification

Run npm run typecheck, npm run test:engine and npm run build. The runnerCapture tests exercise the real sql.js repository with synthetic records, replay, pause, trial isolation, retry, interruption, privacy, restart and duplicate prevention. Browser checks covered automatic progression through two activities and a three-level sequence with typing, skipping, exit and reload. Native Electron on macOS still needs a device smoke test. See START-HERE.md.
