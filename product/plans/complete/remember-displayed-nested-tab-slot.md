# Remember the displayed nested member in its hierarchy slot

**Complexity: 6/10** — ~65 added production lines across 6 files, 8 requirements, 16 test scenarios (p=5.95)

## Goal

When a hierarchy slot in the main strip is labelled by a displayed nested child, switching to another tab and back loses that choice: the slot reverts to the root and the root body opens instead of the child. This fix remembers the member displayed in each hierarchy slot, keeps the slot labelled and colored by it while inactive, and restores that member when the user returns to the slot.

## Requirements

1. While any pane displays a nested descendant (a direct child or deeper grandchild), its hierarchy's main-strip slot in that pane is labelled and colored by that displayed member, as today. Source: existing slot-labelling rule and issue text.
2. After the user switches to another tab and back to that hierarchy by selecting its main-strip slot, the same nested member is displayed again and its label and colors remain on the slot. Source: “That should persist even after the user switches from one tab to another and back.”
3. While the hierarchy is inactive, its main-strip slot stays labelled and colored by the member last displayed in it, so returning to the slot restores what the label names. Source: issue text.
4. Selecting another descendant in the hierarchy replaces the remembered member with that descendant. Source: “clicking on a child shows the child and the tab label of the parent shows the tab label of the child.”
5. Explicitly selecting the root itself — by clicking the currently active slot that shows a descendant, through the nested strip's parent entry, through the tab navigator, by a command, or by cycling — opens the root body and resets the slot to the root. Source: existing tabs spec and preserved behavior.
6. When the remembered descendant belongs to a different pane, is no longer open, or is no longer a descendant of that root, the slot falls back to the root and selecting it opens the root. Source: defensive boundary for stale state.
7. Each pane is judged independently: a remembered member in one pane never relabels or redirects a slot in the other pane. Source: existing per-pane slot rule.
8. Closing the slot while it is inactive but labelled by a remembered descendant closes that descendant's branch, matching the rule that the slot's close control closes the member it currently labels. Source: existing close rule and Requirement 3.

## Design decisions

- Keep the server authoritative for the remembered member by storing the stable public tab identity of the last displayed descendant on the hierarchy root's runtime record. Update it whenever the active or secondary displayed selection changes, so switching away preserves the previous hierarchy's memory while the new selection records its own. Requirements 2, 3, 4, and 5.
- Project the remembered identity as an optional field on the root's wire tab view. The client resolves it against the live entries, checking identity, hierarchy membership, visibility, and pane, and ignores stale values. Requirements 1, 2, 6, and 7.
- Keep the existing `setActiveTab` index RPC. The client sends the remembered descendant's full index when selecting an inactive hierarchy slot and the root's index when explicitly selecting the root, so no new wire method is needed. Requirements 2, 5, and 6.
- Extend the pure slot projection and displayed-entry helper in `web/src/center-panes.ts`: the active hierarchy slot uses the pane's current entry, and every other slot uses its remembered descendant when one resolves, otherwise its root. Use the same resolved entry for slot close targeting. Requirements 1, 3, 6, 7, and 8.

## Preserved behavior

1. Only root slots appear in the main strip while the exact selected descendant bodies render, with the displayed descendant's root slot highlighted. Keep `web/src/CenterActionArea.test.tsx` → “shows only root slots in both panes, labelled by the displayed descendants, while the exact selected descendant bodies render” passing.
2. Re-clicking the currently active slot that displays a descendant still opens the root's own body, and renaming the active relabelled slot still renames the displayed descendant. Keep `web/src/CenterActionArea.test.tsx` → “maps root slot select to the root, including re-clicking the highlighted root, and close and rename of the relabelled slot to the displayed child” passing.
3. Slot reorder and cross-pane drop still map through root entries to root indices. Keep `web/src/CenterActionArea.test.tsx` → “maps root slot reorder endpoints and a cross-pane drop through the root entries to full indices” passing.
4. A displayed entry whose root is absent from its pane highlights and relabels no slot while its body renders. Keep `web/src/CenterActionArea.test.tsx` → “highlights no slot when the displayed entry root is absent from its pane, while its body still renders” passing.
5. Cycling through root slots still shows each root's own body. Keep `src/tab/operations.test.ts` → “lands on the next root body when cycling forward from a displayed descendant” and “cycles a displayed descendant in a sole-hierarchy list to its own root body” passing.
6. Closing a displayed descendant still selects its nearest surviving ancestor, and closing a root uses the existing outside-subtree fallback. Keep `src/tab/operations.test.ts` → “replaces a displayed descendant in the active pane with its nearest surviving ancestor” passing.

## Assumptions

1. `src/tab/types.ts:295` defines `TabRuntime`, the server-only runtime record on each tab where new in-memory selection memory belongs.
2. `src/tab/selection-operations.ts:46` defines `repairSelections`, which runs after selection changes and receives the active tab and secondary tab label.
3. `src/tab/view.ts:154` builds `TabViewBase`, the one wire projection through which the client sees server-owned tab state.
4. `src/protocol/tab.ts:140` defines `TabViewBase` with `tabIdentity?: string`, already carrying the stable public identity needed to resolve a remembered member.
5. `web/src/center-panes.ts:29` defines `slotTabsInPane(entries, pane, current)`, the single pure projection for main-strip slot labels and colors.
6. `web/src/CenterActionArea.tsx:43` maps slot selection, rename, and close through root entries and `current`; it can resolve a remembered member through the same entries.

## Existing functionality

1. `src/tab/runtime.ts:15` defines `tabIncarnation` and `tabIdentityOf`, already providing stable identities without a new identity store.
2. `src/tab/hierarchy.ts:27` defines `rootTabOf`, already resolving any hierarchy member to its root.
3. `web/src/center-panes.ts:13` defines `rootEntryOf` and `rootEntriesInPane`, already resolving hierarchy membership and per-pane root slots.
4. `web/src/CenterActionArea.tsx:52` already sends `setActiveTab` with a full tab index, and `web/src/CenterActionArea.tsx:44` defines `slotTargetIndex` for slot actions.
5. `src/tab/operations.ts:36` defines `setActiveTab`, whose selection callback calls `repairSelections` before emitting the state broadcast.

## Implementation steps

1. Add the remembered-member state to the server. Add an optional `displayedDescendantIdentity` field to `TabRuntime` with an explanatory comment, and add a focused helper (for example in `src/tab/hierarchy.ts` or a new small `src/tab/displayed-descendant.ts` module) that records the current displayed selection: a descendant records its stable identity on its root, while the root itself clears it. Call it for the active tab and secondary tab label in `repairSelections` in `src/tab/selection-operations.ts`, and in `applyOpenResult` after selection is applied. Keep the existing close and split selection behavior intact. Add server tests for recording, preserving across a switch to another hierarchy, replacing with another descendant, clearing on explicit root selection, and clearing when a displayed child closes. Build with `$janissary/scripts/run.mjs check-diff`.
2. Project the remembered identity on the root's wire view. Add the optional `displayedDescendantIdentity` field to `TabViewBase` in `src/protocol/tab.ts` with a concise comment, and include it in `buildTabView` in `src/tab/view.ts` only when present on the tab's runtime. Add a view-projection test in `src/tab/view.test.ts` for the field's presence and absence. Build with `$janissary/scripts/run.mjs check-diff`.
3. Extend the client slot projection. In `web/src/center-panes.ts`, add a pure helper that resolves a root entry's displayed entry for a pane: the active hierarchy uses the pane's current entry, and another root uses its remembered descendant matched by `tabIdentity` within the same pane and hierarchy, falling back to the root. Make `slotTabsInPane` use that helper so remembered descendants supply label, title, dot color, busy state, and group color even while inactive, while the root's unread state and position stay. Extend `web/src/center-panes.test.ts` for inactive remembered descendants, grandchildren, stale or cross-pane identities, and the root-displayed override. Build with `$janissary/scripts/run.mjs check-diff`.
4. Wire slot selection and close targeting in `web/src/CenterActionArea.tsx`. Compute each slot's displayed entry with the helper. Selecting the active slot still sends the root index; selecting an inactive slot sends its resolved displayed entry's index, so a remembered descendant is restored and an ordinary root is selected as before. Close targeting uses the resolved displayed entry for every slot. Add tests in `web/src/CenterActionArea.test.tsx` for returning to an inactive slot with a remembered child, selecting an unrelated inactive root, closing an inactive remembered descendant, and ignoring a stale remembered identity. Build with `$janissary/scripts/run.mjs check-diff`.
5. Update the hierarchy paragraph in `product/specs/tabs.md` and the matching paragraph in `documentation/user-documentation/getting-started/tabs.md` to state that the slot remembers the member last displayed in it across switches to another tab, returns to that member when selected, and resets to the root when the root is chosen explicitly. Build with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Main center tab strip: an inactive hierarchy slot keeps the remembered descendant's visible name, dot color, busy blink, and group-colored border, matching the active-slot appearance. The hierarchy still occupies one slot at the root's position, and unread and highlight state rules are unchanged.
2. Main strip interactions: clicking an inactive remembered slot displays that descendant and restores its slot label; clicking the active slot that labels a descendant opens the root body and resets the label to the root; clicking an ordinary root slot is unchanged. The slot's close control targets the member named by the label, active or inactive. Double-click rename of the active relabelled slot remains on the displayed descendant.
3. Nested strip, tab navigator, keyboard cycling, and commands: explicit root navigation opens the root body and resets the slot memory. Navigating to a descendant records it as the hierarchy's displayed member. Focus handling is unchanged.

## Tests

1. `src/tab/operations.test.ts` or a new colocated helper test: selecting a child records its identity on its root; switching to another hierarchy's root preserves the first root's remembered identity; selecting a different child or grandchild replaces it; selecting the root clears it; closing the displayed child leaves the root cleared after repair; selecting a secondary-pane child records it on that hierarchy's root.
2. `src/tab/view.test.ts`: a root with a remembered descendant projects `displayedDescendantIdentity`; a root without one and a non-root hide the field.
3. `web/src/center-panes.test.ts`: `slotTabsInPane` labels and colors an inactive root slot from its remembered child and grandchild; a stale identity or one from another pane or hierarchy is ignored; a displayed root overrides any remembered member; existing active, other-pane, and absent-root cases pass unchanged.
4. `web/src/CenterActionArea.test.tsx`: clicking an inactive slot with a remembered child sends that child's full index while the slot shows the child's name; clicking an inactive ordinary root sends the root index; closing an inactive remembered slot calls close for the child; a stale remembered identity falls back to the root label and index; the existing active re-click to root, rename, reorder, and cross-pane drop tests pass unchanged.

## Out of scope

1. No new RPC, persistence across application restart, or change to tab identity generation.
2. No change to nested strip contents, sibling reorder, split placement, unread badge rules, or quit eligibility.
3. No change to how root slots are ordered or how other tab kinds render.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the affected server and web tests pass. Then, in a scratch instance with a root harness and a delegated child, click the child in the nested strip so the main-strip slot shows the child's name and the child body fills the pane. Click another tab in the strip and confirm the hierarchy slot still shows the child's name; click that slot and confirm the child body returns with its label still on the slot. Click the highlighted slot again or the nested strip's parent entry and confirm the root body returns and the slot shows the root's name. Failure looks like the slot reverting to the root name on switching away, the root body opening when returning to the slot, or a stale label remaining after closing the child.
