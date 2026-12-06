<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Settle a delegated run failed when the harness refuses the launch, instead of leaving it provisioning until its deadline.

Existing Issue: HarnessManager.open returns undefined both when it opened a tab and when resolveLocalLaunchName or the creator lookup refused the launch, so LocalLaunch.start cannot tell the two apart and leaves a refused run in `provisioning` with no child. Severity: 3/10

Existing Risk: 4/10 - A refused launch (a taken explicit label, a failed leftover-workspace removal, or a caller tab that is gone) leaves a phantom run holding its deadline and retry entry for up to 24 hours with nothing that tells the user why.

Proposal Risk: 1/10 - A refusal would settle immediately with its reason; the only cost is changing the internal return shape of the launch path.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "settle a delegated run when its launch is refused". In src/harness/manager.ts, make the delegated launch path report a refusal instead of returning bare undefined: for example have openDelegated return a discriminated result (`opened` with the tab label, `refused` with the reason) or have HarnessManager.open call background.report with a new `refused` HarnessLaunchOutcome from src/harness/spawn-options.ts. In src/harness/delegation/local-launch.ts, settle the run failed with that reason when no tab was created, and keep the current success path unchanged. Cover it in src/harness/manager.test.ts by launching under a label that is already taken (or with the caller tab removed) and asserting the run settles failed while no tab is added; the existing launch, cancellation, and close tests must keep passing.


* Keep the run's child identity in step with its tab: record the tab label when it exists and retire both identities when the child tab closes.

Existing Issue: RunLaunchOutcome.tab only registers a stop handle and RunLaunchOutcome.settle never clears the identity, so childLabel appears only at PTY start and both childLabel and childProcessId stay on the retained record after the tab is closed, while product/specs/harness.md says the identities are recorded as soon as they exist and that closing the child tab retires them. Severity: 4/10

Existing Risk: 3/10 - A retained record keeps pointing at a tab label that a later launch can reuse, so any future answer or cancellation routing that reads childLabel could target an unrelated tab, and the spec's identity contract is wrong today.

Proposal Risk: 1/10 - The record would track the real tab lifecycle; the only care needed is not to clear the identity before a completed settlement checks it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "record and retire the delegated child identity with its tab". In src/harness/delegation/local-launch.ts, set the tab identity on the record when the `tab` event arrives (the RunRecord's childLabel in src/harness/delegation/run-record.ts, with childProcessId still attached at `started`), and clear both when the child tab closes - RunRegistry.closeChildTab in src/harness/delegation/run-registry.ts already exists for that case and has no caller outside its test. Keep the identity readable for a completed settlement that reads it (settleRun's isRecordedChild in src/harness/delegation/run-settlement.ts), and update product/specs/harness.md only if the final behavior differs from what it already says. Extend src/harness/manager.test.ts to assert childLabel is present while the clone is still provisioning and both fields are gone after a close or an exit; the existing identity and settlement tests must keep passing.
