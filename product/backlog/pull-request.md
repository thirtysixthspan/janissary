<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Run the usage-limit continuation for a remote delegated child on the host that owns its run, so its record is badged and its caller gets blocked and resumed events.

Existing Issue: A remote child that hits a usage limit is reported by the far side as a resume-event and resumed by the near-side tab schedule, so its run record never enters `waiting_for_usage_limit` and no blocked or resumed caller event is ever queued, unlike a local child whose continuation runs from `local-delivery.ts`. Severity: 6/10

Existing Risk: 6/10 - The caller sees a remote child silently stall or resume with no lifecycle event, and the run's status disagrees with the child's real state for the whole pause.

Proposal Risk: 2/10 - Running the same continuation against the far-side terminal makes the status and events match the local path, but two resumers (the tab schedule and the run continuation) could act on one limit unless the run's continuation owns the resume while it is active.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "run the usage-limit continuation for remote children on the far host". The per-run continuation in `src/harness/delegation/continuation.ts` is started only by `src/harness/delegation/local-delivery.ts` for local harness tabs. Wire the far-side delegated child's terminal adapter in `src/remote/serve-delegation-terminal.ts` into the same continuation from `src/remote/serve-delegation-launch.ts`, so a recognized limit marks the run `waiting_for_usage_limit`, queues the blocked event, lets a native wait or the single gated fallback own resumption, and queues the resumed event when it continues. While the run continuation owns an active wait it must own the resume, so the near-side tab schedule does not also resume the same child; leave ordinary tabs' auto-resume unchanged. Extend `src/remote/serve-mcp.test.ts` with a far-side limit screen that pauses the run and a resume that clears it, and keep the local continuation tests passing.

* Expose `requestId` on the harness launch action so the documented retry and conflict behavior is reachable from the tool.

Existing Issue: `src/harness/delegation/run-service.ts` and `src/harness/delegation/run-retry.ts` implement the retry contract and `product/specs/harness.md` documents it, but `harnessInputSchema` in `src/mcp/tools.ts` has no `requestId` field and `readLaunch` in `src/harness/delegation/tool.ts` drops it, so no caller can ever supply one. Severity: 4/10

Existing Risk: 4/10 - A caller retrying a launch after a lost response always starts a second child instead of getting the original receipt, and the dead contract invites a future caller to assume deduplication that the tool cannot perform.

Proposal Risk: 1/10 - Passing the field through reaches the already-tested service behavior; the only risk is a schema description that disagrees with the validator.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "expose requestId on the harness launch action". Add `requestId` to the launch fields of `harnessInputSchema` in `src/mcp/tools.ts` and read it in `readLaunch` in `src/harness/delegation/tool.ts`, passing it into the `LaunchRequest`. Document it in the `harness` section of `product/specs/mcp-server.md` beside the other launch fields. Add cases to `src/mcp/handler.test.ts`: a matching retry returns the original receipt and creates no second run, and the same request ID with different arguments returns `request_conflict`. Keep every existing launch field and its validation unchanged.

* Record the launching run's own ID as its child's caller link, so closing a parent cascades through direct caller relationships instead of relying on tab closure.

Existing Issue: `RunLaunchOptions.callerRunId` in `src/harness/delegation/run-service.ts` and `RunRegistry.directChildren` exist to model a direct caller link, but no production launch site passes `callerRunId`; only tests do. `RunLifecycle.cancelDescendants` therefore finds no descendants on its own, and requirement 28's cascade is satisfied only incidentally because a settled child's tab and process are closed. Severity: 5/10

Existing Risk: 5/10 - A run that outlives its parent's tab teardown, or a future path that settles a parent without closing its tab, leaves descendants running with no link to cancel them.

Proposal Risk: 2/10 - Recording the link makes the cascade direct and testable, but the link must be resolved from the caller's live incarnation so a reused label cannot adopt an old run.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "record the caller run id on nested launches". At the launch boundary in `src/harness/delegation/tool.ts` (and the far-side launch in `src/remote/serve-delegation.ts`), resolve the caller incarnation's owned run from `RunService` and pass its run ID as `callerRunId` when launching; an ordinary caller tab with no run passes none. Add a case to `src/harness/delegation/run.test.ts` where a parent run launches a child and `cancelDescendants(parentRunId)` cancels the child through the recorded link without any tab close, and keep the existing nested-launch tests passing.

* Settle a projected remote child as cancelled with `Child tab closed.` when a person closes its tab, instead of recording the resulting PTY exit as a failure.

Existing Issue: Closing a projected child tab runs the ordinary near-side close walk, which kills its remote PTY; the far side then sees a process exit and settles the run `failed` with `Child harness exited.`, while a local child closed by a person settles `cancelled` with `Child tab closed.`. Severity: 5/10

Existing Risk: 5/10 - A deliberate close is reported to the caller as a crash, so a caller that retries on failure restarts work the user meant to stop, and the result contract lies about what happened.

Proposal Risk: 2/10 - An explicit close intent settles the run correctly before the exit arrives, but it must not mask a genuine exit that races it, so the far side keeps the first terminal outcome.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "settle a person-closed projected child as cancelled". When the near side closes a projected child tab, send an explicit close intent for its run (extend the existing child frame family in `src/remote/frame/decode-child.ts` and its handlers in `src/remote/channel/sessions.ts` rather than adding a second channel). On the far host, settle that run `cancelled` with the existing `Child tab closed.` reason before the PTY exit is processed, and keep an unexpected exit settling `failed` and an already-settled run unchanged. Cover it in `src/remote/serve-mcp.test.ts` or `src/remote/attach.test.ts`: a person close reports cancelled, an exit without a close reports failed, and a close after settlement changes nothing.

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
