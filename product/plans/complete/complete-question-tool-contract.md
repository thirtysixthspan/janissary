# Complete the question tool's MCP contract

**Complexity: 5/10** — ~35 added lines in 1 production file, 12 requirements and 18 test scenarios drive p=5.54; the work is schema and text, not new architecture.

## Goal

An agent calling the local MCP `question` tool can't tell from `tools/list` what payload each `kind` needs. `kind` is advertised as a bare string with no enum, four arguments use empty `unknown` schemas, and the description gives no worked call, so the agent infers shapes and probes failures. The command primer and specs describe only part of the contract and still call it a three-kind tool. This change makes one complete contract, published in the tool description and input schema and repeated in the primer, specs, and user guide: four kinds with a worked example each, the answer and cancellation texts, and the `JANISSARY_TAB` source for `tab`. Every documented example is pinned by a test against the implementation, so the docs and the code cannot drift apart silently.

## Requirements

1. The feature text says "`tools/list` gives no enum for `kind`": the advertised JSON Schema must give `kind` an `enum` of exactly `ask`, `approve`, `choose`, and `pick`.
2. The feature text says the tool "declares `options`, `defaultOption`, `defaultOptions`, and `max` with empty schemas": each of those four properties must advertise a concrete JSON Schema type and a description of its use.
3. The feature text says the tool "offers no example call": the tool description must carry a worked JSON call for `ask`, `approve`, `choose`, and `pick`.
4. The feature text gives the `ask` example `{"tab":"opencode","kind":"ask","question":"What should the plan focus on?","options":["Performance","Simplicity"]}`: the contract must state that `ask` returns the typed answer and that `options` is an optional list of strings.
5. The feature text gives the `approve` example with four string options: the contract must state that `approve` returns the chosen label and that `options` is a list of strings.
6. The feature text gives the `choose` example with `{label, description?}` options and `defaultOption`: the contract must state that `choose` returns the chosen label or a typed answer, that `options` is a list of `{label, description?}` objects, and that `defaultOption` names one label exactly.
7. The feature text gives the `pick` example with `{label}` options, `defaultOptions`, and `max`: the contract must state that `pick` returns compact JSON such as `["Intro","Conclusion"]` or a typed plain-text answer, that `defaultOptions` preselects labels, and that `max` caps how many can be checked.
8. The feature text asks the contract to "state that `tab` comes from `JANISSARY_TAB`": the description, the `tab` property description, the primer, the specs, and the user guide must all name that variable as the calling harness's own tab.
9. The feature text asks the contract to "state ... that Cancel returns `Question cancelled`": the description, primer, specs, and user guide must state that exact result.
10. The feature text asks to "verify every example against the implementation": a test must parse all four documented example payloads through `questionInputSchema` and validate them through `validateQuestionArgs`, and each must resolve.
11. The feature text says "the documented `choose` and `pick` shapes returned `Invalid choice question` / `Invalid pick question` while `approve` with string options worked": those reported failures must be checked against the current implementation, and the contract must be corrected to match the code if the shapes are valid.
12. The specs and user guide must stop describing the tool as a three-kind tool with an unknown-typed `options`; they must describe the four kinds and the schemas actually advertised.

## Design decisions

- Publish the enum and field shapes in `questionInputSchema` and add worked examples to the tool description, rather than adding examples to the schema itself. MCP clients surface both from `tools/list` (Assumption 1).
- Keep `validateQuestionArgs` as the single validation path. The MCP SDK validates calls against `questionInputSchema` before the handler runs, so tightening the advertised types means a shape outside them is refused by the SDK with its `Input validation error:` text; semantically invalid but schema-shaped values still reach the shared validator and keep its exact texts (Assumption 2). Update the specs to say which layer refuses which call.
- Describe `options` as a union of a string list and a `{label, description?}` object list. Both shapes stay schema-valid, so `approve` strings, `choose`/`pick` objects, and a bare string list handed to `choose` still reach the shared validator exactly as before.
- Do not change validation rules, panel behavior, answer formats, or the command-line grammar. The observed `choose`/`pick` failures were from a session that used a shape the code never accepted; the current implementation accepts every documented example (Assumption 3), so the contract is corrected to match the code rather than loosening the validator.
- Put the four examples in the tool description as literal JSON lines so an agent can copy one, and use the same payloads in the primer, specs, and tests.

## Preserved behavior

1. A well-formed `ask`, `approve`, `choose`, or `pick` still validates, reaches the executor, and returns the answer; `src/mcp/question-tool.test.ts` test "accepts a valid choose with option objects and a default label" pins the representative path.
2. A call naming an unknown tab still returns `No tab named "<tab>".` and opens no panel, not a new message; `src/mcp/question-tool.test.ts` test "declares the exact no-tab error text produced after tab resolution" pins it.
3. A semantically invalid but schema-shaped call still returns the shared validator's exact text, such as `Invalid choice question.` for a choose with a string option list and `Invalid pick question.` for a pick with `max: 0`; `src/mcp/handler.test.ts` test "maps invalid choice options to an exact error tool result without calling the executor" pins the representative path.
4. `tools/list` still advertises exactly one tool named `question`; `src/mcp/manager.test.ts` test "serves a tools/list call that returns exactly question" pins it.
5. A `pick` answer still reaches the caller as compact JSON array text, and a typed alternative as plain text; `src/mcp/question-tool.test.ts` test "accepts a valid pick with object options, defaultOptions, and max" pins the accepted shape.

## Assumptions

1. `src/mcp/handler.ts:20` `{ description: definition.description, inputSchema: definition.inputSchema }` hands both fields to the SDK that answers `tools/list`; the SDK converts the zod schema with `standardSchemaToJsonSchema` and validates calls with `validateStandardSchema` (`node_modules/@modelcontextprotocol/server/dist/mcp-oHn3ureC.mjs:1641`).
2. Zod 4.6.7 is installed (`package.json` `"zod": "4.6.7"`) and `z.enum`, `.describe()`, `z.union`, and `z.toJSONSchema` are available; a prototype confirms `z.toJSONSchema` emits `enum` for `z.enum`.
3. Running the four documented payloads through `questionInputSchema.parse` and `validateQuestionArgs` currently resolves all four; the reported `Invalid choice question` / `Invalid pick question` results are not reproducible against this checkout.
4. Existing tests call the registered callback directly rather than through the SDK (`src/mcp/handler.test.ts:23` `capturedCallback`), so tightening the schema does not change their inputs.
5. `help/question.md` and `product/specs/agent-questions.md` are the primer and spec named by the feature text, and `product/specs/mcp-server.md` plus `documentation/user-documentation/advanced-agents/mcp-server.md` also describe the tool's arguments and error texts.

## Existing functionality

1. The tool definition and schema live at `src/mcp/tools.ts:11` `export const questionInputSchema = z.object({` and `src/mcp/tools.ts:31` `export const TOOLS: readonly ToolDefinition[] = [`.
2. Argument validation and its exact error strings live at `src/mcp/question-tool.ts:72` `export function validateQuestionArgs(`.
3. Schema-to-JSON-Schema assertions are already written at `src/mcp/tools.test.ts:10` `it('describes the tab property with its environment source in the advertised JSON schema'`.
4. The agent-facing primer lives at `help/question.md:31` `**MCP tool**`.
5. The MCP behavior spec lives at `product/specs/mcp-server.md:15` `### The \`question\` tool`, and the question spec's MCP paragraph at `product/specs/agent-questions.md:24`.
6. The user guide for the tool lives at `documentation/user-documentation/advanced-agents/mcp-server.md:20` `## Ask a question from a harness`.

## Implementation steps

1. **Advertised schema and description.** In `src/mcp/tools.ts`, change `kind` to `z.enum(['ask', 'approve', 'choose', 'pick'])`; give `question`, `options`, `defaultOption`, `defaultOptions`, and `max` concrete zod types with `.describe(...)` text that states their use per kind, using a union of string-array and `{label, description?}`-array for `options`. Replace the `TOOLS[0]` description with a complete contract: the `JANISSARY_TAB` source for `tab`, the four kinds, one literal JSON example per kind using the exact payloads from the feature text, the answer formats including compact JSON for `pick`, and `Question cancelled.` for Cancel. Keep `tab` required and keep `options`/`defaultOption`/`defaultOptions`/`max` optional. Do not edit `handler.ts`, `question-tool.ts`, or `executor.ts`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Contract tests.** In `src/mcp/tools.test.ts`, keep the existing assertions and add: `z.toJSONSchema(questionInputSchema)` exposes `kind.enum` with exactly the four kinds; `options`, `defaultOption`, `defaultOptions`, and `max` each have a type and description in that JSON Schema; the tool description contains each of the four literal example calls and `Question cancelled.`; and `questionInputSchema.parse` accepts all four example payloads. Mirror the existing imports and assertion style. Build command: `$janissary/scripts/run.mjs check-diff`.
3. **Implementation verification tests.** In `src/mcp/question-tool.test.ts`, add a `describe` block that runs the four exact example payloads from the feature text through `validateQuestionArgs` and asserts the normalized result for each, including `choices` for `choose` and `pick`, `defaultOption`, `defaultOptions`, and `max`. This pins the contract examples to the implementation rather than to prose. Build command: `$janissary/scripts/run.mjs check-diff`.
4. **Primer.** In `help/question.md`, rewrite the `**MCP tool**` section into one contract that names `JANISSARY_TAB`, lists the four kinds with their shapes, shows the four worked JSON calls, states the answer and `Question cancelled.` results, and keeps the exact refusal-text list. Build command: `$janissary/scripts/run.mjs check-diff`.
5. **Specs.** In `product/specs/agent-questions.md`, expand the MCP paragraph under `### Commands` into a subsection with the four worked calls and the answer/cancel results. In `product/specs/mcp-server.md`, replace the three-kind text and the "declared as unknown" paragraph with the advertised shapes, note that schema violations are refused by the MCP layer with its `Input validation error:` text while schema-shaped invalid values keep the shared validator's exact texts, and add `Invalid pick question.` to the refusal list. Keep the existing verbatim error strings for values that still reach the shared validator. Build command: `$janissary/scripts/run.mjs check-diff`.
6. **User guide.** In `documentation/user-documentation/advanced-agents/mcp-server.md`, update `## Ask a question from a harness` to teach all four kinds with worked calls, name `JANISSARY_TAB` as the source of `tab`, state the answer and `Question cancelled.` results, and correct the refusal list (four kinds, `Invalid pick question.`, MCP-layer input validation). Leave the sprite placement and the rest of the page as they are. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. No panel, terminal, keyboard, or visual surface changes. The question panel, command grammar, and focus rules are untouched.
2. The surfaces that change are agent- and human-readable text: the `question` tool's `description`, the five advertised property schemas, the `**MCP tool**` section of `help/question.md`, the MCP paragraphs in both specs, and the MCP server user guide.
3. Worked examples are literal JSON so they can be copied into a tool call; every example uses a `tab` value the reader understands is their own harness tab label.

## Tests

- `src/mcp/tools.test.ts`: enum on `kind` (requirement 1); concrete schemas and descriptions on the four formerly empty properties (requirement 2); all four worked examples and `Question cancelled.` in the description (requirements 3, 7, 9); all four example payloads parse (requirement 10).
- `src/mcp/question-tool.test.ts`: the four exact documented examples validate and normalize as described (requirements 4 to 7, 10, 11), alongside the existing error and acceptance cases that pin preserved behaviors 1, 2, 3, and 5.
- No tests are added for the prose in `help/`, specs, or user documentation.

## Out of scope

- Changing validation rules, the question panel, answer formats, cancellation behavior, or the `question` command grammar.
- Adding a server-side default for `tab`, reading `JANISSARY_TAB` in the server, or binding the MCP token to one tab.
- Adding MCP resources, prompts, or a second tool.
- Editing `help/commands.md`, `help/keys.md`, or `documentation/user-documentation/advanced-agents/agent-questions.md`, which describe the unchanged command rather than the tool contract.
- Editing `product/backlog/issues.md` beyond removing this issue's entry.

## Verification

`$janissary/scripts/run.mjs check-diff` runs lint, incremental typecheck, and diff-scoped tests; it must be green. The manual check is a read of the advertised contract: open `src/mcp/tools.ts` and confirm `kind` is a four-value enum, the five formerly empty fields carry types and descriptions, and the description holds all four literal example calls plus `Question cancelled.`. Then run a Node snippet that imports `z` and `questionInputSchema`, prints `z.toJSONSchema(questionInputSchema)`, and confirm `properties.kind.enum` lists the four kinds and each of `options`, `defaultOption`, `defaultOptions`, and `max` has a `type` and `description`; a bare `{}` for any field means the change did not land. Finally read the `**MCP tool**` section of `help/question.md`, the MCP subsections of both specs, and `## Ask a question from a harness` in the user guide and confirm they teach the same four worked calls, the same `JANISSARY_TAB` source, and the same `Question cancelled.` result. If a running Janissary has MCP enabled, POST a `tools/list` JSON-RPC request with its bearer token and confirm the `question` entry's description and `inputSchema` match what the snippet printed.
