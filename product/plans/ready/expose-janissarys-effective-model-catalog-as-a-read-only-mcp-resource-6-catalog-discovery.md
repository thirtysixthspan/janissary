# Tell MCP callers how to choose a delegated launch model

**Complexity: 1/10** — one startup sentence and an exact wording and ordering scenario (p=2.77)

## Goal

Tell a caller where to read the catalog before it names a model for delegated launch. This is work unit 6 of `product/plans/complete/expose-janissarys-effective-model-catalog-as-a-read-only-mcp-resource.md`. It depends on `expose-janissarys-effective-model-catalog-as-a-read-only-mcp-resource-4-host-wiring.md` for readable live resources and follows `expose-janissarys-effective-model-catalog-as-a-read-only-mcp-resource-5-catalog-notifications.md`.

## Requirements

1. Send this exact sentence once in MCP startup instructions, immediately after the child delegation guidance and immediately before the final web sentence. Source plan requirement 17.

   ``Read `models://catalog`, or `models://catalog/<harness>` for one harness, to choose a `model` for `harness` `launch`; a record marked `disabled` is refused.``

## Design decisions

- Add the sentence as one element of the existing instructions array. Its space-join produces the required placement in the shared handler's startup payload. See [Assumptions 1 and 2](#assumptions).

## Preserved behavior

1. `WEB_STARTUP_SENTENCE` remains the final sentence of the startup instructions. The catalog sentence must never appear after it. Pinned by `introduces the web tool as the last startup sentence` in `src/mcp/handler-schema.test.ts`.

## Assumptions

1. `src/mcp/instructions.ts:15` `A delegated child asks its caller` is the array element directly before `WEB_STARTUP_SENTENCE`.
2. `src/mcp/instructions.ts:17` `.join(' ')` separates the elements with a space.

## Existing functionality

1. `src/mcp/handler.ts:65` `instructions: MCP_INSTRUCTIONS` supplies the joined instructions to the shared MCP server.
2. `src/mcp/handler-schema.test.ts:149` `rpc(executor, 'initialize',` exercises the actual handler's legacy startup response and checks its `instructions` field.
3. `product/specs/mcp-server.md:57` `The server also sends instructions` introduces the paragraph describing startup guidance in order.

## Implementation steps

1. Insert the exact sentence between the child delegation element and `WEB_STARTUP_SENTENCE` in `src/mcp/instructions.ts`. Update the existing startup instructions paragraph in `product/specs/mcp-server.md` with the catalog guidance at the same point. Add the startup response test to `src/mcp/handler-schema.test.ts`. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The MCP startup instructions point the caller to the full and per-harness resource URIs as it chooses a delegated launch model. The sentence appears between the child delegation and web guidance in the startup response.

## Tests

- `src/mcp/handler-schema.test.ts`, `names the catalog resource before the web sentence`. Use the existing `rpc` helper to request `initialize`. Check that `result.instructions` contains the exact sentence once and ends with the child delegation sentence, catalog sentence, and `WEB_STARTUP_SENTENCE` in that order, separated by single spaces. This catches missing, duplicate, changed, or misplaced text (requirement 1 and preserved behavior 1).

## Out of scope

Catalog data beyond the established read contract, a model tool, catalog mutations, and tool-list changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch instance, use this sequence against the running app.

1. Open a Claude harness with **MCP server** enabled. Ask it to list resources on the `janissary` server and read `models://catalog`. Expect the fixed URI and one URI per effective catalog harness, with JSON matching `.janissary/known-models.json` or the bundled catalog.
2. In the Models tab, delete a visible, enabled Claude model whose ID occurs once for `claude`. Confirm Delete and ask the harness to read `models://catalog/claude` again. Expect the deleted record to remain in the response with `"disabled": true` and `"hidden": true`.
3. Ask the harness to use `harness` `launch` with `harness: claude`, that ID as `model`, and a nonempty task. Expect `Invalid harness request. Unknown model for harness "claude".` and no child launch. Ask it to read `models://catalog/gemini` from the scratch catalog without a `gemini` key. Expect a resource-not-found error with code `-32602` and `data.uri` equal to the requested URI.
4. Inspect `result.instructions` from an authenticated legacy MCP `initialize` request to the scratch endpoint using the headers and protocol version shown in `src/mcp/handler-schema.test.ts`. Expect the exact sentence once immediately after the child delegation guidance, followed by the final web sentence. A stale read after Delete, an admitted launch, a successful read of the missing harness, or any mismatch in the instruction text or order fails verification.
