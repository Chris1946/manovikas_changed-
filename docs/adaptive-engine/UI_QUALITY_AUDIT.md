# Manovikas UI verification | 23 December 2026

## What changed

The supplied project included Focus, 8A and the 8B.1 camera hooks. The update preserves these and uses the Focus design in the activity runner, with simpler navigation in the teacher workspace. No additional npm dependencies or database migrations are required. The zip excludes installed dependencies, build output, Git metadata and machine-specific files.

## Reproduced defect and repair

In Chromium, selecting 1 when the question asked for 3 showed the Malayalam praise for doing well and automatically advanced from 1/5 to 2/5. The runner selected the wellDone phrase for false, always marked the question complete, and started the timer regardless of correctness. A CSS checkmark appeared for any selected item. Some controls also played success sounds before validation. Therefore the UI could give the wrong impression even when the underlying attempt was scored 0.

The runner now separates false, true and ungraded responses. Incorrect attempts stay in history and leave the question open. The retry button prepares a fresh trial for the same question. Only a correct result triggers positive answer feedback. Ungraded submissions use neutral feedback. Teacher skip is still available after returning to the question. Graded accuracy excludes skipped, ungraded and open attempts. Earlier data has not been altered. Review earlier sessions before relying on their outcomes, especially missing retries or activities with incomplete answer keys.

The group-selection validator now requires all matching items. Text and click controls have clearer completion behavior. Submitted choices lock while feedback is pending. Click, matching and ordering feedback no longer claims success from completion alone. The correction applies to the existing student runner. No separate formal examination policy was introduced.

## UI coverage

Teacher dashboard, handbook browser, activity rehearsal, question-set start, student objectives, session controls, feedback, history, reports and camera consent have been updated. The curriculum is a teacher reference with 9 modules, 27 handbook activities and 103 proposed objectives. The library has 28 built-in software activities. They are separate inventories. Draft activities have no automatic student scores. Objective history reads evidence already linked to approved objectives. No mappings were inferred or approved. Teacher rehearsal has no student record or camera access.

Camera setup used to select the first student automatically and could display a different student's permission. It now requires explicit selection and confirmation of existing permission. Withdrawal supersedes older grants. The runner uses the adaptive session identifier, checks consent during processing and keeps diagnostics in Teacher tools. The button for stopping observation remains visible when enabled. Frame capture can restart after pause. The reported rate is labelled as a target. No emotion, attention or ability inference was added.

## Evidence

- npm run verify:all passed. TypeScript, 300 engine tests, build and existing preview checks passed. The build still warns about bundle size.
- scripts/test-live-runner.py passed all three Chromium scenarios, including adaptive adjustments, replay and local voice selection. The wrong-answer test now requires a retry and inspects both saved attempts.
- scripts/test-focus-ui.py passed. It traversed all handbook entries, opened all 28 activity previews, exercised the student objective panel and checked camera denial without a device call. Pictures, number order, group selection, typing and the final number question each saved [0, 1]. Rapid double click and a 390-pixel-wide picture screen were checked.
- scripts/test-ui-details.py passed on the development and built web app. It exercised login, two synthetic students, scoped permission and withdrawal, question-set selection, welcome, matching, retry, ungraded free text and graded accuracy. One correct out of two graded attempts yielded 50 percent.
- The offline three-question HTML preview passed a wrong-answer retry and a correct advance in Chromium. The screenshots in ui-review show the app itself.
- Browser tests use isolated storage and synthetic students. With a local Vite web server on 127.0.0.1 port 5189, Python Playwright and Chromium, run each Python script separately. Set CHROMIUM to the browser executable if needed.

## Outstanding validation

This is a source release. Checks used Linux with Chromium, the supplied dependencies and Linux-native build helpers. The installed macOS Electron shell, packaged file URLs, permissions, physical camera measurements, voice pronunciation, school hardware, backups and native DOCX opening were not tested here. Review the microphone-free camera checklist with a consenting adult before any student use. The Settings camera test only opens and releases the stream. It does not validate inference. Camera diagnostic counts must not be interpreted as learning evidence.

Preview coverage verifies rendering. It does not prove every custom configuration, gesture, input device or activity outcome. Missing answer keys can still lead to ungraded work. Confirm intended scoring in teacher review. The existing development login is unchanged apart from removing the visible password and prefill. Teacher tools are not a new authentication boundary. Use test records until account access, local storage controls and classroom readiness are reviewed.
