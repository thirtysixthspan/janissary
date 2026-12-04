# Align MCP guidance for delegated memory stores

**Complexity: 2/10** — About eight added lines across two production files, four requirements, and two test scenarios (p=4.066).

## Goal

Align the memory tool's published guidance with the feature map task so a delegated run uses the store selected by its caller.

## Requirements

1. The MCP initialization response explains that a delegated task uses “the caller's store ID” and a standalone call uses `JANISSARY_MEMORY`.
2. The `memory` tool description advertises the same “explicit shared store ID” precedence.
3. The advertised `memory` field description names both sources and their precedence in the same order.
4. The agent only calls the memory tool when its run has a store ID from the applicable source. A delegated feature map with a “missing delegated ID blocks the run” even if the harness has its own store ID.

## Design decisions

- Publish the store-selection guidance from one constant in the existing memory tool module. The tool description, field description, and server startup can then relay the same rule.
- Keep the existing request validation and dispatch. The server takes the selected store ID from the request (Assumption 1).

## Preserved behavior

1. A checked export forwards its explicit ID and query to the executor without substitution. The server must keep forwarding the exact request, as covered by `forwards a checked export call with $label to the executor` in `src/mcp/handler-schema.test.ts`.
2. MCP export returns a single compact JSON array of whole records. It must retain the full content and refs, as covered by `answers one export call with a single compact JSON array` in `src/mcp/handler-schema.test.ts`.
3. The SDK refuses an omitted `memory` field before the executor runs, as covered by `refuses $label with the SDK input-validation text without calling the executor` in `src/mcp/handler-schema.test.ts`.

## Assumptions

1. `src/memory/validate.ts:53` uses `const { memory } = args` to obtain the store ID and validates its shape.
2. `ai/tasks/feature/create-a-feature-map.md:8` says “Use that ID for every memory call, even when it differs from `JANISSARY_MEMORY`.”

## Existing functionality

1. `src/memory/tool.ts:4` defines `memoryInputSchema` and `src/memory/tool.ts:27` defines `MEMORY_DESCRIPTION` for discovery.
2. `src/mcp/handler.ts:15` passes `MCP_INSTRUCTIONS` to the SDK. The response reaches harnesses even when they defer reading tool descriptions.

## Implementation steps

1. In `src/memory/tool.ts`, replace the store guidance in the tool description and schema field description with a shared rule for delegated and standalone calls. Reuse that rule in `src/mcp/instructions.ts`, and have its search instruction refer to the selected store. Update `src/mcp/handler-schema.test.ts` to cover the revised initialization and tool discovery guidance. Verify with `$janissary/scripts/run.mjs check-diff`.
2. Confirm the MCP tool and startup sections in `product/specs/mcp-server.md` and the Tool section of `product/specs/agent-memory.md` describe the store from a trusted caller for a delegated run and `JANISSARY_MEMORY` for a standalone run. Verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. A harness sees the revised wording in the existing MCP initialize result and in the memory tool's existing discovery entry and `memory` field. The guidance describes the store a caller supplies in a trusted handoff, the standalone source, and when a call has the ID it needs.

## Tests

- In `src/mcp/handler-schema.test.ts`, update the existing initialization test for the delegated and standalone store guidance (requirements 1 and 4). Add a `tools/list` test for the discovered tool and field descriptions (requirements 2 and 3).
- Keep the existing export forwarding, compact response, and missing-ID tests passing.

## Out of scope

- Store access enforcement, request and response shapes, and authentication.
- Application commands and task picker behavior.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Compare the initialize and `tools/list` responses for `memory` against the feature map task and both specs. For a delegated run with a caller ID and a different `JANISSARY_MEMORY`, all guidance must direct the agent to the caller ID. For a standalone run use `JANISSARY_MEMORY`. The repair is incomplete if any guidance directs a delegated caller to the harness store or allows a call without the applicable source's ID.
