# Require a label double-click to open the parent from a child-labelled tab slot

**Complexity: 4/10** — ~18 added lines across 3 production files, 7 requirements, 5 test scenarios (p=4.94)

## Goal

When a center pane displays a nested harness member, its hierarchy's single main-strip slot is labelled by that member. Today, clicking that active slot once jumps back to the hierarchy root, so the child you are looking at disappears under a single stray click. The issue asks that showing the parent require a double-click on the tab label instead. This change keeps the displayed member on a single click and opens the root only on a label double-click, while leaving every other slot interaction as it is.

## Requirements

1. When a pane displays a nested member (a direct child or a deeper descendant) and the hierarchy's main-strip slot is labelled by that member, a single click on the slot keeps that member displayed; it never opens the root. Source: issue text, "double clicking the tab label should be required to cause the parent to be shown."
2. Double-clicking the label of that relabelled active slot opens the root's own body and resets the slot label to the root. Source: issue text, and `product/specs/tabs.md`, "selecting the root itself ... opens the root's own body and resets the slot to the root."
3. The label double-click in requirement 2 does not open the rename editor. Source: one gesture cannot both navigate and rename, and the issue names the double-click as the parent gesture.
4. Double-clicking the label of an active slot that is labelled by its root still opens the rename editor, pre-filled with that tab's full name, exactly as today. Source: `product/specs/tabs.md` § Tab display alias.
5. Single-clicking an inactive hierarchy slot still displays the member it remembers, and single-clicking an ordinary active root slot still selects that root. Source: existing slot rules in `product/specs/tabs.md`.
6. In a split center area the rule applies per pane: only the pane whose active slot is relabelled changes, and the other pane's slots keep their current behavior.
7. Close, rename-commit routing, reorder, and cross-pane drop mappings of a slot are unchanged: the slot's close control still closes the member it labels.

## Design decisions

- The relabelled active slot is exactly the pane's active root slot whose root entry is not the pane's displayed entry. `CenterActionArea` already computes both (`rootEntries[localActive]` and `current`), so no new state or wire field is needed. This follows requirements 1, 2, and 6.
- Single click keeps the existing `setActiveTab` RPC but always targets `slotTargetIndex(index)`, the entry the slot's label names. For the active relabelled slot that is the currently displayed member, so the click is a harmless re-selection instead of a jump to the root; for an active root slot it is the root itself, so nothing changes there. This follows requirements 1 and 5.
- The label double-click sends the same `setActiveTab` RPC with the active slot's root index. The server already owns root selection and the displayed-descendant reset, so the client adds no rule of its own. This follows requirements 2 and 7.
- `TabItem` already owns the label's `onDoubleClick` and its active-tab guard. Give it an optional `onOpenParent` callback that, when present, replaces `startEdit()` after those guards; `TabStrip` passes it only to the active item, and `CenterActionArea` supplies it only while the active slot is relabelled. This follows requirements 2, 3, 4, and 6, and keeps the rename path for every other tab untouched.

## Preserved behavior

1. Double-clicking the label of an active root-labelled tab still opens the rename editor and commits a rename for that tab. Representative tests: "double-clicking the active tab label shows an input pre-filled with the current display name" in `web/src/TabStrip.test.tsx` and "renames the root itself when the root is displayed" in `web/src/CenterActionArea.test.tsx`.
2. Double-clicking a tab that starts inactive still selects it without opening the rename editor, even when selection updates the active tab. Representative test: "double-clicking a tab that starts inactive selects it but does not start renaming, even when onSelect updates the active tab" in `web/src/TabStrip.test.tsx`.
3. Clicking an inactive hierarchy slot still displays its remembered child, and its close control still closes that child. Representative test: "restores the remembered child from an inactive hierarchy slot and closes that child from its slot" in `web/src/CenterActionArea.test.tsx`.
4. A relabelled active slot's close control still closes the displayed descendant, not the root. Representative test: "closes the displayed grandchild from its relabelled root slot" in `web/src/CenterActionArea.test.tsx`.
5. Slot reorder endpoints and cross-pane drops still map through root entries to full indices. Representative test: "maps root slot reorder endpoints and a cross-pane drop through the root entries to full indices" in `web/src/CenterActionArea.test.tsx`.
6. A displayed entry whose root is absent from its pane still highlights no slot while its body renders. Representative test: "highlights no slot when the displayed entry root is absent from its pane, while its body still renders" in `web/src/CenterActionArea.test.tsx`.

## Assumptions

1. `web/src/CenterActionArea.tsx:43` defines `const localActive = rootEntries.indexOf(rootEntryOf(current, entries));`, the slot index of the pane's displayed entry's root, which is `-1` when that root is not a slot in the pane.
2. `web/src/CenterActionArea.tsx:44` defines `slotTargetIndex`, which resolves a slot's action to the entry its label names: the pane's `current` entry for the active slot, and the remembered descendant or root for every other slot.
3. `web/src/TabItem.tsx:92` is the label's `onDoubleClick` handler, guarded by `if (!active || gestureStartedInactiveRef.current) return;` before `startEdit()`.
4. `web/src/TabStrip.tsx:36` passes `active={index === activeTab}` to each `TabItem`, so the strip can give the callback to the active item alone.

## Existing functionality

1. `slotTargetIndex` in `web/src/CenterActionArea.tsx:44` already resolves every slot to its labelled entry; select can reuse it instead of adding another mapping.
2. `slotDisplayedEntry` in `web/src/center-panes.ts:44` already resolves a slot's displayed entry, so comparing it with the slot's root entry identifies the relabelled active slot.
3. The `onDoubleClick` handler and its guards in `web/src/TabItem.tsx:92` already own the label gesture; the change adds one branch inside it rather than a second listener.
4. `setActiveTab` on the server (`src/tab/operations.ts:36`) already handles selecting any tab index and calls `repairSelections`, which records the displayed descendant; root selection already resets the slot.

## Implementation steps

1. In `web/src/TabItem.tsx`, add an optional `onOpenParent?: () => void` to `TabItemActions` and, inside the label's `onDoubleClick` after the existing guards, call it and return instead of `startEdit()` when it is supplied. In `web/src/TabStrip.tsx`, add the same optional property and pass it to the `TabItem` only when `index === activeTab`. Add `web/src/TabStrip.test.tsx` cases for the callback firing and for the rename editor staying closed, and for no rename editor on an inactive tab. Build with `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/CenterActionArea.tsx`, change the `onSelect` mapping to always send `slotTargetIndex(index)`, and compute whether the active slot's root differs from `current`; when it does, pass an `onOpenParent` that sends `setActiveTab` with the active root's full index. Update `web/src/CenterActionArea.test.tsx`: a single press on the relabelled active slot now sends the child's full index, a label double-click sends the root's full index and opens no rename input, and the existing root rename test keeps passing. Build with `$janissary/scripts/run.mjs check-diff`.
3. Update the hierarchy paragraph in `product/specs/tabs.md` so a single click on the active slot keeps its labelled member and the root opens on a label double-click, and qualify the rename paragraph for that one slot. Update the matching paragraphs in `documentation/user-documentation/getting-started/tabs.md`. Build with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Main center tab strip, per pane: the hierarchy slot keeps its current look (displayed member's name, dot color, busy blink, group-colored border). A single click on it no longer swaps the pane body to the root.
2. A double-click on that slot's label opens the root body and puts the root's name back on the slot, matching the nested strip's parent entry.
3. The rename editor no longer opens from a relabelled active slot; it still opens from an active slot labelled by its root. Renaming a displayed nested member stays available through `rename` typed in its tab.
4. No keyboard binding, nested-strip control, sidebar strip, or reporting strip changes.

## Tests

1. `web/src/TabStrip.test.tsx` — with `onOpenParent` supplied, double-clicking the active tab label calls it once and shows no textbox; without it, the existing rename tests pass unchanged; double-clicking an inactive tab calls neither.
2. `web/src/CenterActionArea.test.tsx` — on a pane displaying a child: a single press on the child-labelled active slot sends `setActiveTab` with the child's full index; a label double-click sends `setActiveTab` with the root's full index and opens no rename input. Keep the existing inactive remembered-child, close, reorder, cross-pane drop, absent-root, and root rename tests passing.
3. `web/src/center-panes.test.ts` and `web/src/harness/NestedHarnessStrip.test.tsx` need no new cases: the pure slot projection and the nested strip are unchanged, and their existing suites must pass.

## Out of scope

1. The nested harness strip's parent entry stays a single-click control; the issue names only the primary tab strip.
2. No server, protocol, or persisted-state change: `setActiveTab` and the remembered displayed descendant are reused as they are.
3. No change to inactive slot restore, close targeting, rename-commit routing, reorder, cross-pane drop, or split pane focus rules.
4. No change to sidebar or reporting strips, which never carry a displayed descendant's projected label.
5. The main-strip rename gesture for a displayed nested member is dropped in favor of the parent gesture; no alternate rename control is added.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the affected web tests pass. Then, in a scratch instance with a root harness and a delegated child, display the child from the nested strip: its name fills the main-strip slot. Click the slot once and confirm the child body stays. Double-click the slot label and confirm the root body returns with the root's name on the slot. Failure looks like the root opening on the single click, or the rename input appearing on the double-click.
