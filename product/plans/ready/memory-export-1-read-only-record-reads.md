# Add read-only record reads for memory export

**Complexity: 5/10** — ~60 added lines across 2 production files, 6 requirements, 11 scenarios (p=5.27).

## Goal

Give memory export a data layer that reads a whole store or the full rows behind a query without creating a store file or marking a harness memory-ready. The canonical source is `./product/plans/complete/memory-export.md`. This is the first work unit and depends on no earlier subplan.

## Requirements

1. "A filtered export retrieves the matching records and their full content in one read query."
2. The exported records carry "the same fields as get (id, title, content, refs, created, updated)."
3. "For a whole-store export, Use ascending ID."
4. For equal search ranks, use ascending ID "as the tie-breaker for equal search ranks."
5. For a valid store ID whose store is absent, "Return [] without creating it."
6. For an absent store, keep "the Memory indicator in its current state."

## Design decisions

- Extract the row decoder behind `getRecord` into one shared helper in `src/memory/records.ts` so export and get decode `title`, `content`, `refs`, `created`, and `updated` identically and raise the same `A stored record has malformed ...` errors. The only production consumer of the extracted helper is `getRecord`, which is edited here, so no three-step transition is needed.
- Prepare one statement for the whole-store read and one for the filtered read. The filtered statement joins `records_fts` to `records` in the same query and binds the translated match once; only the export statement adds `records.id` after `records_fts.rank`. Leave `SEARCH_SQL` and its rank order untouched.
- Add a read-only open helper in `src/memory/store.ts` that resolves the path with `memoryStorePath`, probes it with `statSync(..., { throwIfNoEntry: false })`, and returns no handle when it is absent. If the file vanishes between the probe and the open, treat only a missing-file open error as absent and propagate every other SQLite error. Run the read in `runInTransaction` with `write` false and close the handle in `finally`. Do not route it through `withMemoryStore`, which emits `store-ready` after every close.
- This subplan returns no handle for an absent store; the observable `[]` and the shared action result are delivered by `memory-export-2-checked-export-action.md`, named here by file name only.
- Keep `src/memory/records.ts` at or under the 200-line limit; it is 141 lines today. If the two statements and the shared decoder cross the limit, put the export statements in a new `src/memory/export-records.ts` beside `records.ts` and import the decoder from `records.ts`.

## Preserved behavior

1. Get still returns the whole content. Its response must never truncate or replace the record's text. `src/memory/actions.test.ts` exercises "round-trips 1 MB of mixed ASCII and multi-byte content."

## Assumptions

1. `src/memory/records.ts:95` defines `getRecord` with `SELECT title, content, refs, created, updated FROM records WHERE id = ?`.
2. `src/memory/records.ts:43` joins `records_fts JOIN records ON records.id = records_fts.rowid`, and `src/memory/records.ts:45` orders by `records_fts.rank`.
3. `src/memory/with-store.ts:19` emits `messageBus.emit('memory', { type: 'store-ready', memory })` inside its `finally` block.
4. `src/memory/directory.ts:30` defines `memoryStorePath` and throws for an id that is not a lowercase UUID.
5. `src/harness/transcript/opencode-poll.ts:73` opens a database with `statSync(this.databaseFile, { throwIfNoEntry: false })` and `new DatabaseSync(this.databaseFile, { readOnly: true })`.

## Existing functionality

1. `src/memory/records.ts:95` (`getRecord`) owns the full-record decoder and the malformed-row errors to reuse.
2. `src/memory/records.ts:41` (`SEARCH_SQL`) already joins the FTS index to the records table for ranked reads.
3. `src/memory/store.ts:15` (`runInTransaction`) provides a read transaction that rolls back on throw.
4. `src/memory/store.ts:8` (`BUSY_TIMEOUT_MS = 5000`) is the store's lock timeout; pass it to the read-only open.
5. `src/memory/directory.ts:30` (`memoryStorePath`) resolves a checked id to its `.sqlite` path.
6. `src/harness/transcript/opencode-poll.ts:73` (`openDatabase`) is the existing read-only open pattern for a path that may be missing.
7. `src/memory/with-store.test.ts:28` subscribes with `messageBus.on('memory', 'store-ready', ...)`; use the same hook to assert that a missing export emits no event.

## Implementation steps

1. Extract the decoder from `getRecord` in `src/memory/records.ts` into a shared helper that accepts a raw row and returns `StoredRecord`, keeping `parseRefs`, `requireString`, and their exact error texts. Keep `getRecord` calling it with an unchanged return shape. Build with `$janissary/scripts/run.mjs check-diff`; the checkpoint is green when `src/memory/records.test.ts` and `src/memory/actions.test.ts` still pass.
2. Add the two export read functions in `src/memory/records.ts`, or in `src/memory/export-records.ts` if the file-size guard requires the extraction. The filtered function takes the translated FTS match and binds it once; both return arrays of records with `id, title, content, refs, created, updated` in that order. Order whole-store rows by `id ASC` and filtered rows by `records_fts.rank, records.id ASC`. Build with `$janissary/scripts/run.mjs check-diff`.
3. Add the read-only open helper in `src/memory/store.ts`. Probe with `statSync` before opening so an absent path never creates a directory or file; if the path disappears before the open, treat only a missing-file error from `DatabaseSync` as absent and rethrow any other error. Open with `readOnly: true` and the store's busy timeout, run the supplied work through `runInTransaction(handle, false, ...)`, and close in `finally` without emitting a readiness event. Build with `$janissary/scripts/run.mjs check-diff`.
4. Cover the data layer in `src/memory/records.test.ts` and `src/memory/store.test.ts`: field parity with `getRecord`, ascending ID for the whole store, rank then ascending ID for ties, one `vi.spyOn(handle.database, 'prepare')` call for a filtered read with the FTS join, no rows returning `[]`, the existing malformed-references error on a corrupt filtered row, and no file or `store-ready` event for a missing path asserted through `messageBus.on('memory', 'store-ready', ...)`. Keep the 1 MB get round trip in `src/memory/actions.test.ts` passing. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/memory/records.test.ts`: fields in `id, title, content, refs, created, updated` order (req 2); ascending ID for the whole store (req 3); weighted rank with ascending ID for equal ranks (req 4); one prepared statement and one bound match for a filtered read (req 1); malformed references raising `A stored record has malformed references.`
- `src/memory/store.test.ts`: a well-formed id with no file returning no handle, creating no directory or file, and emitting no `store-ready` event (reqs 5 and 6).
- `src/memory/actions.test.ts`: keep "round-trips 1 MB of mixed ASCII and multi-byte content" passing after the decoder extraction (preserved behavior 1).

## Out of scope

No `export` variant in `MemoryRequest`, no dispatcher case, no CLI form, no MCP schema entry, no ACP grant, and no spec or help edits. Those land in later subplans or fall outside the source plan's scope.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `src/memory/store.ts` and confirm the read-only helper never calls `mkdirSync`, `createOwnerOnlyFile`, `new DatabaseSync` without `readOnly`, or `messageBus.emit('memory', ...)`. Read `src/memory/records.ts` (and `src/memory/export-records.ts` if created) and confirm the filtered statement joins `records_fts` to `records` in one `prepare` call and orders by rank then `records.id`.
