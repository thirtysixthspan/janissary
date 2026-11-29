# Correct the pick verification step in the PR description

**Complexity: 1/10** — no production code, files, tests or new units; one corrected description sentence across 2 requirements (p=2.35)

## Goal

PR #2273 describes a multi-select `question pick`, but its "How to verify" step 2 tells the reader to check `Body`, uncheck `Intro`, and leave `Conclusion` unchecked while expecting the output `["Body","Conclusion"]`. Those actions cannot produce that output: with only `Intro` preselected, leaving `Conclusion` unchecked leaves `Body` as the sole checked label, so `pickAnswer` returns `["Body"]`. This plan corrects that one step so the published verification instructions lead a reader to the result the step already promises.

## Requirements

1. The work item states the wrong step verbatim: "Check Body, uncheck Intro, leave Conclusion unchecked, and press Submit" must be corrected to "Check Body, check Conclusion, uncheck Intro, and press Submit" while keeping the step's anchors, expected result, and surrounding text intact.
2. The entry requires "leaving its anchors, expected result and every other paragraph byte-for-byte" unchanged, so the rest of the PR description — including the Behavior examples and the command-line answer rendering added by the latest commit — must survive the edit exactly.

## Design decisions

- The defect is in the published description, not in the application: `pickAnswer` at `web/src/shared/questions/pick-selection.ts:59-65` returns the declaration-ordered filter of checked labels, so adding `Conclusion` to the checked set is what yields `["Body","Conclusion"]`.
- The true sequence is already pinned by the feature plan's Verification at `product/plans/complete/add-a-multi-select-checkbox-question-to-the-question-tool.md:178-179` ("Check Body and Conclusion. Submit should be disabled. Uncheck Intro and submit.") and by the description's own Behavior examples, so the correction is a restoration of settled behavior rather than a new decision.
- The correction is a live GitHub artifact, so it is applied with `gh pr edit --body-file` after the commit and push, per Step 5.5 of `work-pull-request-issue.md`, never before.
- The PR title and every other paragraph are out of scope; only the one sentence in step 2 changes.

## Preserved behavior

1. A list answer to a command-line question still renders in the issuing terminal as compact JSON text. It must not regress to a string, a spaced array, or no output after the description edit. Test: `src/question-command.test.ts` "serializes a list answer from register as compact JSON text".

## Assumptions

1. The PR is open on head branch `feat/question-pick-multi-select` at `https://github.com/thirtysixthspan/janissary/pull/2273`, as recorded by `gh pr view 2273 --json number,state,headRefName,url`.
2. The expected output of the step is `["Body","Conclusion"]`, anchored by `product/plans/complete/add-a-multi-select-checkbox-question-to-the-question-tool.md:179`: "The command output should be exactly `[\"Body\",\"Conclusion\"]`."
3. Only the `Intro` label is preselected for the verification command, anchored by the description's step 1 panel state "Intro is checked" and the `--default Intro` flag in that command.

## Existing functionality

1. `pickAnswer` already returns declaration-ordered checked labels at `web/src/shared/questions/pick-selection.ts:59-65`: "`return declaredLabels(question).filter((label) => state.checked.includes(label));`".
2. The command-line list serialization from the latest commit is already implemented in `src/question-command.ts`, pinned by `src/question-command.test.ts:328` "serializes a list answer from register as compact JSON text".
3. The settled verification sequence already exists in `product/plans/complete/add-a-multi-select-checkbox-question-to-the-question-tool.md:178-179`: "Check Body and Conclusion. Submit should be disabled. Uncheck Intro and submit."

## Implementation steps

1. Write the fix plan to `./product/plans/draft/`, rate it with `ai/tasks/planning/rate-plan-complexity.md`, and promote it to `./product/plans/ready/`. No production file changes. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Remove the resolved entry from `./product/backlog/pull-request.md`; because it is the last entry, restore the file to the exact master comment-and-heading skeleton. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Apply the description correction after the commit and push: read the live body, replace only the sentence in "How to verify" step 2 so it reads "Check Body, check Conclusion, uncheck Intro, and press Submit" with the same inline-code formatting as the original (backticks around `Body`, `Conclusion`, `Intro`, and `Submit`), preserving its anchors and expected result; write the whole revised body to `./temp/pr-body.md`; and run `gh pr edit <reference> --body-file ./temp/pr-body.md`. Leave the title and all other paragraphs untouched. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. No user interface changes. The correction is to the verification prose published in the pull request description.

## Tests

This plan changes no application behavior and introduces no code or tests. The existing `src/question-command.test.ts` test "serializes a list answer from register as compact JSON text" continues to pin the command-line rendering behavior preserved above; no new tests are warranted for a description sentence.

## Out of scope

- Any change to source code, tests, functional specs, help pages, or user/developer documentation.
- Any change to the PR title or to description paragraphs other than the one sentence in "How to verify" step 2.
- Rewording the expected output, the anchors, or any change-set statistics in the description.
- Merging or closing the PR.

## Verification

`$janissary/scripts/run.mjs check-diff`

Manual reading-based check: open `https://github.com/thirtysixthspan/janissary/pull/2273` and read "How to verify" step 2. It must read "Check Body, check Conclusion, uncheck Intro, and press Submit" (with the same backticked labels as before) followed by the unchanged expectation that the command output is exactly `["Body","Conclusion"]`. Read the rest of the body as well: the Behavior examples, the command-line answer rendering introduced by the latest commit, the screenshots note, and every other paragraph must match the previous body exactly. A failure is any unchanged "leave `Conclusion` unchecked" wording, a changed expected result, or any other paragraph differing from the original.
