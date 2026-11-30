# fix(remote): relay choose and pick questions in the tool's argument shape

**Complexity: 2/10** — ~14 added lines across 2 files, 4 requirements, 2 test scenarios (p=4.19)

## Goal

A harness on a remote tab, opencode in the reported case, can't open a `choose` or `pick` question through MCP. Every such call comes back as `Invalid choice question.` or `Invalid pick question.`, while `ask` and `approve` work. The far-side endpoint validates the call and hands its relay the normalized question, which keeps option objects under `choices`. The relay sends that object to the local side, and the local side validates it again as if it were the harness's own arguments. There it finds no `options` and refuses. This fix makes the far side send the question back in the tool's own argument shape, so a valid remote `choose` or `pick` opens a panel just as a local call does.

## Requirements

1. A remote harness's `choose` call that matches the documented example opens a choice panel on its tab. From the bug: "the opencode harness cannot launch a choice or pick question via mcp. The request is always rejected as having an incorrect payload."
2. A remote harness's `pick` call that matches the documented example opens a pick panel on its tab, with its default labels and cap. Same source.
3. The relayed `mcp-call` frame carries the question's option objects under `options`, the field name the tool contract uses. From `product/specs/mcp-server.md`: the far-side endpoint "serves the same `question` tool", and a relayed call's "arguments get the same exact checks as a local call."
4. The relayed frame carries `defaultOption`, `defaultOptions`, and `max` unchanged when the caller supplied them.

## Design decisions

- The far side converts the validated question back into the tool's argument shape before it serialises the frame. It does not forward the caller's raw arguments. The handler gives every executor the validated `QuestionArgs` (assumption 1), and keeping that contract means the local executor needs no change.
- The conversion is one pure function in `src/mcp/question-tool.ts`, beside `validateQuestionArgs` and `QuestionArgs`, so the forward and reverse mappings of the same type live together. It maps `choices` to `options` and copies the other fields, leaving out anything undefined.
- The local relay keeps validating every relayed call exactly as it does today (assumption 3). The spec requires that check, and the local side can't rely on a far side that may run a different Janissary version.
- The wire frame keeps its current type: `args` stays a JSON string of a tool-arguments object. A far side with the fix and a near side without it still interoperate, because the near side already accepts the contract shape.

## Preserved behavior

1. A relayed `approve` call keeps its string `options` list in the frame and settles when the `mcp-result` arrives. Its arguments must not gain, lose, or rename any field. Pinned by `relays a question as mcp-call and settles it when mcp-result arrives` in `src/remote/serve-mcp.test.ts`.
2. The local relay still refuses a malformed relayed call with the error text and opens no panel. A refused call must not claim its call id. Pinned by `answers malformed arguments as an error and lets a later valid call with the same id register` in `src/remote/mcp-relay.test.ts`.
3. The documented `choose` example still validates to choices and a default label for local calls. The local path must not start accepting or emitting `choices` as an input field. Pinned by `resolves the documented choose example to choices and a default label` in `src/mcp/question-tool.test.ts`.

## Assumptions

1. The MCP handler passes the executor the validated question, not the caller's arguments: `src/mcp/handler.ts:24` `executor(definition.name, validated, ctx.mcpReq.signal)`.
2. The far-side relay serialises whatever the executor receives: `src/remote/serve-mcp.ts:158` `args: JSON.stringify(args),`.
3. The local relay re-runs the shared validator on the relayed arguments: `src/remote/mcp-relay.ts:20` `return validateQuestionArgs(args as Record<string, unknown>);`.
4. The validated question holds option objects under `choices`, not `options`: `src/mcp/question-tool.ts:20` `choices?: QuestionChoice[];`.
5. The validator refuses a `choose` or `pick` whose `options` is missing: `src/mcp/question-tool.ts:40` `if (!Array.isArray(options)) return undefined;`.
6. The shared validators return labels, descriptions, defaults, and the cap without rewriting them, so validating the converted arguments again yields the same question: `src/shared/question-choice.ts:25` `return defaultOption === undefined ? { question, choices } : { question, choices, defaultOption };`.

## Existing functionality

1. The question argument type and its validator: `src/mcp/question-tool.ts:15` `export type QuestionArgs`.
2. The far-side relaying executor that builds the `mcp-call` frame: `src/remote/serve-mcp.ts:149` `private relay: ToolExecutor`.
3. The far-side endpoint test harness that captures the relaying executor and the sent frames: `src/remote/serve-mcp.test.ts:101` `relays a question as mcp-call and settles it when mcp-result arrives`.

## Implementation steps

1. Add an exported pure function to `src/mcp/question-tool.ts` that takes a `QuestionArgs` and returns the tool-arguments object for it: `tab`, `kind`, `question`, `options` taken from `choices` when present and from `options` otherwise, then `defaultOption`, `defaultOptions`, and `max` when defined. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `FarSideMcp`'s relaying executor in `src/remote/serve-mcp.ts`, serialise the result of that function in place of the raw executor arguments when building the `mcp-call` frame. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Add the regression test described under Tests to `src/remote/serve-mcp.test.ts`. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

No user interface surface changes. The fix restores the existing choice and pick panels for remote harnesses, unchanged.

## Tests

- In `src/remote/serve-mcp.test.ts`, a parameterised test over the documented `choose` and `pick` examples. It hands the far-side relaying executor the validated question (as the real handler does), then asserts that the relayed frame's `args` parse back to the documented example and that the shared validator accepts them and returns the same question. Covers requirements 1 to 4. Without the fix the parsed arguments hold `choices`, and the validator returns `Invalid choice question.` or `Invalid pick question.`.

## Out of scope

- Opencode's local MCP path. Live opencode calls against the local endpoint were accepted for both `choose` and `pick` during replication.
- Changing the handler-to-executor contract or the `mcp-call` frame type.
- Loosening the local relay's validation, or accepting `choices` as an input field.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

A live check through the app isn't possible here: the relay path needs a remote ssh tab and the workspace sandbox can't open one. Instead, start a real `FarSideMcp` endpoint wired to a real `createMcpRelay` near side and a `Questions` registry under `./temp/`, point opencode at it with the same `OPENCODE_CONFIG_CONTENT` Janissary builds, and have it call the documented `choose`, `pick`, and `approve` examples. Each call should open a panel and return the auto-answer: the first option for `choose`, `["Intro"]` for `pick`, and `Incremental rollout` for `approve`. A failure looks like `Invalid choice question.` or `Invalid pick question.` coming back for the first two.
