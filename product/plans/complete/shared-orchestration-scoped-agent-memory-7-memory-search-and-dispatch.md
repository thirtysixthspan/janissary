# Add the ranked search action and the runner that dispatches a checked memory request

**Complexity: 6/10** — ~80 added lines, 1 edited file (actions.ts from subplan 6), 20 requirements, 17 test scenarios (p=6.08)

## Goal

This is subplan 7 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. It adds the search action, which turns a search string into a ranked list of hits, and the runner entry point `runMemoryAction`, which takes one checked request and routes it to its action. After this subplan, every memory request that subplan 5 can produce has one place to go. A malformed store id never reaches the runner, because the validator refuses it first, so no file is created for it. The surfaces that call the runner come in later subplans: 9 (MCP), 15 (far side), and 18 (command).

## Requirements

1. `runMemoryAction(request)` returns `{ text, isError }`. It routes `record` to `recordMemory`, `get` to `getMemory`, `update` to `updateMemory`, and `remove` to `removeMemory`, the four functions from subplan 6, and it routes `search` to `searchMemory` in this subplan. Each route receives the checked request, and the runner returns the route's result unchanged. Source requirements 5, 6, 18, 19, and 22 name these five actions.
2. A search with no matches returns `[]`. Source requirement 7.
3. A search with no `limit` returns at most 10 hits. Source requirement 8.
4. A search with a `limit` from 1 to 50 returns at most that many hits. Source requirement 9.
5. Hits come in BM25 order, best first. Source requirement 6.
6. Each hit is an object with the keys `id`, `title`, `refs`, `updated`, and `snippet`, in that order. Source requirement 10.
7. A hit never carries a `content` key. Source requirement 10.
8. A hit's `snippet` is the 32-token snippet from subplan 4, with no highlight markers and `…` as the ellipsis. Source requirement 10.
9. A search whose query translates runs against the store and returns its hits as compact JSON with `isError` false. Source requirement 6, and the user answer "Compact JSON for every action".
10. A keyword query finds the records that hold the word. Source requirement 11.
11. A quoted phrase query finds the records whose text holds that phrase. Source requirement 12.
12. A prefix query with a trailing `*` finds the records holding a word that starts with the stem. Source requirement 13.
13. A Boolean query with uppercase `AND`, `OR`, and `NOT`, and with parentheses, finds the records that satisfy it. Source requirement 14.
14. A search for `question args` finds a record whose content is `createHandler registers validateQuestionArgs`, through the identifier text. Source requirement 16, end to end.
15. A query the translator refuses returns `Invalid memory search: <problem>. Example: "exact phrase" OR prefix* AND NOT term` with `isError` true, where `<problem>` is the problem name subplan 2 returns. Source requirement 17.
16. A refused query opens no store, so it creates no store file. Source requirement 17, "searches nothing".
17. A search with no `query`, or with a query of only whitespace, is refused with `empty query` as its problem. Source requirement 17, "no terms".
18. A request with a malformed store id is refused by `validateMemoryArgs` with the store-id text, so a caller that stops on `{ error }` never reaches the runner, and no `.janissary/memory/` file appears. Source requirement 27 at the runner level.
19. A record, get, update, or remove request for a well-formed id with no store file creates the store on that first call. Source requirement 26.
20. A search request for a well-formed id with no store file creates the store and returns `[]`, because searching is also a store action. Source requirement 26.

## Design decisions

- The search function is `searchMemory(request)` in `src/memory/search.ts`. It takes the search variant of the `MemoryRequest` union (Assumption 11) and returns `{ text, isError }`. The dispatcher `runMemoryAction` is added to `src/memory/actions.ts`, beside the four record functions from subplan 6 (Assumption 16), so the dispatcher is the one place that knows all five actions.
- `searchMemory` parses before it opens a store. It hands the request's `query`, which may be absent, to `parseMemoryQuery` (Assumptions 7 and 9). Only the translated `match` string goes further. On `{ error }` it returns the refusal and calls no store function, so a refused search creates no file. Parsing before any I/O is the rule in `ai/guidelines/architecture-principles.md` section 4 (Existing functionality 8).
- The refusal text is built by one private function in `search.ts` from the problem name, and the fixed example stays in that function. The text is exactly `Invalid memory search: <problem>. Example: "exact phrase" OR prefix* AND NOT term`, with straight double quotes around the phrase in the example.
- The empty-query refusal is not decided here. `validateMemoryArgs` lets a missing or whitespace query through (Assumption 13), and `parseMemoryQuery` returns `empty query` for it (Assumption 8). The search action only wraps that problem name.
- After a successful parse, `searchMemory` opens the store before a `try`, as subplan 6 does (Assumption 18). It runs `searchRecords` through `runInTransaction` with the write flag cleared (Assumption 22). The store is closed in the `finally` (Assumption 23). A read transaction is used because search writes nothing, and `BEGIN IMMEDIATE` would take the write lock for no reason.
- The limit is applied in this module. The validator never fills a default (Assumption 14), so `searchMemory` passes the request's `limit` when it is present and 10 when it is absent. The default is a named value in `search.ts`, not a literal inside the call. `searchRecords` applies whatever it receives (Assumption 2), so the 50 ceiling is the validator's check alone.
- Each hit is built as a new object with the five keys in Requirement 6, in that order, by one private mapping function in `search.ts`. The subplan 4 row is not passed through, because its key order is not this subplan's contract, and the mapping is the one place that drops `content` (Assumptions 4 and 5). The subplan 4 snippet is copied as given.
- The result text is the JSON of the hit array with no spaces, so `[]` is the text for no matches (Requirement 2).
- Errors propagate. A failed open, a SQLite error from `MATCH`, or a throw from the work callback is not caught and is not turned into text, the same choice subplan 6 makes (Assumption 19). A SQLite error from `MATCH` is a bug that should surface, because subplan 2 refuses every unsafe form first (Assumption 9 and subplan 4).
- A search that matches nothing still opens the store, which creates it. The source plan decided that any well-formed id creates a store on any action (source design decision "A call naming any well-formed id with no file creates a new empty store"), and searching is one of those actions.
- The four functions from subplan 6 are not edited. `actions.ts` gains one import from `./search.js` and one new exported function. `search.ts` does not import from `actions.ts`, which would create an import cycle.
- The runner trusts its input, as subplans 6 and 7 both say (Assumption 15). It does not call `validateMemoryArgs`. A malformed store id that somehow reached it would fail in `memoryStorePath` before any directory is created (Assumption 21), so the validator is the refusal and this is only the backstop.
- Dependencies: this subplan depends on the subplans whose contracts it imports. Subplan 1 is the directory module under `openMemoryStore`. Subplan 2 supplies `parseMemoryQuery`. Subplan 3 supplies the handle, the open, transaction, and close helpers. Subplan 4 supplies `searchRecords`. Subplan 5 supplies `MemoryRequest` and `validateMemoryArgs`. Subplan 6 supplies the four record functions and their file. The bare file names are `shared-orchestration-scoped-agent-memory-1-memory-directory-and-state-registry.md` through `shared-orchestration-scoped-agent-memory-6-memory-record-get-update-remove.md`. All six must land first, and nothing later is needed to compile.

## Preserved behavior

None found

## Assumptions

1. Subplan 4's `searchRecords(handle, match, limit)` passes `match` as the bound parameter of `MATCH`: `shared-orchestration-scoped-agent-memory-4-store-records-and-search-sql.md:22`, "`searchRecords(handle, match, limit)` passes `match` as the bound parameter of `MATCH`".
2. Subplan 4's `searchRecords` applies the limit it receives with no default and no clamp: `shared-orchestration-scoped-agent-memory-4-store-records-and-search-sql.md:24`, "applying the limit it receives with no default and no clamp".
3. Subplan 4's `searchRecords` orders hits by the `rank` column, so the best BM25 hit comes first: `shared-orchestration-scoped-agent-memory-4-store-records-and-search-sql.md:23`, "orders hits by the `rank` column of `records_fts`".
4. Subplan 4's hit has the fields `id`, `title`, `refs` as an array, `updated`, and `snippet`: `shared-orchestration-scoped-agent-memory-4-store-records-and-search-sql.md:25`, "Each hit has the fields `id`, `title`, `refs` as an array, `updated`, and `snippet`".
5. Subplan 4's snippet is taken from `content` with empty markers, `…` as the ellipsis, and at most 32 tokens: `shared-orchestration-scoped-agent-memory-4-store-records-and-search-sql.md:26`, "with empty start and end markers, `…` as the ellipsis, and at most 32 tokens".
6. Subplan 4's five record operations open no transaction, so the search action's `runInTransaction` is the only one: `shared-orchestration-scoped-agent-memory-4-store-records-and-search-sql.md:36`, "None of them opens, commits, or rolls back a transaction."
7. Subplan 2's `parseMemoryQuery(query)` returns either `{ match }` or `{ error }`: `shared-orchestration-scoped-agent-memory-2-identifier-split-and-search-query.md:24`, "It returns either `{ match }`, a string holding the FTS5 expression for the caller to bind, or `{ error }`".
8. Subplan 2's `{ error }` carries one of four problem names, `unbalanced quote`, `unbalanced parentheses`, `dangling operator`, or `empty query`: `shared-orchestration-scoped-agent-memory-2-identifier-split-and-search-query.md:24`, "one of the four problem names `unbalanced quote`, `unbalanced parentheses`, `dangling operator`, or `empty query`".
9. Subplan 2's translator entry is `src/memory/query.ts`, and its tokenizer is the separate `src/memory/query-tokens.ts`: `shared-orchestration-scoped-agent-memory-2-identifier-split-and-search-query.md:72`, "Add `src/memory/query-tokens.ts`, the tokenizer" and "which exports `parseMemoryQuery`". The search action imports only `parseMemoryQuery`.
10. Subplan 5's `validateMemoryArgs(args)` returns either a checked request or `{ error }`: `shared-orchestration-scoped-agent-memory-5-memory-request-validation.md:11`, "`validateMemoryArgs(args)` returns either a checked request or `{ error }`, never both."
11. Subplan 5's `MemoryRequest` is a union on `action` with one variant per action: `shared-orchestration-scoped-agent-memory-5-memory-request-validation.md:25`, "a union on `action` with one variant per action".
12. Subplan 5 carries a `search` request's `query` and `limit` only when they are given: `shared-orchestration-scoped-agent-memory-5-memory-request-validation.md:28`, "`search` carries `memory` and `action`, plus `query` and `limit` when they are given."
13. Subplan 5 accepts a `search` call with no `query` and a whitespace-only `query`: `shared-orchestration-scoped-agent-memory-5-memory-request-validation.md:21`, "A `search` call with no `query` is a valid request, and so is one whose query is only whitespace."
14. Subplan 5 fills in no defaults, and the default search limit of 10 belongs to subplan 7: `shared-orchestration-scoped-agent-memory-5-memory-request-validation.md:31`, "This function fills in no defaults" and "subplan 7 supplies the default limit of 10".
15. The runner and the search action switch on `action` and never re-check fields: `shared-orchestration-scoped-agent-memory-5-memory-request-validation.md:25`, "switch on `action` and never re-check fields".
16. Subplan 6 exports the four record functions from `src/memory/actions.ts`, one each, and each takes its own variant of `MemoryRequest`: `shared-orchestration-scoped-agent-memory-6-memory-record-get-update-remove.md:36`, "The four functions are exported from `src/memory/actions.ts`, one each."
17. Subplan 6's results carry `isError` false on success, and only the not-found text carries `true`: `shared-orchestration-scoped-agent-memory-6-memory-record-get-update-remove.md:45`, "Success results carry `isError` false, and only the not-found text carries `true`."
18. Subplan 6 opens its store before its `try`, so a failed open leaves no handle to close: `shared-orchestration-scoped-agent-memory-6-memory-record-get-update-remove.md:44`, "The open call sits before the `try`, so a failed open leaves no handle to close."
19. Subplan 6 catches no error except the not-found case: `shared-orchestration-scoped-agent-memory-6-memory-record-get-update-remove.md:43`, "Nothing catches an error other than the not-found case."
20. Subplan 3's `openMemoryStore(id)` returns a `MemoryStoreHandle` whose only field is `database`: `shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:13`, "The function returns a `MemoryStoreHandle` whose only field, `database`, is the connection."
21. Subplan 3's `openMemoryStore` makes a malformed id throw from `memoryStorePath` before any directory is created: `shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:13`, "A malformed id makes `memoryStorePath` throw before any directory is created."
22. Subplan 3's `runInTransaction(handle, write, work)` runs `work` in `BEGIN IMMEDIATE` when `write` is true and in `BEGIN` when it is false: `shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:22`, "runs `work` inside `BEGIN IMMEDIATE` when `write` is true and inside `BEGIN` when it is false."
23. Subplan 3's `closeMemoryStore(handle)` checkpoints the WAL and then closes the connection: `shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:23`, "runs `PRAGMA wal_checkpoint(TRUNCATE)` and then closes the connection."

## Existing functionality

1. The `{ text, isError }` result shape: `src/mcp/tools.ts:3` `export type ToolResult = { text: string; isError: boolean };`.
2. The record functions and the dispatch point beside them: `src/memory/actions.ts` from subplan 6, where `recordMemory`, `getMemory`, `updateMemory`, and `removeMemory` are exported (`shared-orchestration-scoped-agent-memory-6-memory-record-get-update-remove.md:36`).
3. The search SQL: `src/memory/records.ts` `searchRecords` from subplan 4 (`shared-orchestration-scoped-agent-memory-4-store-records-and-search-sql.md:22`).
4. The query translator: `src/memory/query.ts` `parseMemoryQuery` from subplan 2 (`shared-orchestration-scoped-agent-memory-2-identifier-split-and-search-query.md:24`).
5. The open, transaction, and close helpers and the `MemoryStoreHandle` type: `src/memory/store.ts` from subplan 3 (`shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md:13`, `:22`, and `:23`).
6. The temp-directory test convention: `src/state/reaper.test.ts:22` `root = mkdtempSync(path.join(tmpdir(), 'janus-reaper-'));`, removed in an `afterEach`.
7. The file-size rule: `eslint.config.mjs:62` `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],`.
8. The parse-pure rule: `ai/guidelines/architecture-principles.md:35` "A parser returns a value; it never spawns a process, touches the filesystem, mutates state, or writes to a transcript."

## Implementation steps

Every step's build command, and the check that proves the step green, is `$janissary/scripts/run.mjs check-diff`. Import every symbol directly from its defining module with a `.js` extension, and add no re-export, per `ai/guidelines/imports-and-barrel-files.md`.

1. Extract the open, transaction, and close helper that subplan 6's repairs put in `src/memory/actions.ts` (`withMemoryStore` and its private `closeReportingFailure`) into a new module `src/memory/with-store.ts`, exporting `withMemoryStore`, and import it back into `actions.ts`. This is needed because `search.ts` must reuse the helper, which closes the store and reports a close failure on standard error without replacing the result, and `search.ts` may not import `actions.ts` (an import cycle, since `actions.ts` imports `search.ts`). The helper's body is unchanged.
2. Add `src/memory/search.ts`, exporting `searchMemory(request)` as Requirements 2 to 17 and 20 describe. It imports `parseMemoryQuery` from `./query.js`, the functions `openMemoryStore`, `runInTransaction`, and `closeMemoryStore` and the `MemoryStoreHandle` type from `./store.js`, `searchRecords` from `./records.js`, and the search variant of `MemoryRequest` as a type-only import from `./validate.js`. The function runs in this order. It parses the request's query, and on `{ error }` it returns the refusal text from a private function with `isError` true, before any store call. Otherwise it calls `withMemoryStore` from `./with-store.js` with the write flag false (which opens the store, runs the work in a read transaction, and closes the store in a `finally`), runs `searchRecords` inside it with the limit from the request or the named default of 10, maps each returned row to a hit through a private mapping function, and returns the hit array as compact JSON with `isError` false. It imports `withMemoryStore` instead of `openMemoryStore`, `runInTransaction`, `closeMemoryStore`, and `MemoryStoreHandle` directly. The file stays well under 200 lines, so it needs no extraction. Add `src/memory/search.test.ts` as listed under Tests, and run the check.
3. In `src/memory/actions.ts`, add `runMemoryAction(request)` beside the four functions from subplan 6. It switches on the request's `action`, with one case per action and no default case, so TypeScript narrows the union in each case and a new action fails the typecheck until a case handles it. Each case calls its function with the narrowed request and returns that result unchanged. The new function imports `searchMemory` from `./search.js`, and nothing in `search.ts` imports `actions.ts`. Extend `src/memory/actions.test.ts` with the dispatch cases listed under Tests, and run the check.

The file list is `src/memory/with-store.ts`, `src/memory/search.ts`, `src/memory/search.test.ts`, `src/memory/actions.ts` (edited), and `src/memory/actions.test.ts` (extended). It needs subplans 1 to 6 already on the branch; the only earlier file it edits is `actions.ts`, to move the helper out and add the runner. The plan's own design decision that the search function opens the store before a `try` is met by the shared helper, which does exactly that. No caller of `runMemoryAction` exists until subplan 9, so the tree gains no runtime path.

## UI design

None. The runner's texts are shown by the tool and the command in subplans 9 and 18.

## Tests

`src/memory/search.test.ts`, colocated, against a real store in a temporary directory made as in Existing functionality 6. The test points `initMemoryDirectory` at it and writes each record through `recordMemory` from subplan 6, so the identifier text is computed the way production computes it.

- A search with no matches returns `[]`, both on a store that holds rows and on a new store (Requirement 2).
- With twelve matching records, a search with no limit returns ten hits (Requirement 3), and `limit: 3` returns three (Requirement 4). Both lists are in rank order (Requirement 5).
- A word in a title ranks above the same word in content (Requirement 5).
- Each hit has exactly the five keys in order, with no `content` key (Requirements 6 and 7). Its snippet has at most 32 tokens and no highlight markers (Requirement 8).
- A keyword query, a quoted phrase, a prefix query, and a Boolean query with parentheses each return the expected hits through `searchMemory`, as a compact JSON array with `isError` false (Requirements 9 to 13).
- A record with content `createHandler registers validateQuestionArgs` is found by `question args` (Requirement 14).
- `"unbalanced` returns `Invalid memory search: unbalanced quote. Example: "exact phrase" OR prefix* AND NOT term` with `isError` true, and no store file exists for a new id (Requirements 15 and 16).
- A missing query and a whitespace-only query each return the refusal with `empty query` and `isError` true, and no store file exists for a new id (Requirements 16 and 17).
- A search for a well-formed id with no store file creates `<uuid>.sqlite` and returns `[]` (Requirement 20).

`src/memory/actions.test.ts`, extended from subplan 6:

- For each of the five actions, `runMemoryAction` returns the same text and `isError` as calling the matching function directly with the same request on a fresh store (Requirement 1).
- A malformed store id is refused by `validateMemoryArgs` with `Invalid memory store id "<id>".`, the test then stops as a caller would, and `.janissary/memory/` holds no new file (Requirement 18). The test runs the validator and the runner together, because the runner itself never sees a malformed id.
- Record, get, update, and remove each called through `runMemoryAction` on a well-formed id with no store file create the store file on that first call (Requirement 19). The get, update, and remove calls return the not-found text, and the record call returns `{"id":1}`. This is one `it.each` over the four actions.

## Out of scope

- The record, get, update, and remove functions and their tests (subplan 6), and the validator and its tests (subplan 5).
- Any change to the bodies of the four functions from subplan 6.
- The query translator, its tokenizer, and the SQL (subplans 2 and 4).
- Pagination, a match count, stemming, and any default limit other than 10.
- The MCP tool and the command (subplans 9 and 18), and the far-side caller (subplan 15).

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes after each implementation step. That proves lint, typecheck, and the touched tests are green. It does not prove that the search works or that refused searches create nothing.
2. Reading check: open `src/memory/search.ts` and confirm four things. `parseMemoryQuery` is called before any `openMemoryStore` call. `searchRecords` receives the translated `match` string and not the raw query. The `runInTransaction` call has its write flag false. Each hit is built as an object with the five keys in order and no `content`. Then open `src/memory/actions.ts` and confirm that `runMemoryAction` has no `default` case. A failure looks like an open before the parse, which creates a file for a refused search, a raw query passed to `searchRecords`, a write flag set on search, or a hit copied from the subplan 4 row.
3. Concrete check, end to end at the runner, since this subplan adds no user-visible surface yet. From the repository root, run `node --import tsx -e` with dynamic imports of `./src/memory/actions.ts`, `./src/memory/validate.ts`, and `./src/memory/directory.ts`. The script calls `initMemoryDirectory` on a scratch project directory outside the repository and makes a new `randomUUID()`. It then does four things, each passing its raw arguments through `validateMemoryArgs` and then `runMemoryAction`. First, a search for the query `"unbalanced` for that id, which should print the refusal with `true`. Second, a record with title `handler`, content `createHandler registers validateQuestionArgs`, and refs `["src/mcp/handler.ts#createHandler"]`, which should print `{"id":1}` with `false`. Third, a search for `question args` with no limit, which should print a JSON array with one hit whose keys read `id`, `title`, `refs`, `updated`, `snippet` in that order and with no `content` key. Fourth, a search for the malformed id `ABC` with the query `x`, which should print `Invalid memory store id "ABC".` with `true`. The script lists the scratch `.janissary/memory/` directory twice. The first listing, after the refused search and before the record call, must report that the directory does not exist, because a refused search opens no store and `initMemoryDirectory` creates nothing. The second listing, at the end, must show exactly one `<uuid>.sqlite` file and no `-wal` or `-shm` file. A failure looks like a store file created by the refused search, a hit that carries `content`, keys out of order, `question args` returning no hit, or a `-wal` file left after the script ends.
