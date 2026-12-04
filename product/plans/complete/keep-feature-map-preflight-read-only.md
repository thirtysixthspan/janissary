# Keep feature-map preflight read-only

**Complexity: 2/10** — About seven added lines across two production files, with lookup guidance verified at both published entry points (p=3.681).

## Goal

Let a feature-map run validate its plan before any memory call so a missing plan cannot create a fresh store or make its Memory indicator appear ready.

## Requirements

1. The MCP initialization guidance uses the trusted task's “explicitly specified preflight” if present and otherwise directs agents to search before exploring the repository.
2. The memory tool description publishes the same lookup order for agents that read tool discovery separately.
3. A feature-map run validates a readable plan before its first memory call. For a valid plan, “its first call is the quoted export,” and a fresh store stays absent until the first record write.

## Design decisions

- Publish one lookup rule from the memory tool module and share it with the MCP startup response.
- Keep the feature-map's existing two preflight steps in order. Make the boundary before all MCP memory calls explicit so the task can rely on the read-only export in Assumption 1.

## Preserved behavior

1. A successful search of a fresh valid store still creates the store and returns `[]`. Keep `creates the store on the first search call and returns []` in `src/memory/actions.test.ts` passing.
2. An export for an absent store still returns `[]` without creating the store. Keep `does not create the store on an export call for a well-formed id` in `src/memory/actions.test.ts` passing.

## Assumptions

1. `src/memory/actions.ts:55` defines `exportMemory` and runs its read through `withReadOnlyMemoryStore`.
2. `ai/tasks/feature/create-a-feature-map.md:14` requires “a readable plan file inside the checkout” and uses a filtered export in the next step.

## Existing functionality

1. `src/memory/tool.ts:4` already shares `MEMORY_STORE_GUIDANCE` between discovery and startup. Publish lookup guidance beside it so both entry points stay in agreement.
2. `src/mcp/instructions.ts:5` defines `MCP_INSTRUCTIONS` used in the initialize response.
3. `product/specs/task-picker.md:108` specifies the blocked result for a missing plan and the valid empty export for a fresh store.

## Implementation steps

1. In `src/memory/tool.ts` and `src/mcp/instructions.ts`, share a lookup rule that honors an explicit preflight from a trusted task and tells agents to search the selected store before exploring the repository in other workflows. Update the existing assertions in `src/mcp/handler-schema.test.ts` and `src/mcp/tools.test.ts` for both branches of the rule. Verify with `$janissary/scripts/run.mjs check-diff`.
2. In `ai/tasks/feature/create-a-feature-map.md`, make plan validation precede every memory call in the run and identify the read-only filtered export as its first call. Update `product/specs/mcp-server.md` and `product/specs/task-picker.md` to describe the resulting behavior. Verify with `$janissary/scripts/run.mjs check-diff`.
3. Update the existing PR verification steps for a first export and a missing plan so they check whether the fresh store is initialized. Refresh the touched source references against the pushed repair. Verify with `$janissary/scripts/run.mjs check-diff` before publishing.

## UI design

1. The existing MCP initialize response and memory discovery description explain the explicit-preflight and default lookup paths. A blocked feature-map task reports its reason and zero counts before the Memory indicator can become ready.

## Tests

- In `src/mcp/handler-schema.test.ts` and `src/mcp/tools.test.ts`, extend the initialize and description assertions to cover the explicit-preflight and ordinary search guidance (requirements 1 and 2).
- Trace the task's validation and first call by reading the playbook. Verify the real export and first record actions with a scratch store for the valid-plan path (requirement 3).

## Out of scope

- Changes to store creation, readiness, request validation, dispatch, and task-picker controls.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Trace a missing path with a valid unused store ID and confirm the task stops before any memory call. Trace a readable plan to the initial `export` call with query `"feature-map"`. Verify that a scratch store file remains absent on `[]` and appears when the first record is written. A `search` in either preflight path or an empty export that creates the file fails verification. Compare the revised PR steps to the final playbook and storage tests.
