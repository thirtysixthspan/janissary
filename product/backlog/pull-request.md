<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle a refused memory open for every tab sharing the store id, not just the requesting one.

Existing Issue: Readiness is now set for every tab sharing a store id, but `openMemoryFor` in `src/controller/memory.ts` still clears `memoryReady` only on the tab whose open was refused, so sibling tabs keep the green ready flag for a store file that is gone. Severity: 4/10

Existing Risk: 3/10 - A user, or a delegated child that inherits the flag at spawn, trusts a stale ready state and meets an avoidable `No memory store` error on each sibling tab in turn.

Proposal Risk: 1/10 - Every sharing tab clears together and the existing store-ready event re-marks them once a later memory action recreates the store, so only the window before that action stays misleading.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "clear shared memory readiness on every tab when an open is refused". In `src/controller/memory.ts`, `openMemoryFor` resolves the requesting tab and, when `memoryOpenTarget` returns an error, sets `memoryReady = false` on that tab alone before notifying. Clear it on every tab in `managers.tab.tabs` whose `memoryStoreId` equals the requesting tab's id, then emit one `state`/`dirty`; keep the notification text and the no-SQL-tab behavior unchanged. This matches the readiness rule the same change adds to `product/specs/harness.md` §Memory store id and closes the stale flag that the new spawn-time inheritance in `src/harness/tab-spawn.ts` would otherwise copy into a child launched from a sibling. Add cases to `src/controller/memory.test.ts`: two tabs sharing one store id where a refused open clears both, and a tab with a different id that keeps its flag. The existing `notifies a missing store, clears readiness, and opens no sql tab` test pins the single-tab path and must keep passing unchanged. If the clear path is deliberately out of scope, qualify the new spec sentence instead so it does not claim per-store readiness for a state that is cleared per tab.
