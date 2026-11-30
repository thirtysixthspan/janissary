# Correct the pull request description's cancellation verification step

**Complexity: 1/10** — description-only text change with 0 production lines, 0 files, 4 requirements, 0 scenarios, 0 new units (p=2.71)

## Goal

How-to-verify step 10 of pull request #2279 tells a verifier to open a batch on a background tab and press **Cancel** in its panel. The question panel is mounted only for the active centre tab, so on a background tab there is no panel and no Cancel button to press, and the step cannot be performed as written. Rewriting the step so the batch is cancelled on a centre tab where its panel is visible lets a verifier exercise cancellation and the needs-you tier as the step's expected results describe. The change is to the pull request description only; no code, spec, or help page changes.

## Requirements

1. The corrected step 10 opens the batch on a centre tab whose panel is visible, quoting the spec's rule "For centre tabs, only the current tab's question or batch appears, once in the app-owned panel" (`product/specs/agent-questions.md:66`).
2. The corrected step 10 has the verifier switch to a second centre tab so the batch's tab is no longer active, and confirm the launcher ranks that batch's tab in the **Needs you** tier while its panel is hidden, quoting "A tab ranks **needs you** when it is holding something the user has to answer" (`product/specs/launcher.md:42`).
3. The corrected step 10 has the verifier return to the batch's tab and press **Cancel** in the batch footer, expecting `Question cancelled.` and the panel to close.
4. Every paragraph of the pull request body other than step 10 stays exactly as it is, and the title is not touched.

## Design decisions

- The step describes what the verifier does, not how the panel is built. A second centre tab is the only way to make the batch's tab a background tab, because the panel follows the active centre tab (`product/specs/agent-questions.md:66`).
- Cancel is pressed on the batch's own tab, where its panel is visible, because the spec says "Answers and Cancel always use the question's own tab and id" (`product/specs/agent-questions.md:66`). This keeps the step's expected result unchanged.
- The fix is a description-only correction. The spec already states the panel rule, and no help page describes the cancellation flow, so neither changes. This follows the assumption in Assumptions 1 and 3.

## Preserved behavior

None found

## Assumptions

1. The question panel renders only for the active centre tab: `web/src/MountedViewLayers.tsx:154`, `{current?.pendingQuestion && (`, where `current` is the tab returned by `visibleTabs` at `web/src/shared/tab/visible-tabs.ts:16`, `const current = selected && !selected.hidden && !selected.dock ? selected : undefined;`.
2. A tab keeps its own pending question when it is not active: `src/tab/view-operations.ts:39`, `pendingQuestion: managers.questions.pendingFor(tab.label),`. Only the panel is hidden, so the batch stays pending for its tab.
3. The batch footer carries Cancel on every step: `web/src/shared/questions/BatchQuestionForm.tsx:179`, `<button className="modal-button" type="button" onClick={onCancel}>Cancel</button>`.
4. A pending batch puts its tab in the needs-you tier: `src/plugins/activity.ts:171`, `needsInput: pending !== undefined || tab.runtime?.gateNeedsUser === true,`, and the launcher ranks a `needsInput` row first at `web/src/plugins/launcher/tiers.ts:30`, `if (row.needsInput) return 'needsInput';`.
5. The keys the corrected step names exist: `Cmd+T` opens another shell tab (`help/keys.md:15`), `Ctrl+G` opens the fuzzy tab navigator (`help/keys.md:11`), and `launcher` opens the launcher in the left sidebar (`help/launcher.md:3`, "Open or focus the launcher in the left sidebar by default").

## Existing functionality

1. The active-tab panel mount that the corrected step relies on: `web/src/MountedViewLayers.tsx:154`, `current?.pendingQuestion`.
2. The launcher's needs-you tier: `web/src/plugins/launcher/tiers.ts:19`, `needsInput: 'Needs you',`, ranked by `web/src/plugins/launcher/tiers.ts:30`.
3. The batch footer's Cancel button: `web/src/shared/questions/BatchQuestionForm.tsx:179`, `onClick={onCancel}`, wired to `cancelBatch` at `web/src/shared/questions/QuestionPanel.tsx:59`.
4. The tab switching keys: `help/keys.md:11` (`Ctrl+G`) and `help/keys.md:15` (`Cmd+T`).

## Implementation steps

No source file changes. The plan and the backlog entry removal are committed and pushed first, with `$janissary/scripts/run.mjs pr-commit` and `git push`, and only after the push is the description corrected. Read the current body with `gh pr view 2279 --json body --jq .body`, write the full body to `./temp/pr-body.md`, replace only the text of step 10 under **10. Cancellation and needs-you tier** in How to verify, and apply it with `gh pr edit 2279 --body-file ./temp/pr-body.md`. The build command for this step is `$janissary/scripts/run.mjs check-diff`, which runs against the unchanged source tree.

The corrected step 10 reads, in order:

- In the shell tab, type the step 1 batch command and submit it, and leave it unanswered, so its panel opens on that tab.
- Type `launcher` to open the launcher in the left sidebar.
- Press Cmd+T to open a second shell tab. It becomes the active tab, and the first tab's panel is hidden.
- Expect the launcher to rank the first shell tab under **Needs you** while the second tab is active.
- Press Ctrl+G, type the first shell tab's label, and choose it to return.
- Press **Cancel** in the batch footer on step one, and expect `Question cancelled.` and the panel to close.

The step keeps its existing code anchors in the Do and Expect lines, and its Expect citations for the cancellation and needs-you behavior stay as they are.

## UI design

Not applicable. The change alters only the pull request description text, and no application surface is added or changed.

## Tests

No tests. The plan changes no application behavior and introduces no code, so it adds no test cases. Tests of documentation should not be introduced.

## Out of scope

- Changing the setup section, which still asks for one shell tab. Step 10 opens its own second shell tab, so the setup needs no change.
- Changing any other paragraph, the PR title, or the other three entries that stay in the pull request backlog.
- Editing `product/specs/agent-questions.md`, `product/specs/launcher.md`, or any help page. The specs already state the panel rule, and no help page describes cancellation.
- Changing the code. The panel already behaves as the corrected step describes.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It passes with no lint, typecheck, or test regression, because the source tree is unchanged.
2. Reading-based check: open `web/src/MountedViewLayers.tsx` at line 154 and confirm the panel is rendered only from `current?.pendingQuestion`. Then open `product/specs/agent-questions.md` at line 66 and confirm it says "only the current tab's question or batch appears". A failure would be a panel mount that does not depend on the active tab, which would make the original step performable and this correction unnecessary.
3. Run `gh pr view 2279 --json body --jq .body` after the description edit. Confirm step 10 now has the verifier switch to a second shell tab and cancel on the first tab, and that the rest of the body matches the body saved in `./temp/pr-body.md` before the edit. A failure is step 10 still saying "background tab", or any other paragraph differing from the saved copy.
