<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle a cancellation that lands while the child spawn is still pending so a late-spawned child is stopped instead of orphaned.

Existing Issue: RunLifecycle.provision awaits ProvisioningHooks.spawnChild and never re-checks the record afterwards, so a cancel that arrives during an asynchronous spawn settles the run before the launch path has registered stopChild, and the child that appears afterwards is never stopped. Severity: 6/10

Existing Risk: 6/10 - A cancelled run can leave a child tab or remote process alive with no owner willing to close it, which is exactly the process leak the cancellation feature exists to prevent.

Proposal Risk: 2/10 - The race narrows to a spawn that ignores the abort signal entirely, and the new test pins the late-stop behavior.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "stop a child that finishes spawning after its run was cancelled". In src/harness/delegation/run-lifecycle.ts, after awaiting hooks.spawnChild(record) in provision, check the record's terminal status again and invoke the stopChild handle when the run settled while the spawn was pending; keep the stopChild invocation in settleCancelled so a handle registered before the cancel still stops immediately. Document on ProvisioningHooks.spawnChild that it must register stopChild synchronously before any await, or that the post-spawn check covers a late registration. Extend the cancellation suite in src/harness/delegation/run.test.ts with an async spawnChild that registers its stop handle only after a deferred resolves, cancel the run before resolving it, and assert the handle runs exactly once; the existing synchronous-spawn case must keep passing.


* Guard the workspace cancel callback the same way release and child stop are guarded so one throwing teardown cannot leave a run unsettled.

Existing Issue: RunLifecycle.settleCancelled calls workspace?.cancel() outside any try/catch, so a workspace handle whose cancel throws leaves the run aborted but non-terminal and aborts the rest of the cancelCaller or cancelAll iteration, while stopChild and releaseWorkspace in the same file are explicitly guarded against exactly this. Severity: 4/10

Existing Risk: 5/10 - On shutdown or caller-tab close, one failing clone cancel can leave later runs uncancelled and their children running, and the thrown error escapes to the caller of RunService.cancel.

Proposal Risk: 2/10 - Settlement then always latches; a cancel that fails is swallowed, so the clone's own failure still needs the workspace manager's logging.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "guard a throwing workspace cancel during run cancellation". In src/harness/delegation/run-lifecycle.ts wrap the workspace.cancel() call in settleCancelled in a try/catch (a small helper beside releaseWorkspace), keeping record.workspaceRequest cleared and continuing to settleRun and stopChild; mirror the comment used for stopChild. Add a case to the cancellation suite in src/harness/delegation/run.test.ts with a fake workspace whose cancel throws, asserting the record ends cancelled, stopChild still runs, and a second record in the same registry is still cancelled by cancelAll; the existing fakeWorkspace happy path must keep passing.


* Replace the ACP-prompt test that asserts nothing about the run with one that pins the per-run isolation it names.

Existing Issue: The test 'leaves a run live when its caller aborts an unrelated ACP prompt' creates a fresh AbortController, aborts it, and then asserts the run record is untouched, but that controller is never connected to the service or the record, so the test passes no matter how prompt aborts are wired and cannot catch the regression its name and the spec sentence claim to pin. Severity: 3/10

Existing Risk: 3/10 - The spec's promise that an unrelated prompt abort leaves a delegated run live is treated as covered when it is not, so a later wiring mistake that ties the two together ships unnoticed.

Proposal Risk: 1/10 - The replacement can only pin the isolation the lifecycle owns today; the caller-prompt wiring still needs its own test when the launch path connects it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "make the ACP prompt abort test exercise the run's real isolation". In src/harness/delegation/run.test.ts, replace the vacuous case with one that publishes two records in the same registry, cancels only the first through RunLifecycle, and asserts the first record's abortController signal is aborted and its status terminal while the second record stays provisioning with an un-aborted signal and untouched status. The caller-prompt direction (aborting a controller that is not the run's) cannot be tested until the launch path threads that controller into the run, so leave a short comment in the suite naming that missing seam instead of asserting it against a local controller. Keep the existing repeated-cancel and paused-run cases unchanged.


* Cover the new lifecycle's failure paths, which currently have no test at all.

Existing Issue: The cancellation suite exercises only happy paths; requestWorkspace throwing, workspace.ready rejecting, spawnChild rejecting, stopChild rejecting, cancelDescendants, and cancelling an unknown run are all unexercised even though each is a branch in the new RunLifecycle. Severity: 3/10

Existing Risk: 4/10 - Error-path regressions in the cancellation lifecycle would ship unseen, and the swallowed release and stop failures are exactly where a leaked workspace or child would hide.

Proposal Risk: 1/10 - The tests pin current behavior only; every branch is small and the assertions are direct.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "test the cancellation lifecycle's failure paths". In src/harness/delegation/run.test.ts add cases using the existing fakeWorkspace and lifecycleFixture: a requestWorkspace that throws settles failed and returns the status; a workspace whose ready rejects settles failed and clears workspaceRequest; a spawnChild that rejects settles failed and stops a handle it registered; a stopChild whose promise rejects does not escape cancelRun; cancelDescendants on a parent returns only the descendants' statuses and leaves the parent live; and cancelRun on an unknown ID returns undefined. Keep every existing case in the suite passing and do not change src/harness/delegation/run-lifecycle.ts behavior in this entry.


* Enforce the spec's ownership rule in the new cancel entry point instead of letting any run ID be cancelled by anyone.

Existing Issue: RunService.cancel(runId) and RunLifecycle.cancelRun(runId) take no caller and check no owner, so the new cancellation surface can cancel any run whose ID it is given, while product/specs/harness.md's delegated-run records and cancellation sections both say a run is visible only to its owner and that a caller cancels a run it owns. Severity: 5/10

Existing Risk: 5/10 - Once the MCP cancel action is wired, an agent that learns another run's ID (from a log, an error, or a shared child environment) can cancel that run and cascade into its descendants, crossing the caller boundary the record model is built around.

Proposal Risk: 2/10 - An ID-only entry point may remain for shutdown and internal paths, so the check has to live on the caller-facing method rather than be assumed everywhere.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "scope cancellation to the run's owning caller". In src/harness/delegation/run-service.ts add an owner-checked entry point (for example cancelOwned(caller, runId)) that looks up the record, refuses when the record's caller label or incarnation differs, and otherwise delegates to the existing lifecycle cancel; keep the ID-only method for shutdown and tests but state its trust requirement in its comment. Keep cancelCaller in src/harness/delegation/run-lifecycle.ts as the bulk owner path. Add cases to src/harness/delegation/run.test.ts showing the owner cancels its run, a different incarnation with the same label is refused, and a different label is refused; the existing nested-launch cascade test must keep passing.
