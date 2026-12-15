# Document the sibling strip and verify the nested-strip feature end to end

**Complexity: 1/10** — documentation-only, 0 production lines, files, or new units, 4 requirements, 0 new test scenarios (p=2.71).

Source plan: `./product/plans/complete/nested-tab-strip-parent-sibling-child-labels.md`. Depends on: `nested-tab-strip-parent-sibling-child-labels-3-sibling-reorder-runs.md` (documents and verifies the completed strip delivered by subplans 1–3).

## Goal

Bring the specs and the keys help in line with the finished nested harness strip — parent, siblings, then children, with relationship prefixes counted against the label limit, siblings shown without an eligible parent, sibling reordering confined to the sibling run, and no sibling close control — and verify the whole feature once, end to end, in a scratch app. This is a documentation-only subplan: it changes no source code, tests, or config, and it closes the source plan's final implementation step and its manual verification scenario.

## Requirements

1. The harness spec states the finished strip contents: the immediate parent first when an eligible parent exists, then the displayed tab's eligible siblings in sibling order (shown whenever the displayed tab has a parent identity, even when the parent entry itself is absent because the parent is hidden or docked), then the displayed tab's eligible direct children in sibling order; entries carry the `parent:`/`sibling:`/`child:` prefixes counted toward the configured label limit, and the strip is omitted only when none of the three runs is present.
2. The tabs spec states the finished strip interactions: dragging a sibling moves it only among its live siblings within the sibling run, a sibling entry has no close control, each child's close control still closes that child's branch without opening it, the parent stays first and is never a drag source or destination, and Escape cancellation and stale-list drops leave the order unchanged in either run, exactly as they do for the child run today.
3. The keyboard-navigation spec and the keys help state the finished traversal and keys: native Tab reaches the parent button first, then each sibling's open button, then each child's open and close controls; Ctrl+←/→ on a sibling or a child moves it one position among its own run's entries and keeps focus on it, and on the parent or past either end of a run the keys are claimed with no move and no window reorder. The Ctrl+←/→ summary rows at the top of both files, which today describe only a child control, and the closing paragraph of the keys help's nested-strip block, which today describes only a child drag and close, state the same finished behaviour for the sibling run, retaining the existing child-close focus-return sentence.
4. The manual verification below is performed against a scratch instance and its visible outcomes recorded in the implementation report; any visible failure listed there blocks completion of this subplan until the responsible earlier-subplan behaviour is corrected under that subplan's own scope.

## Design decisions

- Documentation lands last, after all three behaviour subplans, so the specs describe shipped behaviour only; interim spec lag during subplans 1–3 is accepted, matching the source plan's step order.
- Each spec and help file is edited only at its existing nested-strip passages — including the Ctrl+←/→ summary rows that describe strip controls — keeping the surrounding text and cross-references intact; no new documentation page is created.
- The manual verification reuses the source plan's scratch-app scenario verbatim in substance, exercising the assembled feature across all runs rather than re-testing unit behaviour already pinned by the colocated tests.

## Preserved behavior

1. Child reordering still sends exactly one sibling intent, and a child drag never sends no intent, more than one intent, or an intent naming a sibling of the displayed tab. Keep `web/src/harness/NestedHarnessStrip.test.tsx` → "sends one sibling intent naming parent, source, and destination on a forward drag to the last sibling" passing; this subplan changes no code.
2. The parent stays first and immovable: it never starts a drag, and Ctrl+←/→ on it is claimed with no send and never reaches the window reorder shortcut. Keep `web/src/harness/NestedHarnessStrip.test.tsx` → "never starts a drag from the parent button" and "claims Ctrl+Arrow on the parent control with no send and no reach to a window keydown listener" passing.
3. The main-strip slot keeps showing the displayed member's plain name and never shows a `parent:`, `sibling:`, or `child:` prefix, which the manual verification below confirms in the running app. Keep `web/src/CenterActionArea.test.tsx` → "shows only root slots in both panes, labelled by the displayed descendants, while the exact selected descendant bodies render" passing.

## Assumptions

1. The finished strip contents are defined at `product/specs/harness.md:598`, which today states the strip "lists the immediate parent first when an eligible parent exists, then the displayed tab's eligible direct children in sibling order" and is omitted when the harness "has neither a parent nor children".
2. The strip's drag and close behaviour is defined at `product/specs/tabs.md:133`, which today states "dragging a child moves that direct child only among its live siblings", gives each child a close control, and keeps the parent never a drag source or destination.
3. The strip's traversal and key behaviour is defined at `product/specs/keyboard-navigation.md:62`, which today states "Native traversal reaches the parent button first, then each child's open and close controls in order" and applies Ctrl+←/→ "only while focus is on a child control in that strip".
4. The Ctrl+←/→ summary rows at `product/specs/keyboard-navigation.md:11` and `product/specs/keyboard-navigation.md:12` today state "While focus is on a child control in the nested harness strip, this instead moves that child one sibling position" for each direction.
5. The nested-strip keys block is defined at `help/keys.md:67` through `help/keys.md:77` ("**Nested harness strip controls**" table through its closing paragraph), which today states "Dragging a child in the nested strip moves only that direct child among its live siblings" and covers only parent and child controls.
6. The Ctrl+←/→ summary row at `help/keys.md:8` today states "While focus is on a child control in the nested harness strip, they instead move that child one sibling position (see **Nested harness strip controls**)".

## Existing functionality

1. `product/specs/harness.md:598` is the single passage defining strip contents and order ("lists the immediate parent first when an eligible parent exists, then the displayed tab's eligible direct children in sibling order"); this subplan extends it in place.
2. `product/specs/tabs.md:133` is the single passage defining strip dragging and closing ("dragging a child moves that direct child only among its live siblings"); this subplan extends it in place.
3. `product/specs/keyboard-navigation.md:62` is the passage defining strip traversal and keys ("Native traversal reaches the parent button first, then each child's open and close controls in order"); this subplan extends it in place.
4. `product/specs/keyboard-navigation.md:11` and `product/specs/keyboard-navigation.md:12` are the summary rows restating the Ctrl+←/→ strip exception ("While focus is on a child control in the nested harness strip"); this subplan extends both rows in place so they do not contradict item 3.
5. `help/keys.md:67` through `help/keys.md:77` is the "**Nested harness strip controls**" block defining strip traversal, keys, dragging, and closing; this subplan extends the table and its closing paragraph in place.
6. `help/keys.md:8` is the summary row restating the Ctrl+←/→ strip exception ("While focus is on a child control in the nested harness strip, they instead move that child one sibling position"); this subplan extends it in place so it does not contradict item 5. No new documentation surface is created.

## Implementation steps

1. **Harness spec.** Update the strip passage at `product/specs/harness.md:598` for the parent/siblings/children contents and order, the `parent:`/`sibling:`/`child:` prefixes and their accounting against the label limit, siblings shown without an eligible parent, and omission only when no run is present. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. **Tabs spec.** Update the passage at `product/specs/tabs.md:133` for sibling dragging within the sibling run only, the absence of a sibling close control, and the unchanged child close, parent, Escape, and stale-list behaviour. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. **Keyboard spec and help.** Update the strip paragraph at `product/specs/keyboard-navigation.md:62`, the Ctrl+←/→ summary rows at `product/specs/keyboard-navigation.md:11` and `product/specs/keyboard-navigation.md:12`, the summary row at `help/keys.md:8`, and the "**Nested harness strip controls**" block at `help/keys.md:67` through `help/keys.md:77` for the Tab order (parent, each sibling's open button, each child's open and close controls) and for Ctrl+←/→ on a sibling or a child moving it among its own run's entries with the claim-at-ends behaviour unchanged; extend the help block's closing paragraph to sibling dragging within the sibling run and no sibling close control, retaining its child-close focus-return sentence. The Shift+Tab summary rows at `product/specs/keyboard-navigation.md:34` and `help/keys.md:17` already state backward-native movement inside the strip and need no change. Build and verify with `$janissary/scripts/run.mjs check-diff`.
4. **End-to-end verification.** Perform the manual scratch-app verification below and record its outcomes in the implementation report; a visible failure blocks this subplan's completion, is not fixed by a code change in this subplan, and is corrected under the responsible earlier subplan's scope before re-verification. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

This is a documentation-only subplan with no code changes, so it adds no automated tests; the documents are verified by reading them and by the manual check below, per the planning rules for documentation-only work. Run `$janissary/scripts/run.mjs check-diff` at each step: it selects the help tests for changed help Markdown and may select no checks for a spec-only edit, and must still exit green; the suites named under Preserved behavior are unaffected because no code changes, and remain pinned by the earlier subplans.

## Out of scope

- Any source, test, or config change; behaviour corrections discovered during verification belong to the subplan that delivered the behaviour.
- Ancestors beyond the immediate parent, grandchildren, closing a sibling from the strip, and prefixes on any surface other than the nested strip.
- User or developer documentation pages under `documentation/`; this subplan touches only the specs and `help/keys.md` named above.

## Verification

Run `$janissary/scripts/run.mjs check-diff` at each implementation step. Then read the edited passages (`product/specs/harness.md:598`, `product/specs/tabs.md:133`, `product/specs/keyboard-navigation.md:11`, `product/specs/keyboard-navigation.md:12`, `product/specs/keyboard-navigation.md:62`, `help/keys.md:8`, and `help/keys.md:67` through `help/keys.md:77`) and confirm together they state the finished contents, prefixes and limit accounting, sibling-without-parent case, sibling drag confinement with no close control, and the Tab and Ctrl+←/→ behaviour, with no summary row contradicting the strip passages; an incomplete edit is a passage or summary row still describing only parent and child controls, or a Ctrl+←/→ row still describing only a child control.

Then, in a scratch app, open a root harness A and have it launch two background children through the MCP `harness` tool, and have the first child launch one grandchild. In A's strip, confirm the entries read `child:<first>` and `child:<second>`, each truncated to 16 characters with `…`, with no divider. Open the first child and confirm its strip reads `parent:<A>` | `sibling:<second>` | `child:<grandchild>` with a thin divider between each run, the sibling has no ×, and hovering an entry shows its full prefixed name. Click the sibling and confirm the second child's body opens in the same pane with `parent:<A>` | `sibling:<first>`. Drag the sibling and press Escape mid-drag: the order is unchanged. Have A launch a third child, return to the first child, drag one sibling past the other, and confirm the two swap there and in A's strip. Confirm the main-strip slot shows the displayed child's plain label with no prefix. A visible failure is a missing sibling, an unprefixed entry, a × on a sibling, or a sibling drag that lands among the children.
