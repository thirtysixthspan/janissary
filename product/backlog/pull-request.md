<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Defer the caller-session discard out of the tab-close walk so closing a caller tab cannot resurrect its delegated child tabs in a permanently closing state.

Existing Issue: Closing a caller tab discards its run session inside the tab-close walk, and the child tabs that cancellation closes are removed through a nested walk whose result the outer walk overwrites from its own pre-close array snapshot, so the child tab comes back with `runtime.closing` already set and can never be closed again. Severity: 6/10

Existing Risk: 6/10 - A user who closes a harness tab while a delegated child is running is left with a zombie child tab whose PTY and runtime were already released, unclosable without restarting, and the same overwrite can restore the wrong focus or tab state.

Proposal Risk: 2/10 - The child still closes one microtask later and the run is still discarded; the remaining exposure is that another synchronous side effect added to the close walk could reintroduce the same reentrancy, which a regression test would catch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "defer the caller-session discard out of the tab-close walk". In `src/mcp/manager.ts`, `McpManager.closeTab` should keep deleting the scoped bearer and releasing the remote file-tool port synchronously, but capture the closing tab's incarnation and run `discardDelegationCaller(this.managers, { label, incarnation })` in a `queueMicrotask` so `RunService.discardCallerSession` in `src/mcp/executor.ts` cannot drive `RunLaunchOutcome.stopTab` in `src/harness/delegation/local-launch.ts` to close child tabs while `closeTabOp` in `src/tab/close.ts` is still walking the parent tab's releases; the outer walk's later `removeTabAt` then cannot overwrite the nested close's `port.tabs` write with an array that still contains the child. Add a colocated regression test beside the existing close tests in `src/mcp/manager-http.test.ts` (or a tab-close integration test) that registers a scope, launches a delegated run whose child tab is open, closes the caller tab, flushes the microtask, and asserts the child tab is gone from `managers.tab.tabs` and the run record is discarded; the existing rename, reused-label, and revoked-bearer tests must keep passing.
