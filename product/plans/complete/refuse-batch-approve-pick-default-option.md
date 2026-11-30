# Refuse a defaultOption on batch approve and pick items instead of silently dropping it

**Complexity: 2/10** — ~2 added production lines, 1 file, 3 requirements, 3 test scenarios, 0 new units (p=3.60)

## Goal

A batch item of kind `approve` or `pick` that carries a `defaultOption` is accepted today and the field is discarded, so a caller who sends a prefill it believes applies gets a step that opens without it and no sign that the prefill was ignored. Neither kind takes a prefill from that field, and the MCP spec says `defaultOption` is a string that prefills an `ask` step. Refusing such an item with the batch refusal text makes the rule visible to the caller, and matches the single `approve` call, which already ignores the field without taking it as a prefill. This plan changes only the MCP batch item reader and its tests, plus the spec sentences that state the refusal.

## Requirements

1. A batch item of kind `approve` that carries a `defaultOption` refuses the whole batch with exactly `Invalid question batch.` and opens no panel, from the backlog proposal "refuse the whole batch with the batch refusal text when an approve or pick item carries a defaultOption".
2. A batch item of kind `pick` that carries a `defaultOption` refuses the whole batch with exactly `Invalid question batch.` and opens no panel, from the same proposal.
3. An `ask` batch item that carries a string `defaultOption` is still accepted, and its `defaultOption` is carried through as the step's prefill, from the proposal "an ask item carrying a string prefill is still accepted".

## Design decisions

- The refusal lives in the batch item reader `readBatchItem` in `src/mcp/question-tool.ts`, which already returns `undefined` for any item the batch validation rejects, so `readBatch` maps it to `QUESTION_ERROR.invalidBatch` with no new text (see Assumption 1 and Existing functionality 2).
- The check fires on the kind the single-item validator returned, and on any `defaultOption` value that is present, not only a string. An `approve` or `pick` item takes no prefill, so a non-string value is refused for the same reason a string one is (see Assumption 2 and Assumption 3).
- The single-call path is left as it is. `readSingle` and `readPick` keep ignoring `defaultOption` for `approve` and `pick`, as the spec and the existing single-call test require (see Preserved behavior 1).
- The advertised schema is unchanged. `defaultOption` stays a string on every item in the schema, so the MCP layer still passes such an item through and the shared reader is the one place that refuses it (see Assumption 4).
- The `ask` prefill check and the `choose` default carry stay in their current place (see Preserved behavior 2 and 3).

## Preserved behavior

1. A single `approve` call with a `defaultOption` still returns its options without refusal, and the `defaultOption` is not carried into the result. Negative assertion: the single call must not return `Invalid question batch.` or any other error for this field. Pinned by the existing test `ignores defaultOption for %s` in `src/mcp/question-tool.test.ts`.
2. A batch `ask` item with a string `defaultOption` keeps its prefill and is accepted. Negative assertion: the batch must not be refused and the prefill must not be dropped. Pinned by the existing test `accepts a valid questions batch and carries an ask defaultOption as its prefill` in `src/mcp/question-tool.test.ts`.
3. A batch `ask` item with a non-string `defaultOption` is still refused with `Invalid question batch.`. Negative assertion: the value must not be accepted or coerced. Pinned by the existing test `refuses $label with exactly Invalid question batch.` in `src/mcp/question-tool.test.ts`, whose `a non-string ask prefill` case covers it.

## Assumptions

1. `src/mcp/question-tool.ts:128-140` `readBatch` maps any `undefined` from `readBatchItem` to `const refusal = { error: QUESTION_ERROR.invalidBatch };` on the line `if (item === undefined) return refusal;`.
2. `src/mcp/question-tool.ts:121` `if (single.kind === 'ask' && defaultOption !== undefined)` shows the batch reader carries `defaultOption` for `ask` itself, and the `approve` and `pick` branches of `readSingle` and `readPick` return no `defaultOption` (`src/mcp/question-tool.ts:164-169` returns `...listed`, and `readPick` at line 85 takes no `defaultOption` parameter).
3. `product/specs/mcp-server.md:19` states "An `ask` item's `defaultOption` is the text prefilled in that step", which is the rule that makes `approve` and `pick` items take no prefill.
4. `src/mcp/tools.ts:28` `defaultOption: z.string().optional().describe(` applies to every item in the flat schema, so the MCP layer does not refuse a per-kind mismatch and the shared reader is the only refusal point.
5. `src/mcp/handler.ts:22` `const validated = validateQuestionArgs(args as Record<string, unknown>);` and `src/remote/mcp-relay.ts:20` `return validateQuestionArgs(args as Record<string, unknown>);` both call the same reader, so the relay path inherits the refusal with no change of its own.

## Existing functionality

1. `QUESTION_ERROR.invalidBatch` in `src/mcp/question-tool.ts:16`, the text `'Invalid question batch.'`, which the batch refusal already uses for every other invalid batch item.
2. The `readBatch` refusal path in `src/mcp/question-tool.ts:128-140`, where `const refusal = { error: QUESTION_ERROR.invalidBatch };` covers any item the reader rejects.
3. The per-item single-kind validation in `validateQuestionArgs` (`src/mcp/question-tool.ts:172`), which already returns the validated `kind` that the new check reads.

## Implementation steps

1. In `src/mcp/question-tool.ts`, `readBatchItem` returns `undefined` when the `defaultOption` argument is present and the validated `single.kind` is `approve` or `pick`, placed after the single-item validation and before the item is built. `readBatch` already turns that into `QUESTION_ERROR.invalidBatch`. The `ask` prefill branch and the `choose` default carry stay as they are, and `readSingle`, `readPick`, and the `QUESTION_ERROR` table are unchanged. The file stays well under the 200-line limit (about 176 counted lines). Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `src/mcp/question-tool.test.ts`, add the cases in the Tests section in the same checkpoint. Run before step 1 lands, the approve and pick cases fail, which is the failing-before result. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/mcp-server.md`, the batch refusal bullet (the paragraph that begins "A batch that also gives a top-level `kind` or `question`") names an `approve` or `pick` item that carries a `defaultOption` as an invalid question item. In `product/specs/agent-questions.md`, the paragraph that begins "The same tool accepts a `questions` list" says the same in its batch sentence. No help page describes the batch `defaultOption` for these kinds, so no help changes. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. The refusal reaches the caller as the MCP tool text `Invalid question batch.` and opens no panel, the same as every other malformed batch.

## Tests

In `src/mcp/question-tool.test.ts`, inside `describe('validateQuestionArgs')`:

1. An `it.each` over an `approve` item and a `pick` item, each carrying a `defaultOption` in a one-item batch, expecting exactly `{ error: 'Invalid question batch.' }`. Covers Requirements 1 and 2. Failing before the fix, passing after.
2. An `it` that a one-item batch `ask` item with a string `defaultOption` still returns the batch with that prefill carried through. Covers Requirement 3. This passes before and after, and guards the ask branch against the new check.

The existing tests `ignores defaultOption for %s`, `accepts a valid questions batch and carries an ask defaultOption as its prefill`, and `refuses $label with exactly Invalid question batch.` must pass unchanged. Mirror the file's existing `it.each` with `$label` and literal `Invalid question batch.` assertions.

## Out of scope

- Any change to `src/mcp/tools.ts` or the advertised schema.
- Refusing `defaultOption` on a single `approve` or `pick` call, which keeps ignoring it.
- The `choose` default and the `ask` prefill rules.
- The in-chat `question batch` command parser, which takes `--default` only on `ask` segments and so cannot produce this case.
- Help pages and the user and developer documentation trees (`documentation/user-documentation/`, `documentation/developer-documentation/`), which stay under `update-documentation.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must be green. Then a concrete manual check: with Janissary running and MCP enabled, call the `question` tool with `tab` set to an open tab and `questions` holding one `approve` item with `options` and a `defaultOption`. The result text must be exactly `Invalid question batch.`, and no question panel may appear on that tab. A failure looks like a panel opening, or an answer returned instead of the refusal. Repeat with a `pick` item. Then send one `ask` item with `defaultOption` set to a string; the panel must open with that text in the step's field. A failure looks like the batch refusal on the `ask` call or an empty field.
