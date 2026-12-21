<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Notify the caller when progress queues new work during an unanswered question.

Existing Issue: A live child can queue a progress event after its caller-question write drains, but queueRunProgressEvent changes the caller's outstanding status without notifying subscribers. Severity: 4/10

Existing Risk: 4/10 - A caller can continue showing as idle while progress is queued behind its terminal gate, and the next event notification may arrive only once that write has already drained.

Proposal Risk: 2/10 - Emitting on progress can cause redundant subscriber work if coalesced progress reports wake the caller repeatedly.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "notify the caller when progress adds outstanding work". In src/harness/delegation/run-settlement.ts and src/harness/delegation/events.ts, emit a caller notification after the first progress event makes the event queue nonempty, preserving events-off behavior and coalescing. Cover an events-on caller with a delivered but unanswered question in src/harness/delegation/run-outstanding.test.ts or src/harness/delegation/delivery.test.ts, asserting the query inside the notification before the terminal can accept the queued progress. Keep the existing progress replacement and prompt-order tests in src/harness/delegation/delivery.test.ts passing.
