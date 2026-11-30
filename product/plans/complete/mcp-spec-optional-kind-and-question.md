# Correct the MCP spec's kind and question optionality

**Complexity: 1/10** — spec-only edit, no production code or tests; 6 requirements, 0 test scenarios (p=2.95)

## Goal

The MCP server spec says `kind` and `question` are optional only when `questions` is supplied and are otherwise the four-value enum and a string. The schema in `src/mcp/tools.ts` no longer says that. It makes `kind` and `question` optional on every call, so a single call that omits `kind` reaches the shared validator and gets the validator's refusal text rather than an MCP-layer input error. This plan rewrites the spec's schema-validation sentence and the refusal bullets it depends on so a maintainer can predict which layer refuses each malformed call. No production code, tool description, or test changes.

## Requirements

1. The spec states that `kind` is optional for every call, not only for a batch call.
2. The spec states that `question` is optional for every call, not only for a batch call.
3. The spec states that the MCP layer refuses a `kind` outside the four-value enum and a `question` that is not a string, each with an input-validation tool error that opens no panel.
4. The spec states that a single call missing `kind` is refused by the shared validator with `kind must be "ask", "approve", "choose", or "pick".` and opens no panel.
5. The spec states that a single call missing `question` is refused by the shared validator with `question must not be empty.` for `ask` and `approve`, and with `Invalid choice question.` or `Invalid pick question.` for `choose` and `pick`, and opens no panel.
6. The spec states that the MCP layer checks `questions` only as a list, and that the shared validator checks each item and refuses a malformed one with `Invalid question batch.`

## Design decisions

- The spec describes the schema as built. The code is correct against its own test: `src/mcp/tools.test.ts` pins that a call with no `kind`, `question`, or `questions` parses and is refused by the validator. Assumption 1 anchors this.
- The spec gives the exact refusal text for a missing `question` per kind, because the entry's proposed text, `question must not be empty.`, is what `ask` and `approve` return but not what `choose` and `pick` return. Assumption 3 anchors this.
- The bullets that list refusal texts change only where a missing field now reaches them. The batch rule and every other refusal text stay as written.

## Preserved behavior

1. A call with `tab` and no `kind`, `question`, or `questions` still parses in the MCP layer and returns `kind must be "ask", "approve", "choose", or "pick".` from the shared validator, and opens no panel. Negative assertion: the call is not refused by the MCP layer with an input-validation error. Test: `parses a call with no kind, question, or questions and refuses it in the validator` in `src/mcp/tools.test.ts`.
2. A batch call with `tab` and `questions` and no `kind` or `question` still parses in the MCP layer. Negative assertion: the MCP layer does not reject it for lacking `kind` or `question`. Test: `accepts a batch call carrying tab and questions without kind or question` in `src/mcp/tools.test.ts`.
3. A call without a string `tab` is still refused by the MCP layer. Negative assertion: it does not parse and does not reach the shared validator. Test: `still requires a string tab and accepts a valid call` in `src/mcp/tools.test.ts`.

## Assumptions

1. `src/mcp/tools.ts:20` declares `kind: z.enum([...]).optional()` and `src/mcp/tools.ts:21` declares `question: z.string().optional()`, so the MCP layer accepts a call with neither field, and `src/mcp/tools.test.ts:88` pins that such a call is refused by the validator.
2. `src/mcp/question-tool.ts` `readSingle` returns `QUESTION_ERROR.invalidKind` when `kind` is not one of the four values, including `undefined`, and that refusal is reached only when no `questions` key is present.
3. In `src/mcp/question-tool.ts` `readSingle`, a missing `question` on `ask` or `approve` returns `QUESTION_ERROR.emptyQuestion` (`typeof question !== 'string'`), while `choose` returns `QUESTION_ERROR.invalidChoice` and `pick` returns `QUESTION_ERROR.invalidPick`, because `readChoices` and `readPick` refuse a non-string question.
4. `src/mcp/tools.ts:22` declares `questions: z.array(z.unknown()).optional()`, so the MCP layer checks only that `questions` is an array and `src/mcp/question-tool.ts` `readBatchItem` checks each item.
5. The spec sentence at `product/specs/mcp-server.md` line 33 and the bullets at lines 26, 27, 30, and 31 are the only spec text that claims a field-level refusal the code no longer matches.

## Existing functionality

1. The `QUESTION_ERROR` texts in `src/mcp/question-tool.ts` (`QUESTION_ERROR = {`) are the exact strings the spec quotes; the spec keeps quoting them, so no text changes.
2. The spec's batch-rule paragraph (`A batch that also gives a top-level kind or question`) already states the `Invalid question batch.` refusal for malformed items; the MCP-layer sentence points to it instead of restating it.
3. The spec's relay paragraph (`The local side checks every relayed call itself`) already describes the shared-validator texts for type mismatches on the relay path and needs no change.

## Implementation steps

1. Edit `product/specs/mcp-server.md`, the schema-validation sentence that begins `The MCP layer validates each local call against the advertised schema`. Say that `tab` is a string, that `kind`, `question`, and `questions` are each optional for every call, that `kind` when present is the four-value enum, that `question` when present is a string, and that `questions` when present is a list. Keep the `options`, `defaultOption`, `defaultOptions`, and `max` shapes as written. Say that the MCP layer does not inspect the items in `questions` and that the shared validator checks them. Keep the input-validation sentence, extended to name an unknown `kind` and a non-string `question` alongside the existing examples. Keep the shared-validator sentence about bare string option lists and default labels beyond `max`.
2. In the same spec section, state the missing-field refusals in one sentence: a call that omits `kind` or `question` passes the MCP layer and is refused by the shared validator with the texts below, and the per-kind `question` text is `question must not be empty.` for `ask` and `approve`, and `Invalid choice question.` or `Invalid pick question.` for `choose` and `pick`.
3. Edit the refusal bullets at `product/specs/mcp-server.md` lines 26, 27, 30, and 31. The `kind` bullet covers a missing kind as well as an unknown kind on the relay path. The `question must not be empty.` bullet covers a missing question on `ask` and `approve`. The `Invalid choice question.` and `Invalid pick question.` bullets say blank or missing question.
4. Leave `src/mcp/tools.ts`, `src/mcp/question-tool.ts`, and every test file unchanged.
5. Run `$janissary/scripts/run.mjs check-diff` after the spec edit. No code changed, so the run confirms the tree is still green.

## User interface

None. The change alters no panel, focus behavior, key binding, or visible surface. The spec is the only user-facing text it touches, and it describes the MCP tool's refusal texts.

## Tests

No application behavior changes and no code is introduced, so no new tests are written. The behaviors the corrected spec describes are already pinned by the three preserved-behavior tests above, which cover the missing-kind refusal, the batch call without `kind` or `question`, and the string `tab` requirement. The missing-question refusals for `choose` and `pick` are not pinned by a test in `src/mcp/tools.test.ts`; the plan does not add one, because the spec is the only artifact changing and the task forbids inventing tests for a documentation-only change.

## Out of scope

- Changing the schema, the tool description text in `src/mcp/tools.ts`, or the validator in `src/mcp/question-tool.ts`. The schema is correct against its own test, so the spec moves to match it.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`, and editing `help/`. The MCP tool has no help page that describes these refusal rules.
- Changing the refusal texts themselves.
- Rewriting spec sections unrelated to schema validation, such as the cancellation, relay, and `mcp` command sections.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It should pass with no changed code, because the only edited file is the spec.
2. Read `product/specs/mcp-server.md` at the schema-validation sentence and the four refusal bullets. A reader should find that `kind` and `question` are described as optional for every call, that a missing `kind` is named as a shared-validator refusal, and that the per-kind missing-`question` texts match `src/mcp/question-tool.ts` `readSingle`: `emptyQuestion` for `ask` and `approve`, `invalidChoice` for `choose`, and `invalidPick` for `pick`. The change was not made correctly if the spec still says `kind` and `question` are optional only when `questions` is present, or if it names `question must not be empty.` as the refusal for a missing question on `choose` or `pick`.
3. Run `grep` is not needed; read the file directly. Confirm that `src/mcp/tools.ts` and `src/mcp/question-tool.ts` show no diff in `git diff --stat`.
