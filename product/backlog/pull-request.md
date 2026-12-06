<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Align the delegated-child spec's first-prompt guarantee with the code, which starts OpenCode session selection at the started edge but never gates prompt delivery on it.

Existing Issue: The Delegated child launch spec now says the app waits for the child's private OpenCode session before any first prompt, but RunLaunchOutcome.started detaches selectSession with void while a harness tab's one-shot prompt is typed as soon as the tab reports running, so nothing orders variant selection ahead of that prompt. Severity: 3/10

Existing Risk: 3/10 - Once delegated prompt delivery lands, a first prompt can reach the child before its model variant is applied, so the answer runs at the wrong effort and no later check corrects it.

Proposal Risk: 1/10 - Correcting the spec to the enforced behavior cannot break the launch, and a later delivery gate would only add one wait state that the run's terminal latch already knows how to resolve.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "align the delegated first-prompt guarantee with the detached session selection". In product/specs/harness.md § Delegated child launch, state only what the code enforces today: the started edge begins session discovery before a launch prompt is scheduled, selection never blocks the app, and first-prompt delivery must wait for a successful selection. In src/harness/delegation/local-launch.ts, keep the selection outcome on run-owned state - a promise beside record.stopChild or on the background launch handle - resolving on success, refusal, cancellation, or settlement, so the delivery path can await it instead of racing it. Add run.test.ts cases with a pending selection and a due one-shot prompt proving the prompt is not typed until selection resolves, and proving it is dropped when selection refuses or the run settles first; while no delegated prompt delivery exists, the spec correction is the whole change.


* Handle a rejected OpenCode session selection instead of leaving the detached promise as an unhandled rejection.

Existing Issue: RunLaunchOutcome.started fires selectSession with void, and the now-asynchronous selection - session discovery, variant apply, and measured read-back - has no catch, so any rejection from the session provider or an awaited lookup surfaces as an unhandled promise rejection instead of settling the run, where the synchronous version's throw was caught by LocalLaunch.start's try/catch and reported as a provisioning failure. Severity: 3/10

Existing Risk: 4/10 - Node terminates the process on an unhandled rejection, so one unexpected throw in a delegated OpenCode launch can take down every tab and session in the server.

Proposal Risk: 1/10 - Catching the rejection and settling the run failed reproduces the outcome the synchronous path already had, and the terminal latch makes a late failure a no-op.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "handle a rejected OpenCode session selection instead of an unhandled rejection". In src/harness/delegation/local-launch.ts, stop discarding the selection promise in RunLaunchOutcome.started: attach a rejection handler that reports the failure through the existing failSelection path, for example `void this.selectSession(label).catch((error) => { this.failSelection(label, errorText(error)); })` using the already imported errorText, or wrap the body of selectSession in try/catch with the same settlement. Keep the terminal guards so a rejection arriving after settlement changes nothing, and keep the tab close single. Add run.test.ts cases where the injected session's variantsFor rejects: one asserts the run settles failed with the error text and the tab closes once, and one rejects after cancellation and asserts the cancelled outcome and tab state are unchanged.
