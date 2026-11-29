# Document the question tool's tab source in its contract

**Complexity: 2/10** — 6 requirements and 4 test scenarios drive p=4.0801; only 2 production lines in 1 file.

## Goal

An agent calling the local MCP `question` tool has to guess the `tab` argument before its first call resolves, because nothing in the tool contract says where that value comes from. The harness already knows its own tab from `JANISSARY_TAB`, but the tool's advertised description and input schema never mention it. This change puts that one fact everywhere an agent looks before a first call: the tool description, the `tab` property's schema description, the in-app question command primer, and the agent-questions spec. An agent can then read its own environment and make a successful first call without trying tab names one by one.

## Requirements

1. The feature text says the tool "requires a `tab` argument but never says where an agent should get it": the description returned by `tools/list` must say what `tab` is and where the agent gets it.
2. The feature text says "The current tab is exposed only through the `JANISSARY_TAB` environment variable": the tool description and the `tab` property's schema description must name `JANISSARY_TAB` verbatim.
3. The feature text asks to "make the current tab available through the tool schema": the `inputSchema` published by `tools/list` must describe the `tab` property with that source, so an agent reading the schema can supply the right value.
4. The feature text asks to "Document the tab source in ... the question command primer": `help/question.md`'s MCP tool section must state that `tab` is the harness's own tab label from `JANISSARY_TAB`.
5. The feature text asks to document the tab source in "`product/specs/agent-questions.md`": that spec must state that the MCP tool's `tab` comes from the calling harness's `JANISSARY_TAB`.
6. The feature text asks that "the first call succeeds": an agent that reads the advertised contract can pass its own tab on the first call without probing tab names.

## Design decisions

- Document the source in the contract; do not add a server-side default. The server authenticates every harness with one shared token and cannot tell which harness is calling, and `JANISSARY_TAB` lives in each harness's own environment, not the server's (Assumptions 1 and 2).
- Use the existing zod schema's `.describe()` on the `tab` field to carry the source into the JSON Schema that `tools/list` publishes; do not implement `resources/list` or `prompts/list` for one string.
- Keep `tab` required and string-typed. A missing or non-string `tab` keeps its current behavior: the SDK's input validation or the shared validator refuses it.
- Leave the panel, validation rules, kinds, answers, and every other tool argument untouched. This is a contract-documentation fix, not a behavior change.

## Preserved behavior

1. A call naming a tab that does not resolve still returns `No tab named "<tab>".` and opens no panel, not a new "missing tab" message; `src/mcp/question-tool.test.ts` test "declares the exact no-tab error text produced after tab resolution" pins it.
2. A well-formed call still validates and reaches the executor, so adding a description must not change which arguments are accepted or what the tool returns; `src/mcp/question-tool.test.ts` test "accepts a valid ask" pins the representative path.
3. `tools/list` still advertises exactly one tool named `question`, so enriching the tool contract must not add a second tool or rename the first; `src/mcp/manager.test.ts` test "serves a tools/list call that returns exactly question" pins it.

## Assumptions

1. `JANISSARY_TAB` is set in each harness's own environment: `src/mcp/environment.ts:2` `tab: 'JANISSARY_TAB'`, and `src/harness/scratch-dir.ts:53` `[MCP_ENV.tab]: options.label`.
2. The MCP server cannot identify the calling harness from its token: `product/specs/mcp-server.md:7` "one server-wide token authenticates every harness".
3. The tool definition's `description` and `inputSchema` are what `tools/list` publishes: `src/mcp/handler.ts:20` `{ description: definition.description, inputSchema: definition.inputSchema }`.
4. Zod 4.6.7 is installed and supports per-field descriptions: `package.json:121` `"zod": "4.6.7"`.
5. The MCP SDK converts the zod `inputSchema` into a JSON Schema for clients: `package.json:111` `"@modelcontextprotocol/server": "2.4.0"`, with the schema supplied at `src/mcp/handler.ts:20`.

## Existing functionality

1. The single tool definition and its description live at `src/mcp/tools.ts:29` `export const TOOLS: readonly ToolDefinition[] = [`.
2. The zod input schema lives at `src/mcp/tools.ts:11` `export const questionInputSchema = z.object({`.
3. Tool registration that publishes the description and schema lives at `src/mcp/handler.ts:18` `server.registerTool(`.
4. The agent-facing MCP primer lives at `help/question.md:31` `**MCP tool**`.
5. The MCP tool behavior is specified at `product/specs/agent-questions.md:24` "Through the local MCP endpoint, an invalid `pick` request is refused with exactly `Invalid pick question.`".
6. Direct schema assertions are established at `src/mcp/handler.test.ts:100` "accepts defaultOptions and max through the zod schema".

## Implementation steps

1. **Tool contract.** In `src/mcp/tools.ts`, append one sentence to the `question` description in `TOOLS`: `tab` is the harness's own tab label, read from the `JANISSARY_TAB` environment variable, and passing it opens the question on that tab. Add `.describe(...)` to the `tab` field of `questionInputSchema` with a sentence naming `JANISSARY_TAB` as the source. Keep `tab` as `z.string()` with no default and change no other field. No new module, no server-side environment read, and no edit to `handler.ts`, `question-tool.ts`, or `executor.ts`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Tests.** Add `src/mcp/tools.test.ts` alongside the existing MCP tests. Import `z` from `zod`, and `TOOLS` and `questionInputSchema` from `./tools.js`. Assert the `question` tool's description names `JANISSARY_TAB`. Parse with `questionInputSchema` to confirm `tab` is still required and still accepts a string, and read the field's description to confirm it names `JANISSARY_TAB`. Build the JSON Schema with `z.toJSONSchema(questionInputSchema)` and assert `properties.tab.description` names `JANISSARY_TAB`, proving the source reaches `tools/list`. Mirror the import and assertion style of `src/mcp/handler.test.ts`. Build command: `$janissary/scripts/run.mjs check-diff`.
3. **Command primer.** In `help/question.md`, under `**MCP tool**`, add one sentence stating that `tab` is the harness's own tab label from `JANISSARY_TAB`, so an agent can fill it on the first call. Leave the four-kind contract, the option shapes, and the refusal list as they are. Build command: `$janissary/scripts/run.mjs check-diff`.
4. **Spec.** In `product/specs/agent-questions.md`, under `### Commands`, add a short paragraph stating that through MCP the `tab` is the calling harness's own tab label, available in `JANISSARY_TAB`, and that the tool's advertised description and input schema name that variable so the first call can supply it without guessing; explicitly note that naming any other open tab still works as the MCP server spec already allows. Do not restate the per-kind option shapes. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. No panel, terminal, keyboard, or visual surface changes. The question panel, its focus rules, and command-line help pages other than the MCP primer are untouched.
2. The surfaces that change are all text an agent reads before calling the tool: the `question` tool's `description`, the `tab` property's `description` in the advertised JSON Schema, the `**MCP tool**` paragraph in `help/question.md`, and the `### Commands` paragraph in `product/specs/agent-questions.md`.
3. The wording is plain and literal: it names `JANISSARY_TAB` verbatim so an agent can match it against its own environment, and it says `tab` is the harness's own tab label.

## Tests

- `src/mcp/tools.test.ts`: the advertised tool description names `JANISSARY_TAB` (requirements 1 and 2); the `tab` property description in the JSON Schema from `z.toJSONSchema(questionInputSchema)` names `JANISSARY_TAB` (requirement 3); `tab` stays required and string-typed and a valid call still parses (preserved behaviors 1 and 2). No tests are added for the help or spec prose.

## Out of scope

- Implementing `resources/list` or `prompts/list`, or registering any MCP resource or prompt.
- Adding a default tab value, reading `JANISSARY_TAB` in the server process, or binding the tool token to one tab.
- Changing validation, kinds, option shapes, answers, cancellation text, or the question panel.
- Teaching every kind with worked examples or fixing the separate full-contract issue.
- Creating new documentation pages, or editing `help/commands.md`, `help/keys.md`, or `documentation/user-documentation/` for behavior this fix does not change.
- Editing `product/backlog/issues.md` beyond removing this issue's entry.

## Verification

`$janissary/scripts/run.mjs check-diff` runs lint, incremental typecheck, and the diff-scoped tests; it must be green. This change adds no application behavior beyond advertised tool text, so the concrete manual check is reading-based rather than an end-to-end interaction: read `src/mcp/tools.ts` and confirm the `question` description names `JANISSARY_TAB` and the `tab` field has a `.describe(...)` naming it, read `help/question.md`'s `**MCP tool**` section and `product/specs/agent-questions.md`'s `### Commands` section and confirm both say `tab` is the harness's own tab label from `JANISSARY_TAB`, and confirm `questionInputSchema` still declares `tab: z.string()` with no default. As a machine check, run a Node snippet that imports `z` and `questionInputSchema`, builds `z.toJSONSchema(questionInputSchema)`, and prints `properties.tab.description`; it must contain `JANISSARY_TAB`. If Janissary is running with MCP enabled, POST a `tools/list` JSON-RPC request to the server URL with its bearer token and confirm the returned `question` tool's `inputSchema.properties.tab.description` names `JANISSARY_TAB`; a tool with no such description, or a second tool, means the change did not land correctly.
