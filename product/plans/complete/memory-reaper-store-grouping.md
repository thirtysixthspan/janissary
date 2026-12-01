# Group memory store files by store in the age sweep

**Complexity: 4/10** — ~40 added lines, 1 edited file, 7 requirements, 6 scenarios, 3 new units (p=4.90)

## Goal

The memory reaper judges each file of a store on its own age. A store whose database is older than the window but whose WAL was written recently loses its database and keeps its WAL, which is the state the deletion order in `src/memory/directory.ts` exists to prevent. This plan makes the sweep judge and remove a store's three files as one unit. A store is removed only when every one of its files is stale, and its files then go together, WAL and shared memory first. Nothing calls `reapMemoryStores` at this commit, so the change alters no runtime behavior today, but the launch sweep that calls it later must not inherit the split.

## Requirements

1. `reapMemoryStores(launchedAt, days)` groups the regular files directly inside the memory directory by store id, where the id is the name without a `.sqlite`, `.sqlite-wal`, or `.sqlite-shm` suffix, and only when `isMemoryStoreId` accepts that id. Names that match no such pattern are ignored, as they are today.
2. A store's age is the newest modification time across the files of its group.
3. A store is removed only when its newest modification time is strictly before `launchedAt - days * DAY_MS`, the same cutoff arithmetic as `src/state/retention.ts` and the same strict comparison as `src/state/reaper.ts`.
4. A store whose `.sqlite` file is ten days old while its `.sqlite-wal` file is one day old keeps all three of its files.
5. A store whose three files are all ten days old loses all three files.
6. Removal runs in the order `-wal`, `-shm`, then `.sqlite`. If removing one file fails, the files later in that order stay on disk, so a WAL is never left without its database.
7. The sweep does nothing when no memory directory has been set, and it does not throw when the directory does not exist, as today.

## Design decisions

- The grouping and sweep live in `src/memory/directory.ts`, which already owns the store file names and the memory directory. The file stays well under the 200-line limit after the change.
- `reapFilesOlderThanDays` and `reapFilesOlderThan` are left as they are. They judge one extension at a time, and the four other launch sweeps depend on that behavior. The memory sweep stops calling `reapFilesOlderThanDays`, so `src/memory/directory.ts` no longer imports from `src/state/retention.ts`.
- `DAY_MS` is declared again in `src/memory/directory.ts` with the value `86_400_000`. `src/state/retention.ts` keeps its own private copy, and this change does not edit that file to export it. The duplication is one constant, and the cutoff expression stays visibly the same.
- Age is judged per store by the newest file, not per file. This follows the user's recorded intent that a store's database and WAL are one unit. It also means a store with any fresh file survives whole, including its old files.
- Removal stops at the first failure rather than continuing. A later sweep retries the rest of the store. This is the same goal as the existing deletion order, stated as a rule the code follows.
- Store file stat or removal errors are not surfaced. The sweep skips the store, as the reaper does for a failed file.

## Preserved behavior

1. A store whose files are all newer than the window is kept whole. Negative assertion: no file of a fresh store is removed. Existing test: `leaves newer store files in place` in `src/memory/directory.test.ts`.
2. A store whose files are all older than the window loses all three files. Negative assertion: no stale file survives the sweep. Existing test: `deletes store files, WAL, and shared-memory files last modified before the window` in `src/memory/directory.test.ts`.
3. With no memory directory set, the sweep resolves and removes nothing. Negative assertion: it must not throw or touch the file system. Existing test: `does nothing and does not throw when no memory directory has been set` in `src/memory/directory.test.ts`.
4. `reapFilesOlderThanDays` and `reapFilesOlderThan` keep their single-extension behavior, so the other launch sweeps are unchanged. Negative assertion: the change must not edit `src/state/retention.ts` or `src/state/reaper.ts`. Verified by reading the diff.

## Assumptions

1. `src/state/retention.ts:5` `const DAY_MS = 86_400_000;` is module-private, and `src/state/retention.ts:7` `await reapFilesOlderThan(directory, extension, launchedAt - days * DAY_MS);` is the cutoff expression the memory sweep must match.
2. `src/state/reaper.ts:12` `if (info.mtimeMs < cutoffMs) await unlink(filePath);` shows the strict comparison the sweep must keep.
3. At this commit, only `src/memory/directory.ts` and `src/memory/directory.test.ts` reference `reapMemoryStores`, so no runtime caller changes behavior.
4. `node:fs/promises` `rm(path, { force: true })` resolves without error when the path does not exist. This is the documented Node behavior for the `force` option.
5. The existing helpers in `src/memory/directory.test.ts` (`makeFile`, `tenDaysOld`, `oneDayOld`, `LAUNCHED_AT`) are enough to build the two new cases without changes.

## Existing functionality

1. `src/memory/directory.ts` `const STORE_FILE_EXTENSIONS = [\`${STORE_EXTENSION}-wal\`, \`${STORE_EXTENSION}-shm\`, STORE_EXTENSION] as const;`, which already lists the three suffixes in deletion order.
2. `src/memory/directory.ts` `export function isMemoryStoreId(value: string): boolean`, the id check the grouping must apply.
3. `src/memory/directory.ts` `readdirSync(memoryDirectory, { withFileTypes: true })` inside `listMemoryStoreFiles`, the directory-listing pattern with a silent fallback to an empty list.
4. `src/state/reaper.ts` `export async function reapFilesOlderThan(...)`, which shows the regular-file filter (`entry.isFile()`) and the skip-on-failure style to match.
5. `src/memory/directory.test.ts` `function makeFile(relative: string, mtimeMs: number = LAUNCHED_AT): string`, which sets a file's modification time for the new cases.

## Implementation steps

1. In `src/memory/directory.ts`, add a module-level day constant with the same value as `src/state/retention.ts`, and remove the import of `reapFilesOlderThanDays`. Run `$janissary/scripts/run.mjs check-diff` after the edit.
2. Add a synchronous helper in the same file that reads the memory directory with `readdirSync` and returns, for each well-formed store id, the paths of its existing store files keyed by suffix, so the removal order can follow `STORE_FILE_EXTENSIONS`. It returns an empty collection when the directory is unset or missing, mirroring `listMemoryStoreFiles`.
3. Add a helper that takes one store's file paths, stats each, and returns the newest modification time. It is the only place that reads a store's age.
4. Add a helper that, for one store, compares the newest modification time with the cutoff. When the store is stale, it removes the store's files with `rm(..., { force: true })` in `STORE_FILE_EXTENSIONS` order and stops at the first failure. When the store is fresh, or any stat fails, it does nothing.
5. Rewrite `reapMemoryStores` to compute the cutoff once from `launchedAt` and `days`, then judge each store in turn. Keep the existing header comment on `reapMemoryStores` in step with the new rule, and update the comment at the top of the file that describes the sweep. Run `$janissary/scripts/run.mjs check-diff` after the edit.
6. Add the two new test cases from the Tests section to `src/memory/directory.test.ts` under `describe('reapMemoryStores')`, leaving the three existing cases untouched. Run `$janissary/scripts/run.mjs check-diff`.
7. Update `product/specs/state-directory.md`, in the paragraph that describes memory store files, so it says the sweep judges a store as one unit and removes its files together. Describe only user-visible behavior, with no file paths beyond the existing `.janissary/memory/` mention.
8. Run `$janissary/scripts/run.mjs check-diff` once more and confirm it is green.

## UI design

None. The change is server-side, and nothing calls the sweep at this commit, so no surface shows it.

## Tests

Both cases go in `src/memory/directory.test.ts` under `describe('reapMemoryStores')`, and both use the existing helpers and constants.

1. `keeps all three files of a store whose database is older than the window while its WAL is recent` covers Requirement 4. It creates the `.sqlite` file and the `-shm` file ten days old and the `-wal` file one day old, runs `reapMemoryStores(LAUNCHED_AT, 7)`, and expects all three files to exist.
2. `removes all three files of a store whose files are all older than the window` covers Requirement 5. It creates all three files ten days old, runs the same sweep, and expects all three to be gone. This repeats the coverage of the existing deletion case on purpose, because the entry asks for it and it pins the all-stale case of the new grouping rule in the same describe block.

Requirements 1, 2, 3, 6, and 7 are covered by the existing cases and by reading the code. Simulating a failed `rm` or a failed `stat` needs file-system mocking that this test file does not use, so Requirement 6's failure stop is verified by reading.

## Out of scope

- Wiring the sweep into the launch path. That belongs to the launch-sweep subplan.
- Changing `reapFilesOlderThanDays`, `reapFilesOlderThan`, or `src/state/reaper.ts`.
- Exporting `DAY_MS` from `src/state/retention.ts`.
- Touching `documentation/user-documentation/` or `documentation/developer-documentation/`.
- Changing how memory store files are named or created.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it is green, with both new cases passing alongside the three existing ones in `src/memory/directory.test.ts`.

Then read `src/memory/directory.ts` and confirm three things. The sweep judges each store by the newest of its files, not by each file. The removal order in the sweep is the `STORE_FILE_EXTENSIONS` order, with the WAL first and the `.sqlite` last. And the file no longer imports `reapFilesOlderThanDays`. Finally run `git diff --stat` and confirm `src/state/retention.ts` and `src/state/reaper.ts` do not appear in it. If the sweep still judged each file alone, the ten-day `.sqlite` with a one-day WAL case would delete the database and fail the new test.
