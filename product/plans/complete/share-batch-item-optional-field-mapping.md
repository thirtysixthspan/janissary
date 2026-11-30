# Build the MCP batch item's optional fields from the shared optional-field mapping

**Complexity: 3/10** — ~12 added lines, 1 file, 6 requirements, 6 scenarios (p=4.55)

## Goal

The MCP question tool reads each batch item by copying its optional fields one at a time from the validated single-question result, while the relay serializers map the same fields through a separate helper. The two lists can drift: a field added to the validator is picked up by the single path and silently dropped from batch items unless someone also adds it to the reader. This plan makes one list of the optional fields the source for both the reader and the serializers, so a field added in one place reaches both. Observable behavior does not change.

## Requirements

1. The batch item reader copies the optional fields of a validated single question (`options`, `choices`, `defaultOption`, `defaultOptions`, and `max`), each only when it is defined, through one shared mapping in `src/mcp/question-tool.ts`.
2. The single-question serializer and the batch item serializer read their optional fields through that same mapping.
3. The relay output keeps the advertised `options` key for a choose or pick list, so a `choices` list is serialized as `options`, and no serialized key is renamed or added.
4. A batch ask item's string `defaultOption` is carried as its prefill, and a non-string ask `defaultOption` is refused with exactly `Invalid question batch.`.
5. Every refusal text and every validated result is unchanged, including the approve and pick `defaultOption` refusal.
6. A batch pick item's `max` and `defaultOptions`, and a batch choose item's `choices` and `defaultOption`, reach the validated batch item.

## Design decisions

- One constant list names the five optional fields, and one helper copies the defined ones from any source that carries them. The reader and both serializers use that helper, so the field list lives in one place (establishes requirements 1 and 2).
- The serializers keep their own rule for turning `choices` into the advertised `options` key, applied after the shared copy, so the advertised schema and key order stay as they are (establishes requirement 3; see Assumptions 1).
- The ask prefill check stays in the batch item reader after the shared copy, because the single-question validator does not carry an ask `defaultOption` and moving the check into it would change single-call results (establishes requirement 4; see Assumptions 2).
- Refusal texts and the batch shape check are not touched (establishes requirement 5).
- No behavior changes, so no spec under `./product/specs/` and no help page changes (establishes requirement 5).

## Preserved behavior

1. A batch ask item's string `defaultOption` is its prefill. Negative assertion: the prefill must not be dropped, and an approve or pick item must not gain a prefill. Test: `still accepts a batch ask item carrying a string defaultOption as its prefill` in `src/mcp/question-tool.test.ts`.
2. A non-string ask prefill is refused. Negative assertion: no batch containing a non-string ask `defaultOption` may validate. Test: `refuses a non-string ask prefill with exactly Invalid question batch.` in `src/mcp/question-tool.test.ts`.
3. An approve or pick batch item carrying `defaultOption` is refused. Negative assertion: no such item may validate, and the refusal must be exactly `Invalid question batch.`. Test: `refuses a batch approve item carrying defaultOption with exactly Invalid question batch.` in `src/mcp/question-tool.test.ts`.
4. A batch's relay arguments use the flat advertised shape, with each item carrying `id`, `header`, `kind`, `question`, and its optional fields, and a choose item's list under `options`. Negative assertion: a batch item must not gain a `tab` key, lose its `header`, or receive `choices` in place of `options`. Test: `serializes a validated batch back in the flat advertised shape for the relay` in `src/mcp/question-tool.test.ts`.
5. A batch's relay arguments validate back to the same typed batch. Negative assertion: no round trip may produce a different batch or refuse a batch that validated before. Test: `round-trips a validated batch through the relay argument shape` in `src/mcp/question-tool.test.ts`.

## Assumptions

1. The serializers turn `choices` into the advertised `options` key with the rule `choices ?? options`. Anchored at `src/mcp/question-tool.ts:36` (`const listed = choices ?? options;`) inside `function optionalQuestionFields` at `src/mcp/question-tool.ts:34`.
2. The single-question validator drops an ask `defaultOption`, so the reader must set it separately. Anchored at `src/mcp/question-tool.ts:122` (`if (single.kind === 'ask' && defaultOption !== undefined)`), with the body `item.defaultOption = defaultOption;` at `src/mcp/question-tool.ts:124`, and at `src/mcp/question-tool.ts:166` (the `readSingle` return for ask, which carries `tab`, `kind`, `question`, and the listed options but no `defaultOption` key).
3. `BatchQuestion` declares `options`, `choices`, `defaultOption`, `defaultOptions`, and `max` as optional fields. Anchored at `src/shared/question-batch.ts:6` (`export type BatchQuestion`).
4. The relay in `src/remote/serve-mcp.ts` serializes its arguments only through `questionArguments`. Anchored at `src/remote/serve-mcp.ts:159` (`args: JSON.stringify(questionArguments(args as QuestionArgs))`).
5. Object spread of `false` adds no key, so conditional spreads produce only defined fields. Anchored at `src/mcp/question-tool.ts:38` (`...(listed !== undefined && { options: listed })`).

## Existing functionality

1. The `OptionalQuestionFields` type as a `Pick` of `BatchQuestion`, at `src/mcp/question-tool.ts:32` (`type OptionalQuestionFields = Pick<BatchQuestion`), which the shared list and helper use for their type.
2. The conditional-spread mapping pattern `...(value !== undefined && { key: value })` at `src/mcp/question-tool.ts:38-41`, which the shared helper reuses.
3. The prior mapping helper `optionalQuestionFields` at `src/mcp/question-tool.ts:34`, which both serializers already call, and which this plan extends to the reader.
4. The `BatchQuestion` narrowing in `readBatchItem` through `validateQuestionArgs` at `src/mcp/question-tool.ts:108` (`const single = validateQuestionArgs(`), which yields the validated single result the helper reads.

## Implementation steps

1. In `src/mcp/question-tool.ts`, add a module-private constant that lists the five optional field names, typed with `as const`, and derive `OptionalQuestionFields` from it. Add a private helper, named `optionalFieldsOf`, that copies each defined field of the list from its argument into a new object, and place it above `optionalQuestionFields`. Run `$janissary/scripts/run.mjs check-diff` after this step.
2. Change `optionalQuestionFields` to take its entries from `optionalFieldsOf`, separate `choices` and `options` from the rest, and keep the `choices ?? options` rule for the advertised `options` key, so the key order stays `options`, `defaultOption`, `defaultOptions`, `max`. Run `$janissary/scripts/run.mjs check-diff`.
3. Change `readBatchItem` so the item is built from the identity fields and `optionalFieldsOf(single)`, and keep the ask prefill assignment and its non-string check after it, unchanged in behavior. Run `$janissary/scripts/run.mjs check-diff`.
4. Add the new test case described under Tests. Run `$janissary/scripts/run.mjs check-diff`.
5. Confirm `src/mcp/question-tool.ts` stays under the 200-line `max-lines` limit. The file is 176 lines now and the change removes one hand-copied list, so no new module is expected. If the limit is hit, extract the helper into a new module rather than compacting code.

## UI design

None found. The change alters no surface the user sees or operates.

## Tests

Add one test to `src/mcp/question-tool.test.ts`, inside the existing `describe('validateQuestionArgs')` block, named `carries every optional field of a batch pick and choose item onto the validated item`. It passes a two-item batch, a pick item with `options` carrying labels and one description, `defaultOptions`, and `max`, and a choose item with `options` and `defaultOption`, and expects the validated batch to carry `choices`, `defaultOptions`, `max`, and `defaultOption` on the matching items. This covers requirement 6.

Requirements 1 and 2 are covered by the existing round-trip test `round-trips a validated batch through the relay argument shape` and the flat-shape test `serializes a validated batch back in the flat advertised shape for the relay`, both in `src/mcp/question-tool.test.ts`, which pass without edits. Requirements 3, 4, and 5 are covered by the Preserved behavior tests above, which pass without edits.

No test is added for documentation.

## Out of scope

- The ask prefill check is not moved into the single-question validator, because that would make a single ask call carry a `defaultOption` it does not carry today. Requirement 4 keeps the check in the reader.
- The validation paths `readSingle`, `readPick`, `readChoices`, and `validateBatchShape` are unchanged apart from their callers.
- The advertised tool schema in `src/mcp/tools.ts` is unchanged.
- The pending batch view comment and the MCP spec and help wording are separate backlog entries and are not touched here.
- No spec or help page changes, because no behavior changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must pass with the existing tests unedited and the new test passing.

Reading-based check: open `src/mcp/question-tool.ts` and confirm that the five field names appear once, in the shared list, and that `readBatchItem` and `optionalQuestionFields` both take their fields through `optionalFieldsOf`. Confirm that `choices ?? options` still appears once, in `optionalQuestionFields`, and that no inline `defaultOptions !== undefined` copy remains in `readBatchItem`. If a five-field copy is still hand-written in the reader, or if the `choices ?? options` rule moved or was duplicated, the refactor was not made correctly.
