# Correct the question panel sizing verification step

**Complexity: 1/10** — no production code, 0 existing files, 5 verification requirements (p=2.84)

## Goal

Fix the erroneous sizing step in `question choose`'s published How to verify instructions. The step tells a reviewer to shrink the window until the panel reaches 90% of the tab body, but the panel uses the smallest equal percentage that fits and only reaches 90% when nothing smaller can fit. Correcting the step keeps reviewers from reporting a false failure against correct code and makes them exercise the full-height fallback that the current step never reaches.

## Requirements

1. Replace the step whose instruction is "Shrink the window until the panel reaches 90%" with one that asserts "the smallest fitting percentage up to 90%", so a reviewer does not expect 90% to be reached by shrinking alone.
2. State that "the question text scrolls in .question-panel-body while the footer stays fixed", naming the actual scrolling element rather than implying the whole panel scrolls.
3. "Add a separate check that a long option list takes the full layer height and scrolls as a whole with the controls reachable", so the overflow fallback gets exercised on its own.
4. Leave the completed plan file untouched, because it is a historical record, and leave every other paragraph, section, and the title of the pull request description byte-for-byte unchanged.
5. Add no new tests or production code: "A regression check should assert both branches of fitPanelPercent and the question-panel--overflow toggle" is already satisfied by existing tests.

## Design decisions

- Correct the pull request description, not the completed plan. The erroneous wording appears in the plan's Verification section (`product/plans/complete/single-select-multiple-choice-question.md:281`), but that file is a historical record, so the live artifact to fix is the same step in the PR's How to verify section.
- Base the rewritten step on the behavior the code implements, not on the reviewer's expectation. `fitPanelPercent` searches from 1 upward and returns the first fitting percentage, falling back to 90 (Assumptions 1 and 2).
- Keep the two modes in separate checks. A fitted-size check covers the normal path; a long-option-list check covers the full-height `question-panel--overflow` path (Assumptions 3 and 4).
- Change no application behavior, so no functional spec needs editing: `product/specs/agent-questions.md:29` and `:31` already describe the fitted scrolling body and the full-height fallback accurately.
- Add no tests. The two branches the finding asks for are already pinned by `web/src/shared/questions/panel-fit.test.ts` and `web/src/shared/questions/QuestionPanel.test.tsx`, so new tests would duplicate coverage.
- Apply the description correction only after the repair commit is pushed, via `gh pr edit --body-file`, and leave change-set statistics out of the corrected text.

## Preserved behavior

None found

## Assumptions

1. `web/src/shared/questions/panel-fit.ts:9-14` searches `for (let percent = 1; percent <= 90; percent++)` and ends with `return 90;`, so the function returns the smallest whole percentage that fits, capped at 90.
2. `web/src/shared/questions/useQuestionPanelFit.ts:42-47` computes `const overflow = contentHeight > layerHeight || fixedHeight >= fittedHeight;` and toggles `question-panel--overflow` only in that case.
3. `web/src/shared/questions/panel-fit.test.ts:5` asserts "returns the smallest percentage whose height fits the content" and `:9` asserts "caps at 90 when no percentage fits".
4. `web/src/shared/questions/QuestionPanel.test.tsx:159` asserts "keeps the question text visible and scrollable when a tall footer fills a short layer" and checks `toHaveClass('question-panel--overflow')` at `:189`.
5. `product/plans/complete/single-select-multiple-choice-question.md:281` holds the faulty instruction: "Shrink the window until the panel reaches 90%. Verify the question text scrolls while Submit and Cancel stay visible."

## Existing functionality

1. `web/src/shared/questions/panel-fit.ts:4` exports `fitPanelPercent`, the pure smallest-fit search the corrected step must describe.
2. `web/src/shared/questions/useQuestionPanelFit.ts:9` exports `useQuestionPanelFit`, which applies the fitted size or the full-height fallback and toggles `question-panel--overflow`.
3. `web/src/theme.css` defines the `.question-panel--overflow` rules that keep body content at its natural height in fallback mode.
4. `web/src/shared/questions/panel-fit.test.ts` and `web/src/shared/questions/QuestionPanel.test.tsx` already pin both sizing branches.

## Implementation steps

No production code changes. The only repo edits this repair makes are the fix plan and the removal of its resolved backlog entry; the user-visible correction lands in the PR description in the final publication step.

1. Confirm the existing coverage before editing anything: read `web/src/shared/questions/panel-fit.test.ts` for the smallest-fit and 90-cap cases and `web/src/shared/questions/QuestionPanel.test.tsx` for the `question-panel--overflow` assertions. Add nothing when both are present. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Compose the replacement for the faulty How to verify step using the verified behavior: a fresh app with a shell tab and a browser viewport of 820x520, the `question choose` command from the finding, an assertion that the panel takes the smallest equal percentage of the layer that fits up to 90% with the question text scrolling in `.question-panel-body` and the footer fixed, and a distinct assertion that a long option list takes the full layer height and scrolls as a whole with Submit and Cancel reachable. Leave the completed plan file and every other PR description paragraph untouched. Build command: `$janissary/scripts/run.mjs check-diff`.
3. After the repair commit is pushed, write the full revised body to `./temp/pr-body.md` and apply it with `gh pr edit --body-file`, changing only the one paragraph and preserving the title and all other text exactly. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. No user interface surface is added or modified. The existing question panel keeps its fitted-size mode, where the title and footer stay fixed while `.question-panel-body` scrolls, and its full-height `question-panel--overflow` mode, where the whole panel scrolls with the controls reachable.
2. The only surface this repair edits is the prose of the pull request's How to verify section, which describes those two existing modes.

## Tests

This plan changes no application behavior and introduces no code, so no new tests are added. Coverage already exists: `web/src/shared/questions/panel-fit.test.ts` asserts the smallest-fit result, the 90% cap, and a monotone crossing; `web/src/shared/questions/QuestionPanel.test.tsx` asserts the `question-panel--overflow` toggle, full-layer height, and reachable controls in both the tall-footer and choice-controls cases.

## Out of scope

- Editing `product/plans/complete/single-select-multiple-choice-question.md`; it is a historical record.
- Changing panel sizing logic, CSS, or any application behavior.
- Adding duplicate tests for branches the suite already covers.
- Changing any other paragraph, section, or the title of the PR description.
- Merging or closing the pull request, or force-pushing the branch.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then read the pull request body with `gh pr view https://github.com/thirtysixthspan/janissary/pull/2257 --json body`. In the How to verify section, the sizing step must state that the panel takes the smallest equal percentage of the layer that fits, up to 90%, with the question text scrolling in `.question-panel-body` while the footer stays fixed, and a separate step must state that a long option list takes the full layer height and scrolls as a whole with Submit and Cancel reachable. Every other paragraph, section, and the title must read exactly as before. A remaining "shrink the window until the panel reaches 90%" instruction, an edited completed plan, or any changed neighboring paragraph is a failure.
