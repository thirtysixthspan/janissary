# Say that a database is missing with a field on the SQL result

**Complexity: 5/10** — ~45 added lines, 6 production files, 7 requirements, 10 scenarios (p=5.59)

## Goal

The SQL tab decides that a database is gone by matching the error sentence against the pattern `/^Database "[^"]*" does not exist\./u`, a fact the host knew directly when it failed to find the file but sent across only as user-facing text in another layer. Replace that pattern with an explicit `missing?: true` field on every `DatabaseResultView` kind: the two places that find no file mark their error, the browser copies the mark into every result it records after a failed open, and the plugin's fold tests the field instead of the wording. The sentence stays exactly as it is, so users see nothing change — except that a file path containing a double quote, which the pattern already gets wrong, now drops the grid like any other deleted database.

## Requirements

1. Every kind of `DatabaseResultView` in `src/protocol/database.ts` — `schema`, `query`, `write`, and `export` — carries an optional `missing?: true` field beside its optional `error`; an answer whose database file was not found sets it, and no other answer does.
2. Both places that find no file return the mark with the unchanged sentence: the named-database branch in `DatabaseBrowser.open` and `PathHandles.open` in `src/database/path-handles.ts`, each returning `{ error, missing: true }` where the sentence is `Database "<name>" does not exist. Create it to start.` — backlog item: “Return `{ error, missing: true }` from both places that find no file” and “Keep the sentence itself, which `product/specs/sql-database.md` quotes”.
3. The error halves of `open` and `handleFor` carry the field, and the browser copies it into every result recorded after a failed open: `schemaResult` (reached from `create` and `schema`), the `query` refusal, the `run` refusal, the `write` recording reached through `attempted`, and the `fail` helper in `exportObject` — backlog item: “widen the error half of `open` and `handleFor` to carry the field, and copy it into every result `DatabaseBrowser` records after a failed open: `schemaResult`, `query`, `run`, `write` and `attempted`, and the `fail` helper in `exportObject`”.
4. The fold in `src/plugins/sql/fold.ts` drops the grid exactly when the answer carries `missing`, for schema, query, write, and export answers alike, and keeps the grid for every other error; the sentence pattern is deleted — backlog item: “change `missing` to take the answer and test the field, pass it through `foldSchema` and `foldExport`, and delete the pattern”.
5. The sentence itself is unchanged in both producers and in the spec that quotes it; no user-visible wording changes anywhere.
6. A remote `sql-reply` carrying `missing: true` still decodes and keeps the field after `withholdRemotePaths`, and a reply whose `missing` is present but is not `true` is refused as malformed, matching the decoder's existing validation of the `error` field.
7. A database file whose path contains a double quote is reported missing the same way: the producer marks the answer and the fold drops the grid, where the deleted pattern could never match — backlog item: “Add one case for a file path that contains a double quote”.

## Design decisions

- Type the field as the literal `missing?: true` on each of the four variants, not as a boolean, so its presence is the signal and a producer cannot accidentally mark an ordinary error `missing: false`.
- Widen the private open-result unions (`DatabaseBrowser.open`, `handleFor`, `PathHandles.open`, and the `RemoteBrowser.open` type) to `{ error: string; missing?: true }` on the error half, so the mark travels from the producer to the recording sites without a second channel.
- Thread the mark through the existing recording helpers rather than recording bespoke shapes at each site: a `missing` parameter on `schemaResult` and on `exportObject`'s `fail` helper, conditional spreads at the `query` and `run` refusal sites, and an optional `missing` on `WriteOutcome`'s error variant so `attempted`'s failed-open outcome reaches `write` with the mark intact.
- Change the fold's `missing` helper to take the answer (and, for schema, the answer's mark alongside its objects) and test the field, deleting `MISSING_DATABASE` outright; the helper keeps returning `{ grid: null, error }` for a missing database and `{ error }` otherwise, so every call site's shape is unchanged.
- Validate `missing` in the remote decoder's `isResult` beside the existing `error` check — accept only absent or exactly `true` — since the field now crosses the wire and an unvalidated truthy value from a peer would lie about the type to the fold.
- Leave `withholdRemotePaths` alone: it spreads the export variant and returns the schema variant unchanged, and spreads a query's `report` over the result, so `missing` survives each path untouched.
- Change no spec, help, or user documentation: `product/specs/sql-database.md` already states, in user-visible terms, that a deleted database drops the grid and that the header reads the unchanged sentence, and this fix changes none of that prose's truth.

## Preserved behavior

1. A database deleted while its tab is open still drops the grid and shows `Database "<name>" does not exist. Create it to start.` in place of the range line. Negative assertion: the grid must still be dropped and the sentence still shown, now because the field is set rather than because the pattern matched. Pinned by `src/plugins/sql/activate.test.ts` “drops the grid and says so when the database has been deleted” (updated to build its hand-made answer with the new field).
2. A failed read for any other reason still keeps the page on screen. Negative assertion: an error answer without the mark must not clear the grid. Pinned by `src/plugins/sql/activate.test.ts` “keeps the page on a read that failed for some other reason”, which must pass unedited.
3. A read, query, or write against a deleted named database still refuses with the unchanged sentence and does not recreate the file. Negative assertion: no empty file may come back under the freed name. Pinned by `src/database/browser.test.ts` “refuses a read for a database that was deleted, and does not bring the file back”, “refuses a grid query for a deleted database rather than answering from a fresh empty one”, and “refuses a cell edit and a row delete for a deleted database, and does not bring the file back”, whose expectations gain the `missing: true` they now also carry.
4. A file that is not a database, or another open failure, is still recorded as an ordinary error answer rather than a throw, and carries no `missing` mark. Negative assertion: a SQLite error must not be marked missing, or its page would be dropped for a file that is still there. Pinned by `src/database/browser-faults.test.ts` “records the SQLite error for a path holding non-SQLite bytes rather than throwing”.
5. A remote answer's paths are still withheld on the near side and its `missing` mark still reaches the fold. Negative assertion: withholding must not strip the mark. Pinned by `src/protocol/database.test.ts` “blanks a peer export path and keeps the rest of the answer” and `src/remote/protocol.test.ts` “withholds an absolute export path from a remote answer”.

## Assumptions

1. The pattern to delete is `src/plugins/sql/fold.ts:73` — `const MISSING_DATABASE = /^Database "[^"]*" does not exist\./u;` — and its helper at line 75 tests only the `error` string.
2. The named-database sentence is written at `src/database/browser.ts:95` — `` `Database "${database}" does not exist. Create it to start.` `` — inside the `!databaseFileExists(database) && !isConnectionOpen(database)` guard, and the path sentence at `src/database/path-handles.ts:12` with the same wording over the path.
3. The four fail-open recording sites are `schemaResult` at `src/database/browser.ts:122`, the query refusal at line 156, the run refusal at line 200, `write` at line 220 reached from `attempted` at line 237, and the `fail` helper at line 263; `WriteOutcome`'s error variant is `src/database/write.ts:15`.
4. The spec already quotes the sentence and the drop-the-grid behavior at `product/specs/sql-database.md:440` — “A database deleted by `db sqlite delete` while its tab is open is not an ordinary read failure. The tab drops the grid”.
5. The remote decoder checks `error`'s type at `src/remote/frame/decode/sql.ts:66` (`if (value.error !== undefined && typeof value.error !== 'string') return false;`) but does not look at `missing`, so a new field passes through unvalidated until a check is added beside it.
6. The hand-built deleted-database answer in `src/plugins/sql/activate.test.ts:533` carries only `kind`, `requestId`, `database`, `objects`, and `error` — it is the producer-shaped fixture the fold test builds by hand and must gain the field.

## Existing functionality

1. `DatabaseBrowser.open` in `src/database/browser.ts:91` and `PathHandles.open` in `src/database/path-handles.ts:10` — the only two places that find no file; extend their error returns.
2. `schemaResult`, `query`, `run`, `write`, `attempted`, and `exportObject`'s `fail` in `src/database/browser.ts` — the existing recording sites after a failed open; copy the mark into the shapes they already build.
3. `WriteOutcome` in `src/database/write.ts:13` — the outcome `attempted` hands to `write`; its error variant is where the mark rides from a failed open.
4. `fold`, `foldSchema`, and `foldExport` in `src/plugins/sql/fold.ts:17` — the existing consumers; change what `missing` tests and what `foldSchema` receives, nothing else about their outputs.
5. `isResult` in `src/remote/frame/decode/sql.ts:64` — the existing wire validation for a result; add the `missing` check beside the `error` check at line 66.

## Implementation steps

1. In `src/protocol/database.ts`, add `missing?: true` to each of the four `DatabaseResultView` variants beside `error`, with a short comment on the first variant saying it marks an answer whose database file was not found, so the tab drops the grid instead of the wording being matched. In `src/database/write.ts`, add the same optional field to `WriteOutcome`'s error variant so a failed open's outcome can carry it to `write`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `src/database/path-handles.ts`, return `{ error: \`Database "${path}" does not exist. Create it to start.\`, missing: true }` and widen the return type's error half. In `src/database/browser.ts`, widen `RemoteBrowser.open`, `open`, and `handleFor` error returns the same way; return the mark from the named-database guard; give `schemaResult` a `missing` parameter spread into its result and pass `opened.missing` from `create` and `schema`; spread the mark into the `query` and `run` refusal records; pass it through `attempted`'s failed-open outcome into `write`, which spreads it into the recorded write result; and give `exportObject`'s `fail` helper the parameter, passed from the `handleFor` refusal. Leave every `errorText` catch and every other outcome's recording exactly as it is, so an ordinary SQLite failure never gains the mark. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `src/plugins/sql/fold.ts`, change the `missing` helper to take the answer's mark and error and test the field, pass `answer.missing` at the query, write, and export call sites, change `foldSchema` to take the mark from the schema answer at its call site, and delete `MISSING_DATABASE`. Build command: `$janissary/scripts/run.mjs check-diff`.
4. In `src/remote/frame/decode/sql.ts`, extend `isResult` to refuse a result whose `missing` is present and not exactly `true`, beside the existing `error` type check. Build command: `$janissary/scripts/run.mjs check-diff`.
5. Update the hand-built deleted-database answer in `src/plugins/sql/activate.test.ts` to carry `missing: true`; strengthen the deleted-database assertions in `src/database/browser.test.ts` and the vanished-path case in `src/database/browser-faults.test.ts` to expect `missing: true`; add the new cases named under Tests. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/plugins/sql/activate.test.ts`: the existing “drops the grid and says so when the database has been deleted” case gains `missing: true` on its hand-built schema answer and keeps its assertions (grid dropped, sentence shown, nothing pending); “keeps the page on a read that failed for some other reason” passes unedited, proving an answer with an error but no mark keeps the grid. Requirement 4.
- `src/database/browser.test.ts`: the deleted-database schema, query, and cell-edit/row-delete cases gain `missing: true` in their expected matches and keep the no-file-recreated assertions. Requirements 2, 3.
- `src/database/browser-faults.test.ts`: the vanished-path case gains `missing: true`; add a case where a statement run and an export against a deleted database each record the mark on their `write` and `export` answers; add the double-quoted path case — a file whose name contains `"` is created, opened through the browser, deleted, and read again, and its answer carries `missing: true` with the unchanged sentence (the old pattern could not match that sentence). Requirements 3, 7.
- `src/remote/protocol.test.ts`: the SQL-frame round-trip case passes with a `missing: true` result keeping its field, and the malformed-frame table gains a `sql-reply` whose result carries `missing: false`, refused as malformed. Requirement 6.
- The existing non-SQLite and blocked-open cases in `src/database/browser-faults.test.ts` keep passing; their answers must not gain the mark, which the quoted-path and vanished-path expectations make visible by contrast. Requirements 1, 3.
- `src/protocol/database.test.ts` needs no change: `withholdRemotePaths` spreads or returns the result, so the mark survives; the preserved-behavior case there pins the withholding half.

## Out of scope

- The similarly worded sentences on the `db` command surface (`src/database/index.ts` and `src/database/query.ts`), which are printed command output, not `DatabaseResultView` answers, and have no fold consuming them.
- The `refusal` answers built in `src/plugins/topic-actions.ts` for an unavailable remote connection: those are transport failures, not a missing local file, and stay unmarked.
- Any change to the sentences themselves, to `product/specs/sql-database.md`, to `help/`, or to `documentation/user-documentation/`: the behavior and its wording are unchanged, and the spec already describes them.
- Validating any other result field in the remote decoder, or marking any failure other than the two no-file guards as missing.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`) after each step and at the end. Expect exit 0 with lint, typecheck, and the database, SQL plugin, protocol, and remote-frame suites green.
2. Confirm by reading the diff that no sentence changed: both producers still emit `Database "<name>" does not exist. Create it to start.` byte-for-byte, and `grep` shows no remaining `MISSING_DATABASE` pattern or sentence match in `src/plugins/sql/fold.ts`. The edit is incomplete if any recorded-after-failed-open shape (schema, query, run-write, attempted-write, export) lacks the mark, if an ordinary SQLite error gained it, or if a remote reply carrying `missing: false` still decodes.
3. Manual check: the behavior is pinned by the quoted-path browser case and the activate fold cases above; no live-instance pass is needed for an internal wire field whose rendered outcome (dropped grid, unchanged sentence in the header) the existing activate case already asserts end to end.
