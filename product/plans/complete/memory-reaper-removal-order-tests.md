# Cover the memory store reaper's removal order and failed-removal stop with tests

**Complexity: 2/10** — 0 production lines, 0 production files, 6 requirements, 3 scenarios (test-only change; p=3.46)

## Goal

The memory store reaper in `src/memory/directory.ts` removes a store's WAL file, then its shared-memory file, then its main database file, and it stops the store's sweep at the first failed removal. That order and that stop keep a store's database from outliving its WAL, the state the original defect left behind. No current test pins either rule, and every existing reaper case exercises a single store. This plan adds three tests that pin the order, the stop-on-failure rule, and the isolation of two stores that share one directory, so a later refactor that reorders the removals, parallelizes them, or drops the failure catch fails a test. Production behavior does not change.

## Requirements

1. When every file of a store is last modified before the retention window, the reaper removes the store's `-wal` file before its `-shm` file, and its `-shm` file before its main `.sqlite` file.
2. When removing a store's `-shm` file fails, the reaper does not attempt to remove that store's main `.sqlite` file.
3. When removing a store's `-shm` file fails, the reaping call resolves without throwing.
4. When removing a store's `-shm` file fails, the store's `-wal` file, removed before the failure, stays removed, and its `-shm` and `.sqlite` files stay on disk.
5. In a directory holding two stores, a store whose three files are all last modified before the window is removed entirely.
6. In the same directory, a second store whose `.sqlite` is last modified before the window and whose `-wal` is last modified one day before launch keeps all of its files.

## Design decisions

- The change is tests only. `reapStore`, `reapMemoryStores`, and `STORE_FILE_EXTENSIONS` are not edited, since the stated order already holds in the current code (see Assumptions).
- A failed removal is injected by a spy on `rm` from `node:fs/promises` that rejects for one chosen path and otherwise delegates to the real `rm`, so the other removals really delete files. A real permission failure is not reproduced, because it cannot be produced reliably across hosts and users; the spy approximates it, as the entry's risk note states.
- The removal order is asserted from the spy's recorded call sequence, not from file timestamps or directory listings, because the order of calls is what a reordering or parallelizing refactor would change.
- The stop-on-failure rule is asserted both by the recorded calls (no removal of `.sqlite` is attempted after the `-shm` failure) and by the files left on disk.
- No spec changes: no user-visible behavior changes, and the existing specs do not describe the memory reaper.

## Preserved behavior

1. A store whose WAL was modified within the window keeps all three files, and no file of that store is removed. The existing test `keeps all three files of a store whose database is older than the window while its WAL is recent` must keep passing.
2. A store whose files are all within the window is left in place, and it is not removed. The existing test `leaves newer store files in place` must keep passing.
3. With no memory directory set, the reaper resolves without throwing and removes nothing. The existing test `does nothing and does not throw when no memory directory has been set` must keep passing.

## Assumptions

1. `src/memory/directory.ts` defines `const STORE_FILE_EXTENSIONS = [`${STORE_EXTENSION}-wal`, `${STORE_EXTENSION}-shm`, STORE_EXTENSION] as const;` in that order, and `reapStore` removes files by iterating `for (const extension of STORE_FILE_EXTENSIONS)`, so the current order is WAL, shared-memory, main file.
2. `reapStore` wraps the removal loop in `try { ... } catch { ... }` and does not rethrow, so a rejected `rm` ends that store's sweep and is not surfaced to the caller.
3. `package.json` pins `"vitest": "^5.0.3"`, and `node_modules/vitest/package.json` reports version 5.0.3, so `vi.mock` with an `importOriginal` factory for partial module mocking is available.
4. `eslint.config.mjs` turns `max-lines` off for `**/*.test.ts`, so the test file may grow past 200 lines without extraction.

## Existing functionality

1. `makeFile(relative, mtimeMs)` in `src/memory/directory.test.ts`, which creates a file under the test root and sets its modification time with `utimesSync`.
2. `loadDirectory()` in `src/memory/directory.test.ts`, which calls `vi.resetModules()` and imports `./directory.js` so each case gets a fresh module with its own directory state.
3. The `tenDaysOld` and `oneDayOld` constants and the `memoryDir` constant inside the `reapMemoryStores` describe block in `src/memory/directory.test.ts`.
4. The module-level `beforeEach` and `afterEach` in `src/memory/directory.test.ts` that create and remove the temporary root.
5. `vi.mock` with `importOriginal` from `vitest`, which `src/memory/directory.test.ts` already imports alongside `vi`.

## Implementation steps

1. Edit only `src/memory/directory.test.ts`. Add a hoisted recorder holding the ordered list of removed paths and the one path to reject, then a `vi.mock` of `node:fs/promises` that spreads the real module and replaces `rm` with a function that records its path, throws for the chosen path, and otherwise calls the real `rm` with the same options. Place it above the existing `beforeEach` so it applies to the whole file. Run `$janissary/scripts/run.mjs check-diff` after this step; the existing cases must still pass against the passthrough.
2. In the `reapMemoryStores` describe block, add a `beforeEach` that clears the recorded order and the rejected path, then append the three new cases after the existing last case. Leave every existing case byte-for-byte unchanged. Run `$janissary/scripts/run.mjs check-diff` after this step.
3. Make no production edits. If a new case fails against the current `reapStore`, stop and report it as a blocker rather than changing `reapStore`.

## User interface

None. The change adds no user-visible surface, and it changes no existing one.

## Tests

All in `src/memory/directory.test.ts`, under the `reapMemoryStores` describe block.

1. `removes the WAL, then the shared-memory, then the main file of a store older than the window` covers requirement 1. It creates the three files of one store ten days old, runs `reapMemoryStores(LAUNCHED_AT, 7)`, and expects the recorded removal order to equal the `-wal` path, then the `-shm` path, then the `.sqlite` path.
2. `stops a store's removal at a failed shared-memory removal and keeps its database` covers requirements 2, 3, and 4. It creates the same store with the spy rejecting the `-shm` path, runs the reaper, and expects the call to resolve without throwing, the `-wal` file to be gone, the `-shm` and `.sqlite` files to exist, and the recorded order to equal the `-wal` path then the `-shm` path, with no `.sqlite` entry.
3. `removes one store entirely and keeps a second store in the same directory whose WAL is recent` covers requirements 5 and 6. It creates store A with all three files ten days old and store B with a ten-day-old `.sqlite` and a one-day-old `-wal`, runs the reaper once, and expects every file of A to be gone and every file of B to exist.

## Out of scope

- Any change to `reapStore`, `reapMemoryStores`, `STORE_FILE_EXTENSIONS`, or their signatures.
- Parallelizing or reordering removals in production code.
- Reproducing a real filesystem permission failure; the spy stands in for it.
- Changing or deleting the existing `reapMemoryStores` cases.
- Specs and help pages, since no user-visible behavior changes.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it is green, with the three new cases passing in the server tests for `src/memory/`.
2. Read `src/memory/directory.test.ts` and confirm the removal-order assertion compares the full recorded list in the order WAL, shared-memory, main file, and that the failure case's assertion excludes any `.sqlite` removal. A correct change shows both; a change that asserts only file existence, or that omits the order check, did not pin the rule.
3. Mutation check: temporarily edit `src/memory/directory.ts` so the removal loop removes the main file first, run the server tests for `src/memory/directory.test.ts`, and confirm the order case fails. Then restore `src/memory/directory.ts` from git so it is unchanged before committing.
