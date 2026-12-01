# Add the memory store file: open, WAL mode, schema, and the meta-only read

**Complexity: 5/10** — ~150 added lines, 8 requirements, 18 test scenarios, no edited files (p=5.35)

## Goal

This is subplan 3 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. It adds the store itself: one SQLite file per store id, with an external-content FTS5 index over its records. It also adds the connection rules every later action relies on (a busy timeout, WAL mode, one transaction per action, and a checkpoint on close), and the one read `memory list` needs. That read returns a store's creation time without creating a schema or changing the file. It adds a `## Store` section to `product/specs/agent-memory.md`, which subplan 2 already created and later subplans extend.

No action is exposed yet. The record, search, get, update, and remove SQL comes in `shared-orchestration-scoped-agent-memory-4-store-records-and-search-sql.md`. The actions that call it come in `shared-orchestration-scoped-agent-memory-6-memory-record-get-update-remove.md` and `shared-orchestration-scoped-agent-memory-7-memory-search-and-dispatch.md`.

## Requirements

1. `openMemoryStore(id)` creates the store's directory when it is missing (the parent of `memoryStorePath(id)`), opens the file with a 5000 ms busy timeout passed in the `DatabaseSync` options, and then runs `PRAGMA journal_mode=WAL`. The timeout goes in the options before any statement runs, because the source's design decision on connections says the reverse order fails at once with "database is locked". The function returns a `MemoryStoreHandle` whose only field, `database`, is the connection. A malformed id makes `memoryStorePath` throw before any directory is created. If the journal-mode switch or the schema step throws, the function closes the connection and rethrows the same error. It does not retry and does not turn the error into an action's text. Source requirements 26 (a well-formed id with no file creates `.janissary/memory/<id>.sqlite`) and 35 (WAL mode).
2. The schema is created only when the `records` table is absent. The check and the creation run inside one `BEGIN IMMEDIATE` transaction (Requirement 5), so two first opens cannot both create the schema or the meta row. The schema holds three objects.
   - A `records` table with `id` as the integer primary key. The columns `title`, `content`, `refs`, `refs_text`, `identifiers`, `created`, and `updated` are text and not null. `refs` holds the references as a JSON array of strings. `refs_text` holds the same references joined by single spaces, which subplan 4 computes. `identifiers` holds the split-identifier text that subplan 6 computes with subplan 2's splitter and passes in.
   - A `meta` table with exactly one row. Its `created` column holds the creation time as an ISO 8601 UTC string from `new Date().toISOString()`. The id column accepts only the value 1, so the table can never hold a second row.
   - An external-content FTS5 table `records_fts` over `title`, `content`, `refs_text`, and `identifiers`, with `content='records'` and `content_rowid='id'`.

   Source requirements 24 (references are indexed) and 16 (the identifier column).
3. Three triggers named `records_ai`, `records_au`, and `records_ad` keep `records_fts` in step with `records` inside the same transaction as the change. One fires after insert, one after update, and one after delete. The update and delete triggers first remove the old row's index entry with the FTS5 `delete` command, using the old row's four indexed values. Only then does the update trigger index the new values. Source design decision "The store is an external-content FTS5 index".
4. The BM25 weights are written once, when the schema is created, as the FTS5 `rank` setting `bm25(4.0, 1.0, 2.0, 0.5)` for the columns in the order title, content, refs_text, identifiers. FTS5 keeps the setting in `records_fts_config`. Later opens never write it. Source design decision on BM25 weights.
5. `runInTransaction(handle, write, work)` runs `work` inside `BEGIN IMMEDIATE` when `write` is true and inside `BEGIN` when it is false. `work` takes no arguments and uses `handle.database`. When `work` returns, the helper commits and returns `work`'s return value. When `work` throws, the helper rolls back and rethrows the same error. Transactions do not nest, so no caller starts one inside `work`. Every later action goes through this helper. Source requirement 35 ("each action runs in one transaction").
6. `closeMemoryStore(handle)` runs `PRAGMA wal_checkpoint(TRUNCATE)` and then closes the connection, so the file on disk is complete and no `-wal` or `-shm` file remains. Nothing caches a handle. Each action opens, runs, and closes its own store, and every caller closes in a `finally`. Source requirement 36 (a store stays on disk after its tab closes) holds because no open connection outlives the action.
7. `readMemoryStoreCreated(filePath)` returns the stored `created` string of an existing store file, or `undefined`. If the path does not exist, it returns `undefined` and creates nothing, because opening a missing path with `DatabaseSync` creates an empty file (Assumption 3). Otherwise it opens the file read-write with the busy timeout, runs one SELECT of `created` from `meta`, closes the connection, and returns the value. It creates no schema and sets no journal mode. It returns `undefined` when the open or the SELECT throws, which covers a non-SQLite file and a file with no `meta` table. A damaged file is therefore left out of the list instead of failing it. It opens read-write rather than read-only because a read-only connection leaves `-wal` and `-shm` files behind after close (Assumption 4).
8. `product/specs/agent-memory.md` already exists, because subplan 2 created it for the search query language. This subplan appends a `## Store` section after the query sections and leaves the rest as it is. The section states the file location, the id rule, WAL, the schema, the per-action transaction, and the close behavior. Later subplans add their own sections to the same file. This requirement is documentation and gets no test. Verification checks it by reading.

## Design decisions

- The schema DDL lives in `src/memory/schema.ts`. That module exports `createMemorySchema(database)`, which creates the tables, the triggers, and the rank setting on a connection that its caller has already put in a transaction. It also exports `hasRecordsTable(database)`, which reports whether `records` exists. The connection rules, the transaction helper, the close, and the meta read live in `src/memory/store.ts`. The split keeps each file under the 200-line limit, and it separates what the schema is from how a connection is used.
- Every action opens and closes its own connection. Nothing caches a handle, so there is no lifetime to manage on tab close or shutdown. This is the user answer "Open, run, close per call," recorded in the source's design decisions. `src/database/path-handles.ts:8` caches open handles in a `Map`, which is the pattern this design does not copy.
- A store is created on its first call of any action, search and get included, because source requirement 26 applies to every action. A harness that never calls memory never reaches `openMemoryStore`, so it leaves no file.
- The `identifiers` column is computed in JavaScript and passed in, not by a trigger, because `node:sqlite` has no hook to register a function or tokenizer that a trigger could call (Assumption 5).
- The source gives the reason for the timeout-first order as the reverse order failing at once. Assumption 6 records that a probe on v24.22.2 did not reproduce that reason. The plan keeps the order anyway, because it costs nothing. The consequence is accepted: a first open of a new file that races a writer is an error, not a wait, and no retry is added.
- The meta `created` time is the only timestamp this subplan produces. Record timestamps come from the caller, as ISO 8601 UTC strings, and subplan 4 stores them as given. Nothing here formats them for display.
- The transaction, not `IF NOT EXISTS`, is what keeps a failed first open from leaving a half schema, because a failed step rolls back everything inside the transaction. The DDL still uses `IF NOT EXISTS` on each object, so a rerun is harmless.
- The handle is a `MemoryStoreHandle` with one field, `database`. Subplan 4 must read the connection through that field, so it is the only name the later subplans use.
- Dependencies: this subplan imports `memoryStorePath` from `shared-orchestration-scoped-agent-memory-1-memory-directory-and-state-registry.md` and needs that subplan to land first. It depends on `shared-orchestration-scoped-agent-memory-2-identifier-split-and-search-query.md` only for the shape of the `identifiers` column. It imports nothing from subplan 2.

## Preserved behavior

None found

## Assumptions

1. The repo opens SQLite files through `node:sqlite`, and the precedent is `src/connections.ts:1` `import { DatabaseSync } from 'node:sqlite';` with `src/connections.ts:59` `database = new DatabaseSync(dbPath(name));`.
2. On Node v24.22.2, `DatabaseSync` accepts a `timeout` option, and `PRAGMA busy_timeout` on a connection opened with `{ timeout: 5000 }` returns 5000. No repo code uses the option yet. Checked in planning on v24.22.2. Source: https://nodejs.org/download/release/v24.20.0/docs/api/sqlite.html (the `timeout` option).
3. Opening a path that does not exist with `new DatabaseSync(path)` creates an empty file. Checked in planning: a missing path opened and queried left a file behind. The open call this applies to is `src/connections.ts:59` `database = new DatabaseSync(dbPath(name));`. This is why `readMemoryStoreCreated` tests for the file before it opens a connection.
4. A read-only connection to a WAL store leaves `-wal` and `-shm` files after close, while a read-write connection to the same store removes them on close. Checked in planning on v24.22.2. The source records the same finding in its design decisions: "A `readOnly` connection is not used, because one leaves `-wal` and `-shm` files behind" (`./product/plans/complete/shared-orchestration-scoped-agent-memory.md`, the `memory list` decision).
5. `node:sqlite` exposes no hook to register a tokenizer. `DatabaseSync.prototype` has `function` and `aggregate` but no tokenizer method on v24.22.2. Checked in planning, and recorded in `shared-orchestration-scoped-agent-memory-2-identifier-split-and-search-query.md`, Assumption 4.
6. A first switch to WAL on a rollback-mode file fails at once with `database is locked` while another connection holds a write transaction, and the busy timeout option does not prevent it. Checked in planning: `PRAGMA journal_mode=WAL` failed at once with the timeout option set and also with it unset. The source's stated reason for the order is therefore not reproduced, as Design decisions notes.
7. FTS5 is compiled into the runtime, and the `rank` setting is stored in a `<table>_config` table as `k` and `v` columns. `PRAGMA compile_options` on v24.22.2 lists `ENABLE_FTS5`. After `INSERT INTO f(f, rank) VALUES('rank', 'bm25(4.0, 1.0)')`, `f_config` holds a `rank` row. Checked in planning. Source: https://sqlite.org/fts5.html.
8. The directory helpers this subplan imports do not exist in the repo yet. `src/memory/` is absent today, so `memoryStorePath(id)` comes from subplan 1's Requirement 5 (`shared-orchestration-scoped-agent-memory-1-memory-directory-and-state-registry.md`), which quotes "`memoryStorePath(id)` returns the absolute path".

## Existing functionality

1. The `node:sqlite` precedent for opening a file path: `src/connections.ts:59` `database = new DatabaseSync(dbPath(name));`.
2. The house `toISOString` use for a stored or displayed timestamp: `src/harness/artifact-name.ts:10` `const stamp = new Date(timestamp).toISOString()`.
3. The file-size rule: `eslint.config.mjs:62` `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],`, which applies to `src/` production files and exempts tests.
4. The temp-directory test convention: `src/state/reaper.test.ts:22` `root = mkdtempSync(path.join(tmpdir(), 'janus-reaper-'));`, removed in an `afterEach`.
5. The directory and path helpers from subplan 1 (not yet in the repo): `src/memory/directory.ts` `memoryStorePath(id)` and `initMemoryDirectory(projectDir)`.
6. Transaction helper: None found. `src/database/` runs statements through `exec` and has no `BEGIN` or `COMMIT` helper, so `runInTransaction` is new code.

## Implementation steps

Every step's build command is `$janissary/scripts/run.mjs check-diff`, and each step leaves the tree green on its own. Import every symbol directly from its defining module with a `.js` extension, and add no re-export, per `ai/guidelines/imports-and-barrel-files.md`.

1. Add `src/memory/schema.ts`, exporting `createMemorySchema(database)` and `hasRecordsTable(database)`. `createMemorySchema` creates the `records` table, the `meta` table, the `records_fts` table, and the three triggers, and it writes the rank setting. Every object uses `IF NOT EXISTS`. The function opens no transaction, because its caller does. `hasRecordsTable` checks the schema catalog for `records`. Add `src/memory/schema.test.ts` as listed under Tests. Run `$janissary/scripts/run.mjs check-diff`.
2. Add `src/memory/store.ts`, exporting the `MemoryStoreHandle` type, `openMemoryStore(id)`, `runInTransaction`, `closeMemoryStore`, and `readMemoryStoreCreated`, as Requirements 1 to 7 describe. It imports `memoryStorePath` from `./directory.js` and the schema functions from `./schema.js`. `openMemoryStore` creates the parent directory with a recursive mkdir, constructs the `DatabaseSync` with the timeout option, and runs the WAL pragma. Then, inside `runInTransaction` with the write flag set, it checks `hasRecordsTable` and, when `records` is absent, calls `createMemorySchema` and inserts the one meta row with the creation time. If anything throws after the connection exists, the function closes the connection and rethrows. `readMemoryStoreCreated` checks that the path exists before it constructs a connection. Add `src/memory/store.test.ts` as listed under Tests. The file stays well under 200 lines, so no extraction is planned. Run `$janissary/scripts/run.mjs check-diff`.
3. Append the `## Store` section described in Requirement 8 to `product/specs/agent-memory.md`, which subplan 2 already created. Leave its title, introduction, and query sections alone. Run `$janissary/scripts/run.mjs check-diff`.

The file list is `src/memory/schema.ts`, `src/memory/store.ts`, their two tests, and `product/specs/agent-memory.md`, plus `src/memory/directory.ts` from subplan 1, which subplan 1 provides and which must land first. No existing production file is edited. Nothing imports the new modules until subplan 4 lands, so check-diff is green at this subplan's commit.

## UI design

None. This subplan adds no user-visible surface.

## Tests

- `src/memory/store.test.ts` (colocated). It uses a temporary project directory made with `mkdtempSync` under `tmpdir()`, points `initMemoryDirectory` at it, and removes it in `afterEach`, as `src/state/reaper.test.ts:22` does.
  - A first open of a new well-formed id creates `<projectDir>/.janissary/memory/<uuid>.sqlite` (Requirement 1; source requirement 26).
  - On the open handle, `PRAGMA journal_mode` returns `wal` and `PRAGMA busy_timeout` returns `5000` (Requirement 1; source requirement 35).
  - The `meta` table holds exactly one row, with id 1, and its `created` value matches the ISO 8601 UTC shape, for example `2026-11-30T14:02:11.482Z` (Requirement 2).
  - A second open of the same file does not fail, and the `meta` row and the rank setting in `records_fts_config` are unchanged (Requirements 2 and 4).
  - `runInTransaction` returns the work's value and commits when `work` returns (Requirement 5).
  - `runInTransaction` with a `work` that throws leaves no row behind and rethrows the same error (Requirement 5).
  - After `closeMemoryStore` on a store holding a written row, the store file exists and no `<uuid>.sqlite-wal` or `<uuid>.sqlite-shm` remains (Requirement 6).
  - `readMemoryStoreCreated` returns the stored `created` string (Requirement 7).
  - `readMemoryStoreCreated` on a path that does not exist returns `undefined` and creates no file (Requirement 7).
  - `readMemoryStoreCreated` on a file that the test writes with only a `meta` table returns the string and leaves no `records` table behind (Requirement 7).
  - `readMemoryStoreCreated` on a non-SQLite file returns `undefined` (Requirement 7).
  - `readMemoryStoreCreated` on a real store leaves no `-wal` or `-shm` file behind after it returns (Requirement 7).
- `src/memory/schema.test.ts` (colocated). It uses an in-memory connection (`:memory:`) and calls `createMemorySchema` inside a transaction the test opens. It opens no store file.
  - `hasRecordsTable` is false on an empty connection and true after `createMemorySchema` (Requirement 2).
  - The rank setting in `records_fts_config` reads `bm25(4.0, 1.0, 2.0, 0.5)` (Requirement 4).
  - The triggers `records_ai`, `records_au`, and `records_ad` exist by name (Requirement 3).
  - A row inserted into `records` is found by `MATCH` on a word in `title`, and by `MATCH` on a whole identifier in `identifiers` (Requirements 2 and 3).
  - An update that changes `title` leaves no hit for the old word and a hit for the new one (Requirement 3).
  - A delete leaves no hit for the deleted row (Requirement 3).

## Out of scope

- The record, search, get, update, and remove SQL and its tests (subplan 4).
- The identifier splitter and the query translator (subplan 2).
- Error texts and the JSON shape of results (subplans 5, 6, and 7).
- Any action, MCP tool, or command (subplans 5 onward).
- A cache of open connections, any lock other than SQLite's own, and any retry of a locked first open.
- The launch sweep over `.janissary/memory/` (subplan 16).

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes at this subplan's commit. That proves lint, typecheck, and the touched tests are green. It does not prove the store works.
2. Reading check: open `src/memory/store.ts` and confirm three things. `openMemoryStore` passes the timeout in the `DatabaseSync` options before any statement runs. `readMemoryStoreCreated` tests that the path exists before it constructs a connection, and it has no `readOnly` option, no `journal_mode` pragma, and no schema call. `closeMemoryStore` runs the checkpoint before the close, and `openMemoryStore` closes the connection when a step throws. A failure looks like a `readOnly` option in the read path, a schema call reached without the presence check, or no close on a thrown error.
3. Concrete manual check: run `npx vitest run src/memory/store.test.ts src/memory/schema.test.ts` and confirm every case passes, including the closed-store case and the missing-path case. Then, from the repository root, run `node --import tsx -e` with a dynamic import of `./src/memory/store.ts`. The script calls `initMemoryDirectory` on a scratch project directory outside the repository, opens a store, prints `PRAGMA journal_mode` through the handle's `database` field, closes the store, and lists the scratch `.janissary/memory/` directory. Expect `wal` while the store is open, and after close exactly one file named `<uuid>.sqlite`, with no `-wal` or `-shm` file beside it. A failure looks like a journal mode other than `wal`, or a `-wal` file left after close.
