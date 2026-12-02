# Share the MCP tool dispatch table between the local and far-side executors

**Complexity: 3/10** — ~25 added lines, 2 edited files, 5 requirements, 4 scenarios, 1 new unit (p=4.63)

## Goal

The local executor and the far-side executor each build their own map of tool name to handler, each with an identical `memory` entry and an identical lookup that answers an unlisted name as an unknown-tool error. A tool added to the shared tool definitions and wired into only one table would be advertised on both hosts and refused on the other. Define the memory handler, the lookup, and the unknown-tool fallback once, so each executor supplies only its own `question` handler.

## Requirements

1. One helper takes the `question` handler and returns the `ToolExecutor`.
2. The returned executor routes `question` to the supplied handler.
3. The returned executor routes `memory` to `runMemoryAction` without the caller supplying a memory handler.
4. A name with no handler answers `Unknown MCP tool "<name>".` as a tool error, including inherited object property names such as `constructor`.
5. `createLocalExecutor` and `createFarSideExecutor` pass only their own question handler and hold no memory entry, lookup, or fallback of their own.

## Design decisions

- The helper lives in a new module `src/mcp/dispatch.ts`, because `src/mcp/tools.ts` holds the definitions and is imported by the schema and handler code, and adding a `runMemoryAction` import there would widen what the definitions module pulls in.
- The helper keeps the `Map` lookup, so inherited names stay unknown tools.
- The far-side executor passes the relay executor as the question handler, so a far-side question call still goes only to the relay and a memory call reaches no relay.

## Preserved behavior

1. A local question call registers the question on the resolved tab. It must not reach the memory handler. Pinned by the question cases in `src/mcp/executor.test.ts`.
2. A local memory call runs on the host that received it. It must not be forwarded anywhere. Pinned by the memory cases in `src/mcp/executor.test.ts`.
3. A far-side memory call runs on the far host with the session link down. It must not touch the relay. Pinned by the memory calls group in `src/remote/serve-mcp.test.ts`.
4. A far-side unknown tool, including the constructor name, is answered as a tool error. It must not reach the relay. Pinned by the constructor-name case in `src/remote/serve-mcp.test.ts`.
5. A far-side question call goes only to the relay. It must not run a local question. Pinned by `src/remote/mcp-relay.test.ts`.

## Assumptions

1. Both executors advertise the same `TOOLS` list. Anchored at `src/mcp/tools.ts` `export const TOOLS`.
2. The memory entry only narrows the record, since the handler validated each call with its own definition. Anchored at `src/remote/serve-mcp-executor.ts` "has already checked each call".

## Existing functionality

1. `runMemoryAction` runs a memory call. Anchored at `src/memory/actions.js` as imported by `src/mcp/executor.ts`.
2. `unknownToolError`, `MEMORY_TOOL`, `QUESTION_TOOL`, and `ToolExecutor` are exported by `src/mcp/tools.ts`.
3. The `MemoryRequest` type from `src/memory/validate.ts` narrows the args.

## Implementation steps

Add `src/mcp/dispatch.ts` exporting `createToolDispatch(question: ToolExecutor): ToolExecutor`, which builds the map with the `question` handler and the memory handler and returns the lookup with the unknown-tool fallback. Change `createLocalExecutor` in `src/mcp/executor.ts` to pass its question handler to it, and drop its now-unused imports. Change `createFarSideExecutor` in `src/remote/serve-mcp-executor.ts` to return `createToolDispatch(relay)`, keeping its explanatory comment. Build command after each step: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. No surface changes.

## Tests

Add `src/mcp/dispatch.test.ts`:

- A name missing from the table, and the inherited name `constructor`, are refused with the unknown-tool error (requirement 4).
- A memory call runs without the caller supplying a memory handler and never reaches the question handler (requirement 3).
- A question call reaches the supplied handler with the name, args, and signal (requirement 2).

The existing tests named under Preserved behavior pass unchanged (requirement 5).

## Out of scope

Any change to tool definitions, the memory action, the relay, or specs and documentation, since behavior is identical.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `src/mcp/executor.ts` and `src/remote/serve-mcp-executor.ts` and confirm neither names `MEMORY_TOOL`, `runMemoryAction`, or `unknownToolError`; finding any of them there would show the duplication remains.
