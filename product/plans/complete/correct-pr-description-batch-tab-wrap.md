# Correct the pull request description's batch Tab wrap claim

**Complexity: 1/10** — 0 production lines and files, 6 requirements, no tests (p=2.95)

## Goal

The pull request description says the batch form wraps Tab with the `tabbable` library and its `displayCheck` option. Commit 2efb8a19 removed that dependency and hand-wrote the step-level Tab wrap on top of the `form-tab-stops` module. The description should name that hand-written wrap, so a reviewer judging the batch form's Tab behavior checks the code that runs. This plan changes only the description sentence that names `tabbable`. It changes no code, test, spec, or help file.

## Requirements

1. The "Two structural choices" paragraph of the pull request description replaces the sentence "the batch form wraps Tab with `tabbable` and `displayCheck: 'none'`" with a sentence naming the batch form's hand-written step-level Tab wrap.
2. The corrected sentence names the batch form's Tab handler by path and identifier: `onFormKeyDown` in `web/src/shared/questions/BatchQuestionForm.tsx`.
3. The corrected sentence names the form-tab-stops module by path: `web/src/shared/questions/form-tab-stops.ts`.
4. The corrected sentence states the stop rule: enabled input, select, textarea, and button controls with a non-negative tab index, skipping unchecked radios whose group has a checked choice.
5. The pull request description contains no `tabbable` or `displayCheck` text after the change.
6. Every other paragraph, the title, and the rest of the description keep their exact text.

## Design decisions

- Only the "Two structural choices" paragraph names `tabbable` at HEAD. The "What" paragraph does not, although the backlog proposal names both, so the correction edits the one sentence that exists (see Assumption 1).
- The corrected sentence names code by path and handler identifier, not by line number, because line anchors drift with each change.
- The description is edited only after the commit is pushed, following the task's Step 8 ordering, so the description never describes work that is not on the branch.

## Preserved behavior

1. Tab and Shift+Tab wrap through the batch step's controls and the enabled footer controls. The negative assertion: Tab from the last stop must not leave the form, and Shift+Tab from the first stop must not leave the form. Pinned by the existing test "wraps Tab and Shift+Tab through the step and the enabled footer controls" in `web/src/shared/questions/BatchQuestionForm.test.tsx`.

## Assumptions

1. The description's `tabbable` sentence sits in its "Two structural choices" paragraph and reads "the batch form wraps Tab with `tabbable` and `displayCheck: 'none'` (`web/src/shared/questions/BatchQuestionForm.tsx:134`)", as fetched by `gh pr view 2279 --json body` at HEAD `5cae3881`.
2. At HEAD, `web/src/shared/questions/BatchQuestionForm.tsx` line 134 reads `const stops = formTabStops(form);`, inside `onFormKeyDown` starting at line 129.
3. `package.json` has no `tabbable` entry. The `package-lock.json` line 6136 entry `"tabbable": "^6.5.0"` is the dependency of the development-only `focus-trap` package, so no runtime dependency on `tabbable` remains.
4. `web/src/shared/questions/form-tab-stops.ts` line 1 `CONTROL_SELECTOR` and line 15 `control.tabIndex >= 0 && !isShadowedRadio(control, checkedGroups)` implement the stop rule named in Requirement 4.

## Existing functionality

1. `formTabStops` in `web/src/shared/questions/form-tab-stops.ts` line 8 is the stop query the corrected sentence names.
2. `onFormKeyDown` in `web/src/shared/questions/BatchQuestionForm.tsx` line 129 is the Tab handler the corrected sentence names.
3. `gh pr edit <reference> --body-file` is the mechanism the task's Step 8 prescribes for description corrections.

## Implementation steps

1. Move this plan from `product/plans/ready/` to `product/plans/complete/` once it is implemented.
2. Remove the resolved entry, from its lead bullet through its Proposal paragraph and its separating blank lines, from `product/backlog/pull-request.md`. The twelve other entries stay byte-for-byte unchanged, so the file is not drained. Run `$janissary/scripts/run.mjs check-diff` after the change.
3. Run `$janissary/scripts/run.mjs pr-check-changes`, then commit the plan move and the backlog removal with `$janissary/scripts/run.mjs pr-commit`, using a `docs` Conventional Commits subject. Run `git push` through the configured upstream and do not force-push.
4. After the push succeeds, read the current body with `gh pr view 2279 --json body`, replace only the sentence in Requirement 1 with the corrected sentence, write the full body to `./temp/pr-body.md`, and apply it with `gh pr edit 2279 --body-file ./temp/pr-body.md`. The corrected sentence names the handler `onFormKeyDown` in `web/src/shared/questions/BatchQuestionForm.tsx` and the module `web/src/shared/questions/form-tab-stops.ts`, and states the stop rule. It contains no figures, counts, or commit SHAs. The title is not touched.

## User interface

None. The change alters a pull request description, a backlog file, and a plan file. No application surface changes.

## Tests

No tests. The plan changes no application behavior and introduces no code. Preserved behavior item 1 names the existing test that must keep passing unchanged, and `check-diff` runs it against the unchanged code.

## Out of scope

- Every other sentence of the description, including the Next focus claim, the anchors, the spec claims, and the other pull-request backlog entries.
- The development-only `tabbable` lock entry that `focus-trap` depends on.
- Code, test, spec, and help changes, and the `documentation/` trees.
- The pull request title.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes after the backlog change and after the commit.
2. Reading check: run `gh pr view 2279 --json body` and confirm the "Two structural choices" paragraph names `onFormKeyDown` in `web/src/shared/questions/BatchQuestionForm.tsx` and the module `web/src/shared/questions/form-tab-stops.ts`, states the enabled-control and unchecked-radio rule, and that the body contains no `tabbable` or `displayCheck` text. Open `web/src/shared/questions/BatchQuestionForm.tsx` at lines 129 to 147 and `web/src/shared/questions/form-tab-stops.ts`, and confirm they hold the handler and the rule as the sentence says. Run `git grep -n tabbable -- package.json web/src` and confirm it matches nothing. A failure is a body that still names `tabbable`, a corrected sentence whose path or handler does not hold the named code, or any other paragraph whose text changed.
