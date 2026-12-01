# Cover the failed-removal path's WAL, main-file, cross-store, and retry cases in the memory reaper tests

**Complexity: 1/10** — 0 production lines and files, 4 requirements, 4 scenarios, all test-only (p=3.31)

## Goal

The memory-store reaper's failed-removal path is pinned by one test, a rejected shared-memory removal of one store. The state-directory spec promises more than that: a failed removal ends only that store's sweep, the database is never removed while its WAL remains, and a later launch retries what a failed sweep left behind. This plan adds the four missing test cases so a refactor that moves the per-store catch out of the sweep loop, or that caches the stores already swept, fails a test instead of passing silently. The change is tests only. Production behavior of `reapMemoryStores` stays as it is.

## Requirements

1. When the removal of an old store's WAL file is rejected, the sweep removes nothing else of that store: the recorded removal order is the WAL path alone, all three files of the store remain, and `reapMemoryStores` resolves. Source: `product/specs/state-directory.md`, "a failed removal ends that store's sweep".
2. When the removal of an old store's main database file is rejected, the WAL and shared-memory files were already removed, and the main file remains. The recorded removal order is the WAL path, the shared-memory path, then the main path. Source: `product/specs/state-directory.md`, "removed one at a time in a fixed order that stops at the first failed removal".
3. When one store's removal is rejected, a second old store in the same directory is still removed entirely, with all of its files gone. Source: `product/specs/state-directory.md`, "a failed removal ends that store's sweep" scoped to one store.
4. After a rejected removal, a later call to `reapMemoryStores` with removals no longer failing removes the remaining files of that store. Source: `product/specs/state-directory.md`, "a later launch retries what remains".

## Design decisions

- Tests only. Four cases are appended inside the existing `describe('reapMemoryStores')` block of `src/memory/directory.test.ts`. The existing cases in that block are not edited.
- Failure is simulated with the existing `removals.rejectPath` hook of the mocked `rm`, not a real permission failure. This follows the file's established mock. See Assumption 3.
- The cross-store case makes the store whose shared-memory removal is rejected the one whose id sorts first (`OTHER_ID`, `0a1b...`), because `reapMemoryStores` visits stores in `readdirSync` order, which the test does not control. On a name-sorted listing the case discriminates a per-store catch moved outside the loop; on an unsorted listing it still passes but does not discriminate. The test comment says so. See Assumption 2.
- The retry case simulates a later launch by calling `reapMemoryStores` a second time after clearing `removals.rejectPath`, because the module has no launch concept of its own.
- If any of the four cases fails against `reapStore` as it stands, production code is not changed. The run stops and reports the failing case as a blocker, since the spec guarantee would then be broken and the fix needs a decision rather than a test edit.

## Preserved behavior

1. An old store's files are removed in the order WAL, then shared-memory, then main. Negative assertion: the main database file is never removed before the WAL or shared-memory file. Pinned by the existing test `removes the WAL, then the shared-memory, then the main file of a store older than the window`.
2. A failed shared-memory removal ends that store's sweep. Negative assertion: the main database file is not removed while the shared-memory file remains. Pinned by the existing test `stops a store at a failed shared-memory removal and keeps its database and shared-memory files`.
3. A store whose WAL is recent is kept whole. Negative assertion: none of its files is removed, even when its main database file is older than the window. Pinned by the existing test `keeps all three files of a store whose database is older than the window while its WAL is recent`.

## Assumptions

1. `reapStore` in `src/memory/directory.ts:87-97` removes files in the `STORE_FILE_EXTENSIONS` order (`"for (const extension of STORE_FILE_EXTENSIONS)"` at line 90), and its `try`/`catch` at lines 88-96 leaves a failed store in place for the next sweep.
2. `reapMemoryStores` in `src/memory/directory.ts:100-105` iterates `groupStoreFiles().values()`, whose order follows `readdirSync(memoryDirectory, { withFileTypes: true })` at `src/memory/directory.ts:62`. The order is the operating system's, not sorted by this module.
3. In `src/memory/directory.test.ts:14-25`, the mocked `rm` pushes each target onto `removals.order` and throws `EPERM` when the target equals `removals.rejectPath`.
4. In `src/memory/directory.test.ts:118-121`, the `describe('reapMemoryStores')` `beforeEach` resets `removals.order` and `removals.rejectPath` before each case.
5. `product/specs/state-directory.md` (the paragraph on memory store files) states the fixed order, the stop at the first failed removal, the judging of a store as one unit, and that "a later launch retries what remains".

## Existing functionality

1. `makeFile(relative, mtimeMs)` at `src/memory/directory.test.ts:43`, "`const target = path.join(root, relative)`", writes a file and sets its modification time.
2. `loadDirectory()` at `src/memory/directory.test.ts:38`, "`vi.resetModules()`", loads a fresh directory module with its unset state.
3. `removals.rejectPath` at `src/memory/directory.test.ts:12`, "`rejectPath: undefined as string | undefined`", selects the single removal that fails.
4. The shared constants `ID`, `OTHER_ID`, `DAY_MS`, and `LAUNCHED_AT` at `src/memory/directory.test.ts:7-10`, and the `memoryDir`, `tenDaysOld`, and `oneDayOld` values at `src/memory/directory.test.ts:114-116`.

## Implementation steps

1. Append the four cases inside the existing `describe('reapMemoryStores')` block of `src/memory/directory.test.ts`, after the last current case that ends at line 216 and before the block's closing `});`. Lines 113 through 216 stay byte-for-byte unchanged. No production file changes. Run `$janissary/scripts/run.mjs check-diff` after this step; every case must pass against `reapStore` as it stands. If one fails, do not edit `src/memory/directory.ts`; report the failing case as a blocker.

## User interface

None. The change adds tests only and no user-visible behavior.

## Tests

All four cases are in `src/memory/directory.test.ts`, inside `describe('reapMemoryStores')`, and use the existing helpers listed under Existing functionality.

- `rejected WAL removal leaves all three files of the store and resolves` covers Requirement 1. It sets `removals.rejectPath` to the old store's WAL path, calls `reapMemoryStores(LAUNCHED_AT, 7)`, and expects it to resolve to `undefined`, `removals.order` to equal `[wal]`, and all three files to exist.
- `rejected main-file removal keeps only the main file after the WAL and shared-memory are removed` covers Requirement 2. It rejects the old store's main path, expects `removals.order` to equal `[wal, shm, main]`, expects the WAL and shared-memory files to be gone, and expects the main file to exist.
- `a rejected removal in one store still removes a second old store in the same directory` covers Requirement 3. The store whose shared-memory removal is rejected uses `OTHER_ID`, which sorts first; a second store with `ID` has all three files old. The comment above the case states that it discriminates only when the failing store is listed first, which the name-sorted listing does here. After the call, every file of the second store is gone.
- `a later sweep after a rejected shared-memory removal removes the remaining files` covers Requirement 4. It rejects the shared-memory path of an old store, calls `reapMemoryStores`, asserts the shared-memory and main files remain, clears `removals.rejectPath`, calls `reapMemoryStores` again, and asserts every file of that store is gone.

## Out of scope

- Any change to `src/memory/directory.ts`, including `STORE_FILE_EXTENSIONS`, `reapStore`, and the `reapMemoryStores` signature.
- A real filesystem permission failure. The mock approximates one, as the existing cases do.
- Making the cross-store case independent of directory listing order.
- Edits to `product/specs/state-directory.md`; it already states the behavior these tests pin.
- Edits to `documentation/`, `help/`, and any other pull-request backlog entry.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes with all four new cases and the existing cases green.
2. Reading check: open `src/memory/directory.test.ts` and confirm the four new cases sit inside `describe('reapMemoryStores')` after the case `removes one store entirely and keeps a second store in the same directory whose WAL is recent`. Then run `git diff` and confirm the only hunk is an addition after that case, with no removed or changed line in lines 113 through 216, and that no file under `src/` other than `src/memory/directory.test.ts` changed. A failure looks like any modified existing case, any change to `src/memory/directory.ts`, or a new case placed outside the `describe` block.
