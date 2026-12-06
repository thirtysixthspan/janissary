# Mark every tab sharing a memory store id as memory ready

**Complexity: 3/10** — ~13 added production lines across 2 files, 5 requirements and 4 test scenarios (p=4.48).

## Goal

A memory store id can be shared by several tabs: a delegated child launched with its caller's id carries the same `memoryStoreId` as the caller. The `memory`/`store-ready` subscription in `src/controller/events.ts` marks only the first tab whose id matches, so every other tab sharing the store keeps the muted "Memory store has not been created yet." row for its whole life even though the store exists. Make readiness belong to the store id rather than to one tab: one event marks every matching tab, and a tab that starts on an already-ready store starts ready.

## Requirements

1. A `memory`/`store-ready` event naming a store id marks `memoryReady = true` on every tab whose `memoryStoreId` equals it, not just the first.
2. One matching event emits exactly one `state`/`dirty`; an event naming an id no tab carries emits nothing, as today.
3. When a launch assigns a tab's `memoryStoreId`, the tab starts `memoryReady` if an existing tab already carries that id and is ready, and starts not ready otherwise.
4. The memory store id stays server-side: no tab view carries `memoryStoreId` or `memoryReady`.
5. Launches that get no memory id (`--no-mcp`, `--offline`, `--no-memory`), resumed tabs, and remote tabs keep their current treatment.

## Design decisions

- Mark all matches inside one pass over `managers.tab.tabs` and emit once after the pass, so N matching tabs still produce one state broadcast (Requirement 2). Keep the early return when nothing matches rather than counting transitions: a matching event always broadcasts exactly as the single-tab case does today.
- Seed `memoryReady` in `spawnTab` from `this.managers.tab.tabs.some(...)` at the moment the id is assigned. The new tab is inserted into the tab list later in the method, so the lookup sees only pre-existing tabs and cannot match itself.
- Match on both the id and an already-true `memoryReady`, so a tab sharing an id whose store is absent stays absent instead of turning ready from a mere id match.
- Leave the remote path alone: `storeReady` in `src/remote/memory-tabs.ts` already resolves readiness by far-side process identity, and a remote tab gets no local id in `spawnTab`.

## Preserved behavior

1. A launch with `--no-memory` keeps MCP on, gets no memory id, and leaves `memory`/`memoryStoreId`/`memoryReady` unset. Pinned by `passes no memory id and leaves the tab flag unset with --no-memory, keeping MCP on`; the regression to avoid is minting an id or a ready flag when the caller opted out.
2. Each fresh local launch keeps getting a distinct id with `memoryReady` false, and the view never carries the id or the flag. Pinned by `retains a different memory store id on each fresh local launch and keeps it off the view`; the regression to avoid is reusing an id or leaking it to the client.
3. An event for a store id no tab carries changes no tab and broadcasts nothing. Pinned by `broadcasts no state for a store id no tab carries`; the regression to avoid is emitting on an empty match.
4. A single matching tab still becomes ready from one event and produces exactly one full state snapshot. Pinned by `marks the tab carrying the ready store id as memory ready` and `broadcasts exactly one full state snapshot when a store becomes ready`; the regression to avoid is dropping the single-tab case while generalizing to many.
5. A delegated launch with a supplied id and no pre-existing ready tab still records `memoryReady: false` on the tab and keeps it off the view. Pinned by `passes a delegated launch the supplied memory id and keeps it on the tab, off the view`; the regression to avoid is inheriting readiness from an unrelated tab.

## Assumptions

1. `src/harness/tab-spawn.ts:82` — `if (mcp.memory && !remote && options.resumePtyId === undefined && mcp.launch?.memory !== undefined) {` is the only place a spawn assigns a local `memoryStoreId`, and `this.managers.tab.insertTabInGroup(tab)` at line 89 runs after it.
2. `src/controller/events.ts:27` — `messageBus.on('memory', 'store-ready', ({ memory }) => {` is the local subscription that flips `memoryReady` from the bus.
3. `src/memory/with-store.ts:19` — `messageBus.emit('memory', { type: 'store-ready', memory });` fires once per memory action after its handle closes.
4. `src/tab/view.ts:256` — `function memoryFlag(tab: Tab, remoteConnectedOf?: (label: string) => boolean): string[]` projects readiness only into the metadata flag; the id and flag are never part of the view.

## Existing functionality

1. `src/remote/memory-tabs.ts:12` — `export function storeReady(managers: Managers, entry: RemoteEntry, frame: RemoteStoreReadyFrame): void` already sets readiness for the far-side owning tab; the local fix is its counterpart and can follow its id-then-ready shape without touching it.
2. `src/controller/events.ts:16` — `messageBus.on('state', 'dirty', ({ tab }) => {` shows the controller's existing subscription wiring and the `state`/`dirty` broadcast this fix reuses.

## Implementation steps

1. In `src/controller/events.ts`, replace the single `find` in the `memory`/`store-ready` handler with a pass over `managers.tab.tabs` that sets `memoryReady = true` on every candidate whose `memoryStoreId` equals the event's `memory`, tracking whether any matched, and emits one `messageBus.emit('state', { type: 'dirty' })` afterwards only when at least one did. No match returns without emitting. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/tab-spawn.ts` `spawnTab`, when the existing condition assigns `tab.memoryStoreId = mcp.launch.memory`, capture the id in a local and set `tab.memoryReady` from `this.managers.tab.tabs.some((existing) => existing.memoryStoreId === store && existing.memoryReady === true)` instead of the unconditional `false`. Every other branch is unchanged. Run `$janissary/scripts/run.mjs check-diff`.
3. In `src/controller/events.test.ts`, add a case beside the `READY_STORE` ones: a third harness tab carrying `READY_STORE` is pushed onto `managers.tab.tabs`, one `store-ready` event for `READY_STORE` marks both sharing tabs ready and calls `sinks.emitState` exactly once. Keep the unknown-store case asserting nothing changes. Run `$janissary/scripts/run.mjs check-diff`.
4. In `src/harness/tab-spawn.test.ts`, inside `HarnessTabSpawn background launch`, add two cases using `openBackground`: a caller tab already carrying the supplied id at `memoryReady: true` makes the child start `memoryReady: true`; a caller tab carrying a different id at `memoryReady: true` leaves the child at `memoryReady: false`. Run `$janissary/scripts/run.mjs check-diff`.
5. Update `product/specs/harness.md` §Memory store id with one sentence stating that readiness follows the store id, so every tab sharing it reports the store ready and a tab that starts on an already-ready store starts ready too. No help page describes a command, flag, or binding this changes, so `help/` stays untouched.

## Tests

- `src/controller/events.test.ts` (Requirements 1–2): two tabs sharing `READY_STORE` both become ready from one event with one emit; the existing unknown-store case still asserts no tab changes and no emit; the existing single-tab and one-snapshot cases still pin the one-tab path.
- `src/harness/tab-spawn.test.ts` (Requirement 3): a delegated child sharing a ready store starts ready; a child whose store id matches no ready tab starts not ready. The existing memory tests pin Requirements 4–5.

## Out of scope

- The remote store-ready path and its per-process readiness.
- Reworking `openMemoryFor` or the metadata row's rendering.
- Any user or developer documentation tree change; that work belongs to `update-documentation.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes. Then run the two focused files with `npx vitest run src/controller/events.test.ts src/harness/tab-spawn.test.ts`: the new two-tab case must fail against the pre-fix `find` (only the first tab ready) and pass after, and the new inheritance case must fail against the unconditional `memoryReady = false` and pass after. A live harness launch is not reproduced here: it needs a running harness with MCP memory plus a delegated child, which this environment does not drive; the subscription and spawn tests exercise the exact handlers instead.
