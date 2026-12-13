# Update stale tab arrangement and quit specs and help for nested hierarchies

**Complexity: 1/10** — documentation-only: 12 requirements, 0 production lines, 0 production files, 0 test scenarios, 0 new units (p=3.39)

## Goal

The nested-tab implementation on this branch ships sibling-list moves, whole-branch placement, a distinct-root split refusal, and last-qualifying-root quit confirmation, but the tab command spec, the quit-confirmation spec, and their help pages still describe the older strip-mate, single-tab placement, two-eligible-tab refusal, and single-open-tab quit rules. Correct those statements, and only those statements, so a later change guided by the specs or help cannot reimplement tab arrangement or quit counting against the old rules. No production code and no behavior change.

## Requirements

1. In `product/specs/application-commands.md`, a nested child's `tab move` uses its direct sibling list at the given 1-based position.
2. A sibling position past the end of that list moves the child last, and the root's main-strip position does not change.
3. `tab group` naming any hierarchy member moves the root and its descendants together, subject to placement eligibility for that route.
4. `tab pane` and `tab split` naming any hierarchy member move the root and its descendants together, subject to placement eligibility for that route.
5. The pane/split refusal for an unsplit strip is fewer than two distinct eligible roots, not fewer than two eligible tabs.
6. The pane/split selection wording in `product/specs/application-commands.md` cross-references `product/specs/tabs.md` for the displayed-descendant and focused-pane selection exceptions instead of restating the old moved-tab-becomes-visible rule.
7. In `product/specs/quit-confirmation.md`, closing the last qualifying root itself opens the quit confirmation even with open descendants, and descendants do not count toward quit.
8. A tab counts as a root for quit only when neither parent spelling is present, while its own `tabIdentity` alone still counts as a root.
9. Closing a descendant never opens the quit confirmation and never quits, even when its root is the only qualifying tab.
10. Cancelling the quit confirmation for a root leaves the whole branch open.
11. The unsaved-changes walk trigger in `product/specs/quit-confirmation.md` uses the same last-qualifying-root rule as the plain quit-confirmation trigger.
12. `help/tab.md` concisely states the sibling move, branch placement, and distinct-root refusal; the `tab move` summary in `help/commands.md` and the counting exceptions in `help/close.md` state the same corrections concisely.

## Design decisions

- Change specs and help text only: no production code, no tests, and no behavior change, because every corrected statement is already implemented and pinned by existing tests.
- In `product/specs/application-commands.md`, replace the restated moved-tab-becomes-visible selection rule with a cross-reference to `product/specs/tabs.md`, which already owns the displayed-descendant and focused-pane consolidation exceptions, so the two specs cannot drift.
- In `product/specs/quit-confirmation.md`, define the qualifying-root counting rule once in the Trigger section and use that term in the `exit` is not `quit` and Unsaved changes sections, rather than repeating one paraphrase of the counting rule in three wordings.
- Keep the help mirrors concise and standalone: `help/tab.md` states the three arrangement corrections in its existing bullets and refusal list, the `help/commands.md` row stays a one-line summary within the 200-character row limit and the table stays alphabetical, and `help/close.md` states only the counting exceptions a reader of `close` needs.
- Remove the resolved entry from `product/backlog/pull-request.md` as the final bookkeeping step, restoring the master comment-and-heading skeleton when it drains, and record this plan in `product/plans/complete/`.

## Preserved behavior

1. A named child moves among its direct siblings without moving its parent, unrelated roots, or the active tab, and a position of 99 moves it last within the sibling list — pinned by `moves a named child among its direct siblings without moving its parent or unrelated roots` in `src/tab/arrange.test.ts`; the regression to avoid is a wording that sends a nested child back to the main-strip mate list.
2. A pane or split request naming a descendant moves the whole branch together and returns the displayed descendant — pinned by `moves a descendant named branch together and returns the displayed descendant active` in `src/tab/split.test.ts` and `moves the whole branch for a pane or split request naming a descendant` in `src/tab/arrange.test.ts`; the regression to avoid is single-tab placement wording.
3. A group request naming a descendant moves the whole branch into the destination group as one contiguous run — pinned by `moves a named descendant branch into a group as one contiguous run` in `src/tab/arrange.test.ts`.
4. An unsplit strip with only one hierarchy refuses a new split for every member — pinned by `refuses a new split for a lone hierarchy` in `src/tab/split.test.ts`; the regression to avoid is the two-eligible-tabs refusal, which a root with one child would wrongly pass.
5. A pane or split request naming an ineligible descendant is refused with the branch unchanged, and an ineligible branch member keeps its placement when another member is named — pinned by `refuses a pane move naming an ineligible descendant with the branch unchanged` in `src/tab/arrange.test.ts` and `keeps an ineligible branch member in its placement and refuses an ineligible named descendant` in `src/tab/split.test.ts`.
6. Closing the last qualifying root offers the quit confirmation even with open descendants, under either parent spelling, while closing a descendant at index 1 or 2 does not quit — pinned by `quits for the last qualifying root even with open descendants carrying parentIncarnation` and `... carrying parentIdentity` in `src/tab/placement.test.ts`, `offers the quit confirm for the last root even with open descendants` and `sends a descendant close without the quit confirm when its root is the last qualifying tab` in `web/src/App.test.tsx`, and `quits for a bare close on the last qualifying root with open descendants` in `web/src/shared/command-bar/classify-submit.test.ts`.
7. A tab carrying only its own `tabIdentity` still counts as a root, and a tab whose parent reference no longer resolves still does not count — pinned by `still counts a tab carrying only its own tabIdentity as a root` and `never quits for a non-root target whose parent reference no longer resolves` in `src/tab/placement.test.ts`.
8. Cancelling the quit confirmation for a root sends no close and leaves the grandchild, hence the whole branch, open — pinned by `leaves the whole branch open when the quit confirm for its root is cancelled` in `web/src/App.test.tsx`.

## Assumptions

1. `src/tab/arrange.ts:41` — `moveTab` resolves `parentTabOf(port.tabs, tab)` first, so a parented tab never reaches the strip-mate lists below it.
2. `src/tab/arrange.ts:44` — the sibling destination is `directChildrenOf(port.tabs, parent)` at `siblings[Math.min(position, siblings.length) - 1]`, so a position past the end selects the last sibling.
3. `src/tab/branch-placement.ts:19` — `branchMembersOf` returns the member's root plus transitive direct children, and `applyBranchPane` at `src/tab/branch-placement.ts:34` and `applyBranchGroup` at `src/tab/branch-placement.ts:41` are the pane and group routes that move that set.
4. `src/tab/split.ts:17` — `distinctEligibleRoots` counts distinct `rootTabOf(tabs, tab).label` values among split-eligible tabs, and `src/tab/split.ts:43` refuses only `!hasSplit(tabs) && distinctEligibleRoots(tabs) < 2`.
5. `src/tab/placement.ts:42` — `countsForQuit` requires the tab visible, not docked, not the system shell, and `tab.parentIdentity === undefined && tab.parentIncarnation === undefined`; the tab's own `tabIdentity` is never read there.
6. `product/specs/tabs.md:89` — the displayed branch member stays shown in the destination pane, except a named `tab pane` or `tab split` consolidation into the focused pane leaves the focused tab displayed; this is the exception text the application-commands pane/split wording cross-references.
7. `product/specs/tabs.md:375` — closing the last qualifying root itself uses the quit confirmation, cancelling leaves the entire branch open, and closing a descendant does not take the quit path even when the root is the only qualifying tab.

## Existing functionality

1. `product/specs/tabs.md:29` — the Command placement bullet already states the nested child's direct-sibling `tab move`, past-end last position, and unchanged root main-strip position; reuse that settled wording in the application-commands spec and the help `move` bullet.
2. `product/specs/tabs.md:80` — an unsplit strip whose eligible tabs belong to only one hierarchy cannot open a split; restate it as the distinct-eligible-roots refusal where the refusal is enumerated.
3. `product/specs/tabs.md:89` — branch placement for group, pane, Split-button, and cross-pane drag naming any member already moves root and descendants together subject to placement eligibility; the spec and help corrections mirror it for the named `tab group`, `tab pane`, and `tab split` forms.
4. `product/specs/tabs.md:375` — the close section already states the last-qualifying-root confirmation, the descendant exception, and cancelling leaving the branch open; the quit-confirmation spec mirrors it without the single-open-tab paraphrase.

## Implementation steps

1. In `product/specs/application-commands.md`, correct the `tab` section: state the nested child's direct-sibling move with past-end last and unchanged root main-strip position, state that `tab group`, `tab pane`, and `tab split` naming any hierarchy member move the root and descendants together subject to placement eligibility, replace the moved-tab-becomes-visible selection sentences with a cross-reference to `product/specs/tabs.md` for the displayed-descendant and focused-pane exceptions, and change the `Cannot move "<name>" to a pane.` refusal to fewer than two distinct eligible roots on an unsplit strip. Build with `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/quit-confirmation.md`, correct the Trigger, `exit` is not `quit`, and Unsaved changes trigger wording: closing the last qualifying root itself confirms even with open descendants, descendants do not count toward quit, a tab counts as a root only when neither parent spelling is present while its own `tabIdentity` alone still counts as a root, closing a descendant never confirms or quits even when its root is the only qualifying tab, and cancelling leaves the whole branch open. Build with `$janissary/scripts/run.mjs check-diff`.
3. Apply the same corrections concisely in `help/tab.md` (sibling move in the `move` bullet, branch placement in the `pane`/`split` and `group` bullets and the moved-tab sentence, distinct-root refusal in the refusal list), in the `tab move` summary row in `help/commands.md`, and in the counting exceptions in `help/close.md` (descendants do not count, closing a descendant never quits, closing the last qualifying root still confirms). Build with `$janissary/scripts/run.mjs check-diff`.
4. Verify every corrected statement against `src/tab/arrange.ts`, `src/tab/split.ts`, `src/tab/branch-placement.ts`, and `src/tab/placement.ts` and against `src/tab/arrange.test.ts`, `src/tab/split.test.ts`, `src/tab/placement.test.ts`, `web/src/App.test.tsx`, and `web/src/shared/command-bar/classify-submit.test.ts`; confirm no production file changed, then remove the resolved entry from `product/backlog/pull-request.md` and move this plan to `product/plans/complete/`. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes: no new automated tests, and no test files are edited. The shipped behavior the corrected wording describes is pinned by the existing tests named under Preserved behavior, which must keep passing unchanged; verify the documents by reading them, as Verification describes.

## Out of scope

- Any production code, test, CSS, or behavior change in `src/` or `web/src/`.
- Edits to `product/specs/tabs.md`, which already states the sibling, branch, and last-root rules correctly and is cross-referenced rather than edited.
- User and developer documentation under `documentation/user-documentation/` or `documentation/developer-documentation/`, which `update-documentation.md` owns.
- Any correction to the pull request description, which the resolved entry does not call for.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` after each implementation step; all lint, typecheck, and related tests selected for the changed paths must pass.
- Manual check: read `product/specs/application-commands.md`, `product/specs/quit-confirmation.md`, `help/tab.md`, `help/commands.md`, and `help/close.md` against `src/tab/arrange.ts`, `src/tab/split.ts`, `src/tab/branch-placement.ts`, and `src/tab/placement.ts`. Confirm the sibling-list move, whole-branch group/pane/split placement subject to eligibility, the distinct-eligible-roots refusal, and the last-qualifying-root counting exceptions are stated in every place the old strip-mate, single-tab placement, two-eligible-tab, and single-open-tab wordings stood, and that no stale wording remains in those files. The edit is incomplete if a reader could still conclude that a nested child moves among main-strip mates, that naming a descendant moves only that tab, that two eligible tabs from one hierarchy can open a split, or that closing a descendant of the last root quits.
