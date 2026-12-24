# Manovikas · Classroom and administration

This source package is for supervised evaluation with synthetic students. It includes the previous Studio project. It is not a signed Mac installer.

## First launch on a Mac

1. Quit the old Electron app and press Control+C in its development terminal. Keep the older source ZIP. Back up the entire existing Manovikas_Learning_App folder in Electron userData before starting. Different source folders may use the same database. First launch migrates existing staff passwords. An older build will not understand the new account format.
2. Extract into a fresh folder. With Node 24 and npm, run the following in Terminal. Installation requires internet access. The app uses local resources during lessons.

       cd ~/Downloads/Manovikas-Read-Aloud
       npm ci
       npm run dev

3. Have the authorised device owner complete initial setup privately before giving teachers access. On an existing installation, enter the previous teacher password. An unchanged Studio demo used manovikas. Assign two different passwords of 12–128 characters. On a new installation the usernames are teacher and admin. The first existing teacher keeps their username. There is no preset admin password or automated password recovery. Save both securely.
4. Sign in as teacher to add a fictional learner. Log out before switching accounts. Use admin to open the separate local research workspace. Reloading the browser requires signing in again. Browser data and Electron data are separate.
5. If the app cannot start because port 5173 is occupied, stop the older server first. Do not run two copies over the same database.

## Teaching

Home, Students, Learn, Assess, Progress and Settings form the main navigation. Select a section to see related pages. Students → profile contains the learning passport and a real-world skill log separate from quiz results. Classroom outcomes include Independent, With support and Try later. The passport shows up to 12 recent observations among the latest 500 sessions.

Learn offers the 27 draft lessons across nine modules. Use Preview lesson for practice without camera or saved history. Select a learner and review the content before starting a recorded lesson. The student can request help, replay, mute, pause or skip. Hints and reduced choices count as support. Review suggestions after two comparable sessions. Research signals never determine grading or help.

### Listen to a chapter

Choose Learn → Start Learning → a lesson. Press Listen to chapter to hear a short original Malayalam introduction in the selected Meera or Arjun voice. Expand Malayalam chapter text to follow along. The same control is in Curriculum, alongside Read full guide for the Malayalam objectives, materials, teaching steps, follow-up and family suggestions.

Enable Spoken instructions in Settings and Automatic Malayalam narration in the lesson setup. A learner's saved voice preference still takes priority. Start or preview the lesson. The reader automatically speaks only the current prompt, visible choices in screen order, hints and feedback—not page controls or repeated chapter text. A custom first recording takes priority. Tap പാഠം കേൾക്കാം when you want the chapter opening, വീണ്ടും കേൾക്കാം for the prompt and choices, or എല്ലാം കേൾക്കാം to hear the current question, choices and feedback without page buttons. On the practice board, വീണ്ടും കേൾക്കാം repeats the cue, feedback and choices. After an answer, a teacher can press the always-visible വീണ്ടും കേൾക്കാം footer button, or the explicit ചോദ്യം വീണ്ടും കേൾക്കാം · Replay question button in the feedback panel, to read the question and choices again for a student who did not follow. Button focus with Tab reads an individual item. Picking an answer moves the reader to feedback. Mute, pause and exit interrupt playback. Lesson prompts, choices, hints, feedback and practice-board cues use bundled Meera or Arjun clips; everyday practice not covered and free painting use the built-in Malayalam readout. Video sound comes from the attached clip.

These are new learner introductions for all 27 lessons, not verbatim textbook audio. Review the text and pronunciation locally. To test all 27 openings, serve dist on port 5189 and run scripts/test-chapters.py with Python Playwright and CHROMIUM pointing to a Chromium executable.

### Automatic Malayalam speech

In teacher Settings choose Meera or Arjun once. Test Malayalam plays a recorded example. Preview lesson voice speaks a new Malayalam line. Adjust pace and generated pitch there, then preview a lesson. Enable narration during the lesson. No microphone, recording or internet service is required for speech.

Assessments prefer matching recordings. Lesson chapter openings, practice introduction lines, questions, visible choices, hints, feedback and play-board cues play bundled Meera or Arjun clips. Remaining lines, such as free painting, uncovered everyday practice, curriculum teaching steps or new text, use the built-in Malayalam reader to prepare temporary WAV clips and play them with the browser audio player. Recent short clips are reused in memory. If playback fails the app tries local speech or Web Audio. The synthetic voice can sound different from recorded Meera and Arjun. No microphone, classroom data upload or teacher recording is needed. Teacher-only notes, camera controls and hidden answers are excluded. A teacher may override a specific cue for one lesson using an authorised MP3 or WAV under Use teacher voice clips.

Learn → Activity Library → New Activity builds picture choice, sequencing, painting, colouring and free writing without JSON. A draft objective link is descriptive and cannot approve a mapping. Use only approved, non-identifying object pictures. Preview before adding an activity to a question set. Existing advanced edits can still show JSON. Separate assessment activities retain their scoring policy.

## Administration

Open Camera to manage documented permission and run a local 30-second diagnostic. In a real student session a visible stop control remains available. Observation requires an active grant and device access. Neither permission nor the model can be verified from a preview lesson. In the lesson player, Start camera starts observation when permission is recorded; otherwise it shows the missing-consent or device-permission message with Retry camera. On Mac, check System Settings → Privacy & Security → Camera and restart Electron after changing permissions.

Audio manages analysis of the bundled clips and optional playback history. Research manages permission and single-learner learning-data CSV and JSON exports. Model data has a separate permission for derived camera features. Only new eligible windows after all three permissions may enter JSONL exports. See [the research specification](docs/adaptive-engine/ADMIN_MODEL_DATA.md). Backups contain identifiable records and must remain restricted.

## Limits and release checks

The desktop app checks roles in the main process. The browser version is a local demo whose IndexedDB is accessible to the browser profile owner. Use separate protected OS accounts, encrypted disks and protected backups. The application does not encrypt all local records. There is one local admin and no central account recovery, remote administration or cross-device synchronisation. Keep the device locked and sign out after use.

Before real classroom use, obtain school review of curriculum, language, permissions, retention and security. Verify physical camera operation and withdrawal, local voice quality, export scope and restoration from a disposable backup. Check the dependency audit and licensing before redistribution, including the GPL-3.0-or-later espeak-ng runtime and licence copied into dist/ml. The earlier HTML previews are historical designs. Earlier progress notes describe older builds.
