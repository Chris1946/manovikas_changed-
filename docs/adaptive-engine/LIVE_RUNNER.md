# Task 8 • Live runner

ActivityRunnerPage uses one LiveSession per runner capture. Each level starts with a verified profile, session-scoped decision history and the existing formal assessment rules. The renderer receives the original question plus reviewed actions and derives the effective config. Teacher tools shows active supports, a proposed adjustment when available, and an override selector. Review changes before the first interaction. This prevents a remount discarding an answer. One review per level. Existing teacher login is used, without another PIN. Supervise access on a shared device.

## Defaults and recommendations

- Larger targets on supported activities, timer visibility, language, replay and calm mode follow confirmed settings. Sound dislike defaults to quiet. Music dislike suppresses music. Session mute overrides playback. Restore audio still respects profile and app settings.
- A previously requested replay can prompt a teacher offer for the visible replay button. A verified demonstration preference can prompt an example. Manual Listen again is assistance.
- Task 8A optional automatic Malayalam replay is **off by default** and requires both the teacher-only session-local switch in Teacher tools and a teacher-verified `repeatInstructions = yes` profile. It waits the existing 30-second inactivity threshold after confirmed original narration, plays at most once per trial, cancels/never rearms on all listed actions, and logs only an AUDIO stimulus with `source: AUTO_REPLAY`. Stop **നിർത്തുക** resets the session switch; manual **വീണ്ടും കേൾക്കുക** remains assistance. See `ADAPTIVE_NARRATION.md`.
- After two consecutive skips, suggest hiding the elapsed clock. Auto-hide it only when extended time is explicitly enabled and timer hiding is not declined. This reduces time pressure. It does not change recorded duration. The configured cap is two automatic changes per session, with two intervening levels for the same adjustment. Standing preferences are separate. Teacher overrides replace automatic changes and preserve profile defaults. A rejected or superseded suggestion is suppressed for this run.
- Practice-only changes stay unavailable during assessment. This version does not infer misses, emotion, attention or confusion. No camera or microphone. Teacher controls are available within Teacher tools. Pause suspends completion, skip saves no grade and stop closes the capture as cancelled. Finish uses the existing assessment report flow.

## Records

The existing adaptive API persists rule decisions, PROFILE, SUPPORT_OFFER, EXTENDED_TIME and TEACHER rows as applicable. Teacher evidence includes teacher_id, timestamp on the row, reason and source ID. Outcomes link to the original decision. Presentation CONFIG_CHANGE records include instructional text, option labels when supplied, language, enabled aids and decision references. Do not place identifying information in instructions or reasons. These are presentation records, not proof of hearing. A browser refresh creates a new capture and resets the session counters. Teacher review uses successive decision and outcome writes. If storage fails during review, inspect both logs before retrying in a fresh session.

Automatic replay is recorded as an AUDIO stimulus (`instruction-replay-ml`, `INSTRUCTION`, `language: ml`, `source: AUTO_REPLAY`) only when confirmed by clip end or speech `onend`; cancellation/unconfirmed playback is `interrupted: true`. It never logs `ASSISTANCE_REQUESTED`, student replay events, negative signals, incorrect answers or invented completion. Manual replay remains the existing assistance event and `instruction-<language>` asset. No raw audio, student names or response text are stored.

A closed trial contributes to a curriculum baseline only when config scope is OBJECTIVE_ASSESSMENT and objectiveId, curriculumContentId, mappingVersion and activity match an approved, active catalogue entry. All shipped handbook mappings remain unapproved. Regular assessment grades and local activity history remain available independently. Synthetic tests inject a reviewed catalogue only in memory. Never promote draft mappings to fill reports.

## Reproduce the smoke test

Run npm run verify:all in the project folder. For the optional browser check, use a dedicated local web dev server with a clean browser context and synthetic data. Run the following in separate terminals after the build completes.

    npm run dev:web -- --host 127.0.0.1 --port 5189

    python3 -m pip install playwright
    python3 -m playwright install chromium
    python3 scripts/test-live-runner.py

The script uses the demo teacher in isolated browser contexts with synthetic data. The first scenario checks five levels, profile support, mute and manual replay (`വീണ്ടും കേൾക്കാം`), pause during a pending answer, approval, override, rejection, saved grades, presentation events and cancellation. The second scenario checks Task 8A default-off teacher opt-in, drawer cancellation and fresh wait, one confirmed automatic replay, manual replay assistance, stop cancellation and session opt-in reset, Malayalam-only Malayalam voice use and persisted `AUTO_REPLAY` stimulus shape; it stubs only the browser speech boundary and compresses the 30-second timer in that isolated context. A third scenario (added 2026-12-23) covers the Focus student UI and bundled Meera/Arjun clips: fresh defaults, both voices and 0.9×/1.1× rates in teacher preview and runner, manual replay, mute, pause cancelling a clip, Teacher tools auto-replay switch and Skip, no duplicate speech, local-only requests and saved preferences across reload; it stubs `Audio` and `speechSynthesis` deterministically in its isolated context. Optional CHROMIUM points to a local Chromium executable. Automated checks cannot verify Malayalam pronunciation on a Mac. Check the installed voice and device volume manually with a teacher.

Task 8A is complete and the separate 2026-12-23 Focus/voice-pack integration is complete. Stop after integration; the next adaptive task is Task 9 or the next assigned prompt, while teacher curriculum review continues separately.
