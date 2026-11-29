# Refresh the description anchors displaced by the choice-form body and footer repair

**Complexity: 1/10** — description-only repair; no production lines, files, requirements, scenarios, or new units (p=1.578)

## Goal

Restore the pull request description's code and test citations so a reader who follows a Do or Expect line lands on the test or code path it names. The choice-form body and footer repair inserted a layout test and moved the form and panel lines, leaving fifteen anchors pointing at unrelated code. Only citation strings in the live description change; the work is evidenced by the code that is already on the branch.

## Requirements

1. "In the live pull request body, replace only the stale line anchors and leave every quoted test name, behavior claim, transcript, and other paragraph byte-for-byte unchanged."
2. "In `web/src/shared/questions/QuestionPanel.test.tsx`, change :307 to :362 for \"preselects the default choice, enables Submit, and submits the listed label verbatim\"".
3. "change :340 to :395 for \"submits the typed alternative trimmed\"".
4. "change :356 to :411 for \"keeps typed alternative text while switching selections\"".
5. "change :376 to :431 for \"sends no answer while nothing valid is selected\"".
6. "change :407 to :462 for \"focuses Submit on open when a default is selected\"".
7. "change :414 to :469 for \"selects the custom alternative when its text field is typed into\"".
8. "change :484 to :539 for \"submits the typed alternative on Enter in the custom field\"".
9. "change :497 to :552 for \"does not submit on Enter while Submit is disabled\"".
10. "change :509 to :564 for \"restores first-choice focus and clears typed text when the panel is remounted\"".
11. "change :523 to :578 for \"restores Submit focus after a remount when a default is present\"".
12. "In `web/src/shared/questions/ChoiceQuestionForm.tsx`, change :20 to :21 for the custom-answer trim (the current :20 is the focus-tracking ref), :106 to :112 for the disabled Submit button, and the What-section :20-25 view-local-state anchor to :13-14 where the selection and custom-text state actually live."
13. "In `web/src/shared/questions/QuestionPanel.tsx`, change :56-60 and :56 to :46-52 and :47 for the shared Escape handler and its composition guard; the sibling anchors that point at the start of an `it.each([` table are correct and stay."
14. "Verify by opening every cited line and confirming the named declaration or code path is present there, then compare the rest of the body against the original to confirm nothing else moved."
15. "Do not edit any source, test, spec, help, or plan file, and do not change the pull request title or state."

## Design decisions

- The description is the only artifact corrected: the cited code and tests already exist at the proposed lines, so no production change is needed.
- The replacement anchors are verified against the files as they stand, not against the earlier anchor-repair plan: that plan asserted `QuestionPanel.test.tsx:407` was correct, and the body/footer repair had already displaced it before that assertion was written.
- `ChoiceQuestionForm.tsx:20` now holds the focus-tracking ref, while the trim is at `:21`; the disabled `Submit` button is at `:112`, not `:106`; the view-local selection and custom-text state are at `:13-14`, not `:20-25`.
- `QuestionPanel.tsx:46-52` holds the shared `onContentKeyDown` handler, with its composition guard at `:47`; the old `:56-60` range points at layer markup.
- Anchors at the start of an `it.each([` table (`QuestionPanel.test.tsx:86`, `:124`, and the other unchanged table-start citations) remain correct and are left alone.
- The corrected body is written to `./temp/pr-body.md` and applied with `gh pr edit --body-file` only after the bookkeeping commit is pushed, so the live description never describes unpushed work.
- Every other paragraph of the body is carried over byte-for-byte because `gh pr edit` replaces the body wholesale.
- The title, the open state, and every source, test, spec, help, and existing plan file stay untouched.

## Preserved behavior

None found

## Assumptions

1. `web/src/shared/questions/QuestionPanel.test.tsx:362` declares `it('preselects the default choice, enables Submit, and submits the listed label verbatim'`.
2. `web/src/shared/questions/QuestionPanel.test.tsx:395` declares `it('submits the typed alternative trimmed'`.
3. `web/src/shared/questions/QuestionPanel.test.tsx:411` declares `it('keeps typed alternative text while switching selections'`.
4. `web/src/shared/questions/QuestionPanel.test.tsx:431` declares `it('sends no answer while nothing valid is selected'`.
5. `web/src/shared/questions/QuestionPanel.test.tsx:462` declares `it('focuses Submit on open when a default is selected'`.
6. `web/src/shared/questions/QuestionPanel.test.tsx:469` declares `it('selects the custom alternative when its text field is typed into'`.
7. `web/src/shared/questions/QuestionPanel.test.tsx:539` declares `it('submits the typed alternative on Enter in the custom field'`.
8. `web/src/shared/questions/QuestionPanel.test.tsx:552` declares `it('does not submit on Enter while Submit is disabled'`.
9. `web/src/shared/questions/QuestionPanel.test.tsx:564` declares `it('restores first-choice focus and clears typed text when the panel is remounted'`.
10. `web/src/shared/questions/QuestionPanel.test.tsx:578` declares `it('restores Submit focus after a remount when a default is present'`.
11. `web/src/shared/questions/ChoiceQuestionForm.tsx:21` holds `const answer = selection === CUSTOM_ANSWER_LABEL ? customText.trim() : selection`.
12. `web/src/shared/questions/ChoiceQuestionForm.tsx:112` holds `<button className="modal-button" type="submit" disabled={!answer}`.
13. `web/src/shared/questions/ChoiceQuestionForm.tsx:13-14` holds `const [selection, setSelection] = useState(question.defaultOption)` and `const [customText, setCustomText] = useState('')`.
14. `web/src/shared/questions/QuestionPanel.tsx:46-52` holds `const onContentKeyDown: React.KeyboardEventHandler<HTMLElement> = (event) =>`, with the composition guard `event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229` at `:47`.
15. `web/src/shared/questions/QuestionPanel.test.tsx:86` and `:124` are `it.each([` table starts, and `:159` declares `it('keeps the question text visible and scrollable when a tall footer fills a short layer'`, so those anchors stay.

## Existing functionality

None found

## Implementation steps

1. Read the current body of PR #2257 with `gh pr view <reference> --json body`, copy it verbatim into `./temp/pr-body.md`, and replace only the fifteen citation strings listed in Requirements: the ten `QuestionPanel.test.tsx` anchors, the three `ChoiceQuestionForm.tsx` anchors, and the two `QuestionPanel.tsx` anchors. Confirm the copy differs from the live body only at those strings before applying it. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Promote this plan from `./product/plans/draft/` to `./product/plans/ready/` once rated, then to `./product/plans/complete/`, and remove the resolved entry from `./product/backlog/pull-request.md`, restoring the file to its exact leading-comment-and-heading skeleton because it was the only entry. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Commit the bookkeeping changes and push to the existing head branch, then apply the prepared body with `gh pr edit <reference> --body-file ./temp/pr-body.md`, leaving the title untouched. Confirm the PR is still open and its head matches the pushed commit. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None — this plan changes no user interface of the application; it corrects citations in the pull request description.

## Tests

This plan changes no application behavior and introduces no code, so no tests are added. The existing tests named by the corrected anchors already cover the described behavior and keep passing unchanged.

## Out of scope

- Any edit to source, test, spec, help, or existing plan files, including the earlier anchor-repair plan whose `:407` assertion is superseded.
- Any other anchor in the pull request body, any other section of the body, or the pull request title and open state.
- Any edit to `documentation/user-documentation/` or `documentation/developer-documentation/`.
- Merging or closing the pull request, creating a replacement, or rewriting published history.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm no lint, typecheck, or test regressions. Then, as a reading-based manual check, read the live body of PR #2257 and confirm that all fifteen corrected anchors appear with their quoted test names and behavior claims intact, that none of the superseded anchors remain in those paragraphs, and that every other paragraph is byte-for-byte the same as before the edit. Open each corrected line in the three named files and confirm the named test declaration or code path is there; confirm `web/src/shared/questions/QuestionPanel.test.tsx:86`, `:124`, and `:159` still hold their table starts and tall-footer test. Finally confirm the title is unchanged, the PR is still open, and its `headRefOid` matches the pushed commit.
