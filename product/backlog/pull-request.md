<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Close the child tab and release its workspace when a run completes successfully.

Existing Issue: `RunService.complete` settles the record with its answer and run link but never stops the child; only the failure and cancellation paths close the tab. The source plan's implementation step 4 and its Verification expect the child tab and workspace to close after a completed run, leaving the retained record readable.

Existing Risk: 5/10 - Every completed delegated child leaves a live tab, PTY, and workspace clone behind until the caller session ends, which is the leak the launch/teardown symmetry rule forbids.

Proposal Risk: 1/10 - Closing after the result is latched cannot change the outcome; the only care is ordering so the record keeps the answer and link after the tab is gone.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "close the child after a completed run". In `src/harness/delegation/run-service.ts` (or the completion entry point it delegates to), after the terminal result is recorded, stop the child through the record's existing stop handle and the ordinary tab lifecycle, exactly as cancellation does, while keeping the record readable for the caller. Add a case to `src/harness/manager.test.ts` or `src/harness/delegation/run.test.ts` asserting the child tab is removed and its workspace released after `complete`, and that `result` still returns the answer and run link afterwards.

* Dispose the local run service on app shutdown so locally owned runs are cancelled like remote ones.

Existing Issue: `RunService.dispose()` cancels every run and is called on the remote host from `src/remote/serve-processes.ts`, but the local service is held in a `WeakMap` in `src/mcp/executor.ts` and is never disposed; local shutdown relies on PTY and workspace teardown alone. Severity: 3/10

Existing Risk: 3/10 - A run still provisioning or paused at shutdown is not settled or cancelled through its record, so its waiters and pending resume are dropped without the lifecycle the design specifies.

Proposal Risk: 1/10 - Registering the service with the existing shutdown path adds one disposal and cannot change live behavior.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "dispose the local run service at shutdown". Give the local `RunService` composition in `src/mcp/executor.ts` an explicit owner with a `dispose` registered on the application's existing shutdown/disposal path (the same path that stops local harnesses), so shutdown cancels every outstanding local run and drops its records after caller writes are stopped. Add a test that a provisioning run is cancelled when that disposal runs, and keep the remote disposal behavior unchanged.
