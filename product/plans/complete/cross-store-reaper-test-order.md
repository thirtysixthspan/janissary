# Make the cross-store reaper test independent of directory listing order

**Complexity: 1/10** — ~1 added production line, 1 file, 3 requirements, 2 scenarios (p=3.41)

## Goal

The cross-store failed-removal case in `reapMemoryStores` tests that a rejected removal in one memory store does not stop the sweep of a later store. Today it only discriminates when `readdirSync` happens to list the failing store first, because `groupStoreFiles` builds the sweep order from the directory's listing order, which Node does not document as sorted. This plan fixes the store sweep order to name order so the case proves the same thing on every host, and so a refactor that moves the per-store catch out of the sweep loop fails the suite everywhere.

## Requirements

1. `reapMemoryStores` sweeps the stores in the memory directory in a fixed order, the ascending order of their store ids, regardless of the order `readdirSync` returns entries.
2. The within-store removal order is unchanged: the WAL file, then the shared-memory file, then the database file, as `STORE_FILE_EXTENSIONS` already fixes it.
3. The cross-store failed-removal case fails if the failing store is not reached, and it fails when a rejected removal in the first store stops the sweep of the second store.

## Design decisions

1. Sort the directory entries by name inside `groupStoreFiles`, before they are grouped. Because every store id has the same length and character set, sorting entry names groups each store's files together and orders the stores by id. `Map` preserves that insertion order, so the sweep follows it.
2. Leave `listMemoryStoreFiles` alone. It returns paths for a different caller and has no ordering requirement in this change.
3. Keep the per-store catch in `reapStore` where it is. The test must detect its removal from the loop, not be satisfied by moving it.
4. Use a comparison that is a total order on names, so the sort is deterministic on every host.

## Preserved behavior

- Which files are removed and which are kept for every store, at every launch, is unchanged.
- A store whose WAL removal fails keeps all three files, and a store whose main-file removal fails keeps only the main file, as the existing cases already require.
- The signature of `reapMemoryStores` and the `STORE_FILE_EXTENSIONS` constant are unchanged.
- Store sweep order is not user-visible and is not part of any spec.

## Assumptions

1. Store file names are `<uuid>.sqlite`, `<uuid>.sqlite-wal`, and `<uuid>.sqlite-shm`, so all names for one store share the id as a prefix and the id is a fixed-length string, which makes name order the same as id order for stores.
2. `readdirSync` returns a fresh array, so sorting it in place does not alter any other caller's data.
3. The test file's `OTHER_ID` (`0a1b…`) sorts before `ID` (`3f2a…`), so the failing store is swept first after the change.

## Existing functionality

- `src/memory/directory.ts` `groupStoreFiles` iterates the raw `readdirSync` result, keys files by store id, and returns a `Map` whose iteration order is first-seen order of each id.
- `reapMemoryStores` iterates that map and calls `reapStore` per store. `reapStore` holds the per-store `try`/`catch` that leaves a failed store for a later sweep.
- `src/memory/directory.test.ts` mocks `node:fs/promises` `rm` to record each target and to reject one path. The `describe('reapMemoryStores')` block holds the within-store order cases and the cross-store cases.
- The case "a rejected removal in one store still removes a second old store in the same directory" carries a comment that says it discriminates only when the failing store is listed first.

## Implementation steps

1. In `src/memory/directory.ts`, change `groupStoreFiles` so it iterates the `readdirSync` entries sorted by name, using a copy of the array and a comparison over `name`. No other line of the function changes. Run `$janissary/scripts/run.mjs check-diff` after this step.
2. In `src/memory/directory.test.ts`, in the case named "a rejected removal in one store still removes a second old store in the same directory", replace the comment with one sentence stating that stores are swept in name order, so `OTHER_ID` is always reached first. Add one assertion that `removals.order` contains the failing shared-memory path, placed before the existing loop over `second`. Run `$janissary/scripts/run.mjs check-diff` after this step.
3. Make no change to `src/memory/directory.ts` comments. The module header already says removal happens in a fixed order, which stays accurate, and `reapStore` describes file order only.
4. Make no change to any spec, help page, or documentation tree.

## UI design

No user interface changes. The memory store reaper runs at launch with no visible output.

## Tests

All in `src/memory/directory.test.ts`, inside `describe('reapMemoryStores')`.

- The cross-store failed-removal case, which now states its order by name and asserts that the failing store's shared-memory path appears in the removal order. It covers Requirement 3.
- No new test cases. The within-store order cases and existence-only cases already cover Requirement 2, and they are left untouched.

The existing suite is run with `check-diff`, which runs the server tests for the changed `src/` files.

## Out of scope

- Changing `listMemoryStoreFiles` or its tests.
- Changing the per-store catch in `reapStore` or any other reaper.
- Changing `STORE_FILE_EXTENSIONS` or the within-store file order.
- Any spec, help, or documentation change.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must pass.
2. Reading-based check: open `src/memory/directory.ts` and confirm that `groupStoreFiles` iterates a name-sorted copy of the `readdirSync` entries, and that `reapStore` still holds its own `try`/`catch`. Then open `src/memory/directory.test.ts` and confirm that the cross-store case asserts `removals.order` contains the failing shared-memory path, and that its comment states name order. A reader should find that moving the `try`/`catch` from `reapStore` to around the loop in `reapMemoryStores` would make the second store's files survive, so the case would fail. If the sort line is missing, the case's comment would be false on hosts that list `ID` first, which is the defect this plan removes.
