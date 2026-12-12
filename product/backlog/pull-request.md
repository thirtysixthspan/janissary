<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request






* Correct the plan's quoted message for a malformed rules value to match the implemented config error.

Existing Issue: The plan quotes the rules-shape config error as an object mapping rule ids to "error", "warn" or "off", while the loader emits "rules must be an object mapping rule ids to severities" and its tests pin that shorter wording, so the plan's quoted message does not match the message the linter emits. Severity: 3/10

Existing Risk: 3/10 - A maintainer trusting the plan's exact-message quote could change the loader wording or write a failing expectation for a message that was never emitted, spending a fix cycle reconciling plan, code and tests.

Proposal Risk: 1/10 - Aligning the plan wording to the loader and its tests changes no runtime behavior, and the only residual risk is that the longer wording was intended as canonical, which the proposal avoids by keeping code and tests untouched.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2522 "correct the plan's quoted rules-shape config message". In product/plans/complete/agent-lint.md, change requirement 9's parenthetical for the rules-shape error to the exact loader message `rules must be an object mapping rule ids to severities`. Do not change agent-lint/src/config.ts or agent-lint/src/config.test.ts, which already agree with each other and pin that wording in the missing-rules and rules-as-an-array cases. Verify by searching product/plans/complete/agent-lint.md, agent-lint/src/config.ts and agent-lint/src/config.test.ts for the rules-shape message and confirming every occurrence is identical, then run the diff-scoped checks the execution task prescribes.
