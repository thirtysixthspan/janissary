<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request


* Complete the caller-routed question round trip: the caller is told to answer with the `answer` action, which currently always refuses, so a child's question can never be answered.

Existing Issue: At commit 3ceffc88, the `answer` case in `runActionResult` (`src/harness/delegation/run-action.ts`) returns `invalid_state` for an owned run (and `run_not_found` otherwise) without delivering anything, while `callerQuestionPrompt` in `src/harness/delegation/caller-question.ts` instructs the caller to answer with `{"action":"answer",...}` and the new sections in `product/specs/agent-questions.md` and `product/specs/harness.md` say the child's call waits for that answer. Severity: 8/10

Existing Risk: 7/10 - Every caller-routed question blocks its child until the run's deadline (24 hours by default) or cancellation, because the only documented completion path is a refusal, and the added test in `src/mcp/executor.test.ts` hides it by calling `endClarification` directly instead of going through the tool.

Proposal Risk: 3/10 - The round trip closes, but answer matching has to guard the question ID, caller ownership, and a second answer after settlement; getting one wrong would revive or double-settle a question, so the proposal pairs the change with the validators and tests that pin each refusal.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "wire the harness answer action to the pending caller question". In `src/harness/delegation/run-service.ts`, add an `answer(runId, identity, questionId, answer)` entry point that starts from `owned(runId, identity, 'answer')`, refuses `invalid_state` unless `record.pendingClarification` carries that question ID, validates the answer against the stored `arguments` with the same per-kind rules the panel uses (`Questions.answer` in `src/questions.ts` and `validateBatchAnswer` in `src/shared/question-batch.ts`), then clears the entry and resolves the waiting call with the formatted result. Dispatch it from the `answer` case in `src/harness/delegation/run-action.ts`, leaving `send` on its own path, and project the acknowledgement as `progress` does while keeping `run_not_found` for an unknown or foreign run. Update `src/mcp/handler.test.ts` (`admits the caller to read, send, answer, and cancel its own run`, the foreign-caller case, and any test pinning the current refusal), and add round-trip coverage in `src/mcp/executor.test.ts` that answers through the harness tool rather than calling `endClarification`, with refusals for a wrong question ID, a second answer, and an invalid answer that leaves the question pending.


* Release a pending caller question when its run settles, so the waiting child and any queued question are not stranded.

Existing Issue: `settleRun` in `src/harness/delegation/run-settlement.ts` deletes `record.pendingClarification` on every terminal outcome but never calls `clarificationResolve` or wakes `clarificationWaiters`, and the abort handler in `askCaller` (`src/harness/delegation/caller-question.ts`) calls `endClarification`, whose question-ID guard returns early once the pending entry is gone. Severity: 5/10

Existing Risk: 4/10 - A run that settles while its question is pending (a parallel `complete` from the child, a deadline expiry, or a caller cancellation) leaves the question request and its resolver pending until the MCP connection dies, and a second queued question never gets a turn.

Proposal Risk: 2/10 - After release, a late answer finds no pending entry and is refused, which is the intended contract; the residual risk is a double release when settlement and abort race, and one guarded helper removes it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "release a pending caller question when its run settles". Add one release helper beside the record (`src/harness/delegation/run-record.ts` or `run-settlement.ts`, which `caller-question.ts` can import without a cycle) that takes a record and an answer, no-ops unless `pendingClarification` is set, deletes `pendingClarification`, `clarificationResolve`, and `clarificationWaiters`, wakes every waiter, and resolves the waiting call with `QUESTION_CANCELLED` by default. Call it from `settleRun` when it clears the entry and from `setRunClarification(record, undefined, now)`, and make `endClarification` delegate to it so its question-ID guard cannot strand the resolver. Pin it in `src/harness/delegation/run.test.ts` (settling a run with a pending clarification resolves the waiting promise and wakes a queued waiter) and in `src/mcp/executor.test.ts` (a run settling while `askCaller` waits resolves the pending call).


* Keep one write path for a run's pending clarification, so its timestamp and shape do not drift.

Existing Issue: `beginClarification` and `endClarification` in `src/harness/delegation/caller-question.ts` mutate `pendingClarification` directly, while `setRunClarification` in `src/harness/delegation/run-settlement.ts` - the existing owner of that field - is left with no production caller and its three test call sites still pass the old `{ questionId, question }` shape that the now-required `arguments` field no longer accepts. Severity: 3/10

Existing Risk: 3/10 - The two paths can diverge on the terminal guard or the `updatedAt` bump (the direct path leaves the record's timestamp stale while a question is pending), and the stale test shape hides the drift from type checking because tests are outside the tsconfig.

Proposal Risk: 1/10 - Unifying on the helper keeps behavior identical apart from the timestamp; if a caller genuinely needs to hold the entry across an await, the helper can return the resolver it stored.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "unify the pending clarification write path". In `src/harness/delegation/caller-question.ts`, set and clear the pending entry through `setRunClarification` (with an injected clock or the record's current time) plus the resolver fields, keeping the queue semantics unchanged. Update the three existing call sites (`src/harness/delegation/run.test.ts` twice and `src/mcp/handler.test.ts` once) to pass the required `arguments` field, and correct the `run-record.ts` comment that says the arguments are projected when `projectRunEvent` in `src/harness/delegation/tool.ts` only carries the question ID and text. Extend the clarification test in `run.test.ts` to assert `updatedAt` changes when the pending question is set and cleared.
