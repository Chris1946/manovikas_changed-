# Task 9 · Interactive learning

All 27 lessons now open with an interactive stage before the earlier questions. Open Start Learning → select a lesson → Preview lesson. See [the activity guide](INTERACTIVE_LESSONS.md) for controls, examples and limits. The earlier notes below give background.

# Adaptive practice · Tasks 8D and 8E

This release extends Start Learning across the 27 handbook lessons. Start Assessment retains its separate scoring and support rules. These practice rules are proposed defaults for evaluation, with no evidence of educational efficacy yet.

## Try it with a demo profile

Open Maniyan’s journey with three choices and Adapt retries and replays enabled. Complete or skip the new play stage. On the quiz asking for the cat, pick the cow and retry. Two options remain. Pick the chicken and retry. A model shows the cat. This response is supported. In the second question, pick an incorrect answer once, retry and select milk. Finish the sentence and observation cards, then press Finish lesson. Repeat this process for the same profile and lesson. Accept Try 2 choices to use the proposed setup, or ignore it. Choose a different profile to clear the setup.

With narration enabled, press Replay twice on one question. The requested playback rate goes from 0.90 to 0.75 for that step. The actual effect depends on the installed voice. The engine counts requests sent to local synthesis. It cannot tell if the student heard or preferred the voice. Voice rate does not change attached video. Verified high contrast and large targets apply separately. There is no response deadline. Pause time is excluded from the practice response timer.

## How history works

- The engine reads up to five recent completed version 2 practice sessions for the same student and lesson from the available session history. Earlier builds remain readable but cannot supply these recommendations.
- A suggestion requires the same pattern in both latest eligible sessions. Correct responses following a reduction to two choices can suggest two next time. Taps after a model and skipped items do not count toward that suggestion. First-attempt success on both questions starting with two choices in both sessions can suggest three. Repeated replay requests within a scored attempt in each session can suggest slower speech.
- The teacher chooses whether to apply the suggestion. The system never rewrites a profile or approves curriculum mappings. The teacher may switch off automatic adaptation. The learner can still repeat, mute, skip or pause.
- Practice decisions use the existing adaptation_decisions and adaptation_outcomes tables. A decision points to the triggering trial. Its outcome describes the next response, or an unscored stop. Session resumeState version 2 stores step, result, choice count, time, elapsed ms, assistance, active supports and replay requests. The teacher sees counts for overlapping supports. This is descriptive evidence only.
- Camera coverage is a separate context message for the latest lesson, when permission is active and matching records appear among the most recent 2,000 windows. Camera signal quality, movements and elapsed time never classify learners or determine support. This build does not rank voices, infer emotion, train models, or select colours based on gaze.

## Verification

Run npm run verify:all. Serve dist with python3 -m http.server 5189 --bind 127.0.0.1 -d dist. With Python Playwright and Chromium installed, run python3 scripts/test-support.py from a second terminal. The test uses a disposable profile and simulated speech synthesis. Use scripts/test-handbook.py for coverage of all lessons and a generated WebM checkpoint. Physical device and teacher checks remain separate.
