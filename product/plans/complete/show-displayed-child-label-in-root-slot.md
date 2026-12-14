# Show the displayed child label in its root tab slot

**Complexity: 4/10** — ~15 added lines, 2 production files, 8 requirements (p=5.03)

## Goal

When a user clicks a child tab in the nested strip and that child is shown, the main strip gives no sign of which member of the hierarchy is on screen: the hierarchy's single root slot keeps showing the parent tab's label. This fix makes that root slot show the displayed child's label instead, so the strip always names the body a pane is showing, while the slot's position and actions stay those of the root.

## Requirements

1. When a pane displays a nested descendant (a direct child or a deeper grandchild), the root slot for that hierarchy in that pane shows the displayed member's visible name instead of the root's name.
2. When a pane displays the root itself — including after selecting the root slot again or returning through the nested strip's parent entry — the slot shows the root's own name, unchanged from today.
3. Each pane is judged by its own displayed entry: a displayed descendant relabels only its own hierarchy's slot in its own pane, and every other pane's slots are unchanged.
4. The hierarchy still occupies exactly one main-strip slot, at the root's position, and the displayed descendant still gets no slot of its own.
5. When the displayed entry's root is not a slot in that pane, no slot is relabelled, matching today's no-highlight behaviour for that case, and the descendant's body still renders.
6. The name shown is the displayed member's visible strip name — its display alias when it has one, otherwise its label — the same name its own tab would show.
7. Double-clicking the relabelled active slot to rename edits the displayed descendant, because the editable field is pre-filled with the name now shown there.
8. Selecting, closing, and reordering the slot remain root actions: selecting it shows the root's own body, closing it closes the hierarchy, and reordering it moves the hierarchy.

## Design decisions

- The relabel is a display-only swap of the name-bearing fields (label and title) from the displayed entry onto the root slot's tab view, so the slot keeps the root's group colour, busy and unread state, and position while showing the child's name. Hierarchy roots are harness tabs, which carry no editor payload, so label and title are the fields that decide the visible name there. This follows requirement 1 and assumption 3.
- The swap is computed by a pure helper beside `rootEntryOf` in `web/src/center-panes.ts`, taking the entries, the pane, and the pane's displayed entry, so the rule is testable without rendering and both panes share it. This follows requirements 1, 3, and 5 and assumption 1.
- Slot select, close, and reorder mappings in `CenterActionArea` keep resolving through the root entries, while rename of the active slot resolves to the displayed entry when that entry is a descendant of the slot's root. This follows requirements 7 and 8 and assumption 4.

## Preserved behavior

1. Only root slots appear in the main strip while the exact selected descendant bodies render, with the descendant's root slot highlighted. The representative test is "shows only root slots in both panes while the exact selected descendant bodies render" in `web/src/CenterActionArea.test.tsx`, and it must keep passing with the slot text now naming the displayed descendants.
2. Clicking the highlighted root slot again shows the root's own body rather than the descendant shown last. The representative test is "maps root slot select, including re-clicking the highlighted root, and close to the root full index, and rename of the relabelled slot to the displayed child" in `web/src/CenterActionArea.test.tsx`.
3. Root-slot close, reorder, and cross-pane drop keep mapping through the root entries to full tab indices, and renaming the slot while the root itself is displayed still renames the root. The representative tests are the same mapping test above, "maps root slot reorder endpoints and a cross-pane drop through the root entries to full indices", and "renames the root itself when the root is displayed", all in `web/src/CenterActionArea.test.tsx`.
4. A displayed entry whose root is absent from its pane highlights no slot while its body still renders. The representative test is "highlights no slot when the displayed entry root is absent from its pane, while its body still renders" in `web/src/CenterActionArea.test.tsx`.
5. A grandchild resolves to its root for slot purposes. The representative test is "resolves a grandchild to its root" in `web/src/center-panes.test.ts`.

## Assumptions

1. `web/src/CenterActionArea.tsx:48` — the main strip is fed `tabs={rootEntries.map((entry) => entry.tab)}`, so the root slot's name today is always the root tab's own tab view.
2. `web/src/center-panes.ts:13` — `rootEntryOf(entry, entries)` already resolves any entry to its hierarchy root by walking `parentIdentity`, and `rootEntriesInPane` at line 25 lists the pane's root slots in tab order.
3. `web/src/shared/tab/tab-name.ts:6` — `tabFullName` returns `tab.editor?.name ?? tab.title ?? tab.label`, and hierarchy roots are harness tabs with no editor payload (only delegated harness tabs nest, per `product/specs/tabs.md` line 33), so swapping label and title together is what makes the slot show the displayed member's visible name under requirement 6.
4. `web/src/TabItem.tsx:92` — double-click rename is offered only on the active slot, and `startEdit` at line 50 pre-fills the field from that slot tab's full name, so a relabelled slot's editor would otherwise rename the root while showing the child's name.

## Existing functionality

1. `rootEntryOf` and `rootEntriesInPane` in `web/src/center-panes.ts:13` and `:25` already decide which entry is a pane's root slot; the new helper reuses them rather than re-deriving hierarchy membership.
2. `TabStrip` in `web/src/TabStrip.tsx:17` renders a `TabView[]` keyed by label, so a swapped name needs no new strip surface; `TabItem` at `web/src/TabItem.tsx:48` derives the shown name from the tab view it is given.
3. `selectedIndexForPane` and `currentEntryForPane` in `web/src/center-panes.ts:29` and `:41` already give each pane its displayed entry, which is the input the relabel needs.

## Implementation steps

1. Add the pure slot-tabs helper to `web/src/center-panes.ts` and cover it in `web/src/center-panes.test.ts`: for the pane's root entries, the slot whose root is the displayed entry's root carries the displayed entry's label and title on the root's tab view, and every other slot keeps its own tab view. Include the root-displayed, other-pane, aliased-child, and root-absent cases from the Tests section. Build with `$janissary/scripts/run.mjs check-diff`.
2. Wire `web/src/CenterActionArea.tsx` to pass the helper's tabs to `TabStrip` instead of the root entries' own tab views, and make the active slot's rename resolve to the displayed entry when the pane displays a descendant of that slot, leaving select, close, and reorder resolving through the root entries. Update `web/src/CenterActionArea.test.tsx` for the new visible slot names and the rename target from the Tests section. Build with `$janissary/scripts/run.mjs check-diff`.
3. Update the hierarchy paragraph in `product/specs/tabs.md` so the main-strip slot is described as labelled by its root normally and by the displayed member while a descendant is shown, keeping the statements that selecting the root again opens the root's own body. Build with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The only changed surface is the text of one main-strip slot per pane: while a descendant is displayed, that hierarchy's slot shows the descendant's name in place of the root's. Slot position, count, group-colour bar, highlight, busy dot, and close control are unchanged, and no descendant gains a slot.
2. Name truncation keeps following the existing active and inactive limits in `TabItem`: the relabelled slot is the pane's active slot, so the descendant's name gets the active-name length. The rename editor opened by double-clicking the active slot is pre-filled with the descendant's full name and commits to the descendant.

## Tests

1. `web/src/center-panes.test.ts` — the new helper: a displayed direct child relabels its root slot with the child's name fields; a displayed grandchild does the same; a displayed root leaves its slot's tab view as the root's own; a child with a display alias shows the alias; slots in the other pane and unrelated roots in the same pane are unchanged; a displayed entry whose root is absent from the pane relabels nothing.
2. `web/src/CenterActionArea.test.tsx` — update "shows only root slots in both panes while the exact selected descendant bodies render" so the two slots show the displayed children's names while still no descendant slot appears and both bodies render; update the root-slot mapping test so select and close still resolve to the root while double-click rename of the relabelled active slot resolves to the displayed child; keep the absent-root test passing with no slot relabelled in the affected pane.

## Out of scope

1. Server-side labels and identities do not change; routing, `rename <name>`, and tab targeting by label or alias keep working against the original tab views.
2. The nested strip inside a harness body, the tab navigator, cycling behaviour, and close/reorder semantics for hierarchies are unchanged.
3. Sidebar and docked tab strips are unchanged; only the centre main-strip root slots relabel.
4. No feature PR description correction is made for this entry, and no user or developer documentation page is edited.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the affected web tests pass with no failures. Then, in a scratch instance of this branch with a root harness and a delegated child, click the child in the nested strip and confirm the root's main-strip slot now shows the child's name while the child's body fills the same pane; click the parent entry and confirm the slot shows the root's name again with the root's body displayed. Failure looks like the slot still naming the root while the child is displayed, or a second slot appearing for the child.
