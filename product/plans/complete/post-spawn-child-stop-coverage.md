# Pin both sides of the post-spawn child stop

**Complexity: 1/10** — test-only, 0 production lines and 0 production files, 2 requirements and 2 scenarios (p=2.76).

## Goal

The only coverage of the post-spawn stop in `RunLifecycle.provision` is a cancelled run whose spawn resolves. That test would still pass if provision stopped the child unconditionally after every successful spawn, and there is no case at all for a spawn that registers a handle and then rejects after the run was already cancelled. This plan extends one test and adds one test so both regressions fail the suite.

## Requirements

1. After a successful spawn and provisioning, the run's registered stop handle is still available and nothing has been stopped; a later cancel then runs the handle exactly once.
2. A spawn that registers its stop handle and then rejects after the run was already cancelled leaves the run cancelled with its original reason, and the registered handle runs exactly once.
3. Every existing failure-path case in `src/harness/delegation/run.test.ts` keeps passing.

## Design decisions

- In the rejected-spawn case the handle is registered after the deferred resolves, not before it. A handle registered before the cancel would be run by the cancel path itself, so the test could not tell whether the post-spawn check exists; registering it after the cancellation makes the post-spawn check the only thing that can stop it.
- The success case asserts `record.stopChild` is defined immediately after `await provisioning`, not just that the stop list is empty. Because `stopChild` clears itself, the later cancel still produces exactly one entry even when provision stopped the child eagerly, so the stop list alone cannot pin the terminal-status condition.
- The rejected-spawn case also asserts the reason stays `Caller cancelled.`, pinning that the losing `failed` settlement does not overwrite the latched cancelled outcome.

## Preserved behavior

1. `stops a child whose spawn finishes after the run was cancelled` must keep passing: a spawn that resolves after cancellation and registers its handle is stopped by the post-spawn check.
2. `settles failed and stops a registered child when the spawn rejects` must keep passing: a spawn rejection in a live run settles `failed` with the error reason and stops the registered child.
3. Every other case in `run.test.ts` must keep passing; this change adds assertions and one test only.

## Assumptions

1. `src/harness/delegation/run-lifecycle.ts:107` runs `await hooks.spawnChild(record)` inside a try/catch, and `src/harness/delegation/run-lifecycle.ts:112` then runs `if (record.terminalStatus !== undefined) this.stopChild(record);`.
2. `src/harness/delegation/run-lifecycle.ts:156` `stopChild` reads `record.stopChild`, clears it, and runs it once.
3. `src/harness/delegation/run-lifecycle.ts:116` `settleCancelled` latches the terminal status before stopping the child, so a later `fail` cannot change it.
4. `src/harness/delegation/run.test.ts:441` `fakeWorkspace()` and `src/harness/delegation/run.test.ts:461` `lifecycleFixture()` are the local helpers for these cases.

## Existing functionality

1. `src/harness/delegation/run.test.ts:548` `stops a child whose spawn finishes after the run was cancelled` already uses `Promise.withResolvers` deferreds around a pending spawn; the new case mirrors its shape with a throw after the handle is registered.
2. `src/harness/delegation/run.test.ts:528` `spawns the child once the workspace is ready and stops it on a later cancel` already records stops into a `stopped` array and registers the handle in `spawnChild`; it only needs assertions after `await provisioning`.

## Implementation steps

1. In `src/harness/delegation/run.test.ts`, extend `spawns the child once the workspace is ready and stops it on a later cancel`: immediately after `await provisioning`, assert `record.stopChild` is defined and `stopped` is empty; after the cancel, keep the exact-one-stop assertion and assert `record.stopChild` is cleared. Run `$janissary/scripts/run.mjs check-diff`.
2. Add `stops a child that registers its handle and then rejects after the run was cancelled` beside the existing post-cancel spawn test: `spawnChild` signals `spawnStarted`, awaits `spawnFinished`, assigns a recording `run.stopChild`, and throws; the test resolves the workspace, awaits the spawn start, cancels, asserts nothing was stopped yet, resolves the deferred, awaits provisioning, and asserts the run is still `cancelled` with reason `Caller cancelled.` and the handle ran exactly once. Run `$janissary/scripts/run.mjs check-diff`.
3. Prove both assertions bite: temporarily remove `src/harness/delegation/run-lifecycle.ts:112` and confirm the new test fails; temporarily make the stop unconditional and confirm the extended test fails; restore the file. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/harness/delegation/run.test.ts` (server project):

- Extended `spawns the child once the workspace is ready and stops it on a later cancel` (Requirement 1): after provisioning, the handle exists and the stop list is empty; after cancel, exactly one stop and the handle is cleared.
- New `stops a child that registers its handle and then rejects after the run was cancelled` (Requirement 2): status stays `cancelled`, reason stays `Caller cancelled.`, and the recorded handle runs exactly once.
- All existing cases in the file (Requirement 3), in particular the two named under Preserved behavior.

## Out of scope

- Any production change: the post-spawn check is already correct.
- The other uncovered branches in `run-lifecycle.ts` (the early terminal return, the cleared-workspace compare, and the cascade/request/fail helpers); this entry is scoped to the post-spawn stop.
- Changing the functional spec: `product/specs/harness.md` §Delegated run cancellation already states that a child whose spawn finishes after the run settled is stopped as soon as it appears.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the server tests pass. Then run the two mutation checks from Implementation step 3 and confirm each one fails the intended test, and that the file is restored to its original content afterwards.
