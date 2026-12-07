# Close the delegated child tab when its run completes

**Complexity: 3/10** — ~6 added production lines across 2 files, 6 requirements, 4 test scenarios, 1 new method (p=4.46).

## Goal

A delegated run that completes successfully latches its answer and run link, but nothing stops the child: only the failure, close, and cancellation paths end it. The child tab, its PTY, and its workspace clone stay alive until the caller session ends, which is the leak the launch/teardown symmetry rule forbids. This plan makes a successful completion end the child through the same stop handle cancellation uses, after the terminal result is recorded, so the tab and workspace go away while the record stays readable for the caller.

## Requirements

1. A `complete` from the recorded child that settles the run records the terminal status, the answer, and the `harness://runs/<runId>` link before any teardown runs; `result` and the run resource return `completed` with the answer and link after the child tab is gone. (Source: "Close the child tab and release its workspace when a run completes successfully." and the source plan's verification "Verify that the child completes, its tab and workspace close, ... and `result` and `harness://runs/<runId>` return `hello` after close.")
2. The same call stops the child through the handle registered on the record: the ordinary tab-close path locally, which releases the workspace clone, and the process-kill path remotely, whose process exit releases the leased clone.
3. A `complete` that does not settle changes nothing and stops nothing: an unknown run, a wrong owner, a missing recorded child identity, and an already terminal run all keep the child untouched and return the existing refusal or status.
4. A stop that throws or rejects is contained: the run keeps its completed outcome, as cancellation keeps its settled outcome.
5. A close or exit that arrives after the completion changes nothing: the latched result is never rewritten and the child is not stopped twice.
6. Cancellation, deadline expiry, provisioning failure, and an unexpected child exit keep stopping the child exactly as they do today.

## Design decisions

- Put the completion settlement and teardown in `RunLifecycle`, not in `settleRun` or in `RunService`: settlement stays a pure record transition, the lifecycle already owns terminal teardown, and `run-service.ts` sits at the 200-line lint limit so it cannot grow. `RunService.complete` stays the thin authorized dispatch.
- Reuse the existing private `RunLifecycle.stopChild` instead of adding a second stop path: it already clears `record.stopChild` before invoking it and contains both a synchronous throw and a rejected promise.
- Gate the teardown on `settleRun` returning true, so a losing or refused completion can never close a live child.
- Do not abort the record's abort controller on completion: abort exists to interrupt provisioning, session selection, and delivery, all of which are already over once the child completes. Cancellation keeps aborting because it interrupts work.
- Leave retention alone: the tab close retires the child identity only, and the record remains until the caller session ends.

## Preserved behavior

1. Cancellation stops the child exactly once through the record's handle. Regression to guard: a cancelled run leaves its child running, or stops it twice. Representative test: `src/harness/delegation/run.test.ts` "spawns the child once the workspace is ready and stops it on a later cancel".
2. A losing terminal report changes neither status, reason, nor answer. Regression to guard: a later close or exit rewrites a completed run. Representative test: `src/harness/delegation/run.test.ts` "keeps the first terminal outcome in every race and ignores the loser".
3. Closing the child tab before settlement still settles cancelled with `Child tab closed.`. Regression to guard: the completion teardown turns a person's close into a failed or completed run. Representative test: `src/harness/manager.test.ts` "settles cancelled with Child tab closed. when the child tab closes after startup".
4. The terminal snapshot stays readable after the child tab closes. Regression to guard: the record disappears or loses its answer when the completion closes the tab. Representative test: `src/harness/delegation/run.test.ts` "keeps the terminal snapshot and run link readable after the child tab closes".
5. Deadline expiry settles timed_out and stops the child. Regression to guard: making the stop public changes expiry teardown. Representative test: `src/harness/delegation/run.test.ts` "settles timed_out at the deadline and stops the child".

## Assumptions

1. `src/harness/delegation/local-launch.ts:138` registers `this.record.stopChild = () => { this.stopTab(label); };`, and `stopTab` at line 213 cancels the pending clone before closing the tab through `managers.tab.closeTab`.
2. `src/remote/serve-delegation-launch.ts:122` registers `record.stopChild = () => { this.options.processes.kill(processId); };`, and `releaseLease` at line 169 releases the run clone once the stopped process finishes.
3. `src/harness/delegation/run-lifecycle.ts:185` owns `private stopChild(record: RunRecord): void`, including the throw and rejection containment.
4. `src/harness/delegation/run-service.ts:154` `complete(runId: string, identity: RunCaller, answer: string): RunActionOutcome` is the only completion entry point.
5. `src/tab/cleanup.ts:14` `closeTabResources` releases `tab.workspaceDir` through `managers.workspace.release` after the tab closes.
6. `src/harness/delegation/run-registry.ts:68` `closeChildTab` deletes only the child identity, so a completed record survives the close.

## Existing functionality

1. `RunLifecycle.stopChild` (`run-lifecycle.ts:185`) is already the teardown tail of cancellation, deadline expiry, provisioning failure, and post-spawn settlement; completion is the only terminal source that does not call it.
2. `RunLaunchOutcome.stopTab` (`local-launch.ts:213`) already models the local child stop: cancel the pending clone, close the ordinary tab, retire the child identity.
3. `RemoteRunLaunch.releaseLease` (`serve-delegation-launch.ts:169`) already releases a remote run's leased clone once after its child stops.
4. `RunRegistry.closeChildTab` (`run-registry.ts:68`) already implements retention: the child identity is retired while the record stays.

## Implementation steps

1. In `src/harness/delegation/run-lifecycle.ts`, add `complete(record, answer)`: resolve `recordedChild(record)`, settle the run `completed` with that child and the answer, and only when settlement succeeds call the existing `stopChild(record)`. Return whether it settled. Import `recordedChild` from `run-record.js`. Build: `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/run-service.ts` `complete`, replace the recorded-child guard and `settleRun` call with `this.lifecycle.complete(record, answer)` inside the existing `mutate` callback, and drop the now-unused `recordedChild` import. A refused or losing completion returns false and stops nothing. Build: `$janissary/scripts/run.mjs check-diff`.
3. Add the two cases below to `src/harness/delegation/run.test.ts` and the one integration case to `src/harness/manager.test.ts`. Build: `$janissary/scripts/run.mjs check-diff`.
4. Update `product/specs/harness.md` under **Delegated child launch**: after a successful completion records the answer and link, the child tab closes and its workspace is released like any tab close, and the record stays readable. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/harness/delegation/run.test.ts`, "stops the child once after a successful completion and keeps the result readable" (covers requirements 1, 2, 3, 5): launch through `launchService`, attach the child with an incarnation, set `record.stopChild` to a spy, and call `service.complete` with the child identity. Expect one stop, `record.stopChild` cleared, and status `completed`; expect `service.result` to return the answer and run link; call `complete` again and expect `invalid_state` with no second stop.
- `src/harness/delegation/run.test.ts`, "keeps a completed run when the child stop throws" (covers requirement 4): the stop throws; completion still reports the completed record with its answer.
- `src/harness/manager.test.ts`, "closes the child tab and releases its workspace when the child completes" (covers requirements 1, 2, 5): start the delegated launch, resolve the workspace, and advance timers; complete with the recorded child label and incarnation; advance timers. Expect no `claude` tab, `cancelWorkspace` called with `claude`, and `service.result` still returning the answer and `harness://runs/run-1`.

## Out of scope

- Changing retention or discard rules, or ending the caller session.
- Changing cancellation, deadline, provisioning-failure, or exit teardown.
- The near-side remote child projection.
- User and developer documentation under `documentation/`; `update-documentation.md` owns it.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then, in a scratch project, launch a delegated child whose task hands in a known answer with `harness complete`: the child tab disappears, its workspace clone is removed, and `harness result` for the run still returns that answer with the `harness://runs/<runId>` link.
