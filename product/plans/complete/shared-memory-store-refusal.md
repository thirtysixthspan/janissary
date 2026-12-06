# Clear memory readiness on every tab sharing a refused store

**Complexity: 2/10** — 6 requirements and 2 test scenarios over ~4 added lines in 1 file (p=4.00).

## Goal

Memory readiness belongs to the store id: a delegated child launched with its caller's id shares the caller's store and inherits its readiness. The ready path was made per-store, but the refusal path in `openMemoryFor` still clears `memoryReady` only on the tab whose open was refused, so sibling tabs keep the green ready flag for a store file that is gone and meet an avoidable `No memory store` error one tab at a time. Make the refusal path match the readiness rule: when an open is refused, every tab carrying that store id returns to the absent state together.

## Requirements

1. When `openMemoryFor` is refused because the store file is gone (`memoryOpenTarget` returns an error), every tab in `managers.tab.tabs` whose `memoryStoreId` equals the requesting tab's id gets `memoryReady = false`, not only the requesting tab.
2. One refusal emits exactly one `state`/`dirty`.
3. The refusal's notification stays `notify(managers, 'manual', label, target.error)` with the same text and the same requesting label.
4. A refusal opens no SQL tab: `executeCommand` is not called.
5. A tab carrying a different store id keeps its readiness through the refusal.
6. The remote path (`openRemote`) and the SQL-disabled refusal keep their current behavior.

## Design decisions

- Capture `tab.memoryStoreId` in a local `store` before the loop. The earlier guard already proves it is defined, and the local keeps the comparison simple inside the loop.
- Walk `managers.tab.tabs` rather than a second lookup map: the tab list is the same collection the `memory`/`store-ready` subscription in `src/controller/events.ts` walks, so both directions of readiness use one source.
- Keep the single unconditional `messageBus.emit('state', { type: 'dirty' })` in the error branch, matching today's one-emit-per-refusal behavior. The fix widens who is cleared, not when the broadcast happens.
- Leave `notify` and the early `return` in place after the clear and emit, so the no-SQL-tab behavior is unchanged.

## Preserved behavior

1. A single-tab refusal still clears that tab, emits one dirty, notifies with the store error, and opens no SQL tab. Pinned by `notifies a missing store, clears readiness, and opens no sql tab`; the regression to avoid is dropping the notification or the no-open path while widening the clear.
2. A disabled SQL command still refuses before the store is resolved. Pinned by `leaves the sql command's own refusal win over resolving the store`; the regression to avoid is resolving or opening a store when the command itself is refused.
3. A label naming no tab, or a tab with no store id, still no-ops. Pinned by `no-ops for a label that names no harness or no harness with a local store`; the regression to avoid is reading a store id that is not there.
4. A successful open still resolves the requesting tab's own store and opens it at that tab's index. Pinned by `resolves the requesting tab's own store and opens it through the sql command` and `opens each harness's own store at its own tab index`; the regression to avoid is clearing or redirecting a tab whose store exists.

## Assumptions

1. `src/controller/memory.ts:23` — `if (tab?.memoryStoreId === undefined) return;` proves the requesting tab and its store id exist before the refusal branch, so the loop can compare against it directly.
2. `src/controller/memory.ts:31-35` — the error branch currently sets `tab.memoryReady = false`, emits one `state`/`dirty`, notifies, and returns; every other line of the function is outside the change.
3. `src/controller/events.ts:27-35` — the `memory`/`store-ready` subscription sets `memoryReady = true` on every tab whose `memoryStoreId` matches, which is the ready-side rule the refusal side must mirror.
4. `src/controller/memory.test.ts:16-31` — the `fixture()` tabs are `store-1` at index 0, `store-2` at index 1, and no store at index 2; a fourth tab appended to the list leaves those indexes and the existing expectations untouched.

## Existing functionality

1. `src/controller/events.ts:27` — `messageBus.on('memory', 'store-ready', ({ memory }) => {` already marks every sharing tab ready in one pass; the refusal fix is its inverse and can follow the same loop shape.
2. `src/remote/memory-tabs.ts:28` — `restoreReadiness` already treats readiness as a property of the far-side store record rather than one tab, so the local refusal path is the remaining per-tab exception.

## Implementation steps

1. In `src/controller/memory.ts`, inside the `'error' in target` branch, capture `const store = tab.memoryStoreId;`, replace the single `tab.memoryReady = false` with a pass over `managers.tab.tabs` that clears `memoryReady` on every candidate whose `memoryStoreId === store`, and keep the existing single `messageBus.emit('state', { type: 'dirty' })`, `notify(...)`, and `return`. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/controller/memory.test.ts`, append a fourth fixture tab sharing `store-1` and add two cases beside the existing refusal test: with the requesting tab and its sibling ready and a different-store tab ready, a refused open for the requesting tab clears both sharing tabs, keeps the different-store tab ready, emits one dirty, notifies once, and opens no SQL tab; a second case pins the different-store tab's flag directly. Keep `notifies a missing store, clears readiness, and opens no sql tab` unchanged. Run `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/harness.md` §Memory store id, qualify the refusal sentence so it states that a store whose file is gone returns to the absent state on every tab sharing it when an open attempt is refused. No help page describes a command, flag, or binding this changes, so `help/` stays untouched. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/controller/memory.test.ts` (Requirements 1–5): a refused open with two tabs sharing `store-1` clears both and leaves the `store-2` tab ready, with one dirty emit, one notify, and no SQL command; the existing single-tab refusal test still pins the one-tab path unchanged.

## Out of scope

- The remote store-ready path in `src/remote/memory-tabs.ts`.
- The metadata row's rendering in `src/tab/view.ts`.
- Any user or developer documentation tree change; that work belongs to `update-documentation.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes. Then run `npx vitest run src/controller/memory.test.ts`: the new shared-store case must fail against the pre-fix single-tab clear (the sibling stays ready) and pass after, and the existing single-tab refusal case must pass both before and after. A live harness with a delegated child is not reproduced here; the controller test drives the exact refusal handler.
