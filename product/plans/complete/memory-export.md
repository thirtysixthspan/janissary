# Add memory export

**Complexity: 7/10** — About 110 added production lines across 12 existing files and 23 requirements (p=7.20).

## Goal

Let people and agents retrieve complete memory records in one request, with the option to filter by an existing memory search query.

## Requirements

1. “Add a read-only export action to the memory MCP tool.”
2. Add “a memory export command so callers can retrieve complete records in one request.”
3. “memory export <store-id> returns the entire store.”
4. “memory export <store-id> "build-memory" uses the existing memory query syntax.”
5. Return “every match in search rank order” for a filtered request.
6. “The MCP action takes the store ID in memory.”
7. The MCP action “accepts the same optional query.”
8. “Both entry points use the same implementation.”
9. Both entry points “return a single JSON array.”
10. The array contains records with “the same fields as get (id, title, content, refs, created, updated).”
11. “A filtered export retrieves the matching records and their full content in one read query.”
12. “An empty result returns [].”
13. “A malformed query receives the existing search error before the store opens.”
14. For a valid store ID whose store is absent, “Return [] without creating it.”
15. For an absent store, keep “the Memory indicator in its current state.”
16. For a whole-store export, “Use ascending ID.”
17. For equal search ranks, use ascending ID “as the tie-breaker for equal search ranks.”
18. “Make export grantable” as a native ACP command.
19. “Keep it out of the default roles.”
20. “Use the same -- separator as search” before a query that begins with two hyphens.
21. Show `memory export <memory-id> [[--] "<query>"]` in the command usage.
22. “A bare -- is followed by exactly one query argument.”
23. Both entry points return “Identical compact JSON.”

## Design decisions

- Used the existing FTS5 row-ID join and configured rank. `ALL_RECORDS_SQL` selects whole records in ascending ID order and `FILTERED_RECORDS_SQL` joins `records_fts` to `records` in one statement, with the translated match bound once and `records.id ASC` after `records_fts.rank`. `getAllRecords` and `getMatchingRecords` in `src/memory/records.ts:124` map rows through `toExportedRecord`, and `exportMemory` serializes the array once with `JSON.stringify`. Any future streaming would require a different response contract. [SQLite FTS5 ranking](https://www.sqlite.org/fts5.html#sorting_by_auxiliary_function_results) · [sqlite-utils ranked join](https://sqlite-utils.datasette.io/en/stable/python-api.html#building-sql-queries-with-table-search-sql) · [Node.js StatementSync.all()](https://nodejs.org/download/release/v26.8.2/docs/api/sqlite.html#statementallnamedparameters-anonymousparameters).
- Shared the row decoder: `decodeRecord` in `src/memory/records.ts:104` is called by both `getRecord` and export, so `title`, `content`, `refs`, `created`, and `updated` decode identically and raise the same `A stored record has malformed ...` errors. The decoder was extracted from `getRecord` without changing its return shape.
- An omitted query selects the whole-store path. An explicitly empty or whitespace-only query gets `Invalid memory search: empty query. Example: "exact phrase" OR prefix* AND NOT term`. For other malformed queries, `prepareMemoryMatch` in `src/memory/search.ts:18` returns the existing reason from search, including the SQLite nesting probe, and `searchMemory` uses that same helper.
- Preserved the request validation order in `validateMemoryArgs`. An invalid UUID gets `Invalid memory store id "<id>".`. An unknown action gets `action must be "record", "search", "get", "update", "remove", or "export".`, naming all six accepted actions in their declared order. The MCP schema continues to report a non-string query with its `Input validation error:` prefix. The shared validator disregards `limit` outside `search`.
- A bare `--` hands the literal query to the parser. `memory export <memory-id> -- "--no-verify note"` yields the query `--no-verify note`, which the shared query language refuses as `dangling operator` before a store opens, so the published example expects that refusal rather than `[]`.
- Opened existing stores read-only through `withReadOnlyMemoryStore` in `src/memory/store.ts:118`. It probes with `statSync(..., { throwIfNoEntry: false })`, opens with `readOnly: true` and the store's 5000 ms busy timeout, treats a `SQLITE_CANTOPEN` whose path has vanished as absent, runs the work through `runInTransaction(handle, false, ...)`, and closes in `finally` without emitting `store-ready`.
- Treat a missing store as empty only after request and query validation. Propagate existing-store I/O, SQLite, and row decoding errors through the shared action boundary without returning any partial array. Reuse the exact malformed-references error, `A stored record has malformed references.`.
- Kept weighted search rank as the first sort key for filtered export. Used ascending record ID for whole-store export and for equal-rank results.
- The CLI subcommand belongs to the native memory vocabulary. `memory export` sits in `NATIVE_ACP_COMMANDS` beside the other memory forms, so ACP roles opt in through their own grants; `DEFAULT_ROLES` is unchanged, with `ask` at 24 grants and `tell` at 34, and neither granting export. The shipped guidance names the delivered contract: `ai/guidelines/shared-memory.md` lists all six actions and notes that export returns complete records as compact JSON with the optional search syntax, and the Shared agent memory paragraph in `product/specs/agent-guidance.md` names `memory search`, `memory export`, and `memory get` as the grants whose primer carries the untrusted-content rule.
- Advertised the shared `query` field in `src/memory/tool.ts:20` as "For search and export, the words to look for; export without a query returns the whole store. Use quoted phrases, prefix*, AND, OR, and NOT.", so a client reading only that property sees both callers and the whole-store boundary. `MEMORY_DESCRIPTION` carries a worked `export` call with `"query":"build-memory"` and a line describing the omitted-query behavior.

## Preserved behavior

1. Search still ranks a title match above a content match. A content-only match must never outrank the equivalent title match. `src/memory/search.test.ts` exercises “puts the best match first, and a word in a title outranks the same word in content.”
2. Search still returns at most ten hits by default or the requested limit. A search result must never exceed its cap. `src/memory/search.test.ts` exercises “returns at most ten hits with no limit and at most the limit otherwise.”
3. Search still returns short excerpts. A search excerpt must never exceed 32 tokens or contain highlight markers. `src/memory/search.test.ts` exercises “shortens a long snippet to 32 tokens with no highlight markers.”
4. Search still refuses an unbalanced quote before opening a store. A malformed query must never create a store file. `src/memory/search.test.ts` exercises “refuses an unbalanced quote and creates no store file.”
5. Search still initializes a missing store for a valid UUID and returns `[]`. The file must never stay absent after a successful first search. `src/memory/search.test.ts` exercises “creates the store and returns [] for a well-formed id with no store file.”
6. Get still returns the whole content. Its response must never truncate or replace the record's text. `src/memory/actions.test.ts` exercises “round-trips 1 MB of mixed ASCII and multi-byte content.”
7. The MCP description still carries one worked example per action and advertises all six actions in order. `src/mcp/tools.test.ts` exercises “describes a worked %s call in the description”, “describes the build-memory export example and the omitted-query behavior”, and “advertises the six actions first in the action anyOf”.
8. Export validation and execution are identical on both hosts. `src/mcp/handler-schema.test.ts` exercises “forwards a checked export call with $label to the executor” and “a non-string query on export”; `src/remote/serve-mcp.test.ts` exercises “answers a filtered export from the far-side store and sends no frame” and “answers a whole-store export while the link is down and sends no frame”.

## Assumptions

1. Both entry points already use the same dispatcher. `src/commands/memory.ts:19` and `src/mcp/dispatch.ts:11` both call `runMemoryAction`.
2. A command resolves stores under the local project. `product/specs/agent-memory.md:113` says it “always acts on the local project's `.janissary/memory/`.”
3. A remote MCP call resolves stores on the remote endpoint host. `src/remote/serve-mcp-executor.ts:10` calls `createToolDispatch` there.
4. The read-only path never announces a store. `src/memory/with-store.ts:19` emits `store-ready` only from `withMemoryStore`, which export does not use.
5. The advertised field descriptions reach clients through `tools/list`: `src/mcp/tools.ts:89` sets the registered memory tool's `inputSchema` to `memoryInputSchema`.

## Existing functionality

1. `src/memory/search.ts:19` calls `parseMemoryQuery` and line 20 calls `matchExceedsEngineDepth` inside `prepareMemoryMatch`, shared by search and export.
2. `src/memory/records.ts:43` joins `records_fts JOIN records ON records.id = records_fts.rowid`, and line 47 orders by `records_fts.rank`.
3. `src/memory/records.ts:114` defines the full record read in `getRecord`, sharing `decodeRecord` at line 104 with export.
4. `src/memory/with-store.ts:19` emits `messageBus.emit('memory', { type: 'store-ready', memory })` inside its `finally` block.
5. `src/memory/tool.ts:4` defines the advertised `memoryInputSchema`, and line 20 carries the shared `query` description.
6. `src/memory/directory.ts:30` defines `memoryStorePath` for validated IDs.
7. `src/memory/store.ts:16` defines `runInTransaction` with a read flag; line 118 defines `withReadOnlyMemoryStore`.
8. `src/plugins/roles/shared.ts:3` defines `NATIVE_ACP_COMMANDS`, now 36 entries including `memory export`.
9. `src/application-commands.ts:49` derives native Commands rows by iterating `NATIVE_ACP_COMMANDS`, with the parent taken from the first word at line 50.
10. `src/harness/transcript/opencode-poll.ts:73` shows the `openDatabase` pattern for a missing path and a SQLite read-only open.
11. `src/plugins/roles/default-roles.ts:3` supplies the shipped grants, which stay at 24 for `ask` and 34 for `tell`.

## Implementation steps

**Single checkpoint.** Added the checked `export` variant with an optional query to `MemoryRequest` in `src/memory/validate.ts`, added it to `ACTIONS`, and corrected `ACTION_ERROR` to name all six actions. Put `exportMemory` alongside `getMemory` in `src/memory/actions.ts` and dispatched it from `runMemoryAction`. In `src/memory/search.ts`, shared the `parseMemoryQuery` plus `matchExceedsEngineDepth` preflight between search and a supplied export query through `prepareMemoryMatch`.

In `src/memory/store.ts`, resolved the path with `memoryStorePath` and followed the `openDatabase` pattern with `statSync`, `DatabaseSync` in read-only mode, and the store's busy timeout. Treated only a missing path, including one that vanishes during open, as absent. Ran the read in `runInTransaction` with the read flag and closed the handle in `finally` without a readiness event. In `src/memory/records.ts`, shared the full-row decoder behind `getRecord`, prepared `ALL_RECORDS_SQL` for the whole store and `FILTERED_RECORDS_SQL` for the FTS match, and applied the ID tie-breaker only to export.

Extended `src/memory/command-args.ts` and `src/memory/command.ts` with zero or one query argument, the same `--` literal tail as `search`, and `export` in `RUN_ACTIONS` and `isMemoryCommandLine`. A missing ID, unknown option, extra query argument, or terminal bare `--` returns `MEMORY_USAGE`. Added the export entry with syntax `memory export <memory-id> [[--] "<query>"]` and the `"build-memory"` example to `AGENT_MEMORY_FORMS` in `src/memory/forms.ts`, and registered the eight builtin forms in `src/commands/forms.ts` with a dispatch sample in `src/commands/memory.ts`. Added `memory export` to `NATIVE_ACP_COMMANDS` and to the `memoryContentRule` condition, so the existing memory owner handles extraction, grant checks, and untrusted-content guidance for an export-only grant; the native row inherits the `memory` parent and resolves settings by the existing native policy. The shipped and saved role grants retain their existing lists.

In `src/memory/tool.ts`, advertised `export` in `memoryInputSchema` and `MEMORY_DESCRIPTION`, including a worked call using `"query":"build-memory"`, the omitted-query behavior, and the shared `query` field description. Used the existing MCP validator and handler dispatch on both hosts. Updated `product/specs/agent-memory.md` for the sixth action, eighth command form, and missing-store lifecycle exception; `product/specs/mcp-server.md` for the advertised sixth action; `product/specs/application-commands.md` for the native row; `product/specs/roles.md`, `product/specs/acp.md`, and `product/specs/agent-guidance.md` for the vocabulary, default grants, and the export grant's untrusted-content rule. Updated `ai/guidelines/shared-memory.md` to name all six actions and the compact-JSON export note. Added the form to `help/memory.md` and the alphabetized table in `help/commands.md`, and corrected the native command count and both exclusions in `help/tell.md`.

## UI design

1. The existing memory command prints ordinary command output in the invoking tab's transcript or returns that text to a calling agent. `src/commands/memory.ts:37` calls `appendCommandOutput`.
2. MCP clients send a call to the existing `memory` tool with an action and store ID. `src/memory/tool.ts:4` defines that surface in `memoryInputSchema`.
3. Show one selectable compact JSON array through the ordinary transcript and MCP output surfaces. Show `[]` for an empty export and the existing validation text for malformed input. The command reports a disabled native row as `Command is disabled: memory export.`
4. Enter submits from the existing command bar. During the request use ordinary command behavior. When the result arrives the transcript handles focus, scrolling, wrapping, and copying as it does for `memory get`.
5. Show the canonical label `memory export` in the Commands inventory and the Roles grant list, in vocabulary order beside the other memory forms. A disabled row dims the grant as it does for the other native commands; no new control is added.

## Tests

- `src/memory/actions.test.ts` covers whole-store ascending ID order and field parity with `get`, weighted rank and equal-rank ID order, more than 50 matches with complete long content, a 1 MB filtered round trip, an empty store or a filter with no matches, a missing valid UUID with and without a valid query including the absence of a readiness event, an explicitly blank query, an unbalanced query, one that fails the engine nesting probe on a missing path, a malformed row, a store-open error with no partial array, and a compact single array for both entry points.
- `src/memory/records.test.ts` “full-row export reads” asserts the six fields in `get` order with the same values as `getRecord`, ascending ID, rank then ascending ID for ties, one `prepare` and one `all` call for a filtered read through the FTS join, no rows returning `[]`, and the malformed-references error for a corrupt filtered row. `src/memory/store.test.ts` “withReadOnlyMemoryStore” asserts no file and no `store-ready` event for a missing path, a read transaction that closes without a readiness event, a store that vanishes between probe and open, propagation of a non-missing-file error, and closing the handle when work throws.
- `src/memory/command.test.ts` covers the optional query, explicit blank query, separator, bad argument counts, invalid option, usage text, case-insensitive action, the eight-line `MEMORY_USAGE` with export before open, and `isMemoryCommandLine` recognition. It pins that a query starting with two hyphens after `--` is parsed literally; the published example shows the resulting `dangling operator` refusal from `src/memory/query.ts`, not an empty result. `src/memory/forms.test.ts` derives the export syntax line from `AGENT_MEMORY_FORMS`. `src/commands/memory.test.ts` checks dispatch and transcript output against the shared action, including identical compact JSON for both export forms, a seed with `--ref src/a.ts` whose exported `refs` are `["src/a.ts"]`, and `[]` for an unused store.
- `src/memory/validate.test.ts` accepts a checked export request with an optional query and no id, and pins the six-action unknown-action text. `src/mcp/handler-schema.test.ts` drives omitted and supplied queries through the real MCP schema, refuses a non-string query with the SDK prefix, and checks one JSON text result. `src/mcp/tools.test.ts` checks the advertised six actions, the `build-memory` export example, omitted-query behavior, and the shared `query` description. `src/remote/serve-mcp.test.ts` checks that remote export reads the far-side store with no relay frame, including while the link is down.
- `src/acp/native-commands.test.ts`, `src/acp/tool-table.test.ts`, `src/plugins/roles/roles-file.test.ts`, `src/application-commands.test.ts`, `src/application-commands.claims.test.ts`, `src/native-commands/policy.test.ts`, `src/plugins/commands/domains.test.ts`, and `web/src/plugins/roles/RolesTab.test.tsx` pin the 36-command vocabulary, the export-only grant and untrusted-content rule, the native row with its `memory` parent and independent settings, the disabled-row refusal, the unchanged 24 and 34 default grants, and the roles picker offsets.

## Out of scope

Direct-to-file export, an export control on the Memory indicator, import of exported JSON, changing shipped or saved role grants, granting `memory open`, and `memory export` over MCP `list`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch Janissary instance, run `memory record <memory-id> --title "build-memory" --ref src/a.ts "full note body"` followed by `memory record <memory-id> "another note"`, so the first record's shown `refs` of `["src/a.ts"]` follows from the seed. Run `memory export <memory-id>` and `memory export <memory-id> "build-memory"` in the command bar, then send equivalent `export` calls to the memory MCP tool. The first array contains both records in ID order. The second contains only the first record, including `"content":"full note body"`. A snippet, extra JSON envelope, or different transcript and MCP text fails the check. For a valid unused UUID both return `[]` and the store file stays absent with no Memory readiness event. Send a query consisting of a single double quote to that same unused ID over MCP and confirm the unbalanced-quote search error and continued absence of the store file. Read `src/memory/tool.ts` to confirm the `query` field description names export and the whole-store boundary while keeping the quoted-phrase syntax sentence, read `help/tell.md` to confirm thirty-six native commands with `tab` and `memory export` as the two exclusions, read `src/plugins/roles/default-roles.ts` to confirm neither default role grants export, read `ai/guidelines/shared-memory.md` to confirm all six actions and the compact-JSON export note, read `product/specs/agent-guidance.md` to confirm the primer rule names `memory search`, `memory export`, and `memory get`, and check the bare-terminator example against the `dangling operator` refusal its literal query produces.
