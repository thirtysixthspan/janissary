# Re-point the pull request description's question-tool anchors to symbols

**Complexity: 1/10** — 0 added production lines, 0 production files, 4 requirements, 0 test scenarios (p=2.71)

## Goal

The pull request description cites two line anchors into `src/mcp/question-tool.ts` that no longer hold the declarations they describe. A later refactor in this pull request moved the batch refusal and the validator, so a reader following `src/mcp/question-tool.ts:176` (the flat `questions` array refusal) or `src/mcp/question-tool.ts:132` (the mixed-call refusal) lands on unrelated code and cannot confirm the exact refusal text. This plan re-points those two claims to the declarations by symbol name, so the description can be verified against the code at HEAD and does not drift with the next line shift.

## Requirements

1. The description's flat `questions` array refusal anchor names the batch reader `readBatch` in `src/mcp/question-tool.ts`, replacing the line anchor `src/mcp/question-tool.ts:176`, which lies past the end of the 175-line module.
2. The description's mixed-call refusal anchor names `validateQuestionArgs` routing to `readBatch` in `src/mcp/question-tool.ts`, replacing the line anchor `src/mcp/question-tool.ts:132`, which names a line that does not hold the kind and question check.
3. Every other sentence and anchor of the description, including the title and the `src/mcp/tools.ts:22` anchors, stays exactly as the author wrote it.
4. No source, test, spec, or help file changes; the only code-adjacent change is the description body.

## Design decisions

- Anchors name the declaration by file path and symbol (`readBatch`, `validateQuestionArgs`) instead of a line number, because line numbers are what drifted here and the backlog entry asks for anchors that name a symbol.
- The mixed-call refusal is the kind and question check inside `readBatch`, reached only through the exported `validateQuestionArgs`, so the anchor names both symbols.
- The description is corrected after the fix commit is pushed, following the publication order in the work task, so the description never cites code that is not on the branch.

## Preserved behavior

1. The batch refusal for a mixed call, one that gives a `questions` array together with a top-level `kind` or `question`, keeps returning exactly `Invalid question batch.`. A change to the refusal text or to the routing that sends such a call to the batch refusal would fail. Pinned by the test "refuses a batch that also gives a top-level $label with exactly Invalid question batch." in `src/mcp/question-tool.test.ts`.
2. The non-array `questions` refusal and the malformed-item refusal keep returning exactly `Invalid question batch.`, with no new refusal text introduced for the flat array shape. Pinned by the test "refuses $label with exactly Invalid question batch." in `src/mcp/question-tool.test.ts`.

## Assumptions

1. The flat array refusal is declared in the batch reader: `src/mcp/question-tool.ts:128` "function readBatch", with the refusal value `src/mcp/question-tool.ts:129` "const refusal = { error: QUESTION_ERROR.invalidBatch }".
2. The mixed-call refusal is the first check in that reader: `src/mcp/question-tool.ts:130` "if (args.kind !== undefined || args.question !== undefined) return refusal;".
3. The exported validator routes a call that carries `questions` to the batch reader: `src/mcp/question-tool.ts:172` "export function validateQuestionArgs" and `src/mcp/question-tool.ts:173` "if (args.questions !== undefined) return readBatch(args);".
4. The description's `src/mcp/question-tool.ts:176` anchor is past the end of the module, which is 175 lines at HEAD, and `src/mcp/question-tool.ts:132` lands on "const items: BatchQuestion[] = [];", so neither cited line holds the named declaration.

## Existing functionality

1. The batch reader `readBatch` in `src/mcp/question-tool.ts`, which already returns the refusal `QUESTION_ERROR.invalidBatch` for every batch shape it refuses.
2. The exported validator `validateQuestionArgs` in `src/mcp/question-tool.ts`, which the MCP tool calls and which dispatches a call with `questions` to `readBatch`.
3. The refusal constant `QUESTION_ERROR.invalidBatch` at `src/mcp/question-tool.ts:16` "invalidBatch: 'Invalid question batch.'".

## Implementation steps

1. Make no code change. Run `$janissary/scripts/run.mjs check-diff` after the plan and backlog edits, which touch only markdown.
2. Remove the resolved entry from `product/backlog/pull-request.md`, keeping its leading comment, its `# pull-request` heading, and the other eleven entries byte for byte.
3. Commit and push the plan move and the backlog removal to `feat/question-batch` through the pull request publication steps of the work task.
4. After the push, read the current body with `gh pr view 2279 --json body`, replace the two anchor spans named in Requirements 1 and 2 with symbol anchors, and leave every other byte of the body unchanged. Apply it with `gh pr edit 2279 --body-file ./temp/pr-body.md`, where the file ends with the body's single original trailing newline and adds none.

The two replacement spans are these. The first, in the "Both entry paths" paragraph, changes `src/mcp/question-tool.ts:176` to `src/mcp/question-tool.ts` `readBatch`. The second, in the mixed-call example, changes `src/mcp/question-tool.ts:132` to `src/mcp/question-tool.ts`, `validateQuestionArgs` routing to `readBatch`.

## UI design

None. The change touches no user-visible surface.

## Tests

No tests. The plan changes no application behavior and introduces no code, so there is no test to add. The existing tests named in Preserved behavior already pin the refusal text and must keep passing unchanged.

## Out of scope

- Every other anchor in the description, including `src/mcp/tools.ts:22`, `src/question-batch-command.ts:33`, and the test-name anchors, which are not part of this entry.
- The other eleven entries in `product/backlog/pull-request.md`.
- The PR title and the body text outside the two named spans.
- Any change to `src/mcp/question-tool.ts` itself, its tests, or the specs.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Read `src/mcp/question-tool.ts` at HEAD: line 129 holds `const refusal = { error: QUESTION_ERROR.invalidBatch }` inside `readBatch`, line 130 holds the kind and question check, and line 172 declares `export function validateQuestionArgs`. Confirm the description's two replacement anchors name those symbols.
3. Run `gh pr view 2279 --json body --jq .body` and confirm it contains `src/mcp/question-tool.ts` `readBatch` and `validateQuestionArgs` routing to `readBatch`, no longer contains `src/mcp/question-tool.ts:176` or `src/mcp/question-tool.ts:132`, and still contains the `src/mcp/tools.ts:22` anchors and the title sentence "Let one question call ask several questions at once" unchanged.
