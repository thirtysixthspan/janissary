# Clarify the advertised memory query description for export

**Complexity: 2/10** — 2 added lines in 1 production file, 3 requirements, 3 test scenarios (p=3.60).

## Goal

The memory tool advertises one optional `query` field that both `search` and `export` use, but the field description still says it is for search only. An MCP client that shows parameter descriptions without the whole tool description can lead a caller to omit `query` on export and receive the entire store. The fix makes the advertised field describe both callers and their whole-store boundary.

## Requirements

1. "change the description of the `query` property in `memoryInputSchema` ... to name export as well" so a client reading only that property sees export as a caller of `query`.
2. The description states that "export without a query returns the whole store", so the boundary of an omitted query is visible at the field itself.
3. The existing query syntax guidance, "Use quoted phrases, prefix*, AND, OR, and NOT.", stays in the same description and keeps its wording.

## Design decisions

- Replace only the text passed to `.describe()` for `query` in `src/memory/tool.ts`. Use the entry's proposed wording, which names both callers, states the omitted-query behavior, and keeps the syntax sentence intact.
- Add one test inside the existing `memory tool contract` describe block in `src/mcp/tools.test.ts`, beside the existing export example and omitted-query assertions. Read the advertised field through `z.toJSONSchema` as the neighboring schema tests do; assert the description mentions export, the whole-store behavior, and the unchanged syntax guidance.
- Leave the action enum, `MEMORY_DESCRIPTION`, `validateMemoryArgs`, `src/mcp/handler-schema.test.ts`, and `src/remote/serve-mcp.test.ts` untouched. `export` already works on both hosts, so no behavior outside the advertised wording changes.
- Do not edit a spec, help page, or the PR description. The work item names only the schema field description and its contract assertion; the stale five-action text in `product/specs/agent-memory.md` is pre-existing debt owned by other work.

## Preserved behavior

1. `MEMORY_DESCRIPTION` must keep every worked action example and the omitted-query export line. `src/mcp/tools.test.ts` `it.each(MEMORY_ACTIONS)('describes a worked %s call in the description')` and `it('describes the build-memory export example and the omitted-query behavior')` pin this and must keep passing.
2. The advertised action enum must keep all six actions in order. `src/mcp/tools.test.ts` `it('advertises the six actions first in the action anyOf')` pins this and must keep passing.
3. The schema must keep accepting non-string values for `action` and `limit` for the validator to judge. `src/mcp/tools.test.ts` `it('accepts any JSON type for action and limit')` pins this and must keep passing.
4. Export validation and execution must stay byte-for-byte unchanged. `src/mcp/handler-schema.test.ts` `it.each` case 'a non-string query on export', 'forwards a checked export call with $label to the executor', and `src/remote/serve-mcp.test.ts` `it('answers a filtered export from the far-side store and sends no frame')` and `it('answers a whole-store export while the link is down and sends no frame')` pin this and must keep passing untouched.

## Assumptions

1. `src/memory/tool.ts:19` declares `query: z.string().optional().describe(` and the description at line 20 is "For search, the words to look for. Use quoted phrases, prefix*, AND, OR, and NOT."
2. `src/mcp/tools.ts:89` sets the registered memory tool's `inputSchema` to `memoryInputSchema`, so the field description reaches clients through `tools/list`.
3. `src/mcp/tools.test.ts:54` defines `advertisedMemory = (): MemorySchema => z.toJSONSchema(schema) as MemorySchema`, and the `SchemaProperty` type at line 7 already carries `description?: string`.
4. `src/memory/validate.ts:8` already declares `{ memory: string; action: 'export'; query?: string }`, so the validator needs no change for either form of export.

## Existing functionality

1. `src/memory/tool.ts:4` (`memoryInputSchema`) is the single source of the advertised field names and descriptions.
2. `src/mcp/tools.test.ts:51` (`describe('memory tool contract')`) already groups schema and description assertions, including the export example at line 66.
3. `src/mcp/tools.test.ts:79` (`it('advertises memory as a required string')`) shows the pattern for reading an advertised property from `z.toJSONSchema`.
4. `src/mcp/handler-schema.test.ts:103` and `src/remote/serve-mcp.test.ts:302` already cover checked export calls with and without a query and on both hosts.

## Implementation steps

1. In `src/memory/tool.ts`, replace the `query` description with: "For search and export, the words to look for; export without a query returns the whole store. Use quoted phrases, prefix*, AND, OR, and NOT." Change no other line, including the action enum and `MEMORY_DESCRIPTION`. Build with `$janissary/scripts/run.mjs check-diff`.
2. In `src/mcp/tools.test.ts`, add one assertion to the existing `memory tool contract` describe block, next to the `describes the build-memory export example and the omitted-query behavior` case. It reads `advertisedMemory().properties.query?.description` and checks that it mentions export, states that exporting without a query returns the whole store, and keeps the quoted-phrase syntax sentence. Change no other test file. Build with `$janissary/scripts/run.mjs check-diff`.
3. Promote the plan, remove the resolved backlog entry, and publish. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/mcp/tools.test.ts`: the advertised `query` description names export as a caller; it states that export without a query returns the whole store; it retains the quoted-phrase, prefix, AND, OR, and NOT guidance. These cover requirements 1 through 3.
- No test is added to `src/mcp/handler-schema.test.ts` or `src/remote/serve-mcp.test.ts`: their existing export cases already cover the runtime behavior and must stay untouched.

## Out of scope

No changes to the action enum, `MEMORY_DESCRIPTION`, the validator, export execution, the command line, specs, help pages, or the PR description. No new field, no new module, and no runtime behavior change.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the related server tests are green. Read `src/memory/tool.ts` to confirm the only production edit is the `query` description and the syntax sentence is intact. In an MCP client's `tools/list` response for `memory`, confirm the `query` property description names both search and export and states the omitted-query whole-store behavior. Read the untouched `src/mcp/handler-schema.test.ts` and `src/remote/serve-mcp.test.ts` export cases to confirm the fix changed no validation or execution path.
