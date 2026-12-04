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

- Use the existing FTS5 row-ID join and configured rank. Fetch complete records in one prepared statement with the parsed query bound to `MATCH`. `StatementSync.all()` materializes the requested array in memory, as does JSON serialization. Any future streaming would require a different response contract. [SQLite FTS5 ranking](https://www.sqlite.org/fts5.html#sorting_by_auxiliary_function_results) · [sqlite-utils ranked join](https://sqlite-utils.datasette.io/en/stable/python-api.html#building-sql-queries-with-table-search-sql) · [Node.js StatementSync.all()](https://nodejs.org/download/release/v26.8.2/docs/api/sqlite.html#statementallnamedparameters-anonymousparameters).
- An omitted query selects the whole-store path. An explicitly empty or whitespace-only query gets `Invalid memory search: empty query. Example: "exact phrase" OR prefix* AND NOT term`. For other malformed queries use the existing reason from search, including the SQLite nesting probe.
- Preserve the request validation order in `validateMemoryArgs`. An invalid UUID gets `Invalid memory store id "<id>".`. An unknown action gets `action must be "record", "search", "get", "update", "remove", or "export".`. The MCP schema continues to report a non-string query with its `Input validation error:` prefix. The shared validator already disregards `limit` outside `search`.
- Treat a missing store as empty only after request and query validation. Propagate existing-store I/O, SQLite, and row decoding errors through the shared action boundary without returning any partial array. Reuse the exact malformed-references error, `A stored record has malformed references.`.
- Keep weighted search rank as the first sort key for filtered export. Use ascending record ID for whole-store export and for equal-rank results.
- The CLI subcommand belongs to the native memory vocabulary. ACP roles opt in through their own grants.

## Preserved behavior

1. Search still ranks a title match above a content match. A content-only match must never outrank the equivalent title match. `src/memory/search.test.ts` exercises “puts the best match first, and a word in a title outranks the same word in content.”
2. Search still returns at most ten hits by default or the requested limit. A search result must never exceed its cap. `src/memory/search.test.ts` exercises “returns at most ten hits with no limit and at most the limit otherwise.”
3. Search still returns short excerpts. A search excerpt must never exceed 32 tokens or contain highlight markers. `src/memory/search.test.ts` exercises “shortens a long snippet to 32 tokens with no highlight markers.”
4. Search still refuses an unbalanced quote before opening a store. A malformed query must never create a store file. `src/memory/search.test.ts` exercises “refuses an unbalanced quote and creates no store file.”
5. Search still initializes a missing store for a valid UUID and returns `[]`. The file must never stay absent after a successful first search. `src/memory/search.test.ts` exercises “creates the store and returns [] for a well-formed id with no store file.”
6. Get still returns the whole content. Its response must never truncate or replace the record's text. `src/memory/actions.test.ts` exercises “round-trips 1 MB of mixed ASCII and multi-byte content.”

## Assumptions

1. Both entry points already use the same dispatcher. `src/commands/memory.ts:19` and `src/mcp/dispatch.ts:11` both call `runMemoryAction`.
2. A command resolves stores under the local project. `product/specs/agent-memory.md:106` says it “always acts on the local project's `.janissary/memory/`.”
3. A remote MCP call resolves stores on the remote endpoint host. `src/remote/serve-mcp-executor.ts:10` calls `createToolDispatch` there.

## Existing functionality

1. `src/memory/search.ts:21` calls `parseMemoryQuery` before opening the store.
2. `src/memory/search.ts:23` calls `matchExceedsEngineDepth` before opening the store.
3. `src/memory/records.ts:43` joins `records_fts JOIN records ON records.id = records_fts.rowid`.
4. `src/memory/records.ts:45` uses `ORDER BY records_fts.rank`.
5. `src/memory/records.ts:95` defines the full record read in `getRecord`.
6. `src/memory/with-store.ts:13` defines `withMemoryStore` as the transaction and connection lifecycle.
7. `src/memory/tool.ts:4` defines the advertised `memoryInputSchema`.
8. `src/memory/directory.ts:30` defines `memoryStorePath` for validated IDs.
9. `src/memory/store.ts:15` defines `runInTransaction` with a read transaction mode.
10. `src/plugins/roles/shared.ts:3` defines `NATIVE_ACP_COMMANDS`.
11. `src/application-commands.ts:49` derives native Commands rows by iterating `NATIVE_ACP_COMMANDS`.
12. `src/harness/transcript/opencode-poll.ts:73` shows the `openDatabase` pattern for a missing path and a SQLite read-only open.

## Implementation steps

**Single checkpoint.** Add the checked `export` variant with an optional query to `MemoryRequest` in `src/memory/validate.ts`. Put `exportMemory` alongside `getMemory` in `src/memory/actions.ts` and dispatch it from `runMemoryAction`. In `src/memory/search.ts`, share the existing query preflight between search and a supplied export query.

In `src/memory/store.ts`, resolve the path with `memoryStorePath` and follow the existing `openDatabase` pattern using `statSync` and `DatabaseSync` with `readOnly` and the memory store's busy timeout. Treat only a missing path as empty, including when the store vanishes during open. Use `runInTransaction` with the read flag and close the read-only handle in `finally`. The absent path bypasses the readiness event. In `src/memory/records.ts`, share the full-row decoder behind `getRecord` and prepare one statement per export mode. Filtered export reads the FTS5 match and complete record in the same query and applies the ID tie-breaker only to export.

Extend `src/memory/command-args.ts` and `src/memory/command.ts` with zero or one query argument. Route missing IDs, unknown options, extra query arguments, and a terminal bare `--` to `MEMORY_USAGE`. Add the usage line and a filtered example to `AGENT_MEMORY_FORMS` in `src/memory/forms.ts`. Register the command form in `src/commands/forms.ts` and add its dispatch sample in `src/commands/memory.ts`. Add the form to `NATIVE_ACP_COMMANDS` and `isMemoryCommandLine`; the existing memory owner then handles extraction and grant checks. Include the existing memory-content guidance in the primer for an export-only grant. The shipped and saved role grants retain their existing lists. The Commands row inherits the `memory` parent and resolves settings by the existing native policy.

In `src/memory/tool.ts`, advertise `export` in `memoryInputSchema` and `MEMORY_DESCRIPTION`, including a worked call using `"query":"build-memory"` and the omitted-query behavior. Use the existing MCP validator and handler dispatch on both hosts. Update `product/specs/agent-memory.md` for the sixth action, eighth command form, and the missing-store lifecycle exception. Update MCP discovery in `product/specs/mcp-server.md`, the native Commands row in `product/specs/application-commands.md`, and the vocabulary and grants in `product/specs/roles.md` and `product/specs/acp.md`. Add the form to `help/memory.md` and the alphabetized table in `help/commands.md`. Run `$janissary/scripts/run.mjs check-diff` before landing the checkpoint.

## UI design

1. The existing memory command prints ordinary command output in the invoking tab's transcript or returns that text to a calling agent. `src/commands/memory.ts:36` calls `appendCommandOutput`.
2. MCP clients send a call to the existing `memory` tool with an action and store ID. `src/memory/tool.ts:4` defines that surface in `memoryInputSchema`.
3. Show one selectable compact JSON array through the ordinary transcript and MCP output surfaces. Show `[]` for an empty export and the existing validation text for malformed input. The command reports a disabled native row as `Command is disabled: memory export.`
4. Enter submits from the existing command bar. During the request use ordinary command behavior. When the result arrives the transcript handles focus, scrolling, wrapping, and copying as it does for `memory get`.
5. Use the canonical label `memory export` in the Commands inventory and the Roles grant list.

## Tests

- Extend the scratch-store fixtures in `src/memory/actions.test.ts` for whole-store ID order and field parity with `get` (3, 10, 16), weighted rank and equal-rank ID order (4, 5, 17), more than 50 matches with complete long content (5, 10), and an existing empty store or a filter with no matches (12). Check a missing valid UUID with and without a valid query, including the absence of a readiness event (1, 14, 15). Check an explicitly blank query, an unbalanced query, and one that fails the engine nesting probe on a missing path (13). Exercise a malformed row and confirm the refusal for the full export. Verify the single filtered row-fetch statement in `src/memory/records.test.ts` (11).
- `src/memory/command.test.ts` covers the optional query, explicit blank query, separator, bad argument counts, invalid option, usage text, and export-only primer (2, 4, 18, 20–22). `src/commands/memory.test.ts` checks dispatch and transcript output against the shared action (8–10, 23).
- Exercise checked requests with omitted and supplied queries through `src/mcp/handler-schema.test.ts`. Cover the non-string query refusal and one JSON text result there (1, 6, 7, 9, 23). `src/mcp/tools.test.ts` checks the advertised example. `src/remote/serve-mcp.test.ts` checks that remote export reads the far-side store with no relay frame. Update the unknown-action assertions in `src/memory/validate.test.ts` and `src/mcp/handler-schema.test.ts`.
- `src/acp/tool-table.test.ts` checks export-only recognition and grant enforcement (18). `src/plugins/roles/roles-file.test.ts` expects 36 native commands and excludes `tab` and `memory export` when comparing the vocabulary against the default `tell` grant (19). `src/application-commands.test.ts` and `src/native-commands/policy.test.ts` check the export row and its `memory` parent settings (18).

## Out of scope

Direct-to-file export, an export control on the Memory indicator, and import of exported JSON.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch Janissary instance, run `memory record <memory-id> --title "build-memory" "full note body"` followed by `memory record <memory-id> "another note"`. Run `memory export <memory-id>` and `memory export <memory-id> "build-memory"` in the command bar, then send equivalent `export` calls to the memory MCP tool. The first array contains both records in ID order. The second contains only the first record, including `"content":"full note body"`. A snippet, extra JSON envelope, or different transcript and MCP text fails the check. For a valid unused UUID both return `[]` and the store file stays absent. Send a query consisting of a single double quote to that same unused ID over MCP and confirm the unbalanced-quote search error and continued absence of the store file.
