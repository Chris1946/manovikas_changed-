# Current release · Classroom and administration

Start with [README](README.md) for migration and first-time account setup. Teacher access is separate from admin. Camera permissions, research, model data, audio analysis and backups are now under admin. [Read the data specification](docs/adaptive-engine/ADMIN_MODEL_DATA.md). Classroom additions include the activity builder, everyday practice, teacher voice attachments, help and real-world observations. All sections below are historical. Earlier demo credentials and menu instructions have been superseded.

## Automatic Malayalam voice

Set the profile in teacher Settings and try Preview lesson voice. Recorded clips remain optional. See README for the current setup and admin controls.

## Historical notes

The older setup, password and camera directions below are superseded by the current README.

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

# Manovikas Audio · start here

Keep the old folder and back up the local database first. Electron copies may share records. Stop any prior Manovikas dev server with Ctrl+C. From the extracted folder containing package.json run

    npm ci
    npm run dev

Use a synthetic student. Open Settings → Audio and Voice Analysis → Analyse recordings. Expect 72 of 72. Expand Measurements under either voice. Student playback history is a separate opt-in. No permission is needed to compare the bundled files.

## Current build · 8C.1

The Focus interface and updated scoring persistence are merged with the uploaded audio work. Open teacher Settings → Audio and Voice Analysis. See docs/adaptive-engine/AUDIO_ANALYSIS.md for data definitions, tests and limits. Browser analysis covered all 72 bundled MP3s. The audio feature does not change grading or voice selection. Task 8D has not started. Earlier progress reports below are historical.

# Manovikas • Task 8A

## Current update (2026-12-23): Focus student UI + offline Meera/Arjun voices

The student Focus layout and two offline Malayalam voice packs are merged into the app while preserving Tasks 7, 8 and 8A. This is an integration milestone; stop after integration (no commit or push).

### Try the integrated voices and Focus flow

Use synthetic students only.

1. Open **Settings** (teacher). Under **Malayalam voice · offline** choose **Meera** or **Arjun**; set **Speaking pace** between **0.85× and 1.1×**. Use **Test Malayalam** to rehearse the selected pack. Fresh settings default to Malayalam, with music and sound effects off; saved preferences are kept.
2. Start a synthetic assessment. The welcome screen now waits for **തുടങ്ങാം** / **Start** (no automatic countdown or welcome speech). The runner shows the Focus header/progress layout, one **വീണ്ടും കേൾക്കാം** / **Listen again** control and the selected bundled clip on level start and replay.
3. Check **Mute session audio** disables replay and silences bundled clips, and **ഇടവേള** / **തുടരാം** pause/resume cancels active clip playback.
4. Open **Teacher tools** (icon button) for Learning supports, Approve/Reject/Override, automatic replay switch, observation and Skip. Automatic replay remains off by default and still applies only after confirmed original narration; bundled clips now serve as the local Malayalam audio when present.
5. With an unlocked/available teacher recording in `public/audio/rounds/<activity-id>_ml.mp3`, restart Vite (or rebuild): teacher recordings keep priority over the bundled pack. Matching original Malayalam text uses the bundled pack; new text still falls back to local system speech.
6. Run `npm run preview:focus` and open **Manovikas-Preview.html** offline for a three-round standalone demonstration (embedded clips for both voices). `Adjustment-Preview.html` remains the adjustment sandbox.

### Integration checks run

`npm run typecheck`, `npm run test:engine` (236/236), `npm run build`, `npm run verify:all`, `npm run preview:focus`, and `scripts/test-live-runner.py` with Chromium (all three isolated scenarios: Task 8, Task 8A, and Focus/voice integration). Scenario 3 covers Meera and Arjun previews, Arjun 0.9× and Meera 1.1× runner clips, mute, manual replay, pause clip cancellation, teacher drawer/switch/Skip, no duplicate system speech, local-only requests and persisted preferences. Native macOS audible output/pronunciation, real audio-device timing, a real teacher MP3 fixture and the executable Electron shell remain manual checks. See `PROJECT_STATE.md`, `docs/adaptive-engine/STUDENT_DESIGN.md` and `docs/adaptive-engine/PROGRESS.md`.

## Task 8A legacy instructions (2026-12-22)

Task 8A (optional adaptive Malayalam instruction replay) is implemented. Stop the old Vite server with Control+C in its terminal. From the folder containing package.json run

    npm ci
    npm run verify:all
    open Adjustment-Preview.html
    npm run dev

To try the web version instead, run npm run dev:web with the Electron development server stopped. Each platform has its own local storage. Opening another copy of the app can still reuse the same local data on that platform. Use a test account with synthetic student records.

## Try Task 8 in the app

1. Use a synthetic student. In Learning Profile enable Malayalam, larger targets and visual demonstration. Confirm the review and save. Keep narration on.
2. Make a short assessment with Number recognition repeated several times. Start it. Open Teacher tools before selecting an answer. Confirm larger buttons and approve Show example. Try Listen again, pause and resume.
3. On the next level enter a reason, choose Hide timer and click Override. The displayed clock should disappear. Scoring should remain the same.
4. Skip twice. Check that skips are ungraded. With no extra-time preference, look for a timer suggestion on a later eligible level. If you choose Reject it should stay dismissed during this run.
5. Use Stop and exit for a cancelled run. Use Finish in a separate run to check the original report. Try a second student to confirm profile isolation.

See docs/adaptive-engine/LIVE_RUNNER.md for defaults and limits. Task 8 remains preserved and verified by the browser smoke test.

## Try Task 8A in the app

Automatic Malayalam replay is **off by default**. Use synthetic records only and keep narration on.

1. In Learning Profile choose Malayalam, enable Repeat instructions and confirm the teacher review checkbox. Save. Start a short assessment.
2. Before answering, open Teacher tools. Confirm **Automatic Malayalam replay (this session)** is Off. Close Teacher tools and leave the activity untouched for 30 seconds: no automatic replay should play.
3. Open Teacher tools, turn the switch On and close. After the original Malayalam instruction is confirmed complete and the splash closes, wait the 30-second quiet period. One Malayalam replay plays once; a large **നിർത്തുക** control appears while it is waiting or speaking. Confirm it does not repeat again on that level.
4. Open Teacher tools while the replay is pending or speaking: pending/automatic speech cancels. Close the drawer without touching the activity to get a fresh full wait.
5. Press **നിർത്തുക** while automatic replay is pending or playing: it stops, disappears and the Teacher tools switch turns Off. Manual **വീണ്ടും കേൾക്കുക** still works.
6. Click manual **വീണ്ടും കേൾക്കുക** during the wait: the pending automatic replay cancels and never returns for that level. Manual replay can be repeated and is logged as assistance.
7. Answer or reset/skip, pause/resume, mute, review in Teacher tools, hide the tab and navigate away to confirm automatic replay cancels and never overlaps speech. Check browser developer console/API after exit: automatic replay is an AUDIO stimulus with `source: AUTO_REPLAY`, `audioAssetId: instruction-replay-ml`, language `ml`, and no `ASSISTANCE_REQUESTED` is created for it.

See docs/adaptive-engine/ADAPTIVE_NARRATION.md for defaults, cancellation rules, telemetry and limitations. The browser smoke test `scripts/test-live-runner.py` now includes an isolated Task 8A scenario for opt-in, drawer cancellation, automatic playback, manual replay and stop cancellation.

## Test the standalone preview

For the new Focus layout and offline Meera/Arjun packs, run `npm run preview:focus` and open **Manovikas-Preview.html** offline. It embeds both voices for the three-round demo; its sound controls are session-only.

Open Adjustment-Preview.html directly in a browser, even without Node. This independent preview uses sample questions and the app renderer. It does not save results or change a student profile.

1. Start with four choices. Enable Larger targets. The buttons should grow.
2. Enable Two choices. Four should remain until you select Simulate teacher approval. Now choose 3 for Correct. Try again and select 2 for an incorrect result.
3. Try Malayalam replay with sound enabled. Speech depends on the browser and installed voices. Mute all audio should disable replay.
4. Try matching in two rounds with approval. A score should appear only after both rounds. Test the single-tap alternative in gesture practice. It should remain ungraded.
5. Follow the profile and runner checks below in the app. The separate preview is still a sandbox. Use the full app to test live changes.

For feedback, note the platform, example, settings, expected result and observed result. Use invented data and omit identifying details from screenshots.

## Try the Task 5B demo

Run `node scripts/demo-baseline.mjs` separately or find its output near the end of verify:all.

The demo prints a table for one invented student and objective. It never opens the school database. Look for the first band at attempt five and the five-answer limit at the end. The ordinary success rate and the weighted rate may differ because recent graded answers carry more weight.

Task 5B added a service. It does not add a dashboard or start live scoring. All curriculum mappings still require teacher review. See docs/adaptive-engine/OBJECTIVE_BASELINES.md.

## Verify the Learning Profile

1. Open Students and select a synthetic student. Find Learning Profile above Assessment History.
2. Click Set preferences. Choose Malayalam, larger targets and a preferred sound. Leave uncertain fields unset.
3. Check the teacher review box and click Save learning profile. Reopen the page and click Edit profile.
4. Check a second test student to verify the choices stay separate.
5. Clear form only changes the editor until you confirm and save. Cancel discards unsaved edits. Save before navigating away.

Confirmed preferences now affect supported activities. Saving a profile does not approve curriculum content. Teacher curriculum review is still pending. See docs/adaptive-engine/LEARNING_PROFILE.md.

## Verify Task 3B capture

Create a synthetic student and an assessment with Single click practice and Type your name. Start the assessment, replay the instruction, toggle music, pause and resume. Finish the first activity. Enter dummy text in the second, then use Teacher tools to skip it. Repeat with another assessment and exit early. Completed runs should still follow normal scoring. The new event log runs in the background.

For a developer check in the browser version, open the console after the session and run the following with the synthetic student's ID. This prints counts and event types only.

```js
const api = window.manovikas.adaptive
const sessions = await api.getSessionHistory('REPLACE_WITH_SYNTHETIC_STUDENT_ID', 10)
const run = sessions.find(s => s.mode === 'RUNNER')
if (run) {
  console.log(run.state)
  console.table((await api.listInteractionEvents(run.id)).map(e => ({order:e.payload.sequence, type:e.eventType})))
  console.table((await api.listStimulusEvents(run.id)).map(e => ({order:e.content.sequence, type:e.stimulusType})))
}
```

The standalone teacher-review/Teacher-Review.html still works offline. Staff feedback is pending. Share only the review HTML with staff. The review form does not promote draft curriculum content.

See docs/adaptive-engine/RUNNER_CAPTURE.md for details.

## Task 8B — offline camera observation

Camera observation is optional and privacy-preserving. It requires a
`CAMERA_OBSERVATION` consent record for the student (teacher Settings →
Camera observation panel → "Grant camera observation consent"). Only
aggregate head-pose/movement measurements are stored (new `vision_observations`
table), never frames or landmarks. The app, scoring and activities work with
the feature disabled; camera permission denial changes nothing. Automated
checks use synthetic landmarks and mocked camera streams only; real camera
testing is manual — see `docs/adaptive-engine/CAMERA_OBSERVATION.md`.

### Task 8B.1 update

The live camera pipeline is integrated with the activity runner (optional and off by default; explicit activation plus `CAMERA_OBSERVATION` consent; visible status and stop control; pause stops capture and resume revalidates consent; completion/unmount/hidden cleanup; local model/Wasm only, no CDN). The teacher Settings Camera observation panel now shows camera availability, permission/consent status, model/worker status, processing FPS, valid/missing observation counts, multiple-face warning and start/stop controls. Automated verification: 298 engine tests, typecheck, build, `verify:all`, Chromium smoke scenarios and browser checks (no `getUserMedia` without consent). Physical macOS camera testing is manual — see the checklist and automated-vs-physical distinction in `docs/adaptive-engine/CAMERA_OBSERVATION.md`.
