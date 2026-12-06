<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Settle a delegated run failed when its harness process exits, instead of letting the tab-close path label it cancelled.

Existing Issue: When the child's PTY exits, the controller's pty-exit listener closes the tab before the run's own exit listener runs, so the tab-close report latches the run cancelled with `Child tab closed.` rather than failed with `Child harness exited.`. Severity: 6/10

Existing Risk: 5/10 - Every delegated child that exits on its own is recorded as a user cancellation, so a failed child looks intentional and any later retry or result handling that trusts the status treats a crash as a deliberate stop.

Proposal Risk: 2/10 - The outcome would match the spec for both causes, but the fix depends on the ordering between two bus listeners, so a listener added between them could reopen the gap unless the test pins the ordering.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "settle an exited delegated child as failed, not cancelled". In src/harness/delegation/local-launch.ts, RunLaunchOutcome's `closed` report settles `cancelled` immediately, but on a PTY exit the controller's own `pty:exit` listener in src/controller/events.ts closes the tab first, and src/tab/cleanup.ts calls HarnessManager.closeTab during that close, so the latch takes `cancelled` before RunLaunchOutcome's exit listener runs. Make the exit edge win: for example defer the `closed` report from HarnessManager.closeTab in src/harness/manager.ts by one microtask so an exit listener in the same bus emit settles `failed` first, or track the exited PTY on the outcome and have `closed` keep the exit's outcome. Keep the person-close path settling `cancelled` with CHILD_TAB_CLOSED_REASON, and keep a close after settlement a no-op. Extend the delegated-launch tests in src/harness/manager.test.ts so the exit case closes the tab through the same path the controller uses (or wires the controller listener) rather than emitting the PTY exit alone; the existing provisioning-failure, close-during-provisioning, and close-after-start tests must keep passing.


* Tear down the real delegated child tab when a launch throws after creating it, instead of closing whichever tab holds the unsuffixed name.

Existing Issue: RunLaunchOutcome.report assigns `this.label` from every event, so the synthetic `provisioning-failed` label (`options.label ?? options.harness`) overwrites the suffixed label the `tab` event reported, and `abandon()` then cancels and closes a tab under the wrong name. Severity: 5/10

Existing Risk: 6/10 - If a tab already holds the base name (which is why the child was suffixed) and the PTY spawn throws, the cleanup closes that unrelated tab and kills its process while the real child tab is left open with no PTY and no error.

Proposal Risk: 2/10 - The throw path would tear down exactly the tab it created; the remaining risk is only that a future event type again carries a label that is not the tab's.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "keep the reported tab label when a delegated launch throws after opening its tab". In src/harness/delegation/local-launch.ts, RunLaunchOutcome.report should not overwrite a label already learned from the `tab` event (assign only when unset, or pass the actual tab label on the synthetic failure), and LocalLaunch.start's catch should tear the tab down through that same recorded label after settling. src/harness/manager.ts resolves the unique label through resolveLocalLaunchName in src/launch-name/local.ts, so the base name can already belong to another tab. Add a regression test in src/harness/manager.test.ts that fills the base name, makes the PTY spawn throw through managers.pty.spawn, and asserts the created child tab is closed while the pre-existing tab survives; the existing delegated-launch tests must keep passing.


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
