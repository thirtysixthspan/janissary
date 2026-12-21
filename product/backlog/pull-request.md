<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Publish the caller-question notification after the prompt is queued.

Existing Issue: The synchronous outstanding-work notification runs after the question is held and before its prompt is queued, so a subscriber reads false for a caller with one events-off run even though the caller still has a prompt to receive. Severity: 4/10

Existing Risk: 5/10 - A subscriber can treat the caller as idle during registration and keep that state until the write finishes, with a longer window when the terminal cannot yet accept the prompt.

Proposal Risk: 2/10 - Changing notification timing could alter the order of blocked and resumed updates if the enqueue fails.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "publish caller question notifications after the prompt is queued". In src/harness/delegation/caller-question.ts and src/harness/delegation/run-settlement.ts, publish the outstanding-work notification after the shared registration path has held the question and either queued its prompt or cleared a failed registration. Preserve the run's blocked and resumed lifecycle event order and the far-side child-state updates in src/remote/serve-delegation.ts. Extend the events-off cases in src/harness/delegation/delivery.test.ts to query synchronously inside the notification, through paused enqueue and successful Enter, and cover failed registration without a transient idle signal.


* Publish child usage-limit updates with the continuation they represent.

Existing Issue: The usage-limit transition emits before the continuation is written, and adding a continuation with the same status and resume time skips the transition entirely. Severity: 4/10

Existing Risk: 5/10 - A subscriber can treat a child as idle while a native or scheduled resume is active, including when a later capture adds a continuation without changing the status or reset time.

Proposal Risk: 2/10 - Changing the order of state updates can duplicate a blocked lifecycle event or a resume schedule if same-state observations are handled as fresh transitions.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "publish usage-limit notifications after continuation state is updated". In src/harness/delegation/continuation.ts, src/harness/delegation/run-pause.ts, and src/harness/delegation/run-settlement.ts, make the published state reflect the resulting continuation, and notify when continuation presence changes on an otherwise unchanged pause. Preserve the existing one-resume and lifecycle event expectations in src/harness/delegation/delivery.test.ts. Add subscriber tests through RunContinuation that read the child query synchronously on a native or scheduled wait and on a continuation added to an existing wait with the same status and resume time.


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
