# Pin the batch-use sentence of the question tool description in the advertised schema test

**Complexity: 1/10** — 0 production lines, 0 production files, 1 requirement, 1 test scenario (p=2.32)

## Goal

The MCP `question` tool description tells agents how to send a batch: pass `questions` instead of `kind` and `question`, and the answer comes back as compact JSON object text keyed by id. Only the `questions` property was checked in `src/mcp/tools.test.ts`, and only for being truthy, so the batch-use sentence could be reworded, dropped, or garbled and the suite would still pass. This plan pins that sentence with a substring assertion in the existing advertised-schema contract test, so an edit to the tool description that loses it fails a test. The advertised text already matches Requirement 44 exactly, so no production text changes.

## Requirements

1. The advertised `question` tool description contains the sentence `For a batch, pass questions, a list of {id, header, kind, question, options?, defaultOption?, defaultOptions?, max?} items, instead of kind and question; the answer is compact JSON object text keyed by id.` exactly as written, quoted from Requirement 44 of `product/plans/complete/let-one-question-call-ask-several-questions-at-once.md` (user answer: "Fields + answer").
2. The advertised-schema contract test in `src/mcp/tools.test.ts` asserts that the tool description contains that sentence as a substring, so a reworded, shortened, or removed sentence fails the test (backlog entry: "pinning the batch-use description sentence, which the MCP schema test currently checks only for being non-empty").
3. The pin does not replace the existing truthy assertion on the `questions` property description; that assertion stays with the new one (orchestrator instruction to keep every existing assertion).

## Design decisions

- The test holds its own literal copy of the sentence rather than importing it from `src/mcp/tools.ts`, so a change to the production text breaks the test instead of silently moving with it (Assumption 1).
- The assertion targets the tool-level description `TOOLS[0].description`, where the sentence lives, and not the `questions` property description, which is a different sentence (Assumption 2).
- No production module or tool-description text changes, because the current text already matches the sentence (Assumption 1).

## Preserved behavior

1. The tool description keeps its worked example calls. Negative assertion: a worked example must not be dropped from the tool description without a failing test. Test: `src/mcp/tools.test.ts` "includes a worked example call in the tool description".
2. A batch call carrying `tab` and `questions` without `kind` or `question` still parses through the advertised schema. Negative assertion: such a call must not be refused by the schema. Test: `src/mcp/tools.test.ts` "accepts a batch call carrying tab and questions without kind or question".
3. The tool description keeps stating the cancellation result. Negative assertion: the description must not drop `Question cancelled.`. Test: `src/mcp/tools.test.ts` "states the cancellation result in the tool description".

## Assumptions

1. The advertised tool description already contains the Requirement 44 sentence exactly: `src/mcp/tools.ts:67` `'For a batch, pass questions, a list of {id, header, kind, question, options?, defaultOption?, defaultOptions?, max?} items, instead of kind and question; the answer is compact JSON object text keyed by id.'`, checked by a node comparison against the plan file during planning.
2. The `questions` property description is a different sentence: `src/mcp/tools.ts:27` `'For a batch, a list of flat {id, header, kind, question, options?, defaultOption?, defaultOptions?, max?} items used instead of kind and question.'`
3. The current questions test only checks the property for truthiness: `src/mcp/tools.test.ts:79` `it('advertises an array branch and description for questions'` with `expect(property.description).toBeTruthy();`.

## Existing functionality

1. The exported tool list whose first entry carries the description: `src/mcp/tools.ts:51` `export const TOOLS`.
2. The advertised JSON Schema derived from the input schema: `src/mcp/tools.test.ts:20` `const advertised = (): QuestionSchema => z.toJSONSchema(questionInputSchema) as QuestionSchema;`.
3. The existing contract-test file that already pins the advertised schema: `src/mcp/tools.test.ts:29` `describe('question tool contract'`.

## Implementation steps

1. In `src/mcp/tools.test.ts` only, add a module-level constant holding the Requirement 44 sentence exactly as Assumption 1 states it, and add one `toContain` assertion against `TOOLS[0]?.description` inside the existing questions-description test, after the truthy check. No production file changes. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

None. The change adds no user-visible surface.

## Tests

- `src/mcp/tools.test.ts` "advertises an array branch and description for questions": the tool description contains the Requirement 44 sentence exactly (Requirements 1 and 2), with the existing truthy and array-type assertions kept (Requirement 3).

## Out of scope

1. Changing the tool description text or the `questions` property description. Both already match what the plan requires.
2. Changing `product/specs/mcp-server.md`. The spec describes the schema paragraph and does not need to quote the advertised sentence.
3. Changing the help pages or documentation trees.
4. Other entries in `product/backlog/pull-request.md`.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes.
2. Reading check: open `src/mcp/tools.ts` at line 67 and `src/mcp/tools.test.ts` at the `BATCH_USE_SENTENCE` constant. Confirm the two strings are identical character for character, including `{id, header, kind, question, options?, defaultOption?, defaultOptions?, max?}` and the trailing period. A mismatch would make the new assertion fail, so a failing `npx vitest run --project server src/mcp/tools.test.ts` with a `toContain` diff would show the pin was made wrong. Confirm the original `toBeTruthy` and array-type assertions are still present in that test.
