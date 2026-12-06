# Defer the caller-session discard until the tab-close walk finishes

**Complexity: 2/10** — ~3 added lines in 1 file, 5 requirements, 1 scenario (p=3.70).

## Goal

Closing a caller tab while a delegated child is open can leave the child tab behind in a permanently closing state. `McpManager.closeTab` is part of the synchronous tab-release walk, and it discards the caller's delegation session inline. That discard cancels the caller's runs, and a cancelled run closes its child tab through `RunLaunchOutcome.stopTab`, which re-enters `TabManager.closeTab`. The nested walk removes the child from `port.tabs`, but the outer walk is still holding the array snapshot it took before releasing resources, so its later `removeTabAt` writes that snapshot back and resurrects the child with `runtime.closing` already set. A tab marked closing is refused by every later close, so the child can never be closed again even though its PTY and runtime were already released. The fix keeps the security release synchronous and moves only the delegation discard to a microtask, so it runs after the outer walk has finished writing the post-close tab array.

## Requirements

1. `McpManager.closeTab` still deletes the closing tab's scoped bearer and releases its remote file-tool port synchronously, before it returns.
2. It reads the closing tab's incarnation while the tab is still in the table and defers only the delegation discard to a microtask.
3. The deferred discard runs after the outer close walk's `removeTabAt` write, so a child tab closed by the discard is removed from the live `port.tabs` array and never reappears marked closing.
4. The deferred discard still cancels the caller's outstanding runs and discards their run records and retry entries; a tab that later reuses the label with a new incarnation is unaffected.
5. A closing tab with no incarnation schedules no discard, exactly as today.

## Design decisions

- **Defer at the MCP release boundary.** `McpManager.closeTab` is the only synchronous path from the tab-close walk into `discardDelegationCaller`, so it is the narrowest place to break the reentrancy. Deferring inside `RunService` or `RunLifecycle` would also delay explicit cancels and shutdown, which have no outer walk to protect.
- **Capture the incarnation before deferring.** The tab is removed by the time the microtask runs, so `byLabel` can no longer resolve it. The captured `{ label, incarnation }` is exactly the identity the discard needs, and it keeps a reused label from discarding the replacement tab's runs.
- **`queueMicrotask`, not a timer.** The discard must run after the current walk's synchronous writes but before other queued work such as the caller's next request; a microtask gives precisely that ordering with no delay.
- **Keep the bearer and port release synchronous.** Revoking the bearer and freeing the port are security and resource releases that must not wait for the delegation registry, so only the discard moves.

## Preserved behavior

1. A closed tab's scoped bearer is refused immediately, and another harness bearer keeps working. Pinned by `refuses a revoked scoped bearer before dispatch and leaves another harness bearer working` in `src/mcp/manager-http.test.ts`.
2. A revoked scoped bearer is refused before a file tool runs. Pinned by `refuses a revoked scoped bearer before a file tool runs` in `src/mcp/manager-http.test.ts`.
3. A reused label starts with no runs and cannot see the old incarnation's run. Pinned by `starts a reused label with no runs and hides the old run from it` in `src/mcp/manager-http.test.ts`.
4. Renaming a caller tab keeps its run reachable. Pinned by `keeps a caller run reachable after its tab is renamed` in `src/mcp/manager-http.test.ts`.
5. The close walk still exits on the last non-docked tab without releasing it, and still releases every other tab through `MANAGER_TAB_RELEASE`. Pinned by `exits on the last non-docked tab without releasing it` and `releases a tab that is not the last, without exiting` in `src/tab/close.test.ts`.

## Assumptions

1. `src/mcp/manager.ts:144` defines `closeTab(label)` as `const incarnation = this.managers.tab.byLabel(label)?.runtime?.incarnation;` followed by the scoped delete, the remote file-tool port release, and the inline `discardDelegationCaller`.
2. `src/tab/close.ts:36` calls `closeTabResources(tab, managers, openFiles)` synchronously and `src/tab/close.ts:39` computes `const nextTabs = removeTabAt(tabs, index);` from the pre-close array afterwards, so the outer write always lands after every synchronous release.
3. `src/tab/cleanup.ts:53` walks `MANAGER_TAB_RELEASE`, and `src/managers.ts:169` includes `'mcp'` in that list, so the MCP release runs inside the walk.
4. `src/mcp/executor.ts:52` forwards the discard to `RunService.discardCallerSession` (`src/harness/delegation/run-service.ts:155`), which calls `RunLifecycle.cancelCaller` (`src/harness/delegation/run-lifecycle.ts:66`) and stops each child through `record.stopChild` (`src/harness/delegation/run-lifecycle.ts:185`).
5. `src/harness/delegation/local-launch.ts:186` maps that stop to `stopTab`, and `src/harness/delegation/local-launch.ts:204` closes the child tab through `managers.tab.closeTab`, which is the nested walk.

## Existing functionality

1. `src/harness/delegation/run-service.ts:103` already uses `queueMicrotask` to start a child after the launch receipt, showing the established pattern of deferring work to keep a boundary ordered.
2. `src/mcp/manager.ts:86` already resolves the tab incarnation at ingress, and `closeTab` reads the same `runtime.incarnation`, so capturing it needs no new identity mechanism.
3. `src/tab/operations.ts:89` wires the close walk's `applyResult` to write `port.tabs`, which is the state the deferred discard will observe once the outer walk is done.

## Implementation steps

1. Add the regression test to a new `src/mcp/manager-close.integration.test.ts`, following the controller fixture used by the other integration tests: seed a root tab and a caller tab with an incarnation, spy `managers.harness.openDelegated` to open a child tab and report its `tab` and `started` edges, launch a delegated run through `createLocalExecutor`, close the caller tab, flush the microtask, and assert the child is gone from `managers.tab.tabs` and the caller's `harness list` is `runs: []`. Run it before the fix and confirm the child is still present.
2. In `src/mcp/manager.ts`, keep the scoped-bearer delete and the remote file-tool port release synchronous, and wrap only `discardDelegationCaller` in `queueMicrotask`, using the incarnation captured before the tab is removed. Leave the no-incarnation case as an early return.
3. Run `$janissary/scripts/run.mjs check-diff` and confirm the new test and every existing close and delegation test pass.
4. Update `product/specs/harness.md` with the user-visible outcome: closing a caller tab closes its delegated child tabs, and no child is left behind as an unclosable tab.

## Tests

`src/mcp/manager-close.integration.test.ts`:

- Closing a caller tab with an open delegated child removes the child from `managers.tab.tabs` after the microtask flushes, and the caller's run list is empty. Before the fix the child is present with `runtime.closing` set, which is the regression.

Existing tests that must keep passing: the close-walk cases in `src/tab/close.test.ts`, and the revoked-bearer, reused-label, and rename cases in `src/mcp/manager-http.test.ts`.

## Out of scope

- Other reentrancy in the close walk, such as a release that closes a tab through a manager other than MCP.
- Shutdown ordering of the delegation service, which is not disposed by the application today.
- Any change to `closeTabOp`'s array handling or to the nested close path itself.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then rerun `src/mcp/manager-close.integration.test.ts` with the `queueMicrotask` wrapper removed and confirm it fails with the child tab still present, and passes with the fix in place.
