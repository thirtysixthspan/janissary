<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle a memory store id shared by several tabs so each tab's Memory row reports the store ready.

Existing Issue: The `store-ready` subscription in `src/controller/events.ts` marks only the first tab whose `memoryStoreId` matches the event, so a delegated child launched with its caller's store id keeps the muted "Memory store has not been created yet." row after the shared store exists. Severity: 3/10

Existing Risk: 3/10 - The child's Memory flag stays inert for its whole life, hiding a store that is really there and making the shared-id feature look broken from that tab.

Proposal Risk: 1/10 - Every matching tab is marked from one event, so the only residual gap is a tab created after the last memory action, which the spawn-time inheritance step below covers.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "mark every tab sharing a memory store ready". In `src/controller/events.ts` the `memory`/`store-ready` subscription currently does `managers.tab.tabs.find((candidate) => candidate.memoryStoreId === memory)` and sets `memoryReady` on that one tab. Update every matching tab instead: iterate `managers.tab.tabs`, set `memoryReady = true` where the id matches, and emit one `state`/`dirty` when at least one changed, preserving the no-match early return. In `src/harness/tab-spawn.ts`, when a launch sets `tab.memoryStoreId`, initialize `memoryReady` from an existing tab with the same id that is already ready, so a child sharing a live store starts correct. Extend `src/controller/events.test.ts` (the existing `READY_STORE` cases) with two tabs sharing one store id and assert one event readies both, and keep the unknown-store assertion that nothing changes. `product/specs/harness.md` §Memory store id already promises the row turns ready after a valid action, so no spec change is needed here.
