# Pin the MCP startup file-tool instructions with a test

**Complexity: 1/10** — test-only change: 0 production lines, 0 production files, 4 requirements and 4 scenarios (p=3.31).

## Goal

The MCP startup instructions gained two sentences telling a harness how to use `open` and `edit` with a literal path and an optional 1-based line. The instructions test in `src/mcp/handler-schema.test.ts` pins instruction delivery, memory guidance, and the trailing web sentence but never asserts either new sentence, so deleting or corrupting one would still pass. Pin both sentences and their position before the shared web sentence so the guidance cannot silently disappear.

## Requirements

1. A test asserts `MCP_INSTRUCTIONS` contains the `open` guidance naming `open`, a literal `path`, and wildcard characters kept as part of the name.
2. A test asserts `MCP_INSTRUCTIONS` contains the `edit` guidance naming `edit`, a literal `path`, the optional 1-based `line`, and save-back to the harness.
3. A test asserts both file-tool sentences appear before `WEB_STARTUP_SENTENCE`.
4. The existing initialize-result equality assertion, memory-guidance assertions and trailing-web-sentence assertion stay unchanged and keep passing.

## Design decisions

- Add the assertions inside the existing `describe('MCP server instructions', ...)` block in `src/mcp/handler-schema.test.ts` as one new `it`, beside the instructions it pins.
- Write the two expected sentences as literal strings in the test rather than importing them from `src/mcp/instructions.ts`, so a change to the production text makes the test fail.
- Assert exact sentence text plus fragment details, and check relative order with `indexOf` against the shared `WEB_STARTUP_SENTENCE` constant.
- Change no production code: the guidance is already correct, only its test coverage is missing.

## Preserved behavior

1. The initialize result carries the approved instructions unchanged; `it('carries the approved instructions in the initialize result', ...)` pins it and must keep passing.
2. The memory store-selection and lookup guidance stays in the instructions; the `toContain` assertions in that same test pin it and must keep passing.
3. `WEB_STARTUP_SENTENCE` stays the last startup sentence; `it('introduces the web tool as the last startup sentence', ...)` pins it and must keep passing.

## Assumptions

1. `src/mcp/instructions.ts:12` holds the exact `open` sentence with `path` and wildcard wording, and `:13` holds the exact `edit` sentence with `line` and save-back wording; these are the strings the new test pins.
2. `src/mcp/instructions.ts:14` places `WEB_STARTUP_SENTENCE` after both file-tool sentences and `:15` joins the array into one string, so `indexOf` ordering is meaningful.
3. `src/mcp/handler-schema.test.ts:145` is the `MCP server instructions` describe block that owns these assertions.

## Existing functionality

1. `src/mcp/instructions.ts:5` `MCP_INSTRUCTIONS` is the single string sent at initialize; the new test reads the same exported value the handler sends.
2. `src/mcp/handler-schema.test.ts:146` already asserts instruction delivery and memory guidance, and `:163` already asserts the trailing web sentence; these are the pattern to extend.
3. `src/mcp/handler-schema.test.ts:3` already imports `MCP_INSTRUCTIONS` and `WEB_STARTUP_SENTENCE`, so no new import is needed.

## Implementation steps

1. Add one `it` to the `MCP server instructions` block in `src/mcp/handler-schema.test.ts` that declares literal strings for the `open` and `edit` sentences, asserts `MCP_INSTRUCTIONS` contains each, asserts the fragment details named in requirements 1 and 2, and checks each sentence's `indexOf` is below `WEB_STARTUP_SENTENCE`'s. Leave the three existing test bodies untouched. Checkpoint: `$janissary/scripts/run.mjs check-diff` is green.
2. Read the asserted literals beside `src/mcp/instructions.ts:12-14` and confirm they match the sentences actually sent at initialize byte-for-byte and that both precede `WEB_STARTUP_SENTENCE`. Checkpoint: `$janissary/scripts/run.mjs check-diff` is green.

## Tests

- `src/mcp/handler-schema.test.ts`, new `it` in the `MCP server instructions` block: covers requirements 1–3 with presence, fragment-detail and ordering assertions on `MCP_INSTRUCTIONS`.
- Requirement 4 is covered by the three existing tests in the same block, which stay byte-for-byte unchanged.
- The new test fails if either file-tool sentence is removed or reworded, or if a sentence moves after the web sentence.

## Out of scope

- No production change to `src/mcp/instructions.ts` or any tool implementation.
- No help or user/developer documentation edits: no command, flag, key binding or documented behavior changes, and the spec already describes the startup guidance.
- No new tool registration or tool-schema assertions.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck and the `src/mcp/handler-schema.test.ts` tests pass.
- Read `src/mcp/handler-schema.test.ts` beside `src/mcp/instructions.ts` and confirm the pinned literals match the sentences actually sent at initialize and both precede `WEB_STARTUP_SENTENCE`.
- Confirm the existing initialize equality, memory-guidance and trailing-web assertions are unchanged.
