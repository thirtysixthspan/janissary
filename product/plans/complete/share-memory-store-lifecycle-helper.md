# Share one open-run-close helper across the memory record actions

**Complexity: 3/10** — ~15 added lines in 1 file, 6 requirements, 4 pinned scenarios (p=4.46)

`src/memory/actions.ts` repeats the same sequence in `recordMemory`, `getMemory`, `updateMemory`, and `removeMemory`: open the store, run the work in a transaction inside a `try`, and close the store in the `finally`. Only the write flag and the work differ. The lifecycle rule lives in four copies and the search action planned next would add a fifth.

## Goal

The store lifecycle is written once. Every record action calls one private helper that opens the store, runs its work in a transaction with the action's write flag, and always closes the store, so a later action cannot forget the close or pass the wrong lock mode in its own copy.

## Requirements

1. A private helper in `src/memory/actions.ts` opens the store named by the request before entering a `try`, so a failed open leaves no handle to close.
2. The helper runs the supplied work through `runInTransaction` with the supplied write flag.
3. The helper closes the store in a `finally`, whether the work returns or throws.
4. `recordMemory`, `updateMemory`, and `removeMemory` run their work with the write flag true.
5. `getMemory` runs its work with the write flag false.
6. Every returned value and error text of the four actions stays exactly as it is.

## Design decisions

- The helper is generic over the work's return type and hands the open handle to the work, so each action keeps its existing body.
- The helper stays private to `src/memory/actions.ts`; `src/memory/store.ts` and `src/memory/records.ts` are not changed.

## Preserved behavior

1. An update holds the write lock from its read to its write; a second writer must not slip in between. Pinned by the update lock test in `src/memory/actions.test.ts`.
2. A failure in the work rolls back and leaves no `-wal` or `-shm` file behind; the store must not stay open after the action. Pinned by the rollback test in `src/memory/actions.test.ts`.
3. Each action returns the same JSON text and the same not-found text as before; no result text may change. Pinned by the record, get, update, and remove output tests in `src/memory/actions.test.ts`.

## Assumptions

1. `openMemoryStore(id)` returns a handle and `closeMemoryStore(handle)` closes it. Anchored at `src/memory/store.ts:66` `openMemoryStore` and `src/memory/store.ts:87` `closeMemoryStore`.
2. `runInTransaction(handle, write, work)` returns the work's value. Anchored at `src/memory/store.ts:15` `runInTransaction`.

## Existing functionality

1. The store lifecycle functions in `src/memory/store.ts:15`, `:66`, `:87`.
2. The action tests in `src/memory/actions.test.ts` already pin every action's output, the update lock, and the rollback.

## Implementation steps

In `src/memory/actions.ts`, add the private helper beside the result helpers and rewrite the four actions to call it with their write flag and existing work body. Remove the now-unused direct imports of `openMemoryStore`, `closeMemoryStore`, and `runInTransaction` from the actions' own bodies only where the helper replaces them. The file stays under the 200-line limit. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

None. No user interface changes.

## Tests

This is a behavior-preserving refactor. The existing tests in `src/memory/actions.test.ts` cover requirements 1 through 6 through each action's output, the update lock, and the rollback, and must pass unchanged. No new tests are added because no behavior changes.

## Out of scope

Reporting a close failure after a committed write, the search action, and any change to `store.ts` or `records.ts`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `src/memory/actions.ts` and confirm that `openMemoryStore`, `runInTransaction`, and `closeMemoryStore` each appear once, inside the helper, and that the four actions contain no `try` or `finally`. A copy of the lifecycle left in any action would show the change was not made correctly.
