<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Notify callers when a delegated run enters provisioning.

Existing Issue: RunService.launch publishes a provisioning record that immediately counts as outstanding, while the first outstanding-work notification waits for a later transition or settlement. Severity: 4/10

Existing Risk: 4/10 - A subscriber can continue showing the caller as idle through a slow workspace or child startup even though the caller is already waiting for the delegated run.

Proposal Risk: 2/10 - Emitting during launch can expose a partially initialized record or wake subscribers on an idempotent retry if the signal is placed before receipt and retry bookkeeping is ready.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "notify callers when a delegated run enters provisioning". Publish the caller notification from src/harness/delegation/run-service.ts after accepting and initializing a new record and before asynchronous child startup. Keep the receipt and retry behavior intact. In src/harness/delegation/run-outstanding.test.ts, assert that a subscriber can read the caller as outstanding before a delayed start and that a refusal or replay of an existing request does not emit a new provisioning notification.


* Notify the caller when progress queues new work during an unanswered question.

Existing Issue: A live child can queue a progress event after its caller-question write drains, but queueRunProgressEvent changes the caller's outstanding status without notifying subscribers. Severity: 4/10

Existing Risk: 4/10 - A caller can continue showing as idle while progress is queued behind its terminal gate, and the next event notification may arrive only once that write has already drained.

Proposal Risk: 2/10 - Emitting on progress can cause redundant subscriber work if coalesced progress reports wake the caller repeatedly.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "notify the caller when progress adds outstanding work". In src/harness/delegation/run-settlement.ts and src/harness/delegation/events.ts, emit a caller notification after the first progress event makes the event queue nonempty, preserving events-off behavior and coalescing. Cover an events-on caller with a delivered but unanswered question in src/harness/delegation/run-outstanding.test.ts or src/harness/delegation/delivery.test.ts, asserting the query inside the notification before the terminal can accept the queued progress. Keep the existing progress replacement and prompt-order tests in src/harness/delegation/delivery.test.ts passing.
