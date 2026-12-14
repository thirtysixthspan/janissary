# Close the displayed descendant from its main-strip slot

**Complexity: 2/10** — ~3 added production lines, 1 production file, 7 requirements, 5 scenarios (p=4.30)

## Goal

When a pane displays a nested descendant, its hierarchy's single main-strip slot is labelled with that descendant's name, so the slot names the body on screen. Its close control should close the tab it names. This fix makes the close control on a relabelled slot close the displayed descendant's branch instead of the hierarchy root, so closing what the label shows needs no trip to the nested strip and cannot close the parent by surprise.

## Requirements

1. While a pane displays a direct child, clicking the close control on that hierarchy's main-strip slot closes that child's branch. The root and siblings outside the child's branch stay open.
2. While a pane displays a deeper descendant such as a grandchild, clicking the close control on that hierarchy's main-strip slot closes that grandchild's branch. Its parent and the root stay open.
3. While a pane displays the root itself, clicking the slot's close control closes the root and its whole hierarchy, as it does today.
4. Clicking the close control on an inactive hierarchy slot closes that slot's root and its whole hierarchy, as it does today, without opening the hierarchy first.
5. Each pane is judged by its own displayed entry. A displayed descendant relabels and retargets only its own pane's active slot; the other pane's slots and displayed entry are unchanged.
6. When the displayed entry's root is not a slot in that pane, no slot is relabelled and no slot's close control is retargeted. Each slot there still closes its own root, matching today's no-highlight behaviour for that case.
7. The quit path follows the tab the close now targets. Closing a displayed descendant from the slot never takes the quit path, even when its root is the only qualifying tab, while closing the root itself when it is the last qualifying root still does.

## Design decisions

- The slot's close mapping in `CenterActionArea` resolves through the same displayed-entry-or-root rule that rename already uses there: the pane's active slot targets the displayed entry, and every other slot targets its own root entry. This follows requirements 1 through 6 and assumption 1.
- No server change is needed. The client already sends one full tab index per close, and the server closes the subtree rooted at that index and shows the nearest surviving ancestor when the close removes the displayed descendant. This follows requirements 1, 2, and 7 and assumptions 3 and 4.
- Selecting the slot, reordering it, and moving it across panes keep resolving through the root entries. Only close joins rename in following the displayed name. This follows requirement 3 and the preserved behaviour below.

## Preserved behavior

1. Selecting the relabelled slot, including re-clicking the highlighted root slot, still shows the root's own body, and double-clicking the relabelled active slot to rename still renames the displayed descendant. The representative test is "maps root slot select to the root, including re-clicking the highlighted root, and close and rename of the relabelled slot to the displayed child" in `web/src/CenterActionArea.test.tsx`, with its select and rename assertions unchanged.
2. Reordering the relabelled slot and dropping it on the other pane still move the hierarchy through the root entries. The representative test is "maps root slot reorder endpoints and a cross-pane drop through the root entries to full indices" in `web/src/CenterActionArea.test.tsx`.
3. Renaming the slot while the root itself is displayed still renames the root. The representative test is "renames the root itself when the root is displayed" in `web/src/CenterActionArea.test.tsx`.
4. A displayed entry whose root is absent from its pane highlights and relabels no slot while its body still renders. The representative test is "highlights no slot when the displayed entry root is absent from its pane, while its body still renders" in `web/src/CenterActionArea.test.tsx`.
5. Closing a child subtree leaves tabs outside it open, and a pane that loses its displayed descendant shows the nearest surviving ancestor. The representative tests are "closes a visible child subtree, leaves an unrelated sibling open, and renumbers survivors" and "replaces a displayed descendant in the active pane with its nearest surviving ancestor" in `src/tab/operations.test.ts`.

## Assumptions

1. `web/src/CenterActionArea.tsx:44` — `renameTargetIndex` already resolves the active slot to `current`, the pane's displayed entry, and every other slot to `rootEntries[slotIndex]`, so close can share that resolution instead of deriving hierarchy membership again.
2. `web/src/center-panes.ts:29` — `slotTabsInPane(entries, pane, current)` already puts the displayed entry's `label` and `title` on its root slot when that root is a slot in the pane, and leaves every slot unchanged otherwise, so the name the close control sits beside is the displayed entry's name exactly when the active slot is the retargeted one.
3. `src/tab/operations.ts:133` — `closeTab` computes `subtreeMembersOf(port.tabs, closing)` for the tab at the given index, so passing a descendant's index closes only that descendant's branch, and passing the root's index closes the whole hierarchy.
4. `web/src/App.tsx:163` — the app shell's `closeTab(index)` runs `closeQuitsApp(tabs, index)` and then sends the label at that index, so a descendant index takes no quit path and a last-root index still does. `src/tab/placement.ts:42` — `countsForQuit` requires `parentIdentity === undefined`, so a descendant never counts as a qualifying root.
5. `product/specs/tabs.md:375` — closing a harness tab with descendants closes its whole subtree, the pane then shows the nearest surviving ancestor or the existing in-pane fallback, and closing a descendant never takes the quit path. The slot close routes through that existing close, so no new selection or quit rule is needed.

## Existing functionality

1. `renameTargetIndex` in `web/src/CenterActionArea.tsx:44` already encodes the displayed-or-root resolution for the active slot; the fix generalises that helper for close as well as rename rather than adding a second rule.
2. `slotTabsInPane` in `web/src/center-panes.ts:29` and `currentEntryForPane` in `web/src/center-panes.ts:48` already give each pane its displayed entry and its slot names, which is the input the close retarget needs.
3. `closeTab` in `src/tab/operations.ts:133` already closes the subtree at the given index and selects the nearest surviving ancestor, and `closeQuitsApp` in `src/tab/placement.ts:36` already decides the quit path from that index, so the server and app-shell close paths need no change.
4. The nested strip's child close control in `web/src/harness/NestedHarnessStrip.tsx:87` already closes a child's branch through the ordinary close path; the main-strip slot close joins it in targeting the displayed descendant when that descendant is on screen.

## Implementation steps

1. In `web/src/CenterActionArea.tsx`, make the `onClose` mapping for a pane resolve through the same displayed-or-root rule as rename: the pane's active slot closes the pane's displayed entry, and every other slot closes its own root entry. Leave the select, reorder, and cross-pane drop mappings on the root entries. Update `web/src/CenterActionArea.test.tsx` so the existing both-panes mapping test expects the displayed children's full indices from their slots' close controls, and add the root-displayed, inactive-slot, grandchild, and root-absent close cases named in the Tests section. Build with `$janissary/scripts/run.mjs check-diff`.
2. Update the hierarchy paragraph in `product/specs/tabs.md` so it states that the main-strip slot's close control closes the member the slot currently labels: the displayed descendant's branch while a descendant is shown, and the whole hierarchy while the root itself is shown. Keep the statements that selecting the root again opens the root's own body and that closing a descendant never takes the quit path. Build with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The only changed surface is what one close control does. While a descendant is displayed, the × on that hierarchy's slot in that pane closes the displayed descendant's branch. Slot text, position, count, highlight, group colour, busy and unread marks, and every other control are unchanged, and no descendant gains a slot of its own.
2. After such a close, the pane shows the nearest surviving ancestor of the closed descendant, or the existing in-pane fallback when none survives in that pane, under the ordinary close rules.

## Tests

1. `web/src/CenterActionArea.test.tsx` — update "maps root slot select, including re-clicking the highlighted root, and close to the root full index, and rename of the relabelled slot to the displayed child" so its select and rename assertions are unchanged while the left slot's close control reports the displayed child's full index and the right pane's relabelled slot reports its displayed child's full index. Rename the test to name the new close behaviour.
2. `web/src/CenterActionArea.test.tsx` — a pane displaying the root itself: the root slot's close control reports the root's full index.
3. `web/src/CenterActionArea.test.tsx` — an inactive slot beside the relabelled active slot: its close control reports its own root's full index, pinning requirement 4.
4. `web/src/CenterActionArea.test.tsx` — a pane displaying a grandchild: the relabelled slot's close control reports the grandchild's full index while the root slot stays the only slot for the hierarchy.
5. `web/src/CenterActionArea.test.tsx` — extend "highlights no slot when the displayed entry root is absent from its pane, while its body still renders" so clicking the pane's only slot close control reports that slot root's full index.

## Out of scope

1. Selecting, reordering, and cross-pane moves of the relabelled slot keep their root targets. Only close changes.
2. The nested harness strip, the tab navigator, typed `close`, and Cmd+W/Ctrl+W close paths are unchanged. They already target the displayed descendant when one is shown.
3. Sidebar, docked, and reporting strips are unchanged. Only the centre main-strip slots relabel, so only their close controls change.
4. No server, wire, or persistence change is made. The close still sends one tab, now named by the displayed descendant's label when the slot shows that descendant.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the affected web tests pass with no failures. Then, in a scratch instance with a harness root and a delegated child, click the child in the nested strip so the main-strip slot shows the child's name, click that slot's ×, and confirm the child tab closes, the root tab stays open, and the pane shows the root. Clicking the child's parent entry and then the slot's × should instead close the whole hierarchy. Failure looks like the parent closing while the child is displayed, or the slot closing nothing.
