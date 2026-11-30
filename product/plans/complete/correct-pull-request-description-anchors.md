# Re-point stale code anchors in the question batch pull request description

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 4 requirements, 0 scenarios (p=2.71)

## Goal

The description of pull request #2279 cites file and line anchors for the batch question code. Later repairs moved several of the named statements, so some anchors now land on unrelated lines. A reviewer who follows one either rejects a correct claim or approves an unverified one. This change re-points only the drifted anchors at the lines where the named code now sits, so every claim in the description can be checked from its anchor. No code, behavior, spec, or help text changes.

## Requirements

1. Each anchor in the pull request body that cites a line now holding other code is re-pointed to the line where the symbol or statement its sentence names now sits, as listed under Implementation steps.
2. Each anchor that already points at the code its sentence names keeps its current line number.
3. Every other part of the body, including the title, all sentences, the wording around each anchor, and the trailing content, stays exactly as the author wrote it, with no added trailing newline.
4. The resolved entry is removed from the pull request backlog and every other entry stays unchanged.

## Design decisions

- An anchor is changed by its line number only. The identifiers and wording around it stay as written, as the entry's proposal requires.
- Where a sentence names a press of a control (the Submit press in How to verify step 2), the anchor points at that control's element, not at a second line inside the same function.
- The description is edited only after the fix commit is pushed, so the body never describes work that is not on the branch (per the work-pull-request-issue task).
- Anchors that cite test names without line numbers are not line-based and are left alone.

## Preserved behavior

None found

## Assumptions

1. The pull request head matches the description's code at the time of this run. `src/question-batch-command.ts:33` holds `export function parseQuestionBatchCommand`, and `web/src/shared/questions/BatchQuestionForm.tsx:97` holds `const advance`.
2. `web/src/shared/questions/QuestionPanel.tsx:84` holds the `<BatchQuestionForm` element, which the body's render-site claim names.
3. `web/src/shared/questions/BatchQuestionForm.tsx:116` holds `assembleBatchAnswer(batch.questions, state.inputs)` in `submit`, so the assembled-record anchor on that line is already correct and stays unchanged.
4. `web/src/shared/questions/QuestionPanel.tsx:77` and `src/mcp/question-tool.ts:132` and `:176` land on the rendered panel block, the `readBatch` declaration, and the `validateQuestionArgs` declaration respectively, so they name the code their sentences describe and stay unchanged.

## Existing functionality

1. `gh pr edit <number> --body-file <file>` replaces the whole pull request body; `ai/tasks/feature/work-pull-request-issue.md` Step 8 item 5 prescribes it for description corrections, applied only after the push.
2. `$janissary/scripts/run.mjs check-diff` is the diff-scoped check the task runs after each change.

## Implementation steps

Build command for every step below: `$janissary/scripts/run.mjs check-diff`.

1. Fetch the current body of pull request 2279 and write it to `./temp/pr-body.md` with exactly these anchor changes, leaving the rest byte-for-byte:
   - In the description's opening paragraph, the render-site anchor `web/src/shared/questions/BatchQuestionForm.tsx:105` becomes `:149` (the `return (` that renders the step and footer).
   - `web/src/shared/questions/QuestionPanel.tsx:79` becomes `:84` (the `<BatchQuestionForm` element).
   - `web/src/shared/questions/BatchQuestionForm.tsx:95` becomes `:97` (the `advance` function that sends the draft); it occurs twice, in the opening paragraph and in How to verify step 5.
   - `src/question-batch-command.ts:26` becomes `:33` (`parseQuestionBatchCommand`); it occurs twice, in the opening paragraph and in How to verify step 1.
   - `web/src/shared/questions/BatchQuestionForm.tsx:128` becomes `:134` (the `tabbable` call in the Tab handler).
   - The custom-answer focus handoff anchor `web/src/shared/questions/BatchQuestionForm.tsx:163`–`:166` becomes `:171`–`:172` (the `onCustomLabelClick` and `onCustomKeyUp` props); it occurs in the Behavior example and in How to verify step 4.
   - `web/src/shared/questions/BatchStepFields.tsx:80` becomes `:84` (the `onCustomLabelClick` prop in the choose branch).
   - The focus rule anchor `web/src/shared/questions/BatchQuestionForm.tsx:69`–`:84` becomes `:71`–`:86` (the focus effect keyed on the step key).
   - In How to verify step 2, the Submit press anchor `web/src/shared/questions/BatchQuestionForm.tsx:105` becomes `:178` (the Submit button element); the adjacent `:116` stays.
   Confirm the file ends exactly as the fetched body did, with no added trailing newline.
2. Remove the resolved entry, its lead bullet through its Proposal paragraph and the blank line after it, from `./product/backlog/pull-request.md`. Three entries remain, so the file keeps its comment and heading and no skeleton restore is needed.
3. Move the plan from `./product/plans/draft/` to `./product/plans/ready/` and then to `./product/plans/complete/` with plain `mv` once the work is done.
4. Commit the plan move and the backlog removal with a Conventional Commits subject, run `git push`, and keep the local commit if the push fails.
5. After the push succeeds, apply the body with `gh pr edit 2279 --body-file ./temp/pr-body.md`, and do not touch the title.

## User interface

None. The change adds and changes no user interface surface.

## Tests

The plan changes no application behavior and introduces no code, so no tests are added. Verification is by reading the corrected body and the listed lines.

## Out of scope

- Any part of the description other than the listed anchors, including the title, the test-name anchors, and the spec anchor `product/specs/agent-questions.md:44`, which already names the right line.
- Any change to source, tests, specs, or help.
- The other two entries in the pull request backlog, which are other work items.
- Re-anchoring the `QuestionPanel.tsx:77`, `question-tool.ts:132`, and `:176` anchors, which already name their code.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` after the change and confirm it passes.
2. Reading check: run `gh pr view 2279 --json body` and confirm each re-pointed anchor is present, and that the anchor count matches the list above. Open `web/src/shared/questions/BatchQuestionForm.tsx` at lines 97, 116, 134, 149, 171, 172, 178 and confirm each holds the code the sentence names (the `advance` function, the assembled-record call, the `tabbable` call, the `return (` render block, the two custom-field props, and the Submit button). Open `src/question-batch-command.ts` at line 33 and `web/src/shared/questions/QuestionPanel.tsx` at line 84 and `web/src/shared/questions/BatchStepFields.tsx` at line 84 and `web/src/shared/questions/BatchQuestionForm.tsx` at lines 71 and 86, and confirm each. A failure is any re-pointed anchor landing on a line that does not hold the named code, or any other body text that differs from the fetched body.
