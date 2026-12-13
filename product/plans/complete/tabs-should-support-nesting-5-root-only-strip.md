# Show only hierarchy roots in the main strip

**Complexity: 5/10** — ~80 added lines across 3 files with 6 requirements and 17 scenarios (p=5.59)

## Goal

Each hierarchy occupies one slot in the main center strip, labeled by its root, while the pane keeps showing the exact selected body, including a nested descendant reached by search. Source plan: `./product/plans/complete/tabs-should-support-nesting.md`. This subplan depends on `tabs-should-support-nesting-1-hierarchy-and-local-parentage.md` for the projected identities and the server hierarchy queries, on `tabs-should-support-nesting-2-remote-parentage.md` so remote members arrive parented rather than as roots, and on `tabs-should-support-nesting-4-branch-placement.md` so a branch shares one pane and the root slot's cross-pane drop moves the branch. The root slot's close control uses the subtree close from `tabs-should-support-nesting-3-subtree-close-and-quit.md`. The in-body nested strip itself is `tabs-should-support-nesting-6-nested-strip-navigation.md`; until it lands, descendants remain reachable by search, and cycling selects root bodies only.

## Requirements

1. “Show only the root in the main strip.” Each hierarchy occupies one slot in each pane's main center strip, labeled by its root. A descendant that is not its hierarchy's root has no main-strip slot in any pane.
2. “Show only the root in the main strip,” the displayed-body arm. When search or navigator selection shows a descendant, that exact descendant body fills its root's pane and the root's slot is the highlighted slot in that pane.
3. “Open the root body.” Explicitly selecting a root slot always opens the root's own body, including re-clicking the highlighted root slot while a descendant is displayed, and including after visiting another hierarchy.
4. “Search finds children.” Ctrl+G and `nav` list and select any eligible descendant directly by its exact tab and show it in its root's pane. Eligibility is unchanged: every center-action tab is listed, parented or not.
5. “Cycling visits roots.” Shift+Left, Shift+Right, Cmd+Shift+[ / ], and `next` step once per main-strip slot in tab-array order, wrapping at the ends, and each landing shows the root body. Cycling starts from the displayed tab's root slot, so a displayed descendant cycles as its root. With a single root slot, cycling from a displayed descendant shows that root's body.
6. Add a regression test for “Each harness keeps its terminal state when switched away.” Switch between a parent and a child with distinct terminal instances and scrollback, then return to each and assert it has its original state.

## Design decisions

- Filter for rendering only. `entriesInPane`, `selectedIndexForPane`, and `currentEntryForPane` keep deciding the exact body each pane shows (Assumptions 1 and 2, Existing functionality 1 and 2); the root derivation is a further filter over the pane's entries used only for the strip's tabs and highlight. Nothing in body selection, focus, or mounted visibility resolves a root.
- Derive client roots from the projected identities `tabs-should-support-nesting-1-hierarchy-and-local-parentage.md` adds to `TabViewBase` (Assumption 12): walk parent identities from the displayed tab toward the root over the full entry list. An absent parent identity means the tab is a root. A parent identity with no matching entry ends the walk at the last resolvable tab, which is then the root. A repeated identity ends the walk defensively; the server already rejects cycles. Server cycling instead uses the live hierarchy queries from subplan 1 in `src/tab/hierarchy.ts`; client identities are display data and never authority server-side.
- Translate every strip callback through the root entries, because `TabStrip` reports rendered-slot indices (Existing functionality 3 and 4): select sends the root entry's full index as `setActiveTab`, close sends the root entry's index to the ordinary close path, rename sends the root entry's index, reorder sends both root entries' full indices in the existing numeric `reorderTabTo` form, and a cross-pane drop sends the root entry's index so subplan 4 moves the branch. Dragging a root slot reorders only that root record in the flat array; descendants keep their parent references and their relative sibling order.
- Highlight the root of the displayed body. If that root is not among the pane's root entries, no slot is highlighted and the exact body still shows. After subplan 4 a branch shares one pane, so the missing-root case is defensive only.
- Cycle on the server in `moveTabOp`: candidates are center-action roots in tab-array order, which is the main-strip slot order across panes. Start at the position of the active tab's root and step by direction with wrap. A sole candidate activates the root even when a descendant is displayed. When the active tab's root is not a candidate (for example a docked active tab), step cyclically from the active index to the next candidate in the direction, generalizing today's loop. No candidates is a no-op, as today. The window chords, the `moveTab` RPC, and the `next` command already converge on this operation (Assumptions 8 and 9), so no key handler or command changes.
- Leave the navigator untouched. `filterTabs` lists every center-action tab and `selectNavTab` activates the picked tab's exact index (Assumptions 10 and 11); the root-only strip must never filter the picker. Tests pin this instead of new production code.
- Leave mounted bodies and focus untouched. Bodies stay keyed by PTY id and shown by exact label (Assumptions 4 and 5, Existing functionality 6), and focus still follows the exact current tab, including its pending question (Assumption 14). Root resolution lives only in strip rendering and in the server's cycling candidate choice. If the Requirement 6 test fails, the fix belongs in the layer keying in `MountedViewLayers`, never in resolving roots in the focus or mount paths.
- Keep indicators per tab. A root slot shows the root tab's own busy dot, unread badge, and dirty mark, because `TabItem` reads the tab it is handed; aggregating descendant indicators onto the root slot is out of scope.
- Place the pure derivation beside the existing center-pane rules in `web/src/center-panes.ts` (30 lines today) and rewire `web/src/CenterActionArea.tsx` (108 lines) and `src/tab/navigation-commands.ts` (72 lines) in place. All three stay well under the 200-line limit, so no new module is expected. Web imports stay extensionless; the server import of the hierarchy module carries `.js` under NodeNext.

## Preserved behavior

1. The harness body follows its normal mounted, hidden and inert lifecycle. Showing a descendant by search makes exactly that body visible and active; every other mounted body, including its root, stays hidden, inert, and unfocused until its own normal switch. A hidden child must never take terminal focus. Keep `web/src/harness/HarnessTabLayer.test.tsx` → “keeps a background child hidden, inert, and unfocused until a normal tab switch focuses its terminal” passing. This entry is primarily owned here.
2. A pending human question takes precedence when its harness receives focus, whether the harness is reached by search as a descendant or by re-clicking its root slot. Switching to that harness must never send keyboard input to its terminal instead. Keep `web/src/useFocusOnTabSwitch.test.ts` → “focuses the question dialog Cancel button instead when the active tab has a pending question” passing. This entry is primarily owned here.
3. Named actions can target each individual harness. Nesting or display aliases must never redirect a literal label to another harness body, and navigator selection must land on the exact descendant picked. Keep `src/tab/lookup.test.ts` → “finds a tab by its exact label” passing. This entry is primarily owned by `tabs-should-support-nesting-1-hierarchy-and-local-parentage.md` and shared here for navigator and search selection by exact tab.

## Assumptions

1. `web/src/center-panes.ts:9` defines `entriesInPane`, filtering with ``centerPane(entry.tab) === pane``; this is the per-pane entry filter the root derivation extends for the strip only.
2. `web/src/CenterActionArea.tsx:45` renders each pane's `TabStrip` with `tabs={visibleEntries.map((entry) => entry.tab)}` at line 47 and `activeTab={localActive}` at line 48, and every callback at lines 49 to 63 indexes `visibleEntries`.
3. `web/src/shared/tab/visible-tabs.ts:16` defines `visibleTabs`, resolving the exact current tab with `state.tabs[state.activeTab]` and the exact secondary tab, independent of strip labels.
4. `web/src/MountedViewLayers.tsx:50` defines `MountedViewLayers`, which mounts every harness, editor, and plugin body and retains them across selection changes.
5. `web/src/MountedViewLayers.tsx:76` keys each harness layer with `key={t.harness.ptyId}`, so a harness body keeps its component instance and terminal state while hidden.
6. `web/src/shared/tab/MountedTabBody.tsx:27` sets `inert={!isVisible}` and hides non-visible bodies, the lifecycle every mounted harness body follows.
7. `src/tab/navigation-commands.ts:32` defines `moveTabOp`, whose loop at line 39 accepts the next tab satisfying `isCenterActionTab(tab)`.
8. `web/src/useWindowKeys.ts:95` sends `{ method: 'moveTab', params: { dir: tabSwitchDirection(e.key) } }` for every tab-switch chord, and `web/src/shared/terminal/window-chords.ts:7` defines `isTabSwitchChord` as Shift+Left/Right plus Cmd+Shift+[ / ].
9. `src/commands/next.ts:8` runs `managers.tab.moveTab(1)`, so the `next` command and the chords share the one server operation `src/tab/operations.ts:45` exposes as `moveTab`.
10. `web/src/pickers/tab-nav-match.ts:15` defines `filterTabs`, filtering only by `isCenterActionTab(tab)` at line 18, so parented center-action tabs are already eligible.
11. `web/src/pickers/useTabNav.ts:17` defines `selectNavTab`, sending `{ method: 'setActiveTab', params: { index } }` for the exact picked tab; `web/src/pickers/useTabNav.ts:12` builds `navTabs` from the full tab list through `filterTabs`.
12. `src/protocol/tab.ts:137` defines `TabViewBase`, the shared wire base subplan 1 extends with the display-only own-tab and parent identities this subplan's client derivation reads.
13. `web/src/TabItem.tsx:72` calls `onSelect(index)` on every press at line 75, including a press on the already-active item, so re-clicking the highlighted root slot while a descendant is shown still selects the root.
14. `web/src/App.tsx:186` invokes `useFocusOnTabSwitch(activeTab, currentRef, ...)`, handing focus to the exact current tab or its pending question.

## Existing functionality

1. `web/src/center-panes.ts:13` — `selectedIndexForPane` already decides which pane the focused tab belongs to and when the secondary selection shows, over exact tab indices.
2. `web/src/center-panes.ts:25` — `currentEntryForPane` already returns the exact entry matching the pane's selected index, falling back to the first visible entry in that pane; this fallback stays over the full pane entries, never the root subset.
3. `web/src/CenterActionArea.tsx:49` — strip select, close, rename, reorder, and cross-pane drop already translate rendered-slot indices through `visibleEntries[index].index`; the same translation point now reads the root entries.
4. `web/src/TabStrip.tsx:22` — `useTabReorder(tabs, onReorder, crossStripDrop)` already measures drags over the rendered slots, so handing it the root tabs needs no `TabStrip` change.
5. `src/tab/navigation-commands.ts:32` — `moveTabOp` is already the shared cycling loop behind the chords and `next`, stepped from the active tab through `src/tab/operations.ts:45`.
6. `web/src/MountedViewLayers.tsx:61` — the mounted layers already derive the shown bodies from exact labels through `visibleTabs`, with each harness layer keyed by `t.harness.ptyId` at line 76, so switching the displayed body between parent and child changes visibility only.
7. `web/src/useFocusOnTabSwitch.ts:23` — `useFocusOnTabSwitch` already focuses the exact current harness terminal, or its pending question's Cancel button at line 36, with no root resolution involved.
8. `web/src/pickers/tab-nav-match.ts:15` — `filterTabs` already returns every center-action tab with its full index, and `web/src/pickers/TabNavPicker.tsx:28` re-filters through the same function, so both picker surfaces list descendants unchanged.

## Implementation steps

1. Add the pure root derivation in `web/src/center-panes.ts` beside `entriesInPane`: `rootEntryOf`, which walks parent identities from one entry to its root entry over the full entry list under the walk rules in Design decisions, and `rootEntriesInPane`, which returns the pane's root entries in tab-array order. In `CenterActionArea.renderPane`, keep `current` from the full visible entries and `renderBody(current, ...)` unchanged; render the `TabStrip` from the root entries with `activeTab` at the displayed body's root position (or -1 when absent); and map select, close, rename, both reorder endpoints, and the cross-pane drop through the root entries to full indices. Verify with `$janissary/scripts/run.mjs check-diff`.
2. Rework `moveTabOp` in `src/tab/navigation-commands.ts` to cycle root slots: resolve the active tab's root and the candidate roots through the hierarchy queries from `tabs-should-support-nesting-1-hierarchy-and-local-parentage.md` over live parent references, step from the active root's position with wrap, activate the root body, and keep the sole-candidate, non-candidate-active, and no-candidate cases from Design decisions. Make no change to the window chords, the `next` command, or the navigator's list and pick path, which already converge on exact tabs. Verify with `$janissary/scripts/run.mjs check-diff`.
3. Add the Requirement 6 terminal-state regression test described under Tests, with no production change to the mounted layers, `visibleTabs`, or focus handling expected. If the test exposes a remount or lost state, fix the keying or visibility in `MountedViewLayers` itself. Verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Each pane's center strip shows one root-labeled slot per hierarchy in tab-array order, with the existing alias-aware label, status dot, and truncation from `TabItem`. A displayed descendant highlights its root's slot while its own body fills the pane.
2. Clicking any root slot opens that root's body. Re-clicking the highlighted root slot while a descendant of that hierarchy is displayed also opens the root body, because `TabItem` selects on every press.
3. The root slot's close button closes the root branch through the subtree close in `tabs-should-support-nesting-3-subtree-close-and-quit.md`; renaming acts on the root entry; dragging a root slot reorders it among root slots through the existing numeric reorder; dropping a root slot on the other pane's strip moves the branch under `tabs-should-support-nesting-4-branch-placement.md`.
4. No in-body nested strip appears in this subplan. Descendant bodies reached by search use their ordinary indicators, focus, and error handling unchanged, and a body whose root has no slot in its pane simply highlights no slot.
5. A root slot carries only the root tab's own busy, unread, and dirty marks. There is no aggregate descendant indicator at root level in this subplan.

## Tests

- New colocated `web/src/center-panes.test.ts` for the pure derivation (Requirements 1 and 2): a grandchild resolves to its root; a tab with no parent identity is its own root; a parent identity matching no entry ends the walk at the last resolvable tab; root entries keep tab-array order per pane with descendants and an unrelated shell interleaved, separately for the right pane.
- `web/src/CenterActionArea.test.tsx` (Requirements 1 to 3): root-only labels in both panes of a split while the exact selected bodies render; a displayed descendant renders as the pane body with its root slot active; clicking a root slot, including re-clicking the highlighted slot while its descendant is displayed, sends `setActiveTab` with the root's full index; close and rename send the root's index; reorder endpoints and a cross-pane drop resolve through the root entries to full indices; and a displayed entry whose root is absent from the pane highlights no slot while its body still renders.
- `src/tab/operations.test.ts` through the `moveTab` port operation (Requirement 5): forward from a displayed descendant lands on the next root body; backward from the first root wraps to the last root; a descendant in a sole-hierarchy list cycles to its own root body; an active docked tab with no root among the candidates steps to the next root in the direction; and a list with no center-action roots is a no-op.
- `web/src/pickers/tab-nav-match.test.ts` and `web/src/pickers/useTabNav.test.ts` (Requirement 4): a parented descendant appears in `navTabs` by label match and by its tab number, and picking it sends `setActiveTab` with its exact index.
- `web/src/MountedViewLayers.test.tsx` (Requirement 6): extend the mocked `HarnessTab` in that file, following its existing per-editor mount-counter pattern, to count mounts per PTY id and retain a per-instance marker standing in for scrollback. Render a parent and a child with distinct PTY ids, switch the current tab parent to child to parent, and assert each mounted exactly once as a distinct instance with its marker intact on return, while the non-current body stays hidden and inert. The pre-change behavior this pins is keying by PTY id with visibility by exact label; an unmounted or cross-attached terminal fails it.
- The preserved-behavior tests named above keep passing.

## Out of scope

- The in-body parent-and-children strip, which is `tabs-should-support-nesting-6-nested-strip-navigation.md`.
- Sibling reorder by drag, keyboard, or `tab move`, which are `tabs-should-support-nesting-7-sibling-reorder-rpc.md` and `tabs-should-support-nesting-8-sibling-reorder-interactions.md`; the existing Ctrl+Left/Right flat reorder is unchanged here.
- Ancestor paths in search results and any root-level aggregate of descendant busy, unread, or dirty indicators.
- Subtree close and quit semantics (`tabs-should-support-nesting-3-subtree-close-and-quit.md`) and branch placement (`tabs-should-support-nesting-4-branch-placement.md`), which this subplan consumes through the root slot's existing callbacks.
- Spec and help updates, which are `tabs-should-support-nesting-9-specs-and-help.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch app, open a root harness that launches two children and keep a separate shell open: confirm the main strip shows only the root and the shell, use Ctrl+G to select a child directly in the same pane with the root slot highlighted, re-click the root slot and confirm the root body returns with its terminal state intact, press Shift+Right from the child and confirm it lands on the next root slot rather than the child's sibling, and select the child again with `nav <child>` to confirm the exact descendant shows. Repeat the descendant-selection check with the hierarchy in the right pane of a split and confirm the right pane's root slot is the highlighted one.
