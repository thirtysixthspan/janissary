# Document the deferred caller discard at its scheduling site and its function

**Complexity: 2/10** — ~9 comment lines in 2 files, 5 requirements, no scenarios or new units (p=3.81).

## Goal

The tab-close repair that moved the delegation caller discard into a microtask left its ordering unexplained: the `queueMicrotask` in `McpManager.closeTab` gives no reason for the deferral, and the `discardDelegationCaller` comment in `src/mcp/executor.ts` still describes a synchronous call made while the closing tab is in the table. A maintainer reading either site could fold the work back into the synchronous release or add work that assumes the old ordering. Document the invariant at both sites so a change that violates it has to contradict the code it touches. No behavior changes.

## Requirements

1. A short comment above the `queueMicrotask` in `McpManager.closeTab` states that the discard is deferred until after the tab-close walk has written the post-close tab array.
2. The same comment states why: cancelling a run closes its child tab, which re-enters the tab-close walk, so a synchronous discard would let the outer walk overwrite the nested walk's write from its pre-close snapshot.
3. The same comment states that the scoped-bearer delete and the remote file-tool port release above it stay synchronous.
4. The `discardDelegationCaller` comment in `src/mcp/executor.ts` no longer says the call happens synchronously from the per-tab release while the closing tab is in the table. It states that the MCP manager captures the closing tab's incarnation during that release and passes it in, and that the discard itself runs in a microtask after the tab is removed.
5. No behavior changes: `src/mcp/manager-close.integration.test.ts` and the bearer, rename, and reused-label cases in `src/mcp/manager-http.test.ts` keep passing untouched.

## Design decisions

- **Document at both ends of the hand-off.** The scheduling site (`manager.ts`) owns the ordering reason, and the function (`executor.ts`) owns the contract it relies on: a caller identity captured before removal, invoked after it. A reader at either file then sees the invariant without following the import.
- **State the invariant, not the incident.** The comments explain what the ordering protects, not the history of the bug, so they stay useful when the code around them changes.
- **Name the synchronous releases explicitly.** The bearer delete and port release are the parts a reader might assume were deferred too, and the repair deliberately kept them synchronous.
- **No new tests.** The ordering is already pinned by the integration test the repair added; a comment change has no behavior to cover, and duplicating the assertion would not make a drift detectable any better.

## Preserved behavior

1. Closing a caller tab with an open delegated child removes the child tab and discards the run. Pinned by `removes the child tab and discards the run instead of resurrecting the child as closing` in `src/mcp/manager-close.integration.test.ts`.
2. A revoked scoped bearer is refused before dispatch and another harness bearer keeps working. Pinned by `refuses a revoked scoped bearer before dispatch and leaves another harness bearer working` in `src/mcp/manager-http.test.ts`.
3. A reused label starts with no runs and cannot see the old incarnation's run. Pinned by `starts a reused label with no runs and hides the old run from it` in `src/mcp/manager-http.test.ts`.
4. Renaming a caller tab keeps its run reachable. Pinned by `keeps a caller run reachable after its tab is renamed` in `src/mcp/manager-http.test.ts`.

## Assumptions

1. `src/mcp/manager.ts:144` defines `closeTab(label: string): void`, and lines 148–150 wrap only `discardDelegationCaller` in `queueMicrotask` after `this.scoped.delete(label);` and `releaseRemoteFileToolPortOnClose(label);`.
2. `src/mcp/executor.ts:50` still carries the comment `// Ending a tab's session drops the runs and retry entries it owns. The MCP manager calls this from its per-tab release, while the closing tab is still in the table, so the incarnation is readable.` above `export function discardDelegationCaller(managers: Managers, caller: RunCaller): void`.
3. `src/tab/close.ts:36` calls `closeTabResources(tab, managers, openFiles)` synchronously, line 39 computes `const nextTabs = removeTabAt(tabs, index);` from the pre-close array, and line 45 calls `applyResult(nextTabs, nextActiveTab)`.
4. `src/tab/operations.ts:97` wires that `applyResult` to `port.tabs = tabs;`, so the outer write lands after every synchronous release.
5. `src/managers.ts:169` lists `'mcp'` in `MANAGER_TAB_RELEASE`, so `McpManager.closeTab` runs inside the walk.
6. `src/harness/delegation/run-service.ts:155` defines `discardCallerSession(caller: RunCaller): void`, and `src/harness/delegation/local-launch.ts:204` closes a stopped child through `this.managers.tab.closeTab(index)`, the nested walk.

## Existing functionality

1. `src/mcp/manager.ts:83` already documents ingress identity in a three-line comment, and `src/mcp/executor.ts:42` documents caller resolution the same way; the new comments match that style.
2. `src/mcp/manager-close.integration.test.ts` already closes a caller tab with an open child and asserts the child is gone and the run list is empty, so the ordering the comments describe is pinned without a new test.

## Implementation steps

1. In `src/mcp/manager.ts`, add a short comment above the `queueMicrotask` inside the `incarnation !== undefined` branch of `closeTab`: the discard is deferred until after the tab-close walk has written the post-close tab array, because cancelling a run closes its child tab and re-enters that walk, and the scoped-bearer delete and remote file-tool port release above stay synchronous.
2. In `src/mcp/executor.ts`, rewrite the `discardDelegationCaller` comment: the MCP manager captures the closing tab's incarnation during its per-tab release and passes it in, and the discard runs in a microtask after the tab is removed.
3. Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the MCP and tab close tests pass.

## Tests

Documentation-only change: both edits are comments, and no code behavior changes. No new tests. Verify by reading `src/mcp/manager.ts` and `src/mcp/executor.ts` and confirming each comment states the deferral, its re-entrancy reason, and which releases stay synchronous. The existing `src/mcp/manager-close.integration.test.ts` and the bearer, rename, and reused-label cases in `src/mcp/manager-http.test.ts` must keep passing untouched.

## Out of scope

- Any change to the discard, cancellation, or tab-close behavior itself.
- Reworking the comment into a shared constant or documentation page.
- User and developer documentation under `documentation/`, which `update-documentation.md` owns.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then read both comments: the `queueMicrotask` site must say the discard waits for the close walk's write and why, and `discardDelegationCaller` must say the incarnation is captured before removal and the call runs after it. A comment that still describes a synchronous call, or one that omits the re-entrancy reason, means the edit is incomplete.
