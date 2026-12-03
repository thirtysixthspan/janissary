# Give the web MCP tool contract one authoritative spec source

**Complexity: 1/10** — spec-only: 0 production lines added and 0 production files edited, with 5 stated requirements (p=2.84).

## Goal

Three specs describing the `web` MCP tool currently hand its advertised fields and refusals to one another in a loop. `product/specs/mcp-server.md` sends the tool's fields and descriptions back to the two web command specs, while `product/specs/web-search.md` and `product/specs/web-fetch.md` send them back to the MCP server spec, so no spec actually states which fields `tools/list` advertises or how they are validated. This fix names the advertised input schema in `src/mcp/web-tool.ts` as the single source a reader of any of the three sections reaches, with no circular handoff and one place for a future schema change to drift from.

## Requirements

1. The sentence in `product/specs/mcp-server.md`'s `### The web tool` section that hands the tool's fields and descriptions to the web command specs is replaced by a pointer to the advertised input schema in `src/mcp/web-tool.ts` as the source of truth for the tool's field names and validation behavior.
2. The claim in `product/specs/web-search.md`'s `### MCP tool` section that the advertised fields and refusal texts are described in `product/specs/mcp-server.md` is replaced by a pointer to that same advertised input schema in `src/mcp/web-tool.ts`.
3. The claim in `product/specs/web-fetch.md`'s `### MCP tool` section that the advertised fields and refusal texts are described in `product/specs/mcp-server.md` is replaced by a pointer to that same advertised input schema in `src/mcp/web-tool.ts`.
4. No typed-command grammar, output, or refusal string is restated in any of the three sections; those remain where they already live in the two web command specs.
5. `src/mcp/web-tool.ts`, `src/mcp/instructions.ts`, the two worked example lines, and `src/mcp/handler-schema.test.ts` are unchanged, and no page under `documentation/` or far-side/remote spec paragraph is edited.
6. Reading the three sections end to end, both web specs and the MCP server spec lead to one identifiable source for the MCP field set and validation behavior, with no circular handoff.

## Design decisions

- Name one terminal source, `webInputSchema` in `src/mcp/web-tool.ts:47`, in all three sections. A pointer to a schema is a source of truth; a pointer to another spec is not, because it can be handed straight back.
- Edit exactly three sentences, one in each section named by the Proposal, and change no other prose, heading, link, or ordering in those specs.
- Keep the `[[mcp-server]]` link that introduces the tool at the start of each web spec's `### MCP tool` section. It points at the tool overview, not at fields or refusals, so it does not re-create a circular handoff.
- Link rather than restate: say that field names, their descriptions, and validation behavior come from the advertised input schema, but copy no field-name list, grammar line, output line, or refusal string into the MCP sections.
- Leave the schema, the startup sentence, the worked examples, and their tests untouched. This is a specification-only repair and changes no runtime behavior, so no new test is warranted.
- Write nothing in the far-side or remote paragraphs of `product/specs/mcp-server.md`; subplan 6 owns those.
- Name no page under `documentation/`; user and developer documentation is owned by `update-documentation.md`.

## Preserved behavior

1. The MCP `web` tool's advertised description still carries the startup sentence and exactly one worked example per action, and this spec-only edit leaves both example lines where they are. The existing test `starts with the startup sentence and carries one worked example per action` in `src/mcp/handler-schema.test.ts` must keep passing.
2. The advertised schema still refuses an unknown field, a field belonging to the other action, and a fractional `results` with the SDK input-validation text, and this plan edits no schema. The existing test `refuses an unknown field with the SDK validation text without calling the executor` in `src/mcp/handler-schema.test.ts` must keep passing.
3. A blank query and a fetch without a URL still return their exact usage texts, and no refusal string is copied into any spec. The existing test `refuses a blank query with its exact usage text without calling the executor` in `src/mcp/handler-schema.test.ts` must keep passing.
4. The initialize result still carries exactly `MCP_INSTRUCTIONS`, and `src/mcp/instructions.ts` is untouched. The existing test `carries the approved instructions in the initialize result` in `src/mcp/handler-schema.test.ts` must keep passing.
5. A valid `web` call still reaches the executor under the `web` name, and no dispatch or validation code is edited. The existing test `forwards a valid call to the executor under the web name` in `src/mcp/handler-schema.test.ts` must keep passing.

## Assumptions

1. `src/mcp/web-tool.ts:47`, `export const webInputSchema = z.strictObject({`, is the advertised input schema served from `tools/list`.
2. `src/mcp/web-tool.ts:48`, `action: z.enum(['search', 'fetch']).describe(`, shows that the schema carries a description for every field, so a pointer to it states both field names and validation behavior.
3. `product/specs/mcp-server.md:51`, "The tool's fields, their descriptions, and what a call returns belong to the web commands' contract (see [[web-search]] and [[web-fetch]])." is the handoff to replace.
4. `product/specs/web-search.md:83` and `product/specs/web-fetch.md:99`, "The advertised fields and the refusal texts are described in [[mcp-server]];" are the two claims to replace.
5. The two web specs already own their grammar, output, and refusal texts, including `product/specs/web-search.md:13` and `product/specs/web-fetch.md:11` for the usage strings and `product/specs/web-search.md:49` and `product/specs/web-fetch.md:59` for output.
6. The worked examples live in `src/mcp/web-tool.ts:36` and `src/mcp/web-tool.ts:37`, and are pinned by `src/mcp/handler-schema.test.ts:46` and `src/mcp/handler-schema.test.ts:47`.
7. Specs in this project name source modules inline when they need to identify a source, as in `product/specs/mcp-server.md:83`, "reserveReachablePort in src/browser/e2e-ports.ts", so naming `src/mcp/web-tool.ts` in the three sections matches existing convention.

## Existing functionality

1. `src/mcp/web-tool.ts:47`, `export const webInputSchema = z.strictObject({`, is the existing schema the three sections point to.
2. `src/mcp/tools.ts:95`, `inputSchema: webInputSchema,`, is the existing registration that makes that schema the tool's advertised input schema.
3. `src/mcp/handler.ts:20`, `{ description: definition.description, inputSchema: definition.inputSchema },`, is the existing registration walk that advertises the schema through `tools/list`.

## Implementation steps

1. In `product/specs/mcp-server.md`'s `### The web tool` section, replace the single sentence that assigns the tool's fields, their descriptions, and a call's return to the web commands' contract with one sentence naming `webInputSchema` in `src/mcp/web-tool.ts` as the source of truth for the field names, their descriptions, and validation behavior. Leave the surrounding description, worked-example, and startup-sentence sentences untouched. Build and verify with `npm --silent run check:diff -- --quiet`; this changes no application behavior, so lint, typecheck, and tests stay green.
2. In `product/specs/web-search.md`'s `### MCP tool` section, replace the single clause claiming the advertised fields and refusal texts are described in `[[mcp-server]]` with a clause pointing to the same `webInputSchema` in `src/mcp/web-tool.ts` for the advertised fields, their descriptions, and validation behavior. Keep the tool-introduction link, the worked-call sentence, and the existing grammar, output, and companion-action sentences byte for byte. Build and verify with `npm --silent run check:diff -- --quiet`.
3. In `product/specs/web-fetch.md`'s `### MCP tool` section, make the same single-clause replacement, pointing to `webInputSchema` in `src/mcp/web-tool.ts` and keeping every other sentence byte for byte. Build and verify with `npm --silent run check:diff -- --quiet`.
4. Read the three sections end to end and confirm each leads to the one named source with no circular handoff, then run `npm --silent run check:diff -- --quiet` once more as the final gate.

These steps land in order, one section per checkpoint, so each diff is green on its own and no spec is left pointing at a removed handoff.

## UI design

1. No user interface is added or changed; this is a documentation-only repair of three spec paragraphs.

## Tests

No new tests. This plan changes no application behavior and adds no code, so the reading-based check in `Verification` is the proof. The five existing tests named in `Preserved behavior` must keep passing and are exercised by `npm --silent run check:diff -- --quiet`; do not add tests of spec text.

## Out of scope

No change to the schema, field descriptions, startup sentence, worked examples, their tests, or any runtime behavior. No restating of typed-command grammar, output, or refusal text in the MCP sections. No edit to any far-side or remote spec paragraph, which subplan 6 owns, and no edit to any page under `documentation/`. No change to the pull request description. No merge or close of the pull request.

## Verification

Run `npm --silent run check:diff -- --quiet`.

Read `product/specs/mcp-server.md`'s `### The web tool` section, `product/specs/web-search.md`'s `### MCP tool` section, and `product/specs/web-fetch.md`'s `### MCP tool` section from their headings to the next heading. Confirm that all three name `webInputSchema` in `src/mcp/web-tool.ts` as the source for the advertised fields and validation behavior; that neither web spec still claims those fields or the refusal texts are described in `[[mcp-server]]`; that the MCP spec's web tool section no longer hands fields back to `[[web-search]]` or `[[web-fetch]]`; and that no grammar line, output line, or refusal string has been copied into any of the three sections. A remaining circular claim, a source other than `src/mcp/web-tool.ts`, or a duplicated grammar or refusal text fails the check.
