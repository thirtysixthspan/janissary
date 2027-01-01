# Resolve each center strip slot once
**Complexity: 4/10** — ~25 added lines, 2 existing files, 25 scenarios (p=5.12)

## Goal

Use one displayed entry for the slot's label and actions so the close control always targets the branch the user sees.

## Requirements

1. “Pairs each root” keeps the root, displayed entry and projected view together in strip order.
2. “Resolve the current root once” uses the current member over a remembered one for the active slot.
3. “Reuse the center tab list” computes busy state from the same entries across the pane.
4. “Add a rename case for a remembered child” checks that double-clicking an inactive remembered child selects it without starting a rename.

## Design decisions

- Return slots from `slotsInPane` with an active flag and the full entries. Use the displayed index for actions on the label and the root index for moving the branch.
- Keep the existing body selection and stale identity checks. An absent root leaves the active index at −1.

## Preserved behavior

1. “restores the remembered child from an inactive hierarchy slot and closes that child from its slot” in `web/src/CenterActionArea.test.tsx` protects selection and close.
2. “keeps the displayed child on a single press of its relabelled slot and opens the root on a label double-click” protects parent navigation.
3. “renames the root itself when the root is displayed” protects rename.
4. “maps root slot reorder endpoints and a cross-pane drop through the root entries to full indices” protects both drag paths.
5. “highlights no slot when the displayed entry root is absent from its pane, while its body still renders” protects split selection.
6. “ignores a stale remembered identity or one outside the hierarchy or pane” in `web/src/center-panes.test.ts` protects fallback.
7. “shows the displayed child name and colors on its root slot while keeping the root unread state” protects the view.
8. “keeps a root slot idle when its only busy child is not a center entry” protects busy scope.
9. “terminates on a parent identity cycle” in `web/src/shared/tab/hierarchy-busy.test.ts` protects the busy walk.

## Assumptions

1. `web/src/CenterActionArea.tsx:42` uses “rootEntriesInPane” for root order. Each root has one slot.
2. `web/src/TabItem.tsx:96` uses “onOpenParent” to open a root instead of editing a child.

## Existing functionality

1. `web/src/center-panes.ts:30` provides “rememberedDescendantEntry” for inactive slots.
2. `web/src/center-panes.ts:54` provides “projectSlotTab” for colors, aliases and busy state.

## Implementation steps

1. Replace `slotDisplayedEntry` and `slotTabsInPane` in `web/src/center-panes.ts` with `slotsInPane`. Use the new projection in `web/src/CenterActionArea.tsx` and adapt `web/src/center-panes.test.ts` in the same step. Check with `$janissary/scripts/run.mjs check-diff`.
2. Add the remembered child gesture test in `web/src/CenterActionArea.test.tsx`. Check with `$janissary/scripts/run.mjs check-diff`.
3. Clarify slot actions in `product/specs/tabs.md`. Check with `$janissary/scripts/run.mjs check-diff`.

## Tests

Use `web/src/center-panes.test.ts` for the projected pairs, active member and busy scope (1–3). Use `web/src/CenterActionArea.test.tsx` for the double-click (4) and the existing interaction cases. Run `web/src/shared/tab/hierarchy-busy.test.ts` for traversal.

## Out of scope

Changes to hierarchy membership, the wire contract and nested strips.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Inspect the left pane with a root at index 0, its remembered child at 1 and an active shell at 2. The first slot should show the child with target index 1 and root index 0. A root label or a target of 0 would indicate a regression.
