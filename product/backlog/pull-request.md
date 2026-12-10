<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request






* Make the OpenCode session selection's read-back refusal name only the model it still checks, now that the effort is no longer read back.

Existing Issue: `selectOpenCodeSession` now compares only the measured model, but its refusal still reads `OpenCode did not apply the requested model and effort.`, so a failed run's reason names an effort mismatch the code can no longer detect. Severity: 2/10

Existing Risk: 2/10 - A caller or user reading a failed run's reason chases an effort problem, for example by relaunching without an effort, when the session actually reported a different model.

Proposal Risk: 1/10 - Only a message string changes, and a test still asserting the old text fails loudly if it's missed.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "make the OpenCode read-back refusal name only the model". In `selectOpenCodeSession` in src/harness/delegation/opencode-session.ts, change the measured-model mismatch refusal to name the model, for example `OpenCode did not apply the requested model "<model>".`, matching the neighbouring `OpenCode refused model "<model>".`. Update the two assertions that pin the old text: src/harness/delegation/run.test.ts "settles the child as failed when the session reports a different model back" and the failed-run reason in src/remote/serve-mcp.test.ts. Confirm with `git grep -n "did not apply the requested model and effort"` that nothing else, including product/specs/harness.md, quotes it. Then run `npm --silent run check:diff -- --quiet`.
