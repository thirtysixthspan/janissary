# Add the record, get, update, remove, and search operations over the memory store

**Complexity: 6/10** — ~100 added production lines, 20 requirements, 18 scenarios, 0 edited files (p=5.86)

## Goal

This is subplan 4 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. It adds the SQL for the five store operations on an open memory store: insert a record, read one, overwrite one, delete it, and run a ranked search. The action layer decides what to call and what to return. Subplan 6 (`shared-orchestration-scoped-agent-memory-6-memory-record-get-update-remove.md`) owns the record, get, update, and remove actions, and subplan 7 (`shared-orchestration-scoped-agent-memory-7-memory-search-and-dispatch.md`) owns the search action and the dispatcher. This subplan decides how each row is written and found. Nothing here validates input, formats text for a caller, or opens a transaction.

## Requirements

1. `insertRecord(handle, record)` adds one row whose `title`, `content`, and `identifiers` are the values given, with `title` stored as an empty string when the record has none (source requirement 23).
2. `insertRecord` stores `refs` as a JSON array of the given strings and computes `refs_text` as those strings joined by single spaces (source requirement 24).
3. `insertRecord` sets `created` and `updated` to the same ISO 8601 UTC string the caller passes (source requirement 25).
4. `insertRecord` returns the new row's integer id as a JavaScript number (source requirement 5).
5. `getRecord(handle, id)` returns the row's `title`, `content`, `refs` as an array, `created`, and `updated`, with no `id` field, because the action adds the id it was given (source requirement 18).
6. `getRecord` returns `undefined` when no row has that id.
7. `updateRecord(handle, record)` overwrites `title`, `content`, `refs`, `refs_text`, `identifiers`, and `updated` of the row whose id the record carries, using one SQL `UPDATE` (source requirements 19 and 20, and the design decision "Updates use `UPDATE`, never `REPLACE`"). After it, a search for a word the old row held no longer finds the row.
8. `updateRecord` leaves `created` unchanged.
9. `updateRecord` returns `true` when it changed a row and `false` when no row has that id.
10. `removeRecord(handle, id)` deletes the row, and the `records_ad` trigger removes its index entry in the same statement (source requirement 22).
11. `removeRecord` returns `true` when it deleted a row and `false` when no row has that id.
12. `searchRecords(handle, match, limit)` passes `match` as the bound parameter of `MATCH` and never builds SQL text from it (source design decision "A pure parser translates the search string into safe FTS5 syntax ... bound as a parameter").
13. `searchRecords` orders hits by the `rank` column of `records_fts`, so the best BM25 match comes first (source requirement 6).
14. `searchRecords` returns at most `limit` hits, applying the limit it receives with no default and no clamp (source requirement 9).
15. Each hit has the fields `id`, `title`, `refs` as an array, `updated`, and `snippet`, and no `content` field (source requirement 10).
16. Each hit's `snippet` is taken from the `content` column with empty start and end markers, `…` as the ellipsis, and at most 32 tokens (source requirement 10).
17. A term that appears only in `identifiers` finds its row (source requirement 16, at the index level).
18. A term that appears only in `refs_text` finds its row, so the quoted path `"src/mcp/handler.ts"` matches a record whose references name that path (source requirement 24, at the index level).
19. For one term, a match in `title` ranks above a match in `refs_text`, which ranks above a match in `content`, because the saved weights are 4.0, 2.0, and 1.0 (subplan 3 Requirement 4; source requirement 6).
20. A search that matches no row returns `[]` and does not throw (source requirement 7, at the store level).

## Design decisions

- The caller supplies the timestamp and the identifier text. The store takes both as arguments so tests can pin them, and so the action owns one clock read per call. The identifier text comes from `splitIdentifiers` in `src/memory/identifiers.ts` (subplan 2), which this subplan never imports.
- The store computes `refs_text` from `refs`, because it is a fixed function of the stored value and no caller should be able to pass a mismatched pair.
- The five functions run statements only. None of them opens, commits, or rolls back a transaction. The action in subplan 6 (record, get, update, remove) and the action in subplan 7 (search) each wrap their store calls in one `runInTransaction` from subplan 3, with the write flag set for insert, update, and remove and cleared for get and search. That keeps the source's one transaction per action (source requirement 35). Transactions do not nest (subplan 3 Requirement 5), so a function that began its own would fail inside the action's transaction. The tests wrap their calls the same way.
- `updateRecord` takes a complete row. The action merges the changed fields into the row it read inside the same transaction (subplan 6), so the update argument carries `title` and `content` as strings and `refs` as an array, and an empty `title` or an empty `refs` clears the field. The insert argument differs only in that `title` may be absent.
- `updateRecord` writes whole rows. It is simpler than a column-by-column update, and it keeps the trigger's delete-then-insert pair on one set of old and new values.
- `UPDATE` is required, and `REPLACE` is not an option. Assumption 4 shows that a `REPLACE` on a row leaves the row's old words in the index. The source gives "external-content tables treat `REPLACE` as abort" as the reason, which is not what happens on Node v24.22.2. The decision stands on the measured behavior.
- `searchRecords` takes a `match` string that subplan 2's `parseMemoryQuery` in `src/memory/query.ts` has already translated and validated. It does not check syntax, because subplan 2 has refused every unsafe form, and a SQLite error from `MATCH` is a bug that should surface rather than be hidden.
- `searchRecords` trusts `limit`. Subplan 5 checks that it is a whole number from 1 to 50, and subplan 7 supplies the default of 10.
- The snippet reads column index 1 of `records_fts`. Subplan 3 lists the index columns as title, content, refs_text, identifiers, so content is the second column (Assumption 2).
- Dependencies: this subplan needs subplan 3 to land first, for the handle type, `runInTransaction`, the schema, and the triggers. Its test also calls `initMemoryDirectory` from subplan 1, which subplan 3 already depends on. It depends on subplan 2 only for the format of the identifier text the caller produces, and it imports no symbol from subplan 2.

## Preserved behavior

None found

## Assumptions

1. `records_fts` is an external-content FTS5 table over `records`, joined by rowid, because subplan 3 declares it with `content='records'` and `content_rowid='id'` (`./shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:17`). Checked in planning on Node v24.22.2 with an in-memory copy of that DDL: a word held only in `content` returned the row's id from `MATCH`.
2. `snippet(records_fts, 1, …)` takes the column index of `content`, which is 1 because subplan 3 lists the index columns as `title`, `content`, `refs_text`, and `identifiers` (`./shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:17`). Checked in planning: a 201-word content with empty markers returned a snippet of 32 whitespace-separated pieces, and the cut ends carried `…`.
3. `ORDER BY` on the `rank` column orders by BM25 with the saved weights `bm25(4.0, 1.0, 2.0, 0.5)` (`./shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:21`). Checked in planning: a title match came first, a refs_text match second, and a content match last.
4. A `REPLACE` on a `records` row leaves the row's old words in the index, because SQLite fires the delete trigger for a REPLACE-induced delete only when `recursive_triggers` is on, and it is off by default. Checked in planning: after `REPLACE INTO records` on id 1, a `MATCH` on the old content still returned row 1, and the new content matched too. The source's stated reason is at `./product/plans/complete/shared-orchestration-scoped-agent-memory.md:125`, "Updates use `UPDATE`, never `REPLACE`, which external-content tables treat as abort."
5. The `node:sqlite` statement API takes bound `?` parameters, `run` returns a `changes` count and a `lastInsertRowid` as JavaScript numbers, and `all` returns row objects (`src/database/write.ts:25` `const result = database.prepare(sql).run(...parameters);`, `src/database/grid.ts:22` `const rows = database.prepare(sql).all(...parameters);`). Checked in planning: one insert returned `changes` 1 and a numeric `lastInsertRowid`.
6. In a join with `records`, `ORDER BY records_fts.rank` and `snippet(records_fts, …)` resolve against the FTS table. Checked in planning with the same DDL as Assumption 1, so the search SQL can join `records` to read `title`, `updated`, and `refs`.

## Existing functionality

1. The bound-parameter read: `src/database/grid.ts:22` `const rows = database.prepare(sql).all(...parameters);`. `getRecord` and `searchRecords` use the same form.
2. The bound-parameter write with its change count: `src/database/write.ts:25` `const result = database.prepare(sql).run(...parameters);`, read as `Number(result.changes)` at `src/database/write.ts:26`. `updateRecord` and `removeRecord` use this to return their true or false.
3. The handle and transaction helper from subplan 3: `src/memory/store.ts` `MemoryStoreHandle`, whose only field is `database`, and `runInTransaction(handle, write, work)`, as `./shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:13` and `:22` define them. This subplan reads the connection only through `handle.database`.
4. The schema and triggers from subplan 3: the `records` table, the `records_fts` table, and the triggers `records_ai`, `records_au`, and `records_ad`, in `src/memory/schema.ts` (`./shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:20`).
5. The file-size rule: `eslint.config.mjs:62` `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],`. The new file is planned at about 100 counted lines, so it needs no extraction.

## Implementation steps

Every step's build command is `$janissary/scripts/run.mjs check-diff`, and each step leaves the tree green on its own. Import every symbol directly from its defining module with a `.js` extension, and add no re-export, per `ai/guidelines/imports-and-barrel-files.md`.

1. Add `src/memory/records.ts`, exporting `insertRecord`, `getRecord`, `updateRecord`, `removeRecord`, and `searchRecords` as Requirements 1 to 20 describe. Each function takes the handle from subplan 3 and runs its statements on `handle.database`. None of them calls `runInTransaction`, and none opens or closes a connection (see Design decisions). The file imports only the `MemoryStoreHandle` type from `./store.js`. One private helper parses the stored `refs` JSON into a string array, and both `getRecord` and `searchRecords` return `refs` through it, so every function that returns a row returns the same array shape. The parsed JSON and each row field are narrowed with type guards rather than `as` casts, because `@typescript-eslint/no-unsafe-assignment` and `@typescript-eslint/no-unsafe-member-access` are errors for `src/**/*.ts` (`AGENTS.md`, ESLint rules).
2. Add `src/memory/records.test.ts` (listed under Tests). It makes a temporary project directory with `mkdtempSync` under `tmpdir()`, calls `initMemoryDirectory` from `src/memory/directory.ts` on it, and opens a real store through `openMemoryStore`. Every call goes inside `runInTransaction`, with the write flag set for insert, update, and remove and cleared for get and search, the way the actions do. It removes the directory in `afterEach`, as `src/state/reaper.test.ts:22` and `:25` do.
3. Run `$janissary/scripts/run.mjs check-diff`. No caller exists until subplan 6, so the tree stays green.

The file list is `src/memory/records.ts` and `src/memory/records.test.ts`, both new. They import `src/memory/store.ts` and `src/memory/directory.ts` from subplans 3 and 1, which must land first. No existing production file is edited.

## UI design

None. The operations are internal to the feature until the actions call them.

## Tests

- `src/memory/records.test.ts`, colocated, against a real store in a temporary directory, with every call inside `runInTransaction`:
  - Insert then get returns the same `title`, `content`, and `refs` array, and the result has no `id` key (Requirements 1, 2, 4, 5).
  - An insert with no title stores the empty string (Requirement 1).
  - An insert with two references stores `refs` as a JSON array, and the `records` row read through `handle.database` holds `refs_text` equal to the two references joined by one space (Requirement 2).
  - `created` and `updated` both equal the timestamp the test passes, and an update leaves `created` at that value while setting `updated` (Requirements 3 and 8).
  - Two inserts return numbers, and the second is one greater than the first (Requirement 4).
  - Get of a missing id returns `undefined` (Requirement 6).
  - An update writes every given column, returns `true`, and makes a search for a word the old row held miss the row while a search for a new word finds it (Requirements 7 and 9).
  - An update of a missing id returns `false` (Requirement 9).
  - An update with `refs` of `[]` stores an empty array, stores an empty `refs_text`, and makes a search for the old reference word return nothing (Requirements 2 and 7; source requirement 20).
  - Two sequential updates leave the second value (Requirement 7; source requirement 21 at the store level).
  - Remove deletes the row, and a search for its only word returns `[]`. Remove returns `true`, and remove of a missing id returns `false` (Requirements 10 and 11).
  - A search finds a word that is only in `identifiers`, using identifier text `validatequestionargs validate question args` for a `question` search (Requirement 17).
  - A search for the quoted string `"src/mcp/handler.ts"` finds a row whose only reference is `src/mcp/handler.ts#createHandler` (Requirement 18).
  - Three rows each hold the same word in a different column only, `title`, `refs`, or `content`, with the identifiers text empty and the other columns the same length in words. The title row ranks first, the refs row second, and the content row last (Requirement 19).
  - Five rows match, and a search with limit 2 returns two hits in rank order (Requirements 13 and 14).
  - Each hit has exactly the keys `id`, `title`, `refs`, `updated`, and `snippet`, `refs` is an array, and no `content` key is present (Requirement 15).
  - A 200-word content holding one matching word yields a snippet whose whitespace-separated pieces, after removing `…`, number at most 32, each of which is a word of the content, and which contains `…` (Requirement 16).
  - A search that matches nothing returns `[]` on a store that holds rows and on an empty store (Requirement 20).
  - Requirement 12 is checked by reading, under Verification, because a test cannot see how the string reached SQLite.

## Out of scope

- Input validation, the error texts, and the JSON shape of the record, get, update, and remove results (subplans 5 and 6). The search hit's JSON key order and its default limit belong to subplan 7.
- Opening, closing, the schema, and `runInTransaction` (subplan 3), and the search translation and its refusal reasons (subplans 2 and 7).
- The timestamp format and the identifier text, which the caller produces.
- Size limits on content, title, or references. Source requirement 33 says there are none, and subplan 6 tests a 1 MB content round trip.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes. That proves lint, typecheck, and the touched tests are green. It does not prove the index works, so the two checks below are needed.
2. Reading check: open `src/memory/records.ts` and confirm three things. The update statement names all six columns it writes. No statement or string in the file contains `REPLACE`, and no function in the file calls `runInTransaction` or contains `BEGIN`, `COMMIT`, or `ROLLBACK`. `searchRecords` passes the match string as a bound parameter, and no template literal or `+` concatenation in the file includes the `match` argument. A failure looks like `REPLACE` in a statement, a `BEGIN` inside a store function that would fail inside the action's transaction, or the match text inside a template literal.
3. Concrete check: run `npx vitest run src/memory/records.test.ts` and confirm every case passes, including the ranking case and the snippet case. Then, from the repository root, run `node --import tsx -e` with dynamic imports of `./src/memory/records.ts`, `./src/memory/store.ts`, and `./src/memory/directory.ts`. The script points `initMemoryDirectory` at a scratch directory outside the repository, opens a store with a new `randomUUID()`, inserts a record with the identifier text `validatequestionargs validate question args` inside a write `runInTransaction`, runs `searchRecords` with the match `"question"` and limit 10 inside a read `runInTransaction`, prints the hits, and closes the store. Expect one hit with the inserted title, a `snippet` string, and no `content` key. A failure looks like zero hits, which means the identifiers column is not indexed, a SQLite error text from `MATCH`, or a hit that carries `content`.
