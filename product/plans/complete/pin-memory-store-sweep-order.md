# Pin the reaper's name-order store sweep

**Complexity: 1/10** — 0 production lines and files, 4 requirements, 1 scenario (p=2.97); the change is one test case and a test-only mock.

## Goal

The memory reaper visits stores in ascending file-name order, but no test fails when that sort is removed. A later refactor could drop the sort, or go back to whatever order the host's directory listing gives, and the suite would stay green while the sweep order changed. This plan adds one test that presents the directory listing in reverse name order and asserts that the sweep still removes the lower-named store first. The sort then stays pinned on every host, and the cross-store case stops depending on how the filesystem happens to list files.

## Requirements

1. The reaper sweeps stores in ascending file-name order, not in the order the directory lists them, as the existing comment in `src/memory/directory.test.ts` states: "Stores are swept in name order".
2. When the directory listing is in reverse name order and two old stores are present, the reaper removes every file of the store whose id sorts first before any file of the other store.
3. Within one store, the removal order is WAL, then shared-memory, then the main database file.
4. The reversed listing applies only to the new case. Every other case reads the real directory listing.

## Design decisions

- The reversal lives in a test-only mock of `node:fs` `readdirSync`, driven by a flag on the hoisted `removals` record, so `src/memory/directory.ts` does not change. The mock reverses by sorting on name, not by reversing whatever order the host returned, so the test does not depend on the host's listing order (see Assumptions 3 and 4).
- The flag is reset in the `beforeEach` of `describe('reapMemoryStores')`, not only at the end of the new case, so a failed assertion cannot leak the reversed listing into later cases.
- The new case keeps the existing `removals` channel and the `makeFile` and `loadDirectory` helpers, so it reads like its neighbors.

## Preserved behavior

1. The reaper removes a store's WAL, then its shared-memory file, then its main file. Negative: the main file is never removed before the WAL, and no file is removed after a failed removal in the same store. Test: `removes the WAL, then the shared-memory, then the main file of a store older than the window`.
2. A rejected removal in one store does not stop the sweep of another old store in the same directory. Negative: a failed removal never leaves a second old store in place. Test: `a rejected removal in one store still removes a second old store in the same directory`.

## Assumptions

1. `src/memory/directory.ts:66` sets the store order with `const byName = entries.toSorted((a, b) => a.name.localeCompare(b.name));`, and `reapMemoryStores` at `src/memory/directory.ts:101` walks `groupStoreFiles().values()` in insertion order.
2. `src/memory/directory.test.ts:12` declares `const removals = vi.hoisted(() => ({ order: [] as string[], rejectPath: undefined as string | undefined }));`, which is the channel the existing cases use to observe removal order.
3. The store id `ID` (`3f2a9c1e-...`) sorts after `OTHER_ID` (`0a1b2c3d-...`) by file name, because `'0'` is less than `'3'`. The comment at `src/memory/directory.test.ts:251` says the same thing.
4. Node's `readdirSync` returns entries in an order that depends on the filesystem, so a test that relies on that order is not portable. The mock therefore reverses by name, which is the same key the sort uses.

## Existing functionality

1. The `vi.mock` pattern that spreads an `importOriginal` module and overrides one function: `src/memory/directory.test.ts:14`, `vi.mock('node:fs/promises', async (importOriginal) => {`.
2. The hoisted `removals` record with its `order` and `rejectPath` fields: `src/memory/directory.test.ts:12`, `const removals = vi.hoisted(`.
3. The per-case reset in `describe('reapMemoryStores')`: `src/memory/directory.test.ts:118`, `beforeEach(() => {` with `removals.order = [];`.
4. The `makeFile` helper that writes a file with a chosen mtime: `src/memory/directory.test.ts:43`, `function makeFile(relative: string, mtimeMs: number = LAUNCHED_AT)`.
5. The `loadDirectory` helper that resets modules and imports a fresh `./directory.js`: `src/memory/directory.test.ts:38`, `function loadDirectory()`.

## Implementation steps

This change touches one file, `src/memory/directory.test.ts`, and no production code. Add a `node:fs` mock beside the existing `node:fs/promises` mock. It spreads the original module and replaces `readdirSync` with a wrapper that returns the real listing unchanged unless `removals.reverseListing` is true, in which case it returns the entries sorted in descending name order. Add `reverseListing: false` to the hoisted `removals` record and reset it in the `reapMemoryStores` `beforeEach`. Then add the new case to `describe('reapMemoryStores')`, after the existing name-order case. The case sets the flag, creates the three files of `OTHER_ID` and the three files of `ID`, all old, runs `reapMemoryStores(LAUNCHED_AT, 7)`, and expects the removal order to be `OTHER_ID`'s WAL, shared-memory, and main files followed by `ID`'s. The production sort in `groupStoreFiles` is the behavior under test, so it stays as it is. Run `$janissary/scripts/run.mjs check-diff` after the change and before committing. The file should stay under the 200-line `max-lines` limit, counting code lines only; if it would not, extract the reverse-listing mock into a small helper module beside the test rather than compacting the file.

## UI design

None. The change adds no user-visible surface.

## Tests

- One new case in `describe('reapMemoryStores')` of `src/memory/directory.test.ts`, covering Requirements 1 to 3. It fails if the `toSorted` call in `groupStoreFiles` is removed, because the reversed listing then reaches `ID` first.
- No existing case changes its expectations, covering Requirement 4 and the Preserved behavior entries.
- No new production-code test, because no production code changes.

## Out of scope

- Any change to `src/memory/directory.ts`, including the sort, `reapStore`, `reapMemoryStores`, and `STORE_FILE_EXTENSIONS`.
- The existing `expect(removals.order).toContain(failingShm)` assertion in the rejected-removal case, which stays as it is.
- Specs. `product/specs/state-directory.md` already states that the WAL, then shared-memory, then database order is fixed and that a failed removal ends the sweep, and this change adds no behavior. The store order across stores is an internal detail and is not in the spec.
- Help pages and user or developer documentation.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes. Then perform the mutation check: temporarily replace the `toSorted` line in `groupStoreFiles` in `src/memory/directory.ts` with `const byName = entries;`, run `npx vitest run --project server src/memory/directory.test.ts`, and confirm that the new case fails with a removal order that starts with `ID`'s files. Restore `src/memory/directory.ts` with `git checkout -- src/memory/directory.ts`, then confirm that `git diff -- src/memory/directory.ts` prints nothing. The same run with the sort in place must pass, and the failure with the sort removed is what shows the new case pins the order.
