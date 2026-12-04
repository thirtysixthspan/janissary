# Add the checked export action to the shared memory dispatcher

**Complexity: 5/10** — ~35 added lines across 3 production files, 6 requirements, 14 scenarios (p=5.36).

## Goal

Make `export` a valid checked memory request and one compact JSON array from the shared dispatcher, reusing the search query preflight so a malformed query is refused before any store opens. Both entry points will call this implementation. Depends on `memory-export-1-read-only-record-reads.md`, which supplies the read-only store and full-row reads. The canonical source is `./product/plans/complete/memory-export.md`.

## Requirements

1. `memory export <store-id> returns the entire store.`
2. "Return every match in search rank order" for a filtered request.
3. "Both entry points use the same implementation."
4. Both entry points "return a single JSON array."
5. "An empty result returns []."
6. "A malformed query receives the existing search error before the store opens."

## Design decisions

- Add `export` to `ACTIONS`, `ACTION_ERROR`, and the `MemoryRequest` union in `src/memory/validate.ts`, with an optional `query` and no `id`. Keep the fixed check order: store id, action, content, update fields, limit, record number. The shared validator already ignores `limit` outside `search`, so an export limit is dropped from the checked request.
- Share the search preflight: extract the `parseMemoryQuery` plus `matchExceedsEngineDepth` check from `searchMemory` into one helper that takes `string | undefined` and returns the translated match or the existing refusal. Call it for export only when a query was supplied; an omitted query selects the whole-store path. An explicitly empty or whitespace-only query reaches `parseMemoryQuery` and answers `Invalid memory search: empty query. Example: "exact phrase" OR prefix* AND NOT term`. Other malformed queries reuse the search reason verbatim.
- Call the read-only helper from the earlier subplan in `exportMemory`, so an absent store yields `[]` and emits no `store-ready` event. Propagate existing-store I/O, SQLite, and row-decoding errors through the shared action boundary with no partial array.
- Serialize the array once with `JSON.stringify` and return one `ToolResult` with `isError: false`. No envelope, snippet, or highlight text.
- Edit every consumer of the changed type in this subplan: the `runMemoryAction` switch, the `Record<MemoryRequest['action'], ...>` fixture in `src/memory/actions.test.ts`, and the unknown-action assertion in `src/mcp/handler-schema.test.ts`. Leave `src/memory/open.ts:10` (`validateMemoryArgs({ memory: id, action: 'get', id: 1 })`) and the mocked `runMemoryAction` in `src/mcp/dispatch.test.ts` untouched; neither enumerates actions. A later subplan adds the advertised MCP schema; this subplan leaves it alone. No three-step transition is needed because all consumers are updated together.

## Preserved behavior

1. Search still ranks a title match above a content match. A content-only match must never outrank the equivalent title match. `src/memory/search.test.ts` exercises "puts the best match first, and a word in a title outranks the same word in content."
2. Search still returns at most ten hits by default or the requested limit. A search result must never exceed its cap. `src/memory/search.test.ts` exercises "returns at most ten hits with no limit and at most the limit otherwise."
3. Search still returns short excerpts. A search excerpt must never exceed 32 tokens or contain highlight markers. `src/memory/search.test.ts` exercises "shortens a long snippet to 32 tokens with no highlight markers."
4. Search still refuses an unbalanced quote before opening a store. A malformed query must never create a store file. `src/memory/search.test.ts` exercises "refuses an unbalanced quote and creates no store file."
5. Search still initializes a missing store for a valid UUID and returns `[]`. The file must never stay absent after a successful first search. `src/memory/search.test.ts` exercises "creates the store and returns [] for a well-formed id with no store file."

## Assumptions

1. `src/memory/validate.ts:21` defines `const ACTION_ERROR = 'action must be "record", "search", "get", "update", or "remove".'`.
2. `src/memory/validate.ts:142` exports `validateMemoryArgs`, which runs the checks in a fixed order and returns `MemoryRequest | Refusal`.
3. `src/memory/search.ts:20` calls `parseMemoryQuery(request.query)` at line 21 and `matchExceedsEngineDepth(parsed.match)` at line 23 before opening a store.
4. `src/memory/search.ts:13` builds `Invalid memory search: ${problem}. Example: "exact phrase" OR prefix* AND NOT term` in `refusal`.
5. `src/memory/actions.ts:77` exports `runMemoryAction` with an exhaustive `switch (request.action)` and no default branch.
6. `src/memory/query.ts:22` defines `parseMemoryQuery`, whose line 23 returns `{ error: 'empty query' }` for an undefined or whitespace-only query.
7. `src/memory/open.ts:10` calls `validateMemoryArgs({ memory: id, action: 'get', id: 1 })` and does not enumerate actions.

## Existing functionality

1. `src/memory/search.ts:20` (`searchMemory`) owns the preflight to share with export.
2. `src/memory/probe.ts:14` (`matchExceedsEngineDepth`) checks the engine's nesting limit on an in-memory throwaway schema.
3. `src/memory/query.ts` (`parseMemoryQuery`) owns the query language and its error reasons.
4. `src/memory/actions.ts:46` (`getMemory`) shows the existing `ToolResult` shape and error path.
5. `src/mcp/dispatch.ts:11` routes the `memory` tool through `runMemoryAction`, and `src/commands/memory.ts:19` uses the same call.

## Implementation steps

1. Extract the query preflight in `src/memory/search.ts` into a shared helper that returns either the translated match or the existing refusal, and have `searchMemory` use it unchanged. Build with `$janissary/scripts/run.mjs check-diff`; the checkpoint is green when `src/memory/search.test.ts` still passes.
2. Add the `export` variant to `MemoryRequest` and update `ACTIONS`, `ACTION_ERROR`, and `buildRequest` in `src/memory/validate.ts`. Keep the check order and drop fields that do not belong to export. Build with `$janissary/scripts/run.mjs check-diff`.
3. Add `exportMemory` in `src/memory/actions.ts` and a `case 'export'` in `runMemoryAction`. Use the shared preflight when a query was supplied, call the read-only reads from the earlier subplan, and return a single sorted JSON array in `get`'s field order. Build with `$janissary/scripts/run.mjs check-diff`.
4. Update `src/memory/validate.test.ts`, `src/memory/actions.test.ts`, and the action-text assertion in `src/mcp/handler-schema.test.ts`. Cover the whole-store and filtered calls, rank order and ID ties, 1 MB content, more than 50 matches with complete text, no matches, malformed rows, an explicitly blank query, an unbalanced query, an engine-depth failure on a missing path, and a missing valid UUID with and without a valid query including the absence of a readiness event. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/memory/actions.test.ts`: whole-store ID order and field parity with `get` (reqs 1 and 2 of the source plan); weighted rank and equal-rank ID order (req 2 here); more than 50 matches with long content; no matches returning `[]` (req 5); missing valid UUID with and without a query, with no readiness event; malformed row refusal; compact JSON with one array. Keep the preserved get and search assertions unchanged.
- `src/memory/validate.test.ts`: accepts a checked export request with an optional query and no id, and uses the updated `action must be "record", "search", "get", "update", or "export".` text for an unknown action.
- `src/memory/search.test.ts`: all five preserved search behaviors above.
- `src/mcp/handler-schema.test.ts`: only the unknown-action assertion changes here; export call coverage belongs to a later subplan.

## Out of scope

No `memoryInputSchema` or `MEMORY_DESCRIPTION` change, no CLI parse form, no native command grant, no spec or help edits, and no direct-to-file export. Those belong to later subplans or fall outside the source plan's scope.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `src/memory/validate.ts` and confirm the export check order matches search's, read `src/memory/actions.ts` and confirm `exportMemory` is the only implementation behind `case 'export'`, and read `src/memory/search.ts` to confirm search and export share one preflight helper.
