# Define the open and edit tool schemas and validators

**Complexity: 4/10** — ~70 added lines across 4 files with 3 requirements and 8 scenarios (p=5.02).

Source plan: `./product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md`. Depends on: `expose-the-existing-open-and-edit-commands-over-mcp-1-editor-ceiling-and-text-policy.md`.

## Goal

Define, in an additive sibling module, the advertised input shapes and validators for the two new MCP tools: `open` takes a literal `path`, and `edit` takes a literal `path` plus an optional positive whole-number `line`. No tool is registered in `TOOLS` in this subplan, so the change is green on its own and gives the registration subplan a stable contract to import.

## Requirements

1. The `open` tool's input schema has a required literal `path` string and no wildcard expansion; a missing, non-string, or empty path is refused by the MCP layer's input-validation result. A `*` or `?` in the value stays a literal filename character and is never expanded into a match list.
2. The `edit` tool's input schema has the same `path` field and an optional `line` that is a positive whole number; zero, a negative number, a fraction, a numeric string, or a non-number is refused by input validation.
3. The validators return either the narrowed argument record or a single short error string, following the prevailing `validate…Args` convention, and neither opens a tab nor touches the filesystem.

## Design decisions

- Put the schemas and validators in a new `src/mcp/file-tools.ts` rather than in `src/mcp/tools.ts`. Adding a `ToolDefinition` to `TOOLS` without a matching executor makes `src/mcp/executor.test.ts:57` fail, so registration waits for the subplan that adds both.
- Use `z` from `zod` as `src/mcp/tools.ts:1` does, and the `lenient` helper from `src/mcp/lenient.ts` only where the local MCP layer must pass a value to a shared validator. For `path` and `line`, let the advertised schema perform the type check so the refusal is the SDK's `Input validation error:` result described in `product/specs/mcp-server.md#the-question-tool`.
- Give `open` and `edit` distinct exported tool names and description constants so `src/commands/mcp.ts:12` and the later registry can render them without duplicating literals.
- Treat a wildcard as a literal path, not a pattern: `isGlobPattern` in `src/commands/open.ts:46` exists for the command bar, and the source plan excludes MCP wildcard expansion. The validator does not call it and does not reject the character; the resolver in `expose-the-existing-open-and-edit-commands-over-mcp-10-file-target-resolution-and-policy.md` looks for a file with exactly that name.
- Keep `line` optional and 1-based; `EditorView.line` is documented as 1-based at `src/tab/types.ts:143`, so no conversion happens in the validator.

## Preserved behavior

1. None found. No tool is registered, so every existing tool list and executor test is untouched.

## Assumptions

1. `src/mcp/tools.ts:23` defines `questionInputSchema` with `z.object({...})` and line 50 defines `ToolDefinition` with a `validate` method.
2. `src/mcp/tools.ts:60` defines `unknownToolError` and line 62 the `TOOLS` array, which still holds only question, memory and web.
3. `src/commands/open.ts:46` defines `isGlobPattern` for command-bar patterns; MCP calls bypass it.
4. `src/tab/types.ts:143` documents `EditorView.line` as a 1-based target line.
5. `product/specs/mcp-server.md:35` states that schema-level type failures are returned as a tool error starting with `Input validation error:`.

## Existing functionality

1. `src/mcp/tools.ts:1` `z` and line 23 `questionInputSchema` — the schema idiom to follow.
2. `src/mcp/question-tool.ts` `validateQuestionArgs` — the validator return-shape precedent.
3. `src/mcp/lenient.ts` `lenient` — the helper for fields a shared validator must see untyped.
4. `src/mcp/tools.ts:57` `QUESTION_TOOL` — the exported-name precedent.
5. `src/openers/editor.ts:31` `openInEditor` — the eventual local editor entry, not called here.

## Implementation steps

1. Add `src/mcp/file-tools.ts` with the two Zod schemas and exported tool-name constants, following `questionInputSchema` in `src/mcp/tools.ts:23`. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Add `validateOpenArgs` and `validateEditArgs` that return the narrowed record or a short error string, and a colocated test covering missing, non-string, empty, wildcard-as-literal and valid `path` values plus zero, negative, fractional, string and valid `line` values. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Confirm `src/mcp/executor.test.ts` and `src/commands/mcp.test.ts` still pass with no new `TOOLS` entry. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. None. Schemas and validators have no rendered surface.

## Tests

- A colocated `src/mcp/file-tools.test.ts` — valid `open` and `edit` arguments, missing or non-string `path`, empty path, a wildcard value passed through literally with no expansion, `line` at 1, zero, negative, fractional, numeric string and omitted. Covers requirements 1–3.
- `src/mcp/executor.test.ts` — keep the registered-tool handler test passing with the same three tools. Covers requirement 3.
- `src/commands/mcp.test.ts` — keep `tools: question, memory, web` unchanged. Covers requirement 3.

## Out of scope

- Registering the tools in `TOOLS` or adding dispatch handlers.
- Resolving paths against a harness root; the next subplan owns that.
- Opening an editor tab.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read `src/mcp/file-tools.ts` alongside `src/mcp/tools.ts:23` and confirm the schemas follow the same Zod idiom, the validators never import an opener or a filesystem module, and `mcp` still prints `tools: question, memory, web`.
