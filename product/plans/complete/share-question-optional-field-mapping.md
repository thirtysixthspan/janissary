# Share the optional-field mapping between single and batch question arguments

**Complexity: 2/10** — ~14 added lines, 1 file, 5 requirements, 4 scenarios (p=4.34)

## Goal

The MCP question tool serializes a question's optional fields twice: once in `questionArguments` for a single question and again in `batchArguments` for each batch item. A field added to one serializer can be missed in the other, and the miss is silent because nothing in the relay path checks the shape. This plan extracts one helper that maps the kind-specific optional fields, so both shapes carry them through the same code. The wire output does not change.

## Requirements

1. A single question's relay arguments include `options` (taken from `choices` when present, otherwise `options`), `defaultOption`, `defaultOptions`, and `max`, each only when it is defined.
2. Each batch item's relay arguments keep `id`, `header`, `kind`, and `question` on the item, and carry the same optional fields under the same rule as requirement 1.
3. The single and batch paths obtain their optional fields from one shared helper in `src/mcp/question-tool.ts`.
4. The key order and values of every single call's and every batch call's relay arguments are unchanged from master.
5. The advertised tool schema is unchanged.

## Design decisions

- One helper maps the five optional fields (`options`, `choices`, `defaultOption`, `defaultOptions`, `max`) for both shapes, so a new optional field is added in one place (establishes requirement 3).
- The helper returns only the optional entries; each caller keeps its own identity fields (`tab` for a single question, `id` and `header` for a batch item) so the shape-specific keys stay with their shape (establishes requirements 1 and 2).
- The helper is a private, non-exported function in `src/mcp/question-tool.ts`, because only the two serializers in that file use it (establishes requirement 3).
- No behavior is changed, so no spec under `./product/specs/` and no help page changes (establishes requirement 4).

## Preserved behavior

1. A single question's relay arguments carry the defined optional fields and omit undefined ones. Negative assertion: no optional field is dropped, renamed, or added when it is undefined. Test: `relays a validated $kind question in the tool argument shape the local side accepts` in `src/remote/serve-mcp.test.ts`.
2. A batch's relay arguments use the flat advertised shape, with `tab` and `questions` at the top and each item carrying `id`, `header`, `kind`, `question`, and its optional fields. Negative assertion: a batch item must not gain a `tab` key, lose its `header`, or receive `choices` in place of `options`. Test: `serializes a validated batch back in the flat advertised shape for the relay` in `src/mcp/question-tool.test.ts`.
3. A batch's relay arguments validate back to the same typed batch. Negative assertion: no round trip may produce a different batch or refuse a batch that validated before. Test: `round-trips a validated batch through the relay argument shape` in `src/mcp/question-tool.test.ts`.

## Assumptions

1. `batchArguments` and `questionArguments` each map the same five fields with the same `choices ?? options` rule. Anchored at `src/mcp/question-tool.ts:32-44` (`function batchArguments`) and `src/mcp/question-tool.ts:46-60` (`export function questionArguments`), both containing `...((choices ?? options) !== undefined && { options: choices ?? options })`.
2. `BatchQuestion` already declares `options`, `choices`, `defaultOption`, `defaultOptions`, and `max` as optional fields. Anchored at `src/shared/question-batch.ts:6-16` (`export type BatchQuestion`).
3. The single-question argument type declares the same five optional fields. Anchored at `src/mcp/question-tool.ts:19-28` (`type SingleQuestionArgs`).
4. The relay in `src/remote/serve-mcp.ts` serializes its arguments only through `questionArguments`. Anchored at `src/remote/serve-mcp.ts:159` (`args: JSON.stringify(questionArguments(args as QuestionArgs))`).
5. Object spread of `false` adds no key, so the conditional spreads produce only the defined fields. Anchored at `src/mcp/question-tool.ts:39-42` (`...(defaultOption !== undefined && { defaultOption })`).

## Existing functionality

1. The conditional-spread mapping pattern `...(value !== undefined && { key: value })` already used in `src/mcp/question-tool.ts:39-42` and `src/mcp/question-tool.ts:55-58`, which the helper reuses unchanged.
2. The `QuestionArgs` union and `BatchQuestionRequest` narrowing on `args.kind === 'batch'` in `src/mcp/question-tool.ts:47` (`if (args.kind === 'batch')`), which the single path already relies on.
3. Existing relay coverage in `src/remote/serve-mcp.test.ts` (`it.each` over `choose` and `pick` examples) and batch coverage in `src/mcp/question-tool.test.ts` (`serializes a validated batch back in the flat advertised shape for the relay`), which pin both paths without edits.

## Implementation steps

1. In `src/mcp/question-tool.ts`, add a private helper `optionalQuestionFields` that accepts the five optional fields and returns the conditional entries for `options`, `defaultOption`, `defaultOptions`, and `max`, with `options` resolved as `choices ?? options`. Place it directly above `batchArguments`. Run `$janissary/scripts/run.mjs check-diff` after this step.
2. Change `batchArguments` to destructure `id`, `header`, `kind`, and `question`, and to spread the helper's result after them, so the key order stays `id`, `header`, `kind`, `question`, then the optional fields. Run `$janissary/scripts/run.mjs check-diff`.
3. Change the single branch of `questionArguments` to destructure `tab`, `kind`, and `question`, and to spread the helper's result after them, so the key order stays `tab`, `kind`, `question`, then the optional fields. Run `$janissary/scripts/run.mjs check-diff`.
4. Confirm `src/mcp/question-tool.ts` stays under the 200-line `max-lines` limit. The file is currently about 180 lines and the change removes one duplicated mapping, so no new module is expected. If the limit is hit, extract the helper into a new module rather than compacting code.

## User interface

None found. The change alters no surface the user sees or operates.

## Tests

No new tests. The proposal calls for confirming existing tests, and the existing tests cover both paths:

- Requirement 1 is covered by `relays a validated $kind question in the tool argument shape the local side accepts` in `src/remote/serve-mcp.test.ts`, which pins `choose` (with `choices` and `defaultOption`) and `pick` (with `defaultOptions` and `max`).
- Requirement 2 is covered by `serializes a validated batch back in the flat advertised shape for the relay` in `src/mcp/question-tool.test.ts`.
- Requirement 4 is covered by the same two tests, which compare the full output with `toEqual` (key order is not compared, so the reading check below covers it).

The change applies no behavior change, so the tests must pass unedited.

## Out of scope

- The validation paths (`readSingle`, `readBatch`, `readBatchItem`) and the advertised tool schema are unchanged.
- The server's `validateBatchShape` and the client batch form are unchanged.
- No other backlog entry is worked here, including the `tabbable` dependency entry in `product/backlog/pull-request.md`.
- No spec or help page changes, because no behavior changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must pass with the existing tests unedited.

Reading-based check: open `src/mcp/question-tool.ts` and confirm that the string `choices ?? options` appears exactly once, inside the helper, and that both `batchArguments` and the single branch of `questionArguments` spread the helper's result. A reader should find no inline `defaultOptions !== undefined` mapping outside the helper. If the inline mapping is still present in either serializer, the refactor was not made correctly.
