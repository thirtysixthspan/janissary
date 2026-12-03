# Keep panel instructions out of MCP question text
**Complexity: 2/10** — About eight lines in one production file across three metadata requirements (p=3.839).

## Goal

Keep MCP question panels focused on what the person needs to answer. Harnesses should use the panel's existing controls without adding directions about them to the question text.

## Requirements

1. “assure that additional instructions are not added to the questions sent over MCP.” The advertised `question` field tells callers to omit panel directions from a single question.
2. “assure that additional instructions are not added to the questions sent over MCP.” The advertised `questions` field applies the same guidance to each batch item.
3. “For 4. Other, choose Type your own answer.” The MCP tool description explicitly tells callers to omit directions for using the built-in typed-answer option.

## Design decisions

- Put the guidance in the metadata the MCP server sends when a harness discovers the tool. Reuse the same wording for the single field, batch field, and tool description. This relies on assumptions 1 and 2.

## Preserved behavior

1. The advertised description identifies the built-in typed-answer option for `choose` and `pick` and tells callers to avoid duplicate free-form choices. Existing test `tells callers not to duplicate the built-in custom answer option` must keep passing.

## Assumptions

1. `src/mcp/handler.ts:20` passes `definition.description` and the schema to the SDK as the metadata clients discover.
2. `src/questions.ts:86` projects `question: entry.question` to the panel. The server takes the wording from the caller, which can legitimately include context needed to answer.

## Existing functionality

1. `src/mcp/tools.ts:20` defines `questionInputSchema`, where field descriptions are advertised to MCP callers.
2. `src/mcp/tools.ts:60` builds the `question` tool's `description` with call examples and control behavior.
3. `src/mcp/handler-schema.test.ts:12` defines `rpc`, which tests the real MCP handler.

## Implementation steps

1. Update `src/mcp/tools.ts` to describe the expected question text for single and batch calls. Extend the description of the built-in option with explicit guidance on question text. Run `$janissary/scripts/run.mjs check-diff`.
2. Add metadata tests, then document the guidance in `product/specs/mcp-server.md`, `product/specs/agent-questions.md`, `help/question.md`, and `documentation/user-documentation/advanced-agents/mcp-server.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The MCP tool catalog describes the text the harness should send. The question panel continues to provide its own **Type your own answer** control for `choose` and `pick`.

## Tests

1. In `src/mcp/handler-schema.test.ts`, check the `question` field description published by `tools/list` for requirement 1.
2. In the same file, check the `questions` field description for requirement 2.
3. In the same file, check the tool description for requirement 3.

## Out of scope

Caller-supplied text rewriting and treatment of questions sent through the command line.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a fresh MCP-enabled harness against the running app, ask the harness to use the `question` tool for a `choose` call asking “Which release channel?” with Stable and Beta as the options. The tool call should send the question and the two options. The panel should show the question, the two options, and the built-in **Type your own answer** control. Extra text about selecting that control in the question body indicates the harness did not follow the advertised guidance. Repeat with a `choose` step inside a batch.
