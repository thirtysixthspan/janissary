<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Remove the technical debt of a name-order sweep that no test pins, so dropping the sort would leave the suite green.

Existing Issue: The name sort that makes the reaper visit stores in a fixed order is pinned by no assertion, because the only new assertion in the cross-store case, that the removal order contains the failing shared-memory path, holds in any sweep order and no other case observes store order. Severity: 3/10

Existing Risk: 3/10 - A later refactor that drops the sort or returns to listing order would pass every test while the store sweep order the plan states changes unseen, and the cross-store case would then depend on the host's directory listing.

Proposal Risk: 1/10 - With the listing reversed inside the test, a dropped or reversed sort fails the new case on every host, so the stores' sweep order stays pinned wherever the suite runs.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "pin the reaper's name-order sweep with a test that fails when the sort is removed". In `src/memory/directory.test.ts`, extend the existing `vi.mock` of `node:fs/promises` with a `node:fs` mock built from `importOriginal` whose `readdirSync` returns its entries in reverse name order only while a flag on the hoisted `removals` object is set, and add a case to `describe('reapMemoryStores')` that sets the flag, creates two old stores `ID` and `OTHER_ID`, each with its `.sqlite`, `.sqlite-wal`, and `.sqlite-shm` files, runs `reapMemoryStores(LAUNCHED_AT, 7)`, and asserts that `removals.order` equals OTHER_ID's `-wal`, `-shm`, and main file followed by ID's `-wal`, `-shm`, and main file, then resets the flag. The reversed listing presents `ID` first, so the expectation fails if `groupStoreFiles` in `src/memory/directory.ts` drops its `toSorted` by name call and passes with it. Keep the sort, `reapStore`, `reapMemoryStores`, and `STORE_FILE_EXTENSIONS` unchanged, leave the existing `expect(removals.order).toContain(failingShm)` assertion in the rejected-removal case in place, and leave every other case untouched, since with the flag off `listMemoryStoreFiles` and the existing cases see the real listing. Verify with the diff-scoped server tests, and by reading that the new case fails when the `toSorted` call is removed.
