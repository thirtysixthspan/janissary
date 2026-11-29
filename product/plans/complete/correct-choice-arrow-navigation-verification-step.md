# Correct the choice arrow-navigation verification step to open without a default

**Complexity: 1/10** — description-only repair; 0 production lines and files, 6 requirements, 0 scenarios, 0 new units (p=2.95)

## Goal

Fix the arrow-navigation step in `question choose`'s published How to verify instructions. The step follows a defaulted command, so `document.activeElement` is Submit on open and ArrowDown never reaches the radio group; a reviewer following it reports a focus bug against code that is behaving as designed. Rewriting the step to open without a default starts focus on the first radio, so the arrow navigation, Space-to-field move, and custom answer it means to check are actually exercised.

## Requirements

1. "Issue `question choose \"Release?\" stable beta` with no default and confirm the first choice radio is focused."
2. "Press ArrowDown and confirm focus moves to the `beta` radio and stays in the radio group."
3. "Press Space on the `Type your own answer` radio and confirm focus moves to its text field."
4. "Type `nightly`, submit, and verify the result is `nightly`."
5. "Leave every other paragraph, section, and the title of the pull request description byte-for-byte unchanged."
6. "Leave the completed plan file untouched, because it is a historical record."

## Design decisions

- Correct the pull request description, not the completed plan. The faulty wording lives in the main plan's Verification item 4, but a completed plan is a historical record and `test-pull-request.md` routes a wrong plan step to the description's How to verify instead (Assumption 8).
- Open without a default. The mount focus effect focuses Submit whenever an answer is already selected, so a defaulted command leaves focus on Submit and ArrowDown cannot enter the radio group (Assumption 1). With no default the first radio owns focus, which is the delivered focus rule (Assumption 2).
- Keep native radio semantics in the step. The form intercepts only Shift+Tab and Enter on radios, so ArrowDown moves to the `beta` radio inside the group and Space on the custom radio moves focus into its text field through the keyup handler (Assumptions 3 and 4).
- Type and submit `nightly`, matching the trim-on-answer path, so the step ends by verifying the returned value (Assumption 5).
- Anchor the corrected step to the mount focus effect in `web/src/shared/questions/ChoiceQuestionForm.tsx` and to UI design 3 of the main plan, as the finding asks (Assumptions 1 and 6).
- Change no application behavior, so no source, test, spec, or help file is edited and no functional spec is updated.
- Apply the correction with `gh pr edit --body-file` only after the repair commit is pushed, carrying every other paragraph over verbatim and leaving the title alone (Assumption 9).

## Preserved behavior

None found

## Assumptions

1. `web/src/shared/questions/ChoiceQuestionForm.tsx:23-28` holds `if (answer) submitRef.current?.focus(); else formRef.current?.querySelector<HTMLInputElement>('input[type="radio"]')?.focus();`, with `focusedForRef` limiting the effect to one question id.
2. `web/src/shared/questions/ChoiceQuestionForm.tsx:13` holds `const [selection, setSelection] = useState(question.defaultOption);`, so a command with no `--default` starts with no selection and no answer.
3. `web/src/shared/questions/ChoiceQuestionForm.tsx:30-38` holds `onRadioKeyDown`, which handles only `Tab` with `shiftKey` and `Enter`; ArrowDown is left to native radio behavior.
4. `web/src/shared/questions/ChoiceQuestionForm.tsx:93` holds `onKeyUp={(event) => { if (event.key === ' ') customFieldRef.current?.focus(); }}` on the custom-answer radio.
5. `web/src/shared/questions/ChoiceQuestionForm.tsx:21` holds `const answer = selection === CUSTOM_ANSWER_LABEL ? customText.trim() : selection;`, so typed `nightly` is submitted as `nightly`.
6. `product/plans/complete/single-select-multiple-choice-question.md:192` states UI design 3: "On opening, focus the first choice if there is no default; otherwise focus Submit."
7. `product/plans/complete/single-select-multiple-choice-question.md:277` holds the faulty Verification item 4: "Issue it again. Arrow down to the “Type your own answer” radio and confirm focus stays in the group. Press Space and confirm focus moves to the field. Type `  nightly  `, then submit, and verify the result is `nightly`."
8. `product/specs/test-pull-request.md:169` states that a wrong step from a plan's Verification section is also corrected in the description's How to verify, because a completed plan is a historical record.
9. `ai/tasks/feature/work-pull-request-issue.md:148` requires the description edit to run after the push, with the full body written to `./temp/pr-body.md` and applied through `gh pr edit --body-file`.

## Existing functionality

1. `web/src/shared/questions/ChoiceQuestionForm.tsx:23-28` provides the mount focus effect that chooses Submit or the first radio.
2. `web/src/shared/questions/ChoiceQuestionForm.tsx:63-80` renders the native radio group whose arrow keys stay inside the group.
3. `web/src/shared/questions/ChoiceQuestionForm.tsx:93` provides the Space-keyup move from the custom radio to its text field.
4. `web/src/shared/questions/ChoiceQuestionForm.tsx:54-57` provides the form submit path that sends the trimmed custom answer.

## Implementation steps

No production code changes. The only repository edits this repair makes are the fix plan and the removal of its resolved backlog entry; the user-visible correction lands in the pull request description in the final publication step.

1. Confirm the proposed wording against the delivered code: read the mount focus effect, the radio key handler, the custom-radio keyup handler, and the answer derivation in `web/src/shared/questions/ChoiceQuestionForm.tsx`, and read UI design 3 and Verification item 4 in the main plan. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Compose the replacement How to verify step from the finding's verbatim text and anchor it to the mount focus effect and to UI design 3, leaving every other paragraph, section, and the title of the live body untouched and leaving the completed plan as a historical record. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Promote this plan from `./product/plans/draft/` to `./product/plans/ready/` once rated, then to `./product/plans/complete/`, and remove the resolved entry from `./product/backlog/pull-request.md`, restoring the exact leading-comment-and-heading skeleton because it is the only entry. Build command: `$janissary/scripts/run.mjs check-diff`.
4. After the repair commit is pushed, write the full revised body to `./temp/pr-body.md` and apply it with `gh pr edit --body-file`, changing only that verification step. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

None — this plan changes no application interface. The existing choice panel keeps its mount focus rule: the first choice is focused when there is no default, and Submit is focused when there is one; arrow keys move within the radio group and Space on the custom radio focuses its field. The only surface edited is the prose of the pull request's How to verify section that describes those rules.

## Tests

This plan changes no application behavior and introduces no code, so no tests are added. The behavior the corrected step describes is already pinned by `web/src/shared/questions/QuestionPanel.test.tsx`, which covers first-choice focus without a default, Submit focus with a default, Space on the custom radio moving focus to its field, arrows keeping focus in the group, and submission of the trimmed typed answer.

## Out of scope

- Editing `product/plans/complete/single-select-multiple-choice-question.md`; it is a historical record.
- Changing the choice form, its focus rules, its key handling, or any other application behavior.
- Changing any other paragraph, section, or the title of the pull request description.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`, or adding help pages.
- Merging or closing the pull request, or force-pushing the branch.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then read the live body with `gh pr view https://github.com/thirtysixthspan/janissary/pull/2257 --json body`. In the How to verify section the corrected step must open with `question choose "Release?" stable beta` and no default, confirm the first choice radio is focused, move to `beta` with ArrowDown while staying in the radio group, move to the custom field with Space on the `Type your own answer` radio, and verify `nightly` after submit; it must name the mount focus effect and UI design 3 as its anchors. Every other paragraph, section, and the title must read exactly as before, the completed plan must be unchanged, and the backlog must be back to its comment-and-heading skeleton. A step that still opens with `--default`, a missing first-choice assertion, an edited completed plan, or a changed neighboring paragraph is a failure.
