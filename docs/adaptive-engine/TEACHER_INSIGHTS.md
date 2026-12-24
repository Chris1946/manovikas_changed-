# Current release · Classroom and administration

Start with [README](../../README.md) for migration and first-time account setup. Teacher access is separate from admin. Camera permissions, research, model data, audio analysis and backups are now under admin. [Read the data specification](../../docs/adaptive-engine/ADMIN_MODEL_DATA.md). Classroom additions include the activity builder, everyday practice, teacher voice attachments, help and real-world observations. All sections below are historical. Earlier demo credentials and menu instructions have been superseded.

# Task 10 · Learning Insights

Sign in as a teacher and open Learning Insights. Choose a fictional student. A fresh installation has no student data. For a walkthrough, first finish a session in Start Learning with a student selected, then return here. Preview lessons leave no history.

## Practice and skills

Choose a rolling 7, 30 or 90 day period or all available records. The module filter applies to Practice and Skills. The dashboard reads the latest 500 adaptive sessions for this student and includes completed handbook lessons with a known activity. Press Refresh after another session.

- Lessons visited counts distinct lessons with a completed session, including a skipped play stage. It does not indicate mastery.
- First try uses the first scored response to each question or sequence in each session. Skips, ungraded play, demonstrations and teacher observations do not enter that denominator. A first try may include existing accommodations.
- The bar chart shows up to eight recent sessions chronologically. Expand a session for its individual entries. A dash indicates missing evidence.
- Median response time uses scored quiz attempts with valid times, in seconds. Replay counts are recorded requests during scored attempts. Retries count wrong scored answers. Support categories can overlap. They do not establish causation.
- Review lesson opens the existing player setup for the selected learner. Suggestions use the existing two-session rules within the selection. If no adjustment is suggested, the page looks for a skill marked Try later, then With support, then an unvisited lesson. The teacher chooses whether to proceed.
- Skills counts the latest explicit observation per objective in the selected records. Try later can mean unobserved. This is not a clinical scale.
- Assessments uses completed assessments and counts every graded attempt, including retries. Ungraded typing is excluded. The period applies, but the practice module filter does not.

## Research downloads

1. Use the Research tab for one selected student. Review the scope with the school and student or guardian. The checkbox records that permission has already been obtained outside the app. It does not obtain permission. Choose an optional end date in device local time.
2. After recording permission, confirm the full export scope and enter your teacher password for each local CSV or JSON download. Changing a practice filter does not narrow a research file. Each file covers this learner's available adaptive records across all dates. Do not use this feature for narrower authorisations.
3. The current permission is checked before the file is built and before the download request. Withdraw permission to block future downloads. Existing downloads remain on disk and require separate handling.
4. Only fixed categories, numeric measurements and pseudonymous links leave the research projection. Participant codes change per file. This is sensitive data. There is no automatic transmission. The separate Reports screen can still create identified school reports and should not be used for research sharing.

## Deployment checks

The desktop IPC handler and browser backend use the same teacher verification and export projection. A default account is for demonstration only. The existing app uses local teacher credentials and has no institutional role verification. Isolate the test database and complete an access, password storage, retention and dependency review before using student records. Test file saving in the target desktop build. No dashboard action requests a camera or microphone.

Run npm run verify:all. Serve dist on 127.0.0.1 port 5189 and run python3 scripts/test-insights.py and python3 scripts/test-ui-details.py with Playwright Chromium. The first uses synthetic records and local downloads. The second checks agreement with a graded assessment.
