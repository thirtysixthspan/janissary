# Refuse top-level per-question fields on a batch call

**Complexity: 2/10** — ~10 added lines across tests and specs, 1 production file, 4 requirements, 4 scenarios (p=4.12)

## Goal

A batch call that gives top-level `options`, `defaultOption`, `defaultOptions`, or `max` alongside `questions` is currently accepted and registered without those fields, so the human sees a free-text panel the agent did not ask for and the agent proceeds on free-text answers. The per-question fields belong on each item of `questions`, so a top-level one has no question it can apply to. This plan makes the MCP question validator refuse such a call with the exact batch refusal text, the same way it already refuses a top-level `kind` or `question`, so the mismatch is visible to the agent instead of silently dropped.

## Requirements

1. A call that gives `questions` and a top-level `options` is refused with exactly `Invalid question batch.` and opens no panel (source plan Requirement 14, "giving both is refused"; the per-question `options` is carried on items per Requirement 12).
2. A call that gives `questions` and a top-level `defaultOption` is refused with exactly `Invalid question batch.` and opens no panel (source plan Requirement 14; `defaultOption` is an item field per Requirement 13).
3. A call that gives `questions` and a top-level `defaultOptions` is refused with exactly `Invalid question batch.` and opens no panel (source plan Requirement 14; `defaultOptions` is an item field per Requirement 12).
4. A call that gives `questions` and a top-level `max` is refused with exactly `Invalid question batch.` and opens no panel (source plan Requirement 14; `max` is an item field per Requirement 12).

## Design decisions

- A top-level `options`, `defaultOption`, `defaultOptions`, or `max` on a batch call is refused rather than applied to the items. The source plan's Requirement 12 defines these fields only on each item and says the batch is "used instead of the top-level `kind` and `question`"; it does not say how a top-level option set would be distributed among items. The plan's text does not settle the choice between applying and refusing, so the choice is refusal, because silently dropping input is the defect this plan fixes.
- The refusal reuses the existing `QUESTION_ERROR.invalidBatch` text and the existing mixed-call refusal path; no new error text is introduced.
- The advertised schema keeps accepting these keys at the top level, so the refusal lives in the validator, as the source plan's Assumption 11 routes all batch validation through one function (see Assumptions).
- Top-level `choices` is not added to the refused list. It is not advertised in the schema and the single-call path does not read it either, so it is outside the reported defect.

## Preserved behavior

1. A single call's refusal texts stay exact. Negative assertion: a refused single call must not return `Invalid question batch.`. Test: `src/mcp/question-tool.test.ts` "rejects an unknown kind with the exact error text".
2. A batch that gives no top-level `kind`, `question`, `options`, `defaultOption`, `defaultOptions`, or `max` is still accepted and carries each item's fields. Negative assertion: such a batch must not be refused. Test: `src/mcp/question-tool.test.ts` "accepts a valid questions batch and carries an ask defaultOption as its prefill".
3. The existing mixed-call refusal for a top-level `kind` or `question` stays as written. Negative assertion: the new refusal must not change the text returned for those keys. Test: `src/mcp/question-tool.test.ts` "refuses a batch that also gives a top-level $label with exactly Invalid question batch.", the existing `it.each` table rows for `kind` and `question`.

## Assumptions

1. `src/mcp/question-tool.ts:133` `function readBatch(args: Record<string, unknown>)` refuses only when `args.kind !== undefined || args.question !== undefined`, so a top-level `options`, `defaultOption`, `defaultOptions`, or `max` passes the check.
2. `src/mcp/question-tool.ts:144` `return { tab: ..., kind: 'batch', questions: items };` returns no top-level field, so the top-level fields are dropped, which is the defect.
3. `src/mcp/tools.ts:22` through `:38` `questionInputSchema` declares `options`, `defaultOption`, `defaultOptions`, and `max` as optional top-level keys, so the MCP layer passes them to the shared validator and the schema needs no change.
4. `src/mcp/handler.ts:22` `validateQuestionArgs(args as Record<string, unknown>)` and `src/remote/mcp-relay.ts:20` `return validateQuestionArgs(args as Record<string, unknown>);` both route through `validateQuestionArgs`, so one validator change covers the local and relay paths.
5. `src/mcp/question-tool.test.ts:270` `it.each` table, rows `label: 'kind'` and `label: 'question'`, is the existing pattern for the mixed-call refusal.
6. `product/specs/mcp-server.md:21` and `product/specs/agent-questions.md:38` and `:40` state the top-level refusal rule as "a top-level `kind` or `question`", so the spec text must list the new keys.

## Existing functionality

1. `QUESTION_ERROR.invalidBatch` at `src/mcp/question-tool.ts:16` `invalidBatch: 'Invalid question batch.'`, the refusal text to reuse.
2. `OPTIONAL_QUESTION_FIELDS` at `src/mcp/question-tool.ts:32` `const OPTIONAL_QUESTION_FIELDS = ['options', 'choices', 'defaultOption', 'defaultOptions', 'max'] as const;`, the field list already in the module, which the new check can mirror or name separately.
3. `questionArguments` at `src/mcp/question-tool.ts:58` returns a batch as `{ tab, questions }` only, so the relay never produces a top-level field for a batch and the refusal cannot break a round trip.

## Implementation steps

1. In `src/mcp/question-tool.ts`, change the first refusal in `readBatch` so a batch is refused when any of `kind`, `question`, `options`, `defaultOption`, `defaultOptions`, or `max` is present with a value other than `undefined`. Use a named list of those keys in the module, so the rule is stated once. Single-call code (`readSingle`, `readPick`, `readChoices`) is unchanged. The file stays under the 200-line limit (it is 180 lines now). Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `src/mcp/question-tool.test.ts`, add four rows to the existing mixed-call `it.each` table (`options`, `defaultOption`, `defaultOptions`, `max`). Build command: `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/mcp-server.md` line 21 and `product/specs/agent-questions.md` lines 38 and 40 so the top-level refusal lists the six keys. No code, schema, or tool-description text changes.

## UI design

None. The change alters only the text returned for a refused MCP call and opens no panel either way.

## Tests

- `src/mcp/question-tool.test.ts`: four new rows in the existing mixed-call `it.each` table, each asserting that `validateQuestionArgs({ tab: 'build', questions: [...], <field>: <value> })` returns `{ error: 'Invalid question batch.' }` for `options`, `defaultOption`, `defaultOptions`, and `max` (Requirements 1 to 5). These rows fail before the change, because the validator returns a batch object, and pass after it.
- Preserved behavior entries 1 to 3 are covered by the existing tests named there and must keep passing unchanged.
- No new test file. No schema test changes, because the schema is unchanged.

## Out of scope

- The advertised schema in `src/mcp/tools.ts` and the tool description text stay unchanged.
- Top-level `choices` is not refused (see Design decisions).
- `help/question.md` is unchanged: it documents the per-item fields and the refusal text, and does not describe top-level option fields on a batch, so no help command, flag, or binding changes.
- `documentation/user-documentation/` and `documentation/developer-documentation/` are not edited.
- Single-call behavior and its refusal texts are unchanged.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it is green.

Manual check: from the repository root, run `./node_modules/.bin/tsx -e "import { validateQuestionArgs } from './src/mcp/question-tool.ts'; console.log(validateQuestionArgs({ tab: 'build', questions: [{ id: 'a', header: 'A', kind: 'ask', question: 'Q?' }], options: ['x'] }))"`. The reader should see `{ error: 'Invalid question batch.' }`. Repeat with `options` removed and see a batch object with `kind: 'batch'`. A failure looks like a batch object returned with the top-level `options` present, which means the refusal did not land. The same check with `defaultOption`, `defaultOptions`, or `max` in place of `options` covers the other three keys.
