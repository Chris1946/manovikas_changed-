# Task 1B.4 • Teacher review in progress

Open teacher-review/Teacher-Review.html directly in a desktop browser. Share only the HTML with staff. The source archive contains developer files and local application defaults. The form runs offline and needs no login or installation.

1. Choose a module and check each goal against the printed Secondary Module handbook page and bullet. Multiple goals sometimes share one source bullet. The Malayalam wording is a draft.
2. Review wording, activity and evidence separately. Mark Revise or Discuss when unsure. For a reading goal, hearing the target word can give away the answer. For a practical goal, ask what a teacher should observe in real life.
3. Suggest Malayalam corrections, alternative responses and support in Notes. Avoid names and student records. A communication aid is separate from an answer hint.
4. Click Save feedback and keep the downloaded JSON outside the repository. Check that it downloaded before closing. Resume from file restores one complete snapshot. Different reviewers should keep separate snapshots. Loading replaces the current form. There is no automatic save, sync or merge.
5. Return the feedback file to the project lead. Compare responses by objective ID and resolve disagreements with teachers. Record formal decisions separately. Suitable is advisory. No feedback changes the application or approves a mapping.

The review covers proposed teaching methods. No specific built-in activity is mapped. Review concrete content, assets, accessible controls and evidence before approving any software mapping. Keep real-world evidence separate from digital practice. Never infer mastery from taps or time.

## Developer handoff

Run node scripts/teacher-review/build.mjs from the project root with dependencies installed. It joins handbookDraft(), handbookReviewNotes() and OBJECTIVE_CLASSIFICATIONS. The version identifies this exact set of proposals. Keep the original HTML with saved feedback because changed proposals can invalidate older files. Run npm run typecheck, npm run test:engine and npm run build. No schema, runtime UI, selection or scoring changes.
