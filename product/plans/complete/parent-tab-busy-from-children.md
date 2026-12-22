# Blink a parent tab's busy dot while a nested descendant is busy

**Complexity: 5/10** — 10 requirements, 15 test scenarios, ~35 added lines across 2 files (p=5.57)

## Goal

The issue reads: "when a child tab is busy working with a flashing dot, the parent tab should also should have a busy working flashing dot." A delegated child harness nests under its caller and is usually out of sight, so a caller that sits idle while its child works looks finished. Rolling a nested descendant's busy state up into its ancestors' dots, on the main-strip slot and on the nested harness strip, shows that the hierarchy is still working without opening each member.

## Requirements

1. A main-strip slot labelled by a hierarchy root blinks while the root is idle and any nested descendant of the root is busy ("the parent tab should also should have a busy working flashing dot").
2. The rollup is transitive: a busy grandchild lights its grandparent's dot as well as its parent's ("when a child tab is busy working").
3. A main-strip slot labelled by a remembered or displayed nested member blinks while that member or any of its own nested descendants is busy.
4. A nested-strip parent entry blinks while that parent is idle and one of its other descendants, or the displayed tab itself, is busy.
5. A nested-strip child entry blinks while that child is idle and one of its own descendants is busy.
6. A tab whose own state is busy keeps blinking whatever its descendants are doing.
7. A busy tab never lights a tab that is not its ancestor: siblings, unrelated tabs, and a member's own ancestors' other branches stay as they are when the slot is labelled by that member ("shows an idle displayed child as idle on a busy root slot" continues to hold).
8. Once no tab in the branch is busy, the dot stops blinking.
9. Only center-strip tabs count: a hidden or docked descendant neither lights its ancestors nor relays a busy descendant of its own, matching how the slot and nested strip already build the hierarchy.
10. A cyclic or dangling parent identity never hangs the walk or lights an unrelated tab.

## Design decisions

- Derive the rollup on the client, in the two pure modules that already project the hierarchy for display (`web/src/center-panes.ts` and `web/src/harness/nested-strip-entries.ts`). Both already decide the slot's and entries' `busy` from the shared `TabView` list, and every busy change reaches the client as either a full snapshot or a single-tab update. A server-side `descendantBusy` field would need every single-tab update of a child (each transcript write) to rebuild and resend each ancestor's whole view, which [Architecture principles](../../../ai/guidelines/architecture-principles.md) §8 warns against. The tab's own `busy` on the wire stays the server's authoritative per-tab fact; only the hierarchy display combines it (see Assumption 3).
- Put the walk in one pure helper, `busyWithDescendants(tab, tabs)`, in a new shared module `web/src/shared/tab/hierarchy-busy.ts`, because two features consume it (React code organization §2). It returns `tab.busy` or whether any tab reachable through `parentIdentity` links down from `tab.tabIdentity` is busy, guarding against cycles with a visited set of identities.
- The slot computes the rollup over the pane's center entries (`entries`), the same list `rootEntryOf` walks (Assumption 4). The nested strip computes it over tabs that are neither hidden nor docked, the same exclusion `isEligible` applies (Assumption 5), but without excluding the displayed tab, so the displayed tab's own busy state lights its parent entry.
- A root slot whose rollup equals its own `busy` keeps returning the root's tab object unchanged, so the existing identity behavior of an undecorated slot is preserved; only a root lit by a descendant is copied with `busy: true`.

## Preserved behavior

1. A displayed child supplies the slot's name, dot color, group color, and own busy blink, and the root keeps supplying the unread badge; regression: the slot reverting to the root's colors or losing the child's busy. Test: `web/src/center-panes.test.ts` "shows the displayed child name and colors on its root slot while keeping the root unread state".
2. An idle displayed child on a busy root shows idle; regression: the root's busy leaking down into a member-labelled slot. Test: `web/src/center-panes.test.ts` "shows an idle displayed child as idle on a busy root slot".
3. A shell slot with no hierarchy is passed through unchanged; regression: unrelated slots being copied or relit. Test: `web/src/center-panes.test.ts` "shows the displayed child name and colors on its root slot while keeping the root unread state" (`expect(slots[1]).toBe(entries[3].tab)`).
4. A nested-strip child entry carries its own busy, unread, and colors; regression: entry fields dropped or recomputed wrongly. Test: `web/src/harness/nested-strip-entries.test.ts` asserting the `child:d` entry with `busy: true, hasUnread: true`.

## Assumptions

1. The slot's busy comes from the displayed member: `web/src/center-panes.ts:61` `busy: displayed.tab.busy,`.
2. Nested strip entries copy each tab's own busy: `web/src/harness/nested-strip-entries.ts:39` `busy: tab.busy,`.
3. Single-tab updates send only the named tab's view: `src/controller/events.ts:17` `const view = tab === undefined ? undefined : tabView?.(tab);`.
4. The slot hierarchy walks the center action entries: `web/src/center-panes.ts:14` `export function rootEntryOf(entry: TabEntry, entries: TabEntry[]): TabEntry`, fed by `web/src/useTabEntries.ts:23` `.filter((e) => isCenterActionTab(e.tab))`.
5. The nested strip excludes hidden and docked tabs: `web/src/harness/nested-strip-entries.ts:46` `return !tab.hidden && !tab.dock && tab.label !== displayedLabel;`.
6. Children link to parents through `parentIdentity` matching the parent's `tabIdentity`: `web/src/harness/nested-strip-entries.ts:63` `tab.parentIdentity === displayed.tabIdentity`.

## Existing functionality

1. `rootEntryOf` at `web/src/center-panes.ts:14` already walks `parentIdentity` upward with a `seen` set; the new helper walks the same links downward with the same cycle guard.
2. `projectSlotTab` at `web/src/center-panes.ts:53` builds the slot's `TabView`; it is the single place the slot's busy is chosen.
3. `toEntry` at `web/src/harness/nested-strip-entries.ts:30` builds each nested strip entry; it is the single place an entry's busy is chosen.
4. `web/src/shared/tab/` holds framework-free tab helpers shared by features, such as `tab-name.ts`.

## Implementation steps

1. Add `web/src/shared/tab/hierarchy-busy.ts` exporting `busyWithDescendants(tab: TabView, tabs: readonly TabView[]): boolean`, plus its colocated test `web/src/shared/tab/hierarchy-busy.test.ts`. Build: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/center-panes.ts`, have `slotTabsInPane` and `projectSlotTab` take the slot's busy from `busyWithDescendants(displayed.tab, entries.map((entry) => entry.tab))`, returning the root tab unchanged when its rollup equals its own busy. Update the existing "keeps the root slot tab unchanged while the root itself is displayed" test so its fixture has no busy descendant, and add the new slot scenarios. Build: `$janissary/scripts/run.mjs check-diff`.
3. In `web/src/harness/nested-strip-entries.ts`, pass the hidden/docked-filtered tab list into `toEntry` and take each entry's busy from `busyWithDescendants`. Add the nested strip scenarios. Build: `$janissary/scripts/run.mjs check-diff`.
4. Update `product/specs/tabs.md` so the main-strip slot paragraph and the nested strip description say a dot also blinks while a nested descendant is busy.

Example: root `R` idle with delegated child `C` working. Before, the main strip shows `● R` steady; after, `R`'s dot blinks until `C` settles. With `C` displayed in the slot and its child `G` working, the slot (labelled `C`) blinks, and `C`'s nested strip shows the `R` parent entry blinking too.

## UI design

1. Main-strip slot dot (`TabItem`, `.dot.busy`): unchanged markup and animation; the `busy` class now also applies while the labelled tab has a busy nested descendant.
2. Nested harness strip entry dot (`NestedHarnessStrip`, `.dot.busy`): same rule for parent and child entries. Sibling entries follow the same rule for their own descendants.

No new controls, keys, or styles.

## Tests

- `web/src/shared/tab/hierarchy-busy.test.ts`: own busy returns true (R6); idle tab with busy child (R1); busy grandchild through an idle child (R2); busy sibling or unrelated tab does not light (R7); all idle returns false (R8); a tab without `tabIdentity` returns its own busy; a parent-identity cycle terminates and returns false when idle (R10).
- `web/src/center-panes.test.ts`: root-labelled slot blinks for a busy child while the root is idle (R1); root-labelled slot blinks for a busy grandchild (R2); member-labelled slot blinks for the member's busy child (R3); existing idle-child-on-busy-root case still holds (R7); a root whose only busy descendant is absent from the entries stays idle (R9).
- `web/src/harness/nested-strip-entries.test.ts`: parent entry blinks while the displayed tab is busy (R4); child entry blinks for its busy grandchild (R5); a docked busy grandchild does not light the child entry (R9).

## Out of scope

- The tab navigator, sidebar, launcher, and any other surface that shows a tab's busy state keep showing the tab's own state.
- The unread badge does not roll up.
- The server-side `busy` value on `TabView` and every server consumer of it (launcher summaries, activity tiers) are unchanged.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manually, in a scratch instance, launch a harness tab, have it delegate a background child harness, and switch to another root tab: the caller's main-strip slot dot should blink while the child works and stop once the child returns to its prompt. A steady dot on the caller while the child is visibly working shows the fix is missing.
