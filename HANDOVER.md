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

# Manovikas Learning | Source handover

This is a supervised evaluation build. Begin with a fictional student. The two HTML previews at the project root are earlier design examples. Launch the app to use the lessons.

## Run on a Mac

1. Quit Manovikas and stop old Vite terminals with Control+C. Keep the previous project. Back up the entire Manovikas_Learning_App folder in Electron userData, including Database/application.db, before opening an existing installation. Different project folders can share the same records.
2. Unzip into a fresh folder. Use a current Node.js installation with npm. Verification used Node 24. The first install needs internet access for packages and Electron.
3. In Terminal run these commands from the folder with package.json.

       cd ~/Downloads/Manovikas-Studio
       npm ci
       npm run dev

4. A fresh demo database uses teacher and manovikas as the username and password. Existing credentials may differ. Use Students to add a fictional profile. Children enter lessons when the teacher starts them.
5. If port 5173 is busy, use lsof -nP -iTCP:5173 -sTCP:LISTEN to identify the prior server. Stop it in its own terminal. The desktop launcher waits for that specific port.

## First walkthrough

- Open Start Learning → Maniyan’s journey → Preview lesson. Preview saves no practice records and never starts observation. First choose a path, find the cow, feed it grass and choose an ending. Press Next, then start the quiz. Try the wrong animal first. Wait for feedback and press Retry. The answer set reduces from three to two. Choose the cat, press Next, then complete the second prompt and sentence puzzle.
- Return to All lessons. Choose a student, open any lesson, check the teaching guide and prompts, and confirm the review for this supervised run. Start lesson saves local practice history. Choose two options at setup if helpful. Teachers can mute narration, pause, or switch contrast. A correct response waits for Next. A skip stays separate from a correct answer.
- For each practical objective, demonstrate or provide materials and observe the actual skill. Record Independent, With support, or Try later. Use Try later for unobserved skills. Finish lesson saves the completed status. Open the same lesson with that student to see the latest results. Practice is separate from assessment grades. An interrupted practice can be reviewed and restarted, with no guaranteed mid-lesson recovery.
- Optional video is a teacher-supplied local MP4 or WebM that the device supports. Set a checkpoint before the clip ends. After the first question the rest plays before question two. Short clips may finish before the checkpoint. The attachment lasts for this launch only. No third-party videos are bundled or downloaded.
- Curriculum holds the draft source guides. Start Learning adds 54 original Malayalam choice prompts, 12 sequencing exercises, and 103 teacher observation steps across 27 lessons and nine modules. These are teaching aids. Teacher review of the Malayalam, activities, materials and objective mappings is pending. The observation buttons are for a supervising adult.
- Start Assessment uses the separate 28 built-in software activities. Teacher settings and the individual profile control learning supports. Settings → Audio and Voice Analysis analyses the 72 bundled Meera and Arjun files. New lesson prompts use an installed local Malayalam speech voice if available. The recordings cover the existing activities and shared phrases. There is no microphone recording or automatic voice ranking.

## Camera and records

An active CAMERA_OBSERVATION grant for the selected student enables automatic observation in supported live sessions. Check existing grants before opening a session. Record permission in Settings only after obtaining it. OS permission is separate. A missing grant leaves learning available without camera access. Stop camera turns observation off for that run. Withdraw consent in Settings for future sessions. Pausing releases capture and resuming rechecks permission. Hiding the page stops observation.

The local worker processes video transiently. The database holds roughly one-second summaries and partial windows at trial boundaries, including missing samples. Multiple-face windows omit pose. No camera frames, video files, face templates or microphone samples are saved. These summaries do not establish attention, confusion or preference. They do not drive grading. There is no automatic training or data upload. Student-linked records are sensitive even without video.

## Checks and remaining work

Run npm run verify:all for type checking, engine tests, builds and demos. For browser checks, serve dist on 127.0.0.1 port 5189 and run the Python Playwright tests in scripts. test-handbook.py uses ffmpeg for a temporary clip. test-continuous.py uses a synthetic video stream. The built browser version stores its own data separately from Electron.

Before classroom deployment, test a physical camera, camera denial and withdrawal, Malayalam pronunciation, touch targets and local video playback on the target Mac. Verify backup and restore on a test database. Review the default login, shared-device access, retention, permission records and dependency audit with the school. This delivery includes source, not a signed installer. macOS packaging and real-device performance remain unverified. The future model-training phase is outside this build.
