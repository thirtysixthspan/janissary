# Stop a child that finishes spawning after its run was cancelled

**Complexity: 2/10** — about 10 added production lines in one file, 3 requirements and one test scenario (p=3.61).

## Goal

`RunLifecycle.provision` awaits `ProvisioningHooks.spawnChild` and never re-checks the record afterwards. A cancel that arrives while the spawn is still pending settles the run and calls `stopChild` before the launch path has registered its stop handle, so the child that appears afterwards is never stopped and can outlive the run it belongs to. The fix re-checks the record after the spawn completes and stops a late-registered child, closing the last window in which cancellation can orphan a child.

## Requirements

1. When a run settles while `spawnChild` is pending, `provision` invokes the record's `stopChild` handle after `spawnChild` completes, so a handle registered during or after the spawn is stopped instead of orphaned.
2. The stop handle runs at most once: a repeated cancel after the post-spawn stop returns the latched terminal status and invokes nothing again.
3. `ProvisioningHooks.spawnChild` documents its contract: register `record.stopChild` before the first await so a cancel during the spawn can stop the child immediately, and a late registration is covered by the post-spawn check.

## Design decisions

- Reuse the existing `stopChild` method rather than adding a second teardown path. It reads and clears `record.stopChild` before invoking it, so cancel-time and post-spawn stops cannot double-invoke one handle.
- Place the terminal-status check after the try/catch, not only on the success path. A spawn that registers a handle and then rejects after a cancel has already settled the run would otherwise be orphaned too: `fail` refuses the second terminal outcome and therefore does not stop the child.
- Mirror the existing post-workspace settlement check with the simpler `terminalStatus` test the proposal names: after the spawn there is no workspace to release, only a child to stop.
- Document the contract on the hook type instead of enforcing registration order at runtime: the lifecycle cannot observe when the launch path assigns the handle, and the post-spawn check makes a late assignment safe.

## Preserved behavior

1. A cancel before the workspace is ready still releases the workspace and creates no child tab. The existing test `releases a workspace that becomes ready after cancellation and creates no tab` in `src/harness/delegation/run.test.ts` pins it; the regression to avoid is spawning a child for a settled run.
2. A cancel after a synchronous spawn still stops the child immediately through the registered handle. The existing test `spawns the child once the workspace is ready and stops it on a later cancel` pins it; the regression to avoid is delaying the stop until a later await completes.
3. A repeated cancel still returns the latched status without a second stop. The existing test `returns the existing terminal status on a repeated cancel and leaves the result unchanged` pins it; the regression to avoid is invoking a cleared handle twice.

## Assumptions

1. `src/harness/delegation/run-lifecycle.ts:146` `const stop = record.stopChild; record.stopChild = undefined;` clears the handle before invoking it, so the post-spawn stop is a no-op after an earlier cancel-time stop.
2. `src/harness/delegation/run-lifecycle.ts:91` `if (record.abortController.signal.aborted || record.terminalStatus !== undefined)` is the existing post-await settlement check for the workspace; the same settlement test applies after the spawn.
3. `src/harness/delegation/run-lifecycle.ts:105-113` `settleCancelled` settles the record before calling `stopChild`, so a handle registered after settlement is invisible to it.
4. `src/harness/delegation/run-lifecycle.ts` is 156 lines; the change stays well under the 200-line limit.

## Existing functionality

1. `src/harness/delegation/run-lifecycle.ts:91` re-checks settlement after `workspace.ready` and releases instead of spawning; the same pattern extends to the spawn await.
2. `src/harness/delegation/run-lifecycle.ts:145` `stopChild` is the guarded, idempotent teardown entry point; reuse it rather than duplicating the try/catch.
3. `src/harness/delegation/run-lifecycle.ts:139` `fail` stops the child when its settlement wins, which is why the post-spawn check must also cover the rejected-spawn path.

## Implementation steps

1. In `src/harness/delegation/run-lifecycle.ts`, extend `provision`'s spawn block: keep the `try { await hooks.spawnChild(record); } catch (error) { this.fail(record, error); }`, then add `if (record.terminalStatus !== undefined) this.stopChild(record);` before `return record.status`. The run stays live on the ordinary path, so the handle remains registered for a later cancel. Build with `$janissary/scripts/run.mjs check-diff`.
2. Extend the `ProvisioningHooks` type comment: the launch path must register `record.stopChild` before its first await so a cancel during the spawn stops the child immediately; a handle registered later is stopped by `provision`'s post-spawn check. Build with `$janissary/scripts/run.mjs check-diff`.
3. Add the regression test described in **Tests** to `src/harness/delegation/run.test.ts`. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

One new case in the `run cancellation lifecycle` suite in `src/harness/delegation/run.test.ts`, tied to requirements 1 and 2: `spawnChild` is async, signals when it has started, awaits a deferred, and only then assigns `run.stopChild`; the test resolves the workspace, waits for the spawn to start, cancels the run (asserting no stop yet), resolves the deferred, awaits `provision`, and asserts the handle ran exactly once and a repeated cancel adds nothing. The existing synchronous-spawn case must keep passing. No test covers requirement 3 (a type comment); it is verified by reading the type.

## Out of scope

- Adding handles for other late-registration races (workspace ready, child completion).
- The other recorded entries in `product/backlog/pull-request.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the `src/harness/delegation/run.test.ts` suite pass. To see the regression, temporarily remove the post-spawn check: the new test must fail with an empty stop list while the existing suite still passes.
