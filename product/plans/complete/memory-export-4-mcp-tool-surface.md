# Advertise export on the memory MCP tool on both hosts

**Complexity: 2/10** — 1 production file, 3 requirements, 7 scenarios (p=4.01).

## Goal

Let an MCP client call the already implemented `export` action by advertising it in the memory tool schema and description, and prove that both the local endpoint and a remote harness's own endpoint answer the call with the same compact array. Depends on `memory-export-2-checked-export-action.md`, which supplies the checked action and dispatcher case. The canonical source is `./product/plans/complete/memory-export.md`.

## Requirements

1. "Add a read-only export action to the memory MCP tool."
2. The MCP action "takes the store ID in memory."
3. The MCP action "accepts the same optional query."

## Design decisions

- Add `export` to the `action` enum in `memoryInputSchema` in `src/memory/tool.ts`. The schema already requires `memory` as a string and declares `query` as an optional string, so no new field or validator is needed; the shared `validateMemoryArgs` and `createToolDispatch` handle the rest on both hosts.
- Add one worked `export` call to `MEMORY_DESCRIPTION` using `"query":"build-memory"` and a line stating that an omitted query exports the whole store. Keep the existing action lines and examples in place.
- Leave all MCP validation order unchanged: the SDK still refuses wrong JSON types with its `Input validation error:` prefix before the shared validator runs, and the shared validator still refuses a malformed query before opening a store.
- Leave `src/mcp/dispatch.ts`, `src/mcp/handler.ts`, and `src/mcp/instructions.ts` unchanged: the first two dispatch through the shared validator, and the startup instructions name search, record, and update as examples rather than an exhaustive action list. No additive three-step transition is needed: the enum is a Zod literal list, and every consumer reads the schema at runtime. The only test literals that enumerate actions are updated in this subplan.

## Preserved behavior

None found. The search and get behaviors pinned by the earlier subplans are unaffected by the schema addition.

## Assumptions

1. `src/memory/tool.ts:8` declares `action: lenient(z.enum(['record', 'search', 'get', 'update', 'remove'])).optional()`.
2. `src/memory/tool.ts:19` declares `query: z.string().optional()` and `src/memory/tool.ts:5` requires `memory: z.string()`.
3. `src/mcp/tools.ts:90` sets the registered memory tool's `validate` to `validateMemoryArgs`, and `src/mcp/tools.ts:89` sets its `inputSchema` to `memoryInputSchema`.
4. `src/mcp/dispatch.ts:11` routes the `memory` tool through `runMemoryAction` on every host.
5. `src/remote/serve-mcp-executor.ts:10` builds the far-side executor with the same `createToolDispatch`, so a remote export reads the far-side store without a relay frame.
6. `src/mcp/instructions.ts:7` names `search`, `record`, and `update` as startup guidance without claiming to enumerate every action.

## Existing functionality

1. `src/memory/tool.ts:4` (`memoryInputSchema`) is the single source of advertised field names and validation behavior.
2. `src/memory/tool.ts:27` (`MEMORY_DESCRIPTION`) already carries one worked example per action.
3. `src/mcp/dispatch.ts:8` (`createToolDispatch`) shares the memory handler between local and remote endpoints.
4. `src/mcp/handler-schema.test.ts:34` already drives calls through the real MCP schema and checks the `Input validation error:` prefix.

## Implementation steps

1. Add `export` to the action enum and the worked example and omitted-query line to `MEMORY_DESCRIPTION` in `src/memory/tool.ts`. Build with `$janissary/scripts/run.mjs check-diff`.
2. Extend `src/mcp/tools.test.ts` so the advertised action list includes `export` and the description carries its worked example. Extend `src/mcp/handler-schema.test.ts` with checked export calls that omit the query and supply one, a non-string query refused by the MCP layer, and one JSON text result. Build with `$janissary/scripts/run.mjs check-diff`.
3. Extend `src/remote/serve-mcp.test.ts` so a remote `export` call reads the far-side scratch store and sends no relay frame, including while the link is down. Build with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. MCP clients send one call to the existing `memory` tool with an action and store id; `memoryInputSchema` in `src/memory/tool.ts:4` is that surface.
2. Return one selectable compact JSON array, `[]` for an empty export, and the existing `Input validation error:` or search refusal text for bad input. No envelope, snippet, or highlight text.
3. The description advertises the `build-memory` example and the omitted-query behavior so a caller can choose either form without reading code.

## Tests

- `src/mcp/tools.test.ts`: the action enum's first branch lists all six actions and the description contains an `export example:`.
- `src/mcp/handler-schema.test.ts`: omitted query and supplied query reach the action; a non-string query is refused with the SDK prefix; one result is a single compact JSON array.
- `src/remote/serve-mcp.test.ts`: a remote export call reads the far host's store and sends no frame, including during a link outage.

## Out of scope

No CLI form, no native command grant, no spec or help edits, and no direct-to-file export. The old five actions keep their meaning and refusal texts.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch Janissary instance, send `{"action":"export","memory":"<store-id>"}` and `{"action":"export","memory":"<store-id>","query":"build-memory"}` to the memory MCP tool and confirm one compact array each, with `[]` for an unused id. Send a non-string `query` and confirm the `Input validation error:` refusal. Repeat the two calls through a remote harness endpoint and confirm no relay frame is sent.
