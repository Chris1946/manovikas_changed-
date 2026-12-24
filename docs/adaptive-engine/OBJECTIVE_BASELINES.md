# Task 5B • Performance and individual baselines

This service is available to the application. Nothing runs on startup or submits historical records automatically. No mapping is approved in the shipped catalogue. The runner, teacher screens and existing reports are unchanged.

## Try the calculation

Run `node scripts/demo-baseline.mjs` after `npm ci`. It uses eight invented responses in memory. The third attempt includes a visual prompt. The skipped and ungraded attempts have no effect. At attempt five, two successes out of three give a raw success rate of 66.7%. The most recent two were correct, so their weights 2 and 3 give a weighted rate of 5/6, or 83.3%. The last row shows four of five graded responses correct.

## Eligibility and responsibilities

- The service validates a copy of the supplied catalogue. Require an active approved objective and an approved mapping for the exact technical activity, primary objective, curriculum content ID and version. The handbook activity must also be approved. A route suggestion alone is insufficient.
- Use a single createPerformanceService(adaptivePort, catalogue, options) instance for a writer. recordAttempt receives an explicit AssessmentEvidence record. backfill accepts an array. backfillAssessment(service, source, assessmentId, links) reads existing assessments, questions and attempts using the app bridge. This helper requires explicit per-attempt EvidenceLink metadata from a trusted reviewer or future approved workflow. It never guesses which mapping or assistance applied. Only synthetic fixtures have been used.
- Only OBJECTIVE_ASSESSMENT is eligible. Practice and teacher-observation routes need their own review. Do not pass a practical activity tap as real-world evidence. A closed trial must match the student, assessment, session, activity, question and attempt. Reopened attempts use one stable opaque ID derived from student, objective and original attempt. No additional raw answer or duration fields are persisted.
- Set skipped from the specific attempt. Do not relabel every retry using the final question status. A skipped attempt wins over a grade. Null or absent grades are ungraded. Unfinished attempts do not produce records. Track actual answer assistance separately from help requests and access settings. Supply only applied adaptation IDs.

## Calculation

The existing baseline defaults in RuleConfig use a five-answer window and three-answer minimum. The service accepts windowSize from 1 to 2000, minSampleSize from 1 through windowSize, ordered thresholds in [0, 1] and weighting of linear or equal. The database filters by student and objective before applying the limit. Only CORRECT or INCORRECT answers with null or ANSWER classification qualify. Access failures and missed taps are excluded. Order by completion timestamp with record ID as a deterministic tie-breaker.

The stored successRate is the ordinary fraction correct. The default linear weights run from 1 for the oldest eligible response to N for the newest. Banding uses the weighted fraction without rounding. Below 0.40 is emerging, 0.40 through below 0.75 is developing, and 0.75 or above is secure. These are provisional descriptions of the sample. They do not establish mastery, independence or ability. Keep assistance counts visible when interpreting a result. Time taken, age, communication method and accessibility settings have no role in this calculation.

With no graded evidence the service returns a null rate and insufficient_data without writing a zero-success snapshot. One or two eligible answers produce an insufficient_data snapshot at default settings. Evidence stores the policy, ordered record IDs, weights, weighted rate, correct count and support counts. This is one current snapshot per student and objective. Repeating an identical batch leaves its timestamp unchanged.

## Persistence and checks

The existing performance_records and student_baselines tables are reused. A bounded getGradedWindow read is available in Electron and browser modes. Writes use the existing transaction for performance rows, followed by a separate baseline upsert. Replaying the same input after a failed snapshot write repairs it. The helper is for immutable source records. It does not replace corrected grades, remove earlier records, or recompute automatically after retention or a policy change. Reconcile those changes before consuming a snapshot.

Tests cover isolation, thresholds, repeat imports, restart, access exclusions, report parity, confirmation gates and interrupted updates. Native macOS Electron testing remains separate from the browser and simulated IPC checks. Task 7 covers permitted configuration adjustments. Task 8 is responsible for runtime decisions.
