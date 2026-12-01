# Add the record, get, update, and remove memory actions over the store

**Complexity: 6/10** — ~100 added lines, 22 requirements, 17 test scenarios, 8 new units across one new module (p=5.91)

## Goal

This is subplan 6 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. It adds the four actions that work on one record at a time: `record`, `get`, `update`, and `remove`. Each takes a request that subplan 5 has already checked, opens the store named by the request's `memory` field, runs its work inside one transaction, closes the store, and returns compact JSON or one approved error text. The search action and the dispatcher that routes a request to its action come in subplan 7, so this subplan leaves the runner's entry point to that later subplan.

## Requirements

1. `recordMemory(request)` inserts one row whose `title` is the request's `title`, or an empty string when the request has none, whose `content` is the request's `content`, and whose `refs` are the request's `refs`, or an empty array when the request has none. Source requirements 5, 23, and 24. The references are stored here and indexed by subplan 4.
2. `recordMemory` returns `{ text, isError }`, where `text` is `{"id":<n>}` in compact JSON with no spaces, `<n>` is the id `insertRecord` returns, and `isError` is false. Source requirement 5.
3. `recordMemory` gives `insertRecord` an `identifiers` value computed by `splitIdentifiers` from subplan 2, applied to the title, the content, and the references joined by single spaces, in that order. Source requirement 16 at the index level.
4. `recordMemory` and `updateMemory` each read the clock once per call, inside their transaction, and use that one ISO 8601 UTC string, such as `2026-11-30T14:02:11.482Z`, as the timestamp they write. Source requirement 25.
5. A new record's `created` and `updated` are both that string. Source requirement 25.
6. `getMemory(request)` returns `{ text, isError }` with `isError` false and `text` set to the record as compact JSON with the keys `id`, `title`, `content`, `refs`, `created`, and `updated`, in that order. `refs` is always an array and is `[]` when empty. Source requirement 18.
7. `getMemory` for an id the store lacks returns `No memory <n> in store <uuid>.` with `isError` true, where `<n>` is the request's `id` and `<uuid>` is its `memory`. Source requirement 30.
8. `updateMemory(request)` replaces each of `title`, `content`, and `refs` that the request gives, and keeps the stored value of each one the request does not give. Source requirement 19.
9. An update that gives `refs` replaces the whole reference list, and `refs: []` clears it. Source requirement 20.
10. `updateMemory` sets `updated` to the clock string and leaves `created` as the stored row has it. Source requirements 19 and 25.
11. `updateMemory` recomputes `identifiers` from the merged title, content, and references, by the rule in Requirement 3. Source requirement 16 at the index level.
12. `updateMemory` returns `{"id":<n>}` with `isError` false after it changes the row. Source requirement 19.
13. `updateMemory` for an id the store lacks returns the not-found text with `isError` true and changes nothing. Source requirement 30.
14. `updateMemory` runs its read and its write inside one write transaction (`BEGIN IMMEDIATE`), so a second writer that starts while the read is in progress is refused instead of writing in between. Source requirement 35, and the lock order behind source requirement 21.
15. Two updates to one record apply in the order their transactions take the write lock, so the last one written is the value the row holds. Source requirement 21.
16. `removeMemory(request)` deletes the row, and the `records_ad` trigger from subplan 3 removes its index entry with it. Source requirement 22.
17. `removeMemory` returns `{"id":<n>}` with `isError` false after it deletes a row. Source requirement 22.
18. `removeMemory` for an id the store lacks returns the not-found text with `isError` true and changes nothing. Source requirement 30.
19. Each function opens its store before its work, and closes the store in a `finally` on success and on failure, so no connection outlives the call. Source design decision "Every action opens its store, runs, and closes it," and source requirement 35.
20. A write that throws inside its transaction rolls the transaction back, so the row keeps the value it had, and the store leaves no `-wal` or `-shm` file behind after the call. Source requirement 35.
21. A record with 1 MB of content round-trips through `recordMemory` and `getMemory` with every character intact. Source requirement 33, which sets no size limit.
22. Two calls with the same store id see the same records, because each call opens the same file. Source requirements 34 and 37.

## Design decisions

- The four functions are exported from `src/memory/actions.ts`, one each. Each takes the variant of `MemoryRequest` for its own action, as subplan 5 types it (Assumption 7), and trusts it, because `validateMemoryArgs` has already checked it. None of them re-checks a field. Subplan 7 adds the search function and the dispatcher beside them without touching these bodies.
- The functions take no dispatcher, so this subplan adds no entry point a caller can reach. Nothing calls them until subplan 7 adds the dispatcher, and subplan 9 exposes that to MCP.
- A field is given when the request holds its key. Subplan 5 leaves absent optional fields out and checks each value's JSON type (Assumptions 8 and 9), so key presence decides it. A `title` of `""` and a `refs` of `[]` count as given. Defaults use `??`, so an empty title stays empty.
- The clock is read inside the `work` callback, after `runInTransaction` has taken the write lock (Assumption 3). That makes `updated` follow the order in which the writes took the lock, which agrees with the last-write-wins rule in Requirement 15.
- The record arguments carry the keys `id`, `title`, `content`, `refs`, `identifiers`, `created`, and `updated`. `recordMemory` passes `created` and `updated`. `updateMemory` passes `id`, `title`, `content`, `refs`, `identifiers`, and `updated`, and no `created`, because subplan 4's `updateRecord` never writes that column (Assumption 12). Subplan 4 names the operations but not these keys, so its implementation must use the same key names.
- `updateMemory` reads the row with `getRecord`, merges the given fields over it, and writes the merged values with `updateRecord`. The merged `refs` replace the stored list as a whole, which is how `refs: []` clears it.
- Each result is built by a small private helper in the same file: one for the `{"id":<n>}` shape that record, update, and remove return, one for the get record shape, one for the not-found text, and one for the identifier text. So the key order and the not-found wording are each written once, and the identifier rule is written once for record and update.
- Nothing catches an error other than the not-found case. A failing open, a SQLite error, or a throw from a work callback propagates to the caller unchanged, with no retry and no new error text. Subplan 3 makes the same choice for a failed open (Assumption 2).
- The open call sits before the `try`, so a failed open leaves no handle to close, and the `finally` closes only a store that opened.
- Success results carry `isError` false, and only the not-found text carries `true`. That is the `{ text, isError }` shape `ToolResult` already uses (Existing functionality 1).
- The JSON key order is the order Requirement 6 lists for get, and a single `id` key for the other three. MCP results and command output must match byte for byte, so subplans 9 and 18 depend on it.
- Dependencies: this subplan depends on subplan 1 (the memory directory, which must be set before any call), subplan 2 (`splitIdentifiers`), subplan 3 (open, transaction, and close), subplan 4 (the record operations), and subplan 5 (the request type). All five land first. Nothing later is needed to compile.

## Preserved behavior

None found

## Assumptions

1. Subplan 3 defines `openMemoryStore(id)` to return a `MemoryStoreHandle` whose only field is `database`, the connection. `shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:13`, "The function returns a `MemoryStoreHandle` whose only field, `database`, is the connection."
2. Subplan 3's `openMemoryStore` closes the connection and rethrows the same error when a step after the open throws, so a failed open leaves no connection behind. `shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:13`, "the function closes the connection and rethrows the same error."
3. Subplan 3 defines `runInTransaction(handle, write, work)` to run `work` inside `BEGIN IMMEDIATE` when `write` is true, to commit when `work` returns, and to roll back and rethrow when `work` throws. `shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:22`, "runs `work` inside `BEGIN IMMEDIATE` when `write` is true."
4. Subplan 3's `closeMemoryStore(handle)` runs `PRAGMA wal_checkpoint(TRUNCATE)` before it closes the connection. `shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:23`, "runs `PRAGMA wal_checkpoint(TRUNCATE)` and then closes the connection."
5. On Node v24.22.2, a second connection's `BEGIN IMMEDIATE` on a WAL store fails at once with `database is locked` when no busy timeout is set while a first connection holds a write transaction, and the file leaves no `-wal` or `-shm` once both close. Checked in planning with two `DatabaseSync` connections on one file. The write-lock design of `shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:22` rests on this.
6. Subplan 4's five record functions open no transaction and commit none, so the action's `runInTransaction` is their only transaction. `shared-orchestration-scoped-agent-memory-4-store-records-and-search-sql.md:36`, "None of them opens, commits, or rolls back a transaction."
7. Subplan 5's request type is a union on `action`, one variant per action, and it carries `memory` and `action` on every variant. `shared-orchestration-scoped-agent-memory-5-memory-request-validation.md:25`, "a union on `action` with one variant per action."
8. Subplan 5 leaves absent optional fields out of the request object and fills in no defaults. `shared-orchestration-scoped-agent-memory-5-memory-request-validation.md:31`, "Absent optional fields are left out of the object rather than set to `undefined`."
9. Subplan 5 gives a field as given by its own JSON type, so a `title` or `content` is given when it is a string and a `refs` is given when it is an array of strings. `shared-orchestration-scoped-agent-memory-5-memory-request-validation.md:32`, "A field counts as given by its own JSON type."
10. Subplan 4's `insertRecord(handle, record)` returns the new row's id as a JavaScript number and stores the `created` and `updated` values the caller passes. `shared-orchestration-scoped-agent-memory-4-store-records-and-search-sql.md:13`, "sets `created` and `updated` to the same ISO 8601 UTC string the caller passes."
11. Subplan 4's `getRecord(handle, id)` returns `undefined` when no row has the id, and otherwise the row's `title`, `content`, `refs` as an array, `created`, and `updated`. `shared-orchestration-scoped-agent-memory-4-store-records-and-search-sql.md:16`, "`getRecord` returns `undefined` when no row has that id."
12. Subplan 4's `updateRecord(handle, record)` overwrites six columns, leaves `created` unchanged, and returns `true` or `false` by whether a row changed. `shared-orchestration-scoped-agent-memory-4-store-records-and-search-sql.md:18`, "`updateRecord` leaves `created` unchanged."
13. Subplan 4's `removeRecord(handle, id)` deletes the row, and the `records_ad` trigger removes its index entry in the same statement. `shared-orchestration-scoped-agent-memory-4-store-records-and-search-sql.md:20`, "the `records_ad` trigger removes its index entry in the same statement."
14. Subplan 2's `splitIdentifiers(text)` returns one string of lowercase words separated by single spaces, holding the identifiers found in `text`. `shared-orchestration-scoped-agent-memory-2-identifier-split-and-search-query.md:13`, "returns one string of lowercase words separated by single spaces."
15. Subplan 1's `initMemoryDirectory(projectDir)` sets the memory directory, and `memoryStorePath(id)` throws when no directory has been set, so a call made before initialization fails. `shared-orchestration-scoped-agent-memory-1-memory-directory-and-state-registry.md:15`, "sets the module-level memory directory"; and `:19`, "throws when no memory directory has been set."
16. Subplan 4's `insertRecord(handle, record)` returns the new row's id as a JavaScript number, so `recordMemory` can write that number into its result text. `shared-orchestration-scoped-agent-memory-4-store-records-and-search-sql.md:14`, "returns the new row's integer id as a JavaScript number."

## Existing functionality

1. The `{ text, isError }` result shape: `src/mcp/tools.ts:3` `export type ToolResult = { text: string; isError: boolean };`, and its use at `src/mcp/executor.ts:24` `return { text: QUESTION_ERROR.noTab(request.tab), isError: true };`.
2. The temp-directory test convention: `src/state/reaper.test.ts:22` `root = mkdtempSync(path.join(tmpdir(), 'janus-reaper-'));`, removed in an `afterEach`.
3. The fake clock: `src/schedule/manager.test.ts:91` `vi.useFakeTimers();`, with `vi.setSystemTime` used as at `src/harness/transcript/sources.test.ts:24` `vi.setSystemTime(spawnedAt);`.
4. A module mock that keeps the real exports: `src/schedule/system/storage.integration.test.ts:12` `vi.mock('node:fs', async (importOriginal) => {`.
5. The file-size rule: `eslint.config.mjs:62` `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],`.
6. The store helpers from subplan 3, not yet in the repo: `openMemoryStore`, `runInTransaction`, `closeMemoryStore`, and the `MemoryStoreHandle` type in `src/memory/store.ts` (`shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:13`, `:22`, `:23`).
7. The record operations from subplan 4, not yet in the repo: `insertRecord`, `getRecord`, `updateRecord`, and `removeRecord` in `src/memory/records.ts` (`shared-orchestration-scoped-agent-memory-4-store-records-and-search-sql.md:11`, `:15`, `:17`, `:20`).
8. The identifier splitter from subplan 2, not yet in the repo: `splitIdentifiers` in `src/memory/identifiers.ts` (`shared-orchestration-scoped-agent-memory-2-identifier-split-and-search-query.md:13`).
9. The request type from subplan 5, not yet in the repo: `MemoryRequest` in `src/memory/validate.ts` (`shared-orchestration-scoped-agent-memory-5-memory-request-validation.md:25`).
10. The directory helpers from subplan 1, not yet in the repo: `initMemoryDirectory` and `memoryStorePath` in `src/memory/directory.ts` (`shared-orchestration-scoped-agent-memory-1-memory-directory-and-state-registry.md:15`, `:19`).

## Implementation steps

Every step's build command, and the check that proves the step green, is `$janissary/scripts/run.mjs check-diff`. Import every symbol directly from its defining module with a `.js` extension, and add no re-export, per `ai/guidelines/imports-and-barrel-files.md`.

1. Add `src/memory/actions.ts`, exporting `recordMemory`, `getMemory`, `updateMemory`, and `removeMemory` as Requirements 1 to 22 describe. Each function opens its store before a `try`, runs its work through `runInTransaction` (write flag set for record, update, and remove, cleared for get), and closes the store in the `finally`. It imports the four store functions and the `MemoryStoreHandle` type from `./store.js`, the four record functions from `./records.js`, `splitIdentifiers` from `./identifiers.js`, and the `MemoryRequest` type from `./validate.js` as a type-only import. The four private helpers from Design decisions live in the same file. The module should come to about 100 counted lines, well under the 200-line `max-lines` limit (Existing functionality 5). Run `$janissary/scripts/run.mjs check-diff`.
2. Add `src/memory/actions.test.ts` as listed under Tests. Run `$janissary/scripts/run.mjs check-diff`.

The file list is `src/memory/actions.ts`, `src/memory/actions.test.ts`, and the subplan 1 to 5 files these two import. Those files are all in place when this subplan lands, so check-diff is green at this subplan's commit. No existing production file is edited, and no caller exists until subplan 7.

## UI design

None. The functions are internal until the search and dispatcher in subplan 7 and the MCP and command surfaces in subplans 9 and 18 call them.

## Tests

`src/memory/actions.test.ts`, colocated, against a real store in a temporary directory made as in Existing functionality 2. The tests call the actions directly, so each call runs through the action's own transaction. A test reads the table only through `handle.database`, inside its own `runInTransaction` read, when it needs what a row holds or what the index holds. The file mocks `./records.js` in the way Existing functionality 4 shows. Each wrapper calls the real function unless a test sets a one-time implementation.

- Record with a title, a content, and two references returns the text `{"id":1}` with `isError` false, and a following get returns the same title, content, refs array, and timestamps (Requirements 1, 2, and 6).
- Record with no title and no references, followed by get, returns an empty title and `"refs":[]` (Requirements 1 and 6).
- The identifier column of a record equals the value `splitIdentifiers` returns for the title, the content, and the references joined by spaces (Requirement 3).
- With the clock pinned by `vi.useFakeTimers` and `vi.setSystemTime` to `2026-11-30T14:02:11.482Z`, a record's `created` and `updated` are both that string (Requirements 4 and 5).
- After the clock moves to a later pinned string, an update keeps `created` at the first string, sets `updated` to the later one, and returns `{"id":1}` with `isError` false (Requirements 10 and 12).
- Get returns the keys in the order `id`, `title`, `content`, `refs`, `created`, `updated` (Requirement 6).
- An update that gives only `title` keeps the content and the references (Requirement 8).
- An update that gives two new references replaces the list, and an update that gives `refs: []` clears it (Requirement 9).
- After an update that changes the title and the content, the identifier column equals `splitIdentifiers` of the merged title, content, and references (Requirement 11).
- Two sequential updates leave the second value (Requirement 15).
- The lock case. The wrapper around `getRecord` runs the real call once, then opens a second `DatabaseSync` on `memoryStorePath(id)` with no busy timeout and runs `BEGIN IMMEDIATE`. That second `BEGIN IMMEDIATE` must throw `database is locked`, and the test closes the probe connection. The update then returns normally and the row holds the new title (Requirement 14). A deferred read would let the probe succeed, so this case pins the write lock.
- Get, update, and remove of an absent id 7 each return `No memory 7 in store <uuid>.` with `isError` true, and the store holds the same rows afterward (Requirements 7, 13, and 18).
- Remove returns `{"id":n}` with `isError` false, and a following get returns the not-found text (Requirements 17 and 7).
- After remove, a `MATCH` on the removed record's only word, read through `handle.database`, returns no row (Requirement 16).
- A failing write: the wrapper around `updateRecord` runs the real call once, then throws. `updateMemory` rejects with that error, the row keeps its earlier title and content, and no `-wal` or `-shm` file remains beside the store after the call (Requirements 19 and 20).
- A record with 1 MB of content, mixing ASCII and multi-byte characters, round-trips through record and get with equal length and equal content (Requirement 21).
- A get through a second call with the same store id returns the record that a first call recorded (Requirement 22).

## Out of scope

- The dispatcher `runMemoryAction` and the search action, with their tests (subplan 7).
- The refusal for a malformed store id, which the validator decides before any function runs (subplan 5). The check that a refused id creates no file belongs to subplan 7's runner.
- The MCP tool and the command (subplans 9 and 18).
- Catching or retrying a thrown error, and any new error text (Design decisions).
- Size limits on content, title, or references. Source requirement 33 sets none, and Requirement 21 checks a large round trip only.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes. That proves lint, typecheck, and the touched tests are green. It does not prove the actions are correct.
2. Reading check: open `src/memory/actions.ts` and confirm three things. Each of the four functions calls `openMemoryStore` before its `try` and `closeMemoryStore` in its `finally`. `updateMemory` makes its `getRecord` and `updateRecord` calls inside one `runInTransaction` call whose write flag is true. The file contains no `REPLACE`, `BEGIN`, `COMMIT`, or `ROLLBACK` text, since subplan 3 owns the transaction. A failure looks like a `getRecord` call outside the transaction, a close that runs only on success, or a hand-written `BEGIN`.
3. Concrete manual check. This subplan changes no user-visible behavior yet, so the check runs the module directly. From the repository root, run `node --import tsx -e` with dynamic imports of `./src/memory/actions.ts` and `./src/memory/directory.ts`. The script calls `initMemoryDirectory` on a scratch project directory outside the repository. Then it runs `recordMemory` with title `handler`, content `createHandler registers validateQuestionArgs`, and refs `["src/mcp/handler.ts#createHandler"]`, then `getMemory` for id 1, then `updateMemory` for id 1 with `refs: []`, then `getMemory` again, then `removeMemory` for id 1, then `getMemory` for id 1. It prints each `text` and `isError`. Expect `{"id":1}` with `false`, a get line whose keys read `id`, `title`, `content`, `refs`, `created`, `updated` in that order with the one reference, then `{"id":1}`, then a get line with `"refs":[]`, then `{"id":1}`, then `No memory 1 in store <uuid>.` with `true`. Then list the scratch `.janissary/memory/` directory. Expect exactly one `<uuid>.sqlite` file and no `-wal` or `-shm` file. A failure looks like keys out of order, references that are not `[]` after the clear, a missing not-found text after remove, or a `-wal` file left after the script ends.
