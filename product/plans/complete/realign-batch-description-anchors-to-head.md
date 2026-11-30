# Realign PR 2279's batch-form and panel description anchors to the head

**Complexity: 1/10** — 0 production lines and 0 production files; 8 requirements, the anchor and description edits only (p=3.13)

## Goal

PR 2279's description cites line numbers into the batch form, question panel, step-field, step-input, and MCP modules. Later repairs moved that code, so a reviewer who opens a cited line lands on unrelated markup and cannot find the Submit and Cancel controls, the custom-answer focus handoff, or the panel title. This plan corrects the cited line numbers so each one lands on the symbol the description names, and leaves every other word of the description as written.

## Requirements

1. Each anchor into the batch form, panel, step-field, step-input, or MCP modules that cites a line where its named symbol no longer stands is changed to the line where that symbol stands at the PR head. The backlog entry says these anchors "point at unrelated markup."
2. An anchor that already cites the line of its named symbol at the PR head is left byte-identical. The orchestrator's brief says "leave correct anchors unchanged."
3. The Submit and Cancel controls, the custom-answer focus handoff, and the panel title can each be found at its corrected anchor. The backlog entry says they "cannot be located from the anchors the description gives" today.
4. The description edit changes only anchor line numbers. The title, every other paragraph, every test title, and every example transcript stay exactly as written, per the entry's "leave the test titles and the example transcripts unchanged."
5. The historical anchors in the completed fix plans stay unchanged, per the entry's "Do not touch the historical anchors in the completed fix plans."
6. The corrected description is applied only after the commit is pushed to the PR head, per the task's "after the push, never before."
7. The resolved entry is removed from `product/backlog/pull-request.md`, and the other entry stays byte-for-byte unchanged, per the task's "Leave every other entry byte-for-byte unchanged."
8. The PR stays open and unmerged, per the task's "Leave the PR open."

## Design decisions

- The corrected anchors keep the file-and-line form the description uses. The orchestrator's brief asks for wrong lines to be moved to where their symbol now is and for correct anchors to stay untouched. This supersedes the entry's Proposal, which asks for symbol names in place of line numbers, for the anchors in the named modules. Symbol names are not added so that the edit stays limited to numbers.
- Anchors into modules outside the named set are not edited. `src/question-batch-command.ts:33` is one such anchor, and it is wrong, because the parser it names stands at line 59. That is a separate follow-up and is not part of this entry, which is scoped to the batch form and panel.
- The description is replaced as one body file. The stored body ends with a single newline, and the file written for `gh pr edit` must end with that same single newline.

## Preserved behavior

None found

## Assumptions

1. `web/src/shared/questions/BatchQuestionForm.tsx:104` holds `const submit = () => {`, which sends `answerQuestion` with `assembleBatchAnswer(batch.questions, state.inputs)`.
2. `web/src/shared/questions/BatchQuestionForm.tsx:166` passes `onCustomLabelClick` and `web/src/shared/questions/BatchQuestionForm.tsx:167` passes `onCustomKeyUp` into `BatchStepFields`, and both focus `customFieldRef`.
3. `web/src/shared/questions/BatchQuestionForm.tsx:65` through `:80` is the `useEffect` that moves focus to a step's first control, or to `advanceRef` when a selection is valid.
4. `web/src/shared/questions/BatchQuestionForm.tsx:173` is the `{isLast ? 'Submit' : 'Next'}` button.
5. `web/src/shared/questions/BatchQuestionForm.tsx:174` is the Cancel button with `onClick={onCancel}`.
6. `web/src/shared/questions/QuestionPanel.tsx:82` holds `title={`Question from ${question.tab}`}`.
7. `src/mcp/tools.ts:26` holds `questions: lenient(z.array(z.unknown())).optional()`.
8. The head commit the anchors were checked against is `ba5e3a1b0a66fb4b1c50ce7a701fc76dd4f18b65`. The commit this plan adds touches none of the cited files, so the corrected anchors still hold after the push.

## Existing functionality

1. `ai/tasks/feature/work-pull-request-issue.md:151` holds `gh pr edit <reference> --body-file ./temp/pr-body.md`, the mechanism that replaces the description wholesale and so requires the full body in the file.

## Implementation steps

Each step runs `$janissary/scripts/run.mjs check-diff` as its build command before the next step.

1. Write this plan under `product/plans/draft/`, rate it with the complexity task, and move it to `product/plans/ready/`.
2. Remove the resolved entry from `product/backlog/pull-request.md`, from its lead bullet through its Proposal paragraph and the two blank lines after it. The leading comment, the `# pull-request` heading, and the help-pages entry stay as they are.
3. Move the plan from `product/plans/ready/` to `product/plans/complete/`.
4. Commit the bookkeeping changes through `$janissary/scripts/run.mjs pr-commit` and push to the PR head branch.
5. Apply the corrected body from `./temp/pr-body.md` with `gh pr edit 2279 --body-file ./temp/pr-body.md`. The body was corrected only at the nine anchor sites named in the Behavior examples and How to verify sections and the What paragraph; no other text changes.
6. Confirm the PR is still open and that its head SHA equals `git rev-parse HEAD`.

## UI design

None. The change edits only a pull request description and backlog bookkeeping, and it adds or changes nothing a user sees or operates in the application.

## Tests

None. This plan changes no application behavior and introduces no code, so no test is added or changed. `check-diff` runs as the build check for the bookkeeping edits.

## Out of scope

- The title, every paragraph other than the corrected anchors, all test titles, and all example transcripts.
- Anchors into modules outside the batch form, panel, step-field, step-input, and MCP set, including `src/question-batch-command.ts:33`, which is wrong and needs a follow-up entry.
- The historical anchors in completed fix plans.
- Product specs and help pages, because no behavior changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and expect a pass.

Then read the checked-out files at the head SHA and confirm each corrected line: `web/src/shared/questions/BatchQuestionForm.tsx` line 104 is `const submit`, lines 166 and 167 are `onCustomLabelClick` and `onCustomKeyUp`, lines 65 to 80 are the focus effect, line 173 is the Submit or Next button, and line 174 is the Cancel button; `web/src/shared/questions/QuestionPanel.tsx` line 82 is the `Question from` title; `src/mcp/tools.ts` line 26 is the `questions` property. A failure is any of those lines showing different markup.

Then run `gh pr view 2279 --json body` and confirm the corrected numbers appear and the rest of the body matches the text before the edit. A failure is any other paragraph changing, or the body gaining a trailing newline.
