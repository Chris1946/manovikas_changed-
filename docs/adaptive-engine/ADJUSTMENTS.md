# Task 7 • Accessibility adjustments

Run npm run verify:all and open Adjustment-Preview.html. See START-HERE.md for manual checks.

## Contract

Use actionsForChange for one decision or actionsForSettings for settings. Call applyAdaptations(baseConfig, actions, policy) before the trial. Use config and flags together. Inspect diff for applied changes and recommendations for teacher-review, unsupported or conflict. Reject unknown actions and arbitrary properties. Always start with the original config.

The catalogue has 14 actions. Six support types accept explicit opt-in through enabled. Other actions require an exact approved action including parameters in either mode. Approval is supplied by the caller. Task 8 must bind it to the teacher, student, question and trial and discard stale approvals. Preview approval is synthetic.

For example, request [{type: "REDUCE_OPTIONS", variant: "pair"}] with {mode: "ASSESSMENT"}. This leaves options unchanged. Even with that exact action approved, a choice needs a matching scaffold with id "pair", the same objectiveId, preservesObjective set to true and unique valid indices retaining the answer. Preserve scoring keys. No automatic curriculum approval.

## Limits

Matching rounds retain all pairs. Single tap for gesture practice is ungraded. Short prompts and guided hints require supplied content. Replay depends on installed speech support. Timer and music flags need parent controls in Task 8. The preview demonstrates timer visibility. No sensor collection or live decision writes were added.

## Verification

205 engine tests passed, including 16 adjustment tests. Chromium checks covered approval, target size, mute, timer, scoring, matching and ungraded gesture practice. Initial HTML matched Task 5B in 19 sample modes without adjustments. These checks do not cover native macOS voice output or full desktop workflows.


## Task 8 • 2026-12-22

The live runner now supplies action lists and handles timer and music controls. The standalone preview remains independent. See LIVE_RUNNER.md.

## Task 8A • 2026-12-22

Manual replay button label remains **വീണ്ടും കേൾക്കുക**; optional automatic Malayalam replay is separate from the adjustment catalogue and is off by default. See ADAPTIVE_NARRATION.md.
