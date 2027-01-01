# Document the collapsed Cancel exception and anchor the PR description claims

**Complexity: 2/10** — 0 production lines, 0 production files, 8 requirements, 8 scenarios (p=3.94)

## Goal

Correct the eight minor findings recorded in the pull-request backlog entry for PR 2895: the nested-strip help paragraph omits the collapsed-panel exception to its Cancel focus return, and seven claims the PR description should make either are missing or name no proving code line or test. The behavior itself is already implemented, specified, and tested; only `help/keys.md` and the PR description are wrong or incomplete.

## Requirements

1. The nested harness strip paragraph in `help/keys.md` states that while the pending question panel is collapsed, the focus return that would go to its **Cancel** button goes to the collapsed bar's **Roll down question** button instead, because **Cancel** is hidden. Source: the grouped backlog entry's first finding.
2. Behavior example 3 gains a proving anchor for the double-click-on-the-toggle claim, naming the row handler's button guard and the button's own click handler, and the tests that pin a double-click on the toggle button and on its chevron icon. Source: the entry's second finding.
3. The Screenshots section gains a proving anchor naming the label, chevron, and `aria-expanded` wiring behind both images and the test that pins rolling the panel up and down with the chevron button. Source: the entry's third finding.
4. The description states that Escape on the expanded **Roll up question** button cancels the question, through the same panel handler and IME-composition guard as Escape on the collapsed bar button, with its proving test named. Source: the entry's fourth finding.
5. The description states that in the full-body fallback panel the header row stays pinned at the top while the rest scrolls under it, with its proving CSS rule and test named. Source: the entry's fifth finding.
6. The description states that while collapsed, `focusCancel` moves focus to the bar button instead of the hidden **Cancel**, with its proving code and test named. Source: the entry's sixth finding.
7. The description qualifies the collapse focus move with the no-control fallback: when the tab behind has no usable text area or tabbable element, focus stays on the bar button, with its proving code and test named. Source: the entry's seventh finding.
8. The closing verification line names the split-pane and sidebar section-order tests in `web/src/useSectionNav.question.test.tsx` instead of claiming unnamed tests above cover them. Source: the entry's eighth finding.

## Design decisions

- Change documentation only: one `help/keys.md` paragraph in the repository, and paragraphs of the PR description on GitHub. No application code, test, or spec changes, because the spec already states the collapsed Cancel exception and every behavior below is already pinned by a named test.
- Mirror the spec's own wording for the collapsed exception in help ("focus that would normally go to **Cancel** goes to the bar button instead, because **Cancel** is hidden") so help and spec cannot drift apart in meaning. Links to Assumption 4.
- Add each description correction to the paragraph that already makes the adjacent claim (double-click in example 3, focus in example 4, Escape in example 6, the closing line in place), add the pinned-header sentence to example 1 where the panel's shape is described, and add one caption paragraph under the screenshots, rather than renumbering examples or rewriting unrelated paragraphs. Links to Assumptions 5 to 9.
- Cite current HEAD line numbers for each new anchor, matching the description's existing citation style, and recheck every cited line against the checked-out branch before applying the edit.

## Preserved behavior

1. While collapsed, `focusCancel` focuses the bar button rather than the hidden Cancel. The regression that must never occur is the nested-strip close landing focus on a hidden Cancel or losing the bar-button landing spot. Pinned by `focuses the bar button via focusCancel while collapsed` in `web/src/shared/questions/QuestionPanel.test.tsx`.
2. Escape on the expanded roll button cancels a single question exactly once. The regression that must never occur is removing that delegation as undocumented while spec and help keep promising it. Pinned by `Escape on the expanded bar button cancels the question exactly once` in `web/src/shared/questions/QuestionPanel.test.tsx`.
3. The overflow fallback pins the header while the panel scrolls as a whole. The regression that must never occur is the header scrolling away in that fallback. Pinned by `styles the collapsed bar text on one line, pins the header under the overflow class, and keeps the panel relatively positioned` in `web/src/shared/questions/QuestionPanel.test.tsx`.
4. Section navigation stops on the collapsed bar after the centre and after a sidebar, and never routes the other split pane to this tab's bar. The regression that must never occur is split-pane order changing without a named test failing. Pinned by `stops on the collapsed bar right after the centre stop, then wraps to the sidebar` in `web/src/useSectionNav.question.test.tsx`.

## Assumptions

1. The nested-strip close calls the panel handle's `focusCancel`, at `web/src/useNestedHarnessTabs.ts:44`, `questionPanelRef?.current?.focusCancel()`.
2. The handle delegates to `focusQuestionPanelCancel` with the current collapsed flag, at `web/src/shared/questions/QuestionPanel.tsx:50`, `focusCancel: () => focusQuestionPanelCancel(collapsed, cancelRef.current, collapseButtonRef.current)`.
3. `focusQuestionPanelCancel` focuses the collapse button while collapsed and Cancel otherwise, at `web/src/shared/questions/focus-question-tab.ts:63`, `export function focusQuestionPanelCancel(`.
4. The spec already states the exception, at `product/specs/agent-questions.md:96`, `While the panel is collapsed, focus that would normally go to **Cancel** goes to the bar button instead, because **Cancel** is hidden`.
5. The header row double-click handler returns for a target closest to a button, at `web/src/shared/questions/QuestionPanelHeader.tsx:20`, `event.target.closest('button')`, and the button toggles on its own click at `web/src/shared/questions/QuestionPanelHeader.tsx:53`, `onClick={onToggle}`.
6. The button keydown delegates to the panel content handler in both states before the collapsed Tab check, at `web/src/shared/questions/QuestionPanelHeader.tsx:27`, `const onButtonKeyDown`, calling `onContentKeyDown(event)` at line 28.
7. The overflow pin is the sticky rule at `web/src/theme.css:747`, `.question-panel--overflow .question-panel-header`.
8. Collapse keeps focus on the bar button when the tab behind yields none, at `web/src/shared/questions/focus-question-tab.ts:59`, `if (!focusQuestionTab(tab)) collapseButton?.focus()`.
9. The split-pane cases live in `web/src/useSectionNav.question.test.tsx`, including `does not route Shift+Tab from the other split pane to this tab collapsed bar` at line 303.

## Existing functionality

1. The spec sentence carrying the collapsed Cancel exception, at `product/specs/agent-questions.md:96`, quoted in Assumption 4, reusable verbatim in meaning for the help paragraph.
2. The help Escape row already states Escape works on either roll button, at `help/keys.md:18`, `on its **Roll up question** button while expanded or its **Roll down question** button on the collapsed bar`, reusable as the wording model for the description's expanded-Escape claim.
3. The screenshot images themselves, at `product/screenshots/2895/question-panel-expanded.png` and `product/screenshots/2895/question-panel-collapsed-bar.png`, verified present at HEAD by `git ls-tree`.

## Implementation steps

1. Edit the nested harness strip paragraph in `help/keys.md` so the current-tab focus return names the collapsed exception: while the panel is collapsed, focus goes to its **Roll down question** bar button because **Cancel** is hidden. Leave the secondary split-pane terminal clause unchanged. Verify with `$janissary/scripts/run.mjs check-diff`.
2. After the commit is pushed (Step 8 of the work task), apply the seven description corrections to PR 2895 with `gh pr edit --body-file`: double-click anchors in example 3, screenshot anchors under the images, expanded-Escape claim in example 6, pinned overflow header in example 1, `focusCancel` collapsed claim and no-control fallback in example 4, and the named split-pane tests in the closing line. Leave every other paragraph byte-for-byte as written and state no change-set statistics. Verify with `$janissary/scripts/run.mjs check-diff` before pushing, and re-read the published body afterwards.

## Tests

Documentation-only change: no new tests. The behaviors involved are already pinned by the named tests in Preserved behavior and in each finding's evidence, and help text wording is verified by reading it against the spec sentence in Assumption 4. Run `$janissary/scripts/run.mjs check-diff` after the help edit.

## Out of scope

- Any application code or test change for the eight behaviors, which already behave and are already tested as described.
- Spec edits: `product/specs/agent-questions.md` already states every behavior these findings name.
- Edits under `documentation/user-documentation/` or `documentation/developer-documentation/`, owned by `update-documentation.md`.
- The other entries in `product/backlog/pull-request.md`, if any remain after this grouped entry; only this entry is resolved here.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the changed `help/keys.md` nested-strip paragraph against `product/specs/agent-questions.md` line 96 and confirm the collapsed exception now matches; read the revised PR body and confirm each of the seven corrections is present, every cited `path:line` resolves at HEAD, and no other paragraph changed. The check has failed if the help paragraph still promises Cancel while collapsed, or if any new description anchor names a line or test that does not exist.
