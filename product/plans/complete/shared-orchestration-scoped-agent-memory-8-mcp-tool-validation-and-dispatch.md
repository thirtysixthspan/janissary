# Route MCP validation and local execution through each tool's own definition

**Complexity: 5/10** — ~22 added production lines, 3 edited files, 10 requirements (5 stated plus 5 preserved behaviors), 10 scenarios (p=5.46)

## Goal

This is subplan 8 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. The MCP server today validates every call as a question and runs every call through one question path. Adding a second tool needs each tool to bring its own validator and its own handler. This subplan makes that change with only `question` registered, so the change is a refactor that leaves every question call exactly as it is. The `memory` entry arrives in `shared-orchestration-scoped-agent-memory-9-mcp-memory-tool.md`.

## Requirements

1. Each entry of the MCP tool registry carries a `validate` function that takes the raw arguments of a call and returns either the validated arguments as a record or `{ error }`. Source design decision "Each `TOOLS` entry carries its own validate function" and source Assumption 3.
2. The `question` entry's `validate` is the existing `validateQuestionArgs` from `src/mcp/question-tool.ts`, set directly and not wrapped. Source Implementation step 2 ("set the question entry's to `validateQuestionArgs`").
3. The MCP handler validates each call with the `validate` of the definition it registered for that tool, and not with `validateQuestionArgs` directly. It reads `validate` when a call arrives, not when it registers. Source design decision "Each `TOOLS` entry carries its own validate function" and source Assumption 3.
4. The local executor runs each call by looking its tool name up in a name-to-handler map, with no `if` that compares the tool name. Source design decision "dispatch by tool name through a name-to-handler map rather than an `if` on the name".
5. A call whose tool name has no entry in the map, including a name that a plain object inherits such as `constructor`, returns an error result with the text `Unknown MCP tool "<tool>".`, and it touches no tab and registers no question. No registered tool reaches this path today, so it is a guard.

## Design decisions

- The validator and the handler both stay where they are today. `validate` is a new property on `ToolDefinition` in `src/mcp/tools.ts`, set on each entry (Assumption 1, Existing functionality 1). The `question` entry imports `validateQuestionArgs` from `./question-tool.js`, and that module imports nothing from `tools.ts`, so the import adds no cycle (Assumption 8).
- A `validate` returns its validated arguments as a record, the argument type that `ToolExecutor` already takes (Existing functionality 6). `validateQuestionArgs` returns `QuestionArgs`, which is passed to the executor as a record today, so its result reaches the executor unchanged and without a cast (Assumption 7).
- The name-to-handler map is a `Map` keyed by tool name, not a plain object literal. A plain object answers for inherited names such as `constructor`, so a lookup on it would need an own-property check on every call. A `Map` has no inherited names to guard against. The relay already keeps its per-call state in `Map`s (Existing functionality 7).
- The map is built inside `createLocalExecutor`, not at module level. The `question` handler needs that executor's `managers` and `restoredTab`, and only the factory has them. Both callers of the factory pass their own managers (Assumption 9).
- The map has exactly one entry, `question`. Its handler is the current executor body, from the `request` line through the final `return`, moved without edits. That includes the `mcpUsed` line and the dirty-state emit. Keeping them in the handler, not in a shared prologue, means a call with another name cannot mark MCP as used. Subplan 9 depends on this placement.
- The unknown-tool text comes from `unknownToolError` in `src/mcp/tools.ts` (Existing functionality 3), the helper the relay already uses. The text is not written a second time.
- Subplan 15 (`shared-orchestration-scoped-agent-memory-15-far-side-memory-store.md`) builds a second map on the far side. This subplan does not touch `src/remote/serve-mcp.ts`.
- This subplan depends on no other subplan. Subplan 9 depends on this one.

## Preserved behavior

1. The `question` tool still registers and answers a valid call with a non-error text result. Its name, input schema, description, and validation texts are unchanged, it stays at `TOOLS[0]`, and its validator is `validateQuestionArgs`. Negative assertion: no existing `question` call changes its validation outcome or its result text, and no `question` call reaches any validator other than `validateQuestionArgs`. Pinned by `src/mcp/handler.test.ts` "registers the question tool and returns a non-error text result for a valid question".
2. A `question` call that fails validation still returns an error result carrying the validator's exact text, and it never reaches the executor. Negative assertion: a refused call never calls the executor, and its text is never replaced by a generic one. Pinned by `src/mcp/handler.test.ts` "maps $label to an exact error tool result without calling the executor".
3. A `question` call through the executor runs the question path unchanged. It resolves the tab by label or alias, sets `mcpUsed` on the tab's harness, emits a dirty state before it registers, and returns the answer as text. Negative assertion: no `question` call registers before the dirty state is emitted, and none skips the `mcpUsed` mark. Pinned by `src/mcp/executor.test.ts` "marks the harness view as using MCP and emits a dirty state before registering".
4. A `question` call naming a restored harness tab is still refused when its label now belongs to a replacement tab. Negative assertion: a restored question never reaches the replacement tab. Pinned by `src/mcp/executor.test.ts` "does not pass a restored harness question to a replacement tab using its rebuilt label".
5. The local MCP relay still answers a relayed `question` call through the same local executor, and relays the result. Negative assertion: a relayed `question` call never gets an answer that skips the executor. Pinned by `src/remote/mcp-relay.test.ts` "registers a relayed batch on one tab and relays the JSON object text".

## Assumptions

1. The MCP tool registry is one array of `ToolDefinition`: `src/mcp/tools.ts:51` `export const TOOLS: readonly ToolDefinition[] = [`.
2. The first entry of that registry is `question`: `src/mcp/tools.ts:53` `name: 'question',`.
3. The handler validates every call with `validateQuestionArgs`: `src/mcp/handler.ts:22` `const validated = validateQuestionArgs(args as Record<string, unknown>);`.
4. The handler registers one callback per definition in a loop, so the definition is in scope when a call arrives: `src/mcp/handler.ts:17` `for (const definition of TOOLS) {`.
5. The local executor ignores the tool name today: `src/mcp/executor.ts:21` `return async (_name, args, signal) => {`.
6. The local executor marks the tab's harness as using MCP on each question call: `src/mcp/executor.ts:26` `if (tab.harness) tab.harness.mcpUsed = true;`.
7. The question validator returns the validated arguments or `{ error }`: `src/mcp/question-tool.ts:178` `export function validateQuestionArgs(args: Record<string, unknown>): QuestionArgs | { error: string } {`.
8. The question validator's module imports nothing from `src/mcp/tools.ts`. Its imports, from `src/mcp/question-tool.ts:1` `import type { QuestionKind } from '../protocol.js';` through `:6` `import { validateChoiceRequest, validatePickRequest } from '../shared/question-choice.js';`, reach only protocol, questions, and shared modules, and none of those imports `tools.ts`.
9. `createLocalExecutor` has two callers, each passing its own managers: `src/mcp/manager.ts:80` `const handler = createHandler(createLocalExecutor(managers));` and `src/remote/mcp-relay.ts:24` `const execute = createLocalExecutor(managers, restoredTab);`.
10. The relay calls the executor with the tool name it received: `src/remote/mcp-relay.ts:50` `void execute(frame.tool, args, controller.signal).then(settle, (error: unknown) => {`.

## Existing functionality

1. The registry's definition type, which gains `validate`: `src/mcp/tools.ts:43` `export type ToolDefinition = {`.
2. The question validator the `question` entry reuses: `src/mcp/question-tool.ts:178` `export function validateQuestionArgs(`.
3. The unknown-tool text helper: `src/mcp/tools.ts:49` `export const unknownToolError = (tool: string): string =>`. The relay already uses it at `src/remote/mcp-relay.ts:19` `return { error: unknownToolError(frame.tool) };`.
4. The local executor factory, which gains the map: `src/mcp/executor.ts:20` `export function createLocalExecutor(managers: Managers, restoredTab?: RestoredMcpTab): ToolExecutor {`.
5. The error result helper the handler uses: `src/mcp/handler.ts:23` `if ('error' in validated) return toolResult(validated.error, true);`.
6. The executor's argument type: `src/mcp/tools.ts:5` `export type ToolExecutor = (`, whose `args` parameter is `Record<string, unknown>`.
7. A string-keyed `Map` already used for per-call state in the relay: `src/remote/mcp-relay.ts:25` `const pending = new Map<string, AbortController>();`.
8. The registry-over-conditionals rule: `ai/guidelines/plugins.md:19` `## 2. Registry in, conditionals out`.

## Implementation steps

Every step names `$janissary/scripts/run.mjs check-diff` as its build command and the check that proves it green. The steps land in one commit in the order listed, and each one alone keeps that check green.

1. In `src/mcp/tools.ts`, add `validate` to the `ToolDefinition` type, typed as Requirement 1 and Design decisions describe. Import `validateQuestionArgs` from `./question-tool.js` (NodeNext, so the `.js` extension), and set the `question` entry's `validate` to it. The entry's other fields and `unknownToolError` are unchanged. Nothing reads `validate` yet, so this step alone changes no behavior.
2. In `src/mcp/handler.ts`, remove the now unused import of `validateQuestionArgs` at line 7, and replace the direct call at line 22 with a call to `definition.validate`, where `definition` is the loop variable at line 17 that the callback already closes over. Read it inside the callback, so a test can replace the property. The `executor(definition.name, validated, ...)` call at line 24 stays as it is. The error branch at line 23 changes its test from `'error' in validated` to `validated.error !== undefined`. A plain `Record<string, unknown>` member does not narrow under an `in` check, so the `validate` return type in step 1 is `(Record<string, unknown> & { error?: never }) | { error: string }`, and the `!== undefined` check narrows it to the `{ error: string }` refusal without a cast.
3. In `src/mcp/executor.ts`, rename `_name` to `name` at line 21. Inside `createLocalExecutor`, build the `Map` with one entry, `question`. Its handler is the current body from `const request` through `return`, moved unchanged, including the `mcpUsed` line and the dirty emit. The executor then looks `name` up in the map. A missing entry returns `{ text: unknownToolError(name), isError: true }`, and a found entry is called with the arguments and the signal. Change the `./tools.js` import at line 8 to import `unknownToolError` beside `type ToolExecutor`. `resolveQuestionTab` at lines 14 to 18 is unchanged. The file was 37 lines and stays well under the 200-line limit.
4. Extend `src/mcp/tools.test.ts`, `src/mcp/executor.test.ts`, and `src/mcp/handler.test.ts` as listed under Tests. No file outside `src/mcp/` changes in this subplan.

The file list is `src/mcp/tools.ts`, `src/mcp/handler.ts`, `src/mcp/executor.ts`, and the three test files above. `src/mcp/question-tool.ts` is imported and not edited.

## UI design

None. The change is internal to the server.

## Tests

- `src/mcp/tools.test.ts` (Requirements 1 and 2): every entry of `TOOLS` has a `validate` function, and `TOOLS[0]`'s `validate` is `validateQuestionArgs` by identity, checked with `toBe`. The first check is what catches a later entry added without a validator.
- `src/mcp/handler.test.ts` (Requirement 3): a new case replaces `TOOLS[0].validate` with `vi.spyOn`, set to return `{ error: 'Stubbed refusal.' }` for an otherwise valid question call. It asserts the callback returns that text with `isError` true, the executor is not called, and the spy was called once. It restores the spy afterwards. The real validator gives the same outcome for a valid call, so only this spy can show the handler reads the definition's `validate`. The new case uses the `capturedCallback` helper already in the file and the `TOOLS` import already there.
- `src/mcp/executor.test.ts` (Requirement 4): a call naming `unregistered` returns `Unknown MCP tool "unregistered".` with `isError` true, registers no question on `build`, and leaves `tabs[0].harness.mcpUsed` unset. Use `unregistered`, not `memory`, because subplan 9 registers `memory` and would break this case.
- `src/mcp/executor.test.ts` (Requirement 5): `it.each` over `constructor`, `toString`, and `__proto__` returns the same unknown-tool text, with `isError` true, and registers no question.
- Requirement 4's positive side, and every preserved behavior, is pinned by the existing tests named under Preserved behavior. Those tests run unchanged.

## Out of scope

- The `memory` entry, its schema, its validator, its handler, and the server `instructions` text. These belong to `shared-orchestration-scoped-agent-memory-9-mcp-memory-tool.md`.
- `src/remote/mcp-relay.ts`. Its `decodeCall` still checks `TOOLS.every` and calls `validateQuestionArgs` directly until subplan 9 changes it. This subplan reaches the relay only through the executor it calls (Assumption 9).
- The far-side map in `src/remote/serve-mcp.ts` and its memory handler. These belong to `shared-orchestration-scoped-agent-memory-15-far-side-memory-store.md`.
- The `mcp` command's `'tools: question'` line in `src/commands/mcp.ts:11`. It changes in subplan 9.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes.
2. Reading check: open `src/mcp/handler.ts` and confirm the callback calls `definition.validate` and that no `validateQuestionArgs` remains in the file. Open `src/mcp/executor.ts` and confirm there is no comparison on the tool name, so no `if` or `===` on `name`, and that the `mcpUsed` line sits inside the `question` handler only. A failure looks like a name comparison in the executor, a direct call to `validateQuestionArgs` left in the handler, or a `mcpUsed` line in the shared body.
3. Concrete manual check: start the app and run `mcp` in any tab. It should still print the server status with `tools: question`, unchanged from before this subplan. Then ask the harness to call the `question` tool with a valid question. The question panel should appear as it does today, and the answer should return to the harness. A failure looks like a missing question panel, a changed status line, or an `Unknown MCP tool "question".` result.
