# Show a displayed nested member's dot and border colors on its root slot

**Complexity: 3/10** — ~4 added lines in 1 file, driven by 7 requirements and 8 test scenarios (p=4.50)

## Goal

While a nested harness member is displayed, its hierarchy's main-strip slot already shows that member's label, but the slot keeps the root's dot color, busy blink, and group-colored border. The strip then shows one tab's name beside another tab's colors, so the colors no longer identify what is on screen. The issue asks for the slot's dot and colored border to follow the displayed member, matching the member's own colored left body border. The change is client-only: the slot projection in the center strip borrows the member's colors along with its label.

## Requirements

1. While a nested member is displayed, its root's main-strip slot draws the dot in the member's dot color. Source: "the color of the dot should change to the color of the child's dot."
2. While a nested member is displayed, its root's slot blinks its dot when the member is busy and holds a steady dot when the member is idle, regardless of the root's busy state, so the dot reflects the member whose color it shows. Source: the dot requirement above together with the spec's rule that a busy tab's dot blinks.
3. While a nested member is displayed, its root's slot draws its colored border in the member's group color. Source: "The colored border on the left side of the tab should also change."
4. While a nested member is displayed and focused, the displayed body's colored left border uses the member's dot color, not the root's. Source: "The colored border on the left side of the tab should also change."
5. A grandchild displayed in the slot supplies the colors the same way a direct child does. Source: the existing rule that any displayed nested member labels the slot.
6. While the root itself is displayed, the slot shows the root's own dot color, busy state, and group color unchanged. Source: "selecting the root again opens the root's own body" in `product/specs/tabs.md`.
7. Slots for other hierarchies and tabs in the same pane, and every slot in the other pane, keep their own colors. Source: the issue names only the slot whose label is replaced.

## Design decisions

- Extend `slotTabsInPane` in `web/src/center-panes.ts` so the relabelled root slot also takes the displayed member's `dotColor`, `busy`, and `groupColor`. This keeps one projection point for "the slot speaks for the displayed member" (see Assumption 1).
- Leave `hasUnread` on the root, because the relabelled slot is always the pane's highlighted slot and `TabItem` never shows the unread badge on the active tab (see Assumption 3).
- Leave `TabItem`, `MountedTabBody`, and the server untouched. `TabItem` already paints the dot and border from the tab it receives, and the displayed member's own mounted body already draws the left border in its own dot color (see Assumptions 2 and 4). Requirement 4 is pinned with a new test rather than changed code.
- Read "the colored border on the left side of the tab" as both the slot's group-colored strip border and the body's left border, since the issue asks the tab's colored edge to match the child and both surfaces draw it.

## Preserved behavior

1. The relabelled slot shows the displayed member's label and alias while the root's other state is kept. Regression: the slot loses the member's name or alias. Test: `slotTabsInPane › shows the displayed child display alias on its root slot` in `web/src/center-panes.test.ts`.
2. The root slot is the root's own unmodified tab while the root is displayed. Regression: the root slot is replaced by a copy carrying another tab's fields. Test: `slotTabsInPane › keeps the root slot tab unchanged while the root itself is displayed` in `web/src/center-panes.test.ts`.
3. The other pane's slots are untouched by a displayed descendant in this pane. Regression: a right-pane slot picks up the left member's fields. Test: `slotTabsInPane › leaves the other pane slots unchanged for a displayed left descendant` in `web/src/center-panes.test.ts`.
4. Switching between a parent and a child shows exactly the selected body and keeps each terminal mounted once. Regression: both bodies visible, or a remount. Test: `MountedViewLayers › keeps each harness terminal mounted exactly once with its marker intact when switching parent to child and back` in `web/src/MountedViewLayers.test.tsx`.
5. Close and rename of the relabelled slot still target the displayed child, and selecting the slot selects the root. Regression: slot actions hit the wrong tab. Test: `CenterActionArea › maps root slot select to the root, including re-clicking the highlighted root, and close and rename of the relabelled slot to the displayed child` in `web/src/CenterActionArea.test.tsx`.

## Assumptions

1. `web/src/center-panes.ts:31` builds the relabelled slot as `{ ...entry.tab, label: current.tab.label, title: current.tab.title }`, so every other field, including `dotColor`, `busy`, and `groupColor`, comes from the root.
2. `web/src/TabItem.tsx:63` and `web/src/TabItem.tsx:79` draw the border from `tab.groupColor` and the dot from `tab.dotColor` with `tab.busy`, using the tab object handed to it by `TabStrip`.
3. `web/src/TabItem.tsx:100` renders the unread badge only for `tab.hasUnread && !active`, and `web/src/CenterActionArea.tsx:43` marks the root slot of the displayed entry as `localActive`.
4. `web/src/shared/tab/MountedTabBody.tsx:29` sets `borderLeft: tabBodyBorder(tab.dotColor, isActive)` per mounted tab, and `web/src/harness/HarnessTabLayer.tsx:52` mounts each harness tab's own body, so a displayed child's body draws the child's dot color.
5. `web/src/center-panes.test.ts:98` currently asserts `expect(slots[0].dotColor).toBe('#root-dot')`, pinning the old behavior that this change reverses.

## Existing functionality

1. `slotTabsInPane` at `web/src/center-panes.ts:29` is the single place the relabelled slot is built; extend it.
2. `tabBodyBorder` at `web/src/shared/tab/body-border.ts:1` already gives the focused body its dot-colored left border; reuse unchanged.
3. The `makeHarnessTab` fixture at `web/src/MountedViewLayers.test.tsx:102` and the parent/child test at `web/src/MountedViewLayers.test.tsx:304` give a ready setup for the left-border test.

## Implementation steps

1. In `web/src/center-panes.ts`, extend `slotTabsInPane` so the relabelled root slot also copies `dotColor`, `busy`, and `groupColor` from the displayed member, keeping the root's tab object returned unchanged when the root itself is displayed. Update the existing `web/src/center-panes.test.ts` test that asserted the root dot color to assert the member's colors instead, and add the new cases from Tests. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the strip and body rendering tests in `web/src/CenterActionArea.test.tsx` and `web/src/MountedViewLayers.test.tsx`. Build: `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/tabs.md` and `documentation/user-documentation/getting-started/tabs.md` where they describe the slot labelled by a displayed nested member. Build: `$janissary/scripts/run.mjs check-diff`.

Example: root `lead` has red dot, child `worker` has teal dot. Selecting `worker` in the nested strip changes the main-strip slot from `● lead` (red) to `● worker` (teal), with `worker`'s group color across the top, and the body's left edge teal. Selecting `lead` again turns the slot back to red `● lead`.

## UI design

1. Main tab strip root slot: no layout change. The dot, busy blink, and top border of the relabelled slot take the displayed member's dot color, busy state, and group color; window-unfocused dimming of the border applies as before.
2. Harness body: no change. The focused displayed member's body keeps its own dot-colored left border.

## Tests

- `web/src/center-panes.test.ts`
  - Displayed child: root slot carries the child's `dotColor`, `busy`, and `groupColor`, and keeps the root's `hasUnread` (Requirements 1–3).
  - Displayed grandchild: root slot carries the grandchild's colors (Requirement 5).
  - Root displayed: slot is the root's own tab, so its colors are the root's (Requirement 6, also Preserved behavior 2).
  - Other slots in the pane and the other pane keep their own colors (Requirement 7).
  - Busy child with idle root, and idle child with busy root: the slot's busy state follows the child (Requirement 2).
- `web/src/CenterActionArea.test.tsx`
  - Rendered strip: with a child displayed, the relabelled slot's `.dot` color is the child's dot color and its top border color is the child's group color, while the unrelated slot keeps its own (Requirements 1, 3, 7).
- `web/src/MountedViewLayers.test.tsx`
  - Parent and child harness tabs with different dot colors: with the child current, the visible body's left border is `4px solid <child dot color>` (Requirement 4).

## Out of scope

- The nested harness strip inside the body, whose entries already show each entry's own colors.
- Server-side tab state, group membership, and dot color assignment.
- The unread badge on the relabelled slot.
- Sidebars, the launcher, and the tab navigator.

## Verification

- `$janissary/scripts/run.mjs check-diff`.
- Manual: launch a harness that delegates a background child, so the child nests under it. Give the child a different dot with `tab color <child> #00aaaa`. Select the child from the nested strip: the main-strip slot reads the child's name with a teal dot, and the body's left edge is teal. Select the parent from the nested strip: the slot reads the parent's name with the parent's dot color again. Failure looks like the child's name beside the parent's dot color.
