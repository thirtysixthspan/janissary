<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle the memory reaper's per-file age check so a store's WAL is never left behind without its database file.

Existing Issue: `reapMemoryStores` in `src/memory/directory.ts` applies the age cutoff to each of `.sqlite-wal`, `.sqlite-shm`, and `.sqlite` separately, so a store whose main file is older than the window but whose WAL was written recently loses its main file while keeping the WAL, the exact state the function's comment says the deletion order prevents. Severity: 6/10

Existing Risk: 6/10 - Once the launch sweep calls this function, an idle memory store that SQLite has not checkpointed within the window reopens as a damaged or partial store, and its agent memory is lost with no error.

Proposal Risk: 2/10 - A store is removed only when all three of its files are stale, so the WAL and database can no longer be deleted out of step, though the age is now judged once per store rather than once per file.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "keep a memory store's WAL, shared-memory, and database files together in the age sweep". In `src/memory/directory.ts`, change `reapMemoryStores` to group the store files by store id (the name before `.sqlite`, accepted only when `isMemoryStoreId` passes), take each group's newest modification time across its three files, and delete all three files of a group together, `-wal` and `-shm` first and then `.sqlite`, only when that newest time is before `launchedAt - days * DAY_MS`. Keep the cutoff arithmetic consistent with `src/state/retention.ts` and leave `reapFilesOlderThanDays` and `src/state/reaper.ts` unchanged, since the four other launch sweeps depend on their single-extension behavior. Add two cases to `src/memory/directory.test.ts` under `reapMemoryStores`: a store whose `.sqlite` is ten days old while its `.sqlite-wal` is one day old, where all three files must survive, and a store whose three files are all ten days old, where all three must be removed. The existing cases in that file must keep passing untouched. Nothing under `src/` calls `reapMemoryStores` at this commit, so this change alters no runtime behavior today; the new cases are what pin the grouping before the launch wiring lands.
