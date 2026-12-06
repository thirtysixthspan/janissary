<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle a rejected OpenCode session selection instead of leaving the detached promise as an unhandled rejection.

Existing Issue: RunLaunchOutcome.started fires selectSession with void, and the now-asynchronous selection - session discovery, variant apply, and measured read-back - has no catch, so any rejection from the session provider or an awaited lookup surfaces as an unhandled promise rejection instead of settling the run, where the synchronous version's throw was caught by LocalLaunch.start's try/catch and reported as a provisioning failure. Severity: 3/10

Existing Risk: 4/10 - Node terminates the process on an unhandled rejection, so one unexpected throw in a delegated OpenCode launch can take down every tab and session in the server.

Proposal Risk: 1/10 - Catching the rejection and settling the run failed reproduces the outcome the synchronous path already had, and the terminal latch makes a late failure a no-op.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "handle a rejected OpenCode session selection instead of an unhandled rejection". In src/harness/delegation/local-launch.ts, stop discarding the selection promise in RunLaunchOutcome.started: attach a rejection handler that reports the failure through the existing failSelection path, for example `void this.selectSession(label).catch((error) => { this.failSelection(label, errorText(error)); })` using the already imported errorText, or wrap the body of selectSession in try/catch with the same settlement. Keep the terminal guards so a rejection arriving after settlement changes nothing, and keep the tab close single. Add run.test.ts cases where the injected session's variantsFor rejects: one asserts the run settles failed with the error text and the tab closes once, and one rejects after cancellation and asserts the cancelled outcome and tab state are unchanged.
