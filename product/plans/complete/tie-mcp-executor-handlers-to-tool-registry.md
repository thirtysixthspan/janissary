# Tie the MCP executor's handler table to the tool registry

**Complexity: 3/10** — ~6 added production lines in 2 files, 3 requirements, 3 test scenarios (p=3.98)

## Goal

The local MCP executor keeps a handler table keyed by the literal `'question'`, while the tool registry in `src/mcp/tools.ts` defines the same tool name as an independent string. Nothing ties the two, so a tool added to the registry without a handler is advertised to harnesses, passes validation, and only fails at call time with `Unknown MCP tool`. This change gives the name one shared constant and adds a test that fails when any registered tool has no executor handler.

## Requirements

1. The question tool's name is a single exported constant in `src/mcp/tools.ts`, used as the `name` of its registry definition.
2. The executor's handler table in `src/mcp/executor.ts` keys the question handler by that constant instead of a separate literal.
3. For every entry in `TOOLS`, calling the local executor with that tool's name and arguments that pass its validator does not return the `unknownToolError` text, so a registered tool without a handler fails the suite.

## Design decisions

- The constant is named `QUESTION_TOOL` and exported from `src/mcp/tools.ts`, where the definition lives; `src/mcp/executor.ts` already imports from that module.
- The handler map's shape and the executor's behavior do not change. Merging each handler into its registry definition is a larger design change left to a later plan.
- The coverage test supplies valid arguments per tool from a table keyed by tool name and fails when a registered tool has no entry in that table, so a new tool cannot slip past it by omission.
- The test uses an already aborted signal so a question call resolves immediately and is not left pending.

## Preserved behavior

1. A call naming an unregistered tool returns the unknown-tool error and does not run any handler; pinned by the existing unknown-tool test in `src/mcp/executor.test.ts`.
2. A question call naming a missing tab returns the exact no-tab error without registering or notifying; pinned by `returns an exact no-tab error without registering or notifying`.
3. The registry still lists `question` with its description and schema; pinned by the registry tests in `src/mcp/tools.test.ts`.

## Assumptions

1. `unknownToolError(tool)` in `src/mcp/tools.ts` produces the only unknown-tool text the executor returns, at `src/mcp/executor.ts:41` (`unknownToolError(name)`).
2. `Questions.register` resolves immediately with the cancelled answer when the signal is already aborted, at `src/questions.ts:58` (`if (signal?.aborted) return Promise.resolve(QUESTION_CANCELLED)`).
3. Each `TOOLS` entry exposes `validate(args)` returning an object with `error` only on failure, at `src/mcp/tools.ts` (`validate: validateQuestionArgs`).

## Existing functionality

1. The `TOOLS` registry and `ToolDefinition` type at `src/mcp/tools.ts` (`export const TOOLS`).
2. The local executor's handler map at `src/mcp/executor.ts:20` (`const handlers = new Map<string, ToolExecutor>`).
3. The executor test fixture at `src/mcp/executor.test.ts:10` (`function fixture(title?: string)`).
4. `unknownToolError` at `src/mcp/tools.ts` (`export const unknownToolError`).

## Implementation steps

1. In `src/mcp/tools.ts`, export the `QUESTION_TOOL` name constant and use it as the `name` of the question definition.
2. In `src/mcp/executor.ts`, import `QUESTION_TOOL` and use it as the handler map key in place of the literal.
3. In `src/mcp/executor.test.ts`, add the registry-coverage test described below.

Build command for each step: `$janissary/scripts/run.mjs check-diff`.

## User interface

None; no user-visible surface changes.

## Tests

In `src/mcp/executor.test.ts` (requirement 3):

1. For each entry in `TOOLS`, a sample-arguments table has an entry for the tool's name, so a newly registered tool without one fails.
2. The sample arguments pass the tool's own `validate`.
3. Calling the local executor with the tool's name, those arguments, and an aborted signal returns a result whose text differs from `unknownToolError(tool.name)`.

Requirements 1 and 2 are covered by the existing executor and registry tests continuing to pass.

## Out of scope

Merging the handler into the registry definition, changing the handler map's shape, adding any tool, and any change to executor behavior.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Manual check: temporarily append a second entry to `TOOLS` in `src/mcp/tools.ts` with no executor handler and run `npx vitest run src/mcp/executor.test.ts`; the coverage test must fail naming the tool, then revert the entry.
