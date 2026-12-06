<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Keep one write path for a run's pending clarification, so its timestamp and shape do not drift.

Existing Issue: `beginClarification` and `endClarification` in `src/harness/delegation/caller-question.ts` mutate `pendingClarification` directly, while `setRunClarification` in `src/harness/delegation/run-settlement.ts` - the existing owner of that field - is left with no production caller and its three test call sites still pass the old `{ questionId, question }` shape that the now-required `arguments` field no longer accepts. Severity: 3/10

Existing Risk: 3/10 - The two paths can diverge on the terminal guard or the `updatedAt` bump (the direct path leaves the record's timestamp stale while a question is pending), and the stale test shape hides the drift from type checking because tests are outside the tsconfig.

Proposal Risk: 1/10 - Unifying on the helper keeps behavior identical apart from the timestamp; if a caller genuinely needs to hold the entry across an await, the helper can return the resolver it stored.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "unify the pending clarification write path". In `src/harness/delegation/caller-question.ts`, set and clear the pending entry through `setRunClarification` (with an injected clock or the record's current time) plus the resolver fields, keeping the queue semantics unchanged. Update the three existing call sites (`src/harness/delegation/run.test.ts` twice and `src/mcp/handler.test.ts` once) to pass the required `arguments` field, and correct the `run-record.ts` comment that says the arguments are projected when `projectRunEvent` in `src/harness/delegation/tool.ts` only carries the question ID and text. Extend the clarification test in `run.test.ts` to assert `updatedAt` changes when the pending question is set and cleared.
