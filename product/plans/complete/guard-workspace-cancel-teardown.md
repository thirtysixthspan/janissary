# Guard a throwing workspace cancel during run cancellation

**Complexity: 3/10** — ~9 added production lines, 1 production file, 5 requirements, 4 scenarios (p=4.25).

## Goal

`RunLifecycle.settleCancelled` calls the in-flight workspace's `cancel()` unguarded, so a clone handle whose cancel throws leaves the run aborted but non-terminal and aborts the rest of a `cancelCaller` or `cancelAll` iteration. The same file already guards the sibling teardown calls, `releaseWorkspace` and `stopChild`, against exactly this. Guard the workspace cancel the same way so one failing teardown cannot leave a run unsettled or stop later runs from being cancelled.

## Requirements

1. A workspace `cancel()` that throws is swallowed; the error never escapes `cancelRun`, `cancelCaller`, `cancelDescendants`, or `cancelAll`.
2. `record.workspaceRequest` is cleared before the cancel is attempted, so a throwing cancel cannot leave a stale handle on the record.
3. The run still settles `cancelled` with its reason after a throwing cancel, and `stopChild` still runs.
4. Once `cancelAll` hits a record whose workspace cancel throws, every later record in the registry is still cancelled.
5. The existing happy path is unchanged: a non-throwing workspace cancel is called exactly once, and a repeated cancel of a settled run still returns the latched status without calling it again.

## Design decisions

- **One guarded helper beside `releaseWorkspace`.** Add a small module-level `cancelWorkspace(workspace: RunWorkspaceRequest): void` that wraps `workspace.cancel()` in `try`/`catch`, mirroring the existing `releaseWorkspace` helper instead of an inline guard in `settleCancelled`.
- **Clear the handle first, then cancel.** Keep the existing order: read `record.workspaceRequest`, clear it, then call the helper. The record must not keep a handle whose teardown failed.
- **Settle regardless.** `settleRun` and `stopChild` stay on the same path after the guarded call, so the terminal latch and child stop always run.
- **Comment mirrors `stopChild`.** The catch carries a one-line comment in the same voice as the existing teardown guards: the run settles on this path regardless, so a failed cancel cannot change its outcome.

## Preserved behavior

1. A non-throwing workspace cancel still runs exactly once while the run is live, and a repeated cancel still returns the latched status without calling it again. Keep `installs the token before the workspace request and cancels it without spawning the child` in `src/harness/delegation/run.test.ts` passing.
2. A settled run's existing terminal status is returned unchanged by a repeated cancel. Keep `returns the existing terminal status on a repeated cancel and leaves the result unchanged` passing.
3. A workspace whose release fails is still swallowed after settlement. Keep the release guard in `releaseWorkspace` unchanged.

## Assumptions

1. `src/harness/delegation/run-lifecycle.ts:108` defines `private settleCancelled(record: RunRecord, reason: string): RunStatus`, the single cancellation settlement path shared by `cancelRun`, `cancelCaller`, `cancelDescendants`, and `cancelAll`.
2. `src/harness/delegation/run-lifecycle.ts:113` is the unguarded `workspace?.cancel();`, sitting after `record.workspaceRequest = undefined` and before `settleRun` and `this.stopChild(record)`.
3. `src/harness/delegation/run-record.ts:25` types `RunWorkspaceRequest` with `cancel: () => void`, so the guard is a synchronous `try`/`catch`.
4. `src/harness/delegation/run-lifecycle.ts:28` already guards `releaseWorkspace` and `src/harness/delegation/run-lifecycle.ts:148` already guards `stopChild`, so the helper follows settled local precedent.

## Existing functionality

1. `src/harness/delegation/run-lifecycle.ts:28` `async function releaseWorkspace` wraps `await workspace.release()` in `try`/`catch` with the comment “The run is already settled; a failed release cannot change its outcome.” Reuse its shape for the cancel helper.
2. `src/harness/delegation/run-lifecycle.ts:148` `private stopChild` wraps both a synchronous throw and a rejected promise in guards with “The run is already settled; teardown failures cannot undo it.” Match that comment voice.
3. `src/harness/delegation/run.test.ts:441` `function fakeWorkspace()` builds a `WorkspaceRequest` with counted `cancel` and `release`; the new test can construct a throwing handle beside it without changing the happy-path helper.

## Implementation steps

1. In `src/harness/delegation/run-lifecycle.ts`, add `cancelWorkspace(workspace: RunWorkspaceRequest): void` beside `releaseWorkspace`. It calls `workspace.cancel()` inside `try`/`catch`; the catch carries the one-line comment that the run settles on this path regardless, so a failed cancel cannot change its outcome. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
2. In `settleCancelled`, replace `workspace?.cancel();` with `if (workspace !== undefined) cancelWorkspace(workspace);`, keeping the preceding `record.workspaceRequest = undefined` and the following `settleRun` and `stopChild` calls in order. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
3. In `src/harness/delegation/run.test.ts`, add a case to the `run cancellation lifecycle` suite: publish two records in one registry, give the first a workspace whose `cancel` throws and a `stopChild` that records its run id, then call `cancelAll` and assert it does not throw, both records end `cancelled`, the first record cleared its `workspaceRequest`, and the stop handle ran. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
4. Update `product/specs/harness.md` §Delegated run cancellation with one sentence: a workspace clone whose cancel fails is treated as best effort and cannot keep the run from settling or stop the remaining runs from being cancelled. Checkpoint: `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/harness/delegation/run.test.ts`:

- A workspace whose `cancel` throws: `cancelAll` does not throw, the record ends `cancelled`, its `workspaceRequest` is cleared, its `stopChild` handle ran, and a second record in the same registry is also `cancelled`.
- Existing `fakeWorkspace` cases keep passing: cancel is called once, late readiness releases instead of spawning, and repeated cancel returns the latched status without a second call.

## Out of scope

- Logging the swallowed cancel failure; the clone's own failure is the workspace manager's concern (`Proposal Risk` in the backlog entry).
- Any change to `provision`, `releaseWorkspace`, or `stopChild` behavior.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then run `npx vitest run src/harness/delegation/run.test.ts` and confirm the throwing-cancel case reports both records cancelled and the happy-path workspace cases still pass.
