# Tabs should support nesting

**Complexity: 7/10** — About 400 added lines across 30 existing production files, with 25 behaviors spanning delegation, close, pane selection, and navigation (p=8.07).

## Goal

Show MCP-delegated harnesses inside their caller’s tab so people can switch between parent and child sessions without filling the main strip. A main-strip root represents one hierarchy, and every member keeps its own terminal and run lifecycle.

## Requirements

1. “Local and remote MCP launches.” A local or remote harness launched through the MCP `harness` tool nests under its immediate launching harness when that harness has an identifiable live tab.
2. “A delegated child can launch its own nested child.” Any nested harness can host its own children through the same MCP launch path.
3. “Show only the root in the main strip.” Each hierarchy occupies one slot in the main center strip, labeled by its root. Selecting a nested label changes the displayed harness body in that same pane.
4. “Open the root body.” Explicitly selecting a root in the main strip always opens its own body, including after visiting another hierarchy.
5. “Parent and direct children.” The in-body strip contains the immediate parent first when one exists, followed by the displayed tab's direct children. For A → B → C, the strip in B shows A and C. The strip in C shows B.
6. “Close the subtree.” Closing any harness tab also closes all its descendants. Siblings outside that subtree stay open.
7. “Show the nearest surviving parent.” When a close removes the displayed descendant, its pane shows the nearest surviving ancestor. Closing the root uses the existing fallback outside that subtree.
8. “Move the hierarchy together.” A pane or group placement request for any member moves the root and its descendants together. If a descendant is displayed, the move keeps that descendant selected.
9. “Search finds children.” Ctrl+G and `nav` can select any eligible descendant directly and show it in its root's pane.
10. “Cycling visits roots.” Shift+Left, Shift+Right, and `next` visit each main-strip slot once and show the root body on selection.
11. Add a regression test for “Each harness keeps its terminal state when switched away.” Switch between a parent and a child with distinct terminal instances and scrollback, then return to each and assert it has its original state.
12. “Reorder children inside their strip.” Drag a direct child to a different position among its siblings in the displayed parent's nested strip.
13. “Show it independently and nest when its caller is verified.” A live projected remote child with no identifiable caller keeps its own slot in the remote launch tab’s group. When its verified immediate caller becomes available in the same remote session, nest the existing child tab under that caller without creating a second tab.
14. “Existing display names.” Each nested entry shows the harness's display alias when present, otherwise its ordinary label. Its display name does not change its routing label.
15. “Ctrl+Left and Ctrl+Right move a focused child among siblings.” Both keyboard and pointer reordering stay within the live siblings. The parent stays first. Cancelling a drag, dropping against a stale target, or moving past the first or last sibling leaves the order as it was.
16. Keep a visible parent’s children in creation order until they are reordered. Any new child appends to its sibling list. Moving or closing a branch preserves the relative order of surviving siblings.
17. Closing the last user tab or branch that qualifies for quit uses the existing confirmation on a user action, even when the disappearing root has open descendants. Cancelling the confirmation leaves the entire branch and its runs open.
18. “Move the child among its siblings.” `tab move <child> <position>` uses the existing 1-based syntax within the direct sibling list. A position beyond the list moves the child last. The root's main-strip position stays the same.
19. “The parent harness stays visible.” When a displayed independent remote child becomes nested across panes, show its immediate parent in the destination pane. The vacated pane uses the existing selection and split-collapse rules. Attaching a background child leaves the displayed harnesses in place.

## Design decisions

- Keep one optional stable parent reference on each record. The existing ordered tab array determines sibling order. Use a scan for individual strip queries. If profiling shows repeated ancestry walks are costly for large tab sets, build a temporary lookup from the array for the relevant projection or close. [React state structure](https://react.dev/learn/choosing-the-state-structure#avoid-deeply-nested-state) · [Redux normalized state](https://redux.js.org/usage/structuring-reducers/normalizing-state-shape/) · [PostgreSQL self-referential keys](https://www.postgresql.org/docs/18/ddl-constraints.html#DDL-CONSTRAINTS-FK)
- Project navigation within the pane while preserving the keyed mounted bodies used for harness sessions. Keep terminal state with each harness body when switching between parent and child. [React state preservation](https://react.dev/learn/preserving-and-resetting-state#preserving-state-for-removed-components) · [MUI mounted panels](https://mui.com/material-ui/react-tabs/#keep-panels-always-mounted) · [Tale UI mounted panels](https://ui.tale.dev/docs/components/tabs-and-navigation#preserve-panel-state-intentionally)
- “Extend the existing tab close operation.” Resolve membership and the surviving selection in the tab manager. Reuse ordinary release and delegated cancellation for each member. Claim the affected identities before triggering cleanup so reentrant callbacks cannot remove or release them twice.
- “Extend reorderTabTo with a sibling form.” Extend the existing authenticated RPC with a sibling reorder request carrying stable identities for the parent, source child, and target sibling. Validate that both children still belong to the named live parent before moving either. Keep the main-strip index form.
- “Add nested controls and reuse shared styling.” Use a distinct navigation group with sibling native buttons for opening and closing. Keep the existing main-strip interaction and share its visual styles, label helpers, and drag mechanics where applicable. Use button names and panel focus for navigation because the strip's destinations do not include the displayed tab. [W3C tabs pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/) · [MDN tab role](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/tab_role) · [Inclusive Components tabbed interfaces](https://inclusive-components.design/tabbed-interfaces/)

## Preserved behavior

1. A delegated launch stays in the background. Adding a nested child must never change the displayed harness or take keyboard focus. Keep `src/harness/tab-spawn.test.ts` → “reports the tab and PTY without focusing it, keeping every delegated flag on” passing.
2. Delegated run links and terminal results remain readable after child close. Closing the tab must never discard the retained terminal snapshot. Keep `src/harness/delegation/run.test.ts` → “keeps the terminal snapshot and run link readable after the child tab closes” passing.
3. Cancellation cleans up a workspace that finishes provisioning late. A cancelled launch must never keep the clone or create a tab afterward. Keep `src/harness/delegation/run.test.ts` → “releases a workspace that becomes ready after cancellation and creates no tab” passing.
4. Remote reconnect reconciles the live child inventory. A replay must never open a duplicate tab for the same run. Keep `src/remote/attach.test.ts` → “reconciles the projected child set after a reconnect without duplicates” passing.
5. The harness body follows its normal mounted, hidden and inert lifecycle. A hidden child must never take terminal focus. Keep `web/src/harness/HarnessTabLayer.test.tsx` → “keeps a background child hidden, inert, and unfocused until a normal tab switch focuses its terminal” passing.
6. Named actions can target each individual harness. Nesting or display aliases must never redirect a literal label to another harness body. Keep `src/tab/lookup.test.ts` → “finds a tab by its exact label” passing.
7. Closing an ordinary tab in a surviving split returns focus within its pane. The close must never jump to the other pane when a same-pane replacement exists. Keep `src/tab/operations.test.ts` → “hands focus back into the pane the closed tab was in when the split survives” passing.
8. The user still gets the last-tab quit confirmation. A user close must never bypass the confirmation when it removes the last tab that counts for quit. Keep `web/src/App.test.tsx` → “offers the quit confirm instead of closing the only tab” passing.
9. Unread dwell follows the displayed harness. Promoting a replacement must never immediately clear its badge. Keep `src/tab/operations.test.ts` → “defers the badge of the tab a close promotes to active” passing.
10. Busy state follows each running harness. Rendering the nested entry must never make its busy dot steady while the tab reports busy. Keep `web/src/TabStrip.test.tsx` → “applies busy class to the dot when tab is busy” passing.
11. A pending human question takes precedence when its harness receives focus. Switching to that harness must never send keyboard input to its terminal instead. Keep `web/src/useFocusOnTabSwitch.test.ts` → “focuses the question dialog Cancel button instead when the active tab has a pending question” passing.

## Assumptions

1. `src/tab/runtime.ts:15` defines `tabIncarnation`, the identity of a live tab instance.
2. `src/harness/delegation/local-launch.ts:59` defines `LocalLaunch`, the local delegated harness launch path.
3. `src/remote/child-tabs.ts:19` defines `RemoteChildTabs`, the projection of delegated remote processes as tabs.
4. `src/harness/delegation/local-launch.ts:92` passes `record.caller.incarnation` in the invocation, which identifies the exact admitted caller even if a label is reused.
5. `src/remote/child-tabs.ts:134` checks `this.managers.remote.entryOf(owner) === entry` before resolving the process owner.
6. `src/remote/child-tabs.ts:135` falls back to `entry.launchLabel` for placement when there is no same-session process owner.
7. `src/tab/placement.ts:40` defines `countsForQuit`, the predicate for which existing tab types count toward quit.

## Existing functionality

1. `src/tab/manager.ts:25` defines `TabManager`, the owner of tab state and selection.
2. `src/tab/close.ts:17` defines `closeTabOp`, the ordinary close operation.
3. `web/src/TabStrip.tsx:17` defines `TabStrip`, the center tab navigation surface.
4. `web/src/MountedViewLayers.tsx:50` defines `MountedViewLayers`, which retains mounted view bodies across selection changes.
5. `src/tab/view.ts:82` defines `buildTabView`, the existing server projection used by state and individual view updates.
6. `src/tab/arrange.ts:23` defines `arrangeTab`, the named group, move, and pane placement entry point.
7. `web/src/useTabReorder.ts:22` defines `useTabReorder`, the existing drag threshold, measured positions, preview, and cancellation.
8. `src/controller/tab-adapter.ts:31` maps `focusTab` to activation by exact tab label.
9. `web/src/App.tsx:186` invokes `useFocusOnTabSwitch` to hand keyboard focus to the selected surface.
10. `src/tab/split.ts:15` implements `moveToOtherPane`, used by both the Split control and named pane commands.
11. `src/client-params/core.ts:36` checks `reorderTabTo` parameters at the WebSocket boundary.
12. `src/tab/navigation-commands.ts:32` implements `moveTabOp`, the shared route for sequential navigation.
13. `src/tab/reorder.ts:25` defines `computeReorderTo`, the existing flat-array move and renumbering operation.
14. `src/tab/survivor.ts:21` defines `selectSurvivor`, the explicit candidate, history, then first-eligible pane fallback.
15. `web/src/useSectionNav.ts:41` uses `claimsShiftTab` to leave focus traversal to a control marked for native handling.
16. `web/src/shared/tab/tab-name.ts:5` defines `tabFullName`, the alias-aware display name.

## Implementation steps

Keep each checkpoint green before moving to the next. The existing delegation, tab, and remote subsystems supply the dependencies.

1. Establish hierarchy and projection together. Add an optional parent reference to `Tab` and put the relationship queries in `src/tab/hierarchy.ts`. Resolve local parentage from the existing caller in `HarnessManager.openDelegated` and carry the reference through `SpawnTabOptions` and `HarnessTabSpawn` so the first tab update includes it. In `RemoteChildTabs`, use the existing projected-child entry to retain unresolved caller information and retry after reconciliation or a later creation. The verified process owner establishes parentage. The launch-tab fallback supplies placement. Reuse the same remote tab and PTY when a parent is resolved. Reject a self-parent, cycle, closing or stale incarnation, or owner from another session. Add optional display-only tab and parent identities to `TabViewBase` through `buildTabView` and `src/protocol.ts`. Derive the display identities on the server from the existing incarnations using Node's `createHash` so they remain stable without another ID store. Keep the authentication binding on the server. Publish order, placement, and membership together through the existing state path. Treat absent relationship fields as independent root placement. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Extend lifecycle and placement before changing strip visibility. Use `closeTabOp` and `closeTab` to resolve current subtree membership and claim those identities before invoking delegated cancellation or `closeTabResources`. Keep the claims in effect through synchronous callbacks and publish tab removal and selection together. Aggregate per-tab release failures through the existing close contract while finishing all releases. Check quit eligibility before any cancellation using the same survivor predicate in `closeQuitsApp`, the app close guard, and `classifyCommandBarSubmit`. The existing named close, window close, harness PTY exit, and remote settlement routes continue to reach the tab manager. Pass the nearest surviving ancestor as the first candidate to `selectSurvivor` when either pane loses a displayed descendant. Repair the unaffected selection only when the layout collapses. Extend `arrangeTab`, `moveToOtherPane`, and pane selection repair together for moving a branch by group command, pane command, Split button, or cross-pane drag. Count roots for split eligibility and fallback capacity. Keep the selected body as the command, focus, and dwell target. A late remote attachment uses the caller's existing pane and group for the child's branch. If that child was displayed across panes, show its parent in the destination and use the existing fallback in the vacated pane. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Wire selection and nested navigation. In `CenterActionArea` and `center-panes.ts`, derive the highlighted main entry from the selected body's root while keeping the actual body and terminal target in `MountedViewLayers`. Render the new `web/src/harness/NestedHarnessStrip.tsx` through the harness body layout above its metadata bar, with input and effects composed by the app shell. Keep keyed terminal layers in the same mount positions. Route native open buttons via exact-label focus and × via the ordinary close path. The clicked destination must win over the pane's pointer-down activation so a press does not focus the wrong terminal. Start `moveTabOp` from the current body's root for `next`, Shift+arrow, and Cmd+Shift+bracket navigation. Preserve the navigator's full eligible list and map the picked item to the exact descendant, without filtering it through the main strip. Build and verify with `$janissary/scripts/run.mjs check-diff`.
4. Add sibling ordering through `reorderTabTo`. Extend the core RPC with a sibling parameter form naming the parent, source child, and destination sibling by their stable public tab identities. Validate the two forms in `src/client-params/core.ts`. A malformed request receives `Invalid reorderTabTo params` through the existing envelope. `src/message/tabs.ts` and the controller adapter delegate valid requests to the manager. Once both identities resolve to distinct live siblings of the supplied parent, use `computeReorderTo` to move the child into the destination's prior position and retain selection by identity. A stale or mismatched request uses the existing acknowledgement and leaves the order as it was. Resolve a named child's position in `arrangeTab` and use that same operation. Main-strip reorder operates on root slots. Reuse `useTabReorder` for threshold, wrapped-row measurement, preview, and cancellation. Bound its range to direct children and compare the complete ordered sibling list against the drag capture. A drag leaves the displayed body and root order as they were. A click below the threshold opens the destination once. Scope the keyboard dispatch ahead of the window reorder shortcut and keep focus by the moving child's identity. Build and verify with `$janissary/scripts/run.mjs check-diff`.
5. Update `product/specs/tabs.md`, `product/specs/harness.md`, `product/specs/remote-server.md`, and `product/specs/tab-navigator.md` for the corresponding settled behaviors. Record the reorder RPC in `product/specs/websocket-rpc.md` and the scoped keys in `product/specs/keyboard-navigation.md` and `help/keys.md`. Verify the examples against the implementation. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Keep the hierarchy queries and close orchestration in focused tab modules, and the nested presentation and app wiring in their owning client layers. Keep helpers imported through `@shared` free of server runtime dependencies. Shift projection or shortcut logic into cohesive modules when additions would push `src/tab/view.ts`, `src/harness/tab-spawn.ts`, or `web/src/useWindowKeys.ts` beyond the 200-line limit. Use NodeNext `.js` imports under `src/` and extensionless TypeScript imports under `web/src/`.

## UI design

1. The center tab strip selects the tab shown in each pane. Harness tabs show a metadata row above their terminal body. The existing strip supplies tab labels and selection styling.
2. The in-body strip exposes destinations. The displayed harness has no label of its own in this strip.
3. The parent entry's tooltip and accessible name identify it as the parent while its visible text uses the existing display name.
4. “Wrap like the main strip.” Position the nested strip at the top of the displayed harness body, immediately above the metadata bar. Let entries wrap to extra rows with the existing `.tabstrip` layout when space is tight.
5. “Open labels and close buttons for children.” Clicking a label shows that destination and follows the harness's ordinary terminal or question-panel focus. The parent label navigates upward. Each child has a separate × that closes its branch without opening it. The main-strip × closes the root branch. Cmd+W or Ctrl+W acts on the displayed harness.
6. “Show and open the child as soon as its tab exists.” Omit the strip when a harness has neither a parent nor children. A child with a tab can be opened during provisioning or a reconnect and uses its ordinary body indicators and error handling. The strip needs no separate loading, failure, or disabled state for those lifecycle changes.
7. “Native buttons and scoped reorder keys.” Tab through the parent button first, then each child's open and close buttons in order. Use the existing Shift+Tab opt-out on the strip for native backward traversal. Enter and Space activate the focused control. Ctrl+Left and Ctrl+Right move a focused child one position among siblings and keep focus on that child. The parent remains first. Escape cancels a drag and sends no change. The buttons use destination semantics because the displayed harness has no corresponding entry in this strip.
8. “Match the main tab strip.” Use `TabStrip` and `TabItem` as the visual reference for theme colors, group borders, status dots, unread flags, and configured label truncation. The parent has tooltip and accessible name `Parent: <display name>`. Use the full display name for opening a child and `Close <display name>` for its close button.
9. Give the strip the accessible navigation name `Related harnesses`. Keep activation and close controls separate. After closing a focused child button whose entry disappears, return focus to the displayed harness using the established terminal or pending question behavior.

## Tests

- `src/harness/manager.test.ts` and `src/harness/tab-spawn.test.ts`. Cover requirements 1–2 and 16 with local background launches, parent resolution during provisioning, grandchild identity, and child creation after prior reorders. Assert no nesting from a normal launch or a replacement with the same label.
- `src/remote/attach.test.ts` and `src/remote/serve-mcp.test.ts`. Cover requirements 1–2, 13, and 19 with same-session ownership, a missing or foreign caller, a caller projected after the child, replay, inventory reorder, user teardown, and the remote terminal close outcome. Test cross-pane attachment of a displayed child and assert the parent remains visible. Assert the child is never duplicated or attached to a fallback caller.
- `src/tab/operations.test.ts` and `src/mcp/manager-close.integration.test.ts`. Cover requirements 6–8 and 17 with closing a visible child, closing its ancestor, simultaneous completion and close, a parent closing during child provisioning, an unrelated sibling, and the two-pane focus fallback. Assert each tab and workspace is released once. Verify last-slot quit behavior in `src/tab/placement.test.ts`, `web/src/App.test.tsx`, and `web/src/shared/command-bar/classify-submit.test.ts`, including cancel.
- `web/src/App.test.tsx`, `web/src/MountedViewLayers.test.tsx`, and `web/src/harness/HarnessTabLayer.test.tsx`. Cover requirements 3–5, 7, 9–11, and 14 with root-only labels, descent, upward navigation, selecting a root again, visibility in both panes, independent terminal state, provisioning, and alias truncation. Check that selecting a pending question uses existing focus and that the unrelated pane stays focused on a background close.
- `src/client-params/core.test.ts` and `src/message/handler.test.ts`. Cover requirements 12 and 15–16 by accepting the existing numeric form and the new sibling form, refusing malformed identities, and dispatching valid requests once through the existing authenticated WebSocket.
- `src/tab/operations.test.ts` and the new colocated `web/src/harness/NestedHarnessStrip.test.tsx`. Cover requirements 12 and 15–16 with valid pointer and keyboard order, multirow preview, cancellation, sibling limits, stale source or destination, and a cross-parent request. Verify keyboard activation, accessible names, and close without implicit navigation.
- `src/tab/arrange.test.ts`. Cover requirement 18 with moving a child to a sibling position or the end of the list while its root and unrelated siblings elsewhere keep their relative main-strip order.

## Out of scope

- A root-level aggregate of descendant busy or unread indicators.
- Adding ancestor paths to tab search results.
- Manual nesting and nesting from ordinary tab creation or typed harness launches.
- Persisting hierarchy or sibling order across an application restart.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

In a scratch app, keep a separate shell open. Open a root harness A, have A launch B and D through the MCP `harness` tool, then have B launch C. Use a prompt that keeps each child running until instructed to complete. A stays focused as launches appear. The main strip shows A and the shell. A’s nested strip shows B and D above the metadata bar. Click B and confirm the same pane shows B’s terminal with A and C as destinations. Click C, close it with Cmd+W or Ctrl+W, and confirm B returns. Click the separate shell and then A to confirm A returns. Use Ctrl+G to select B directly. Return to A, then rearrange B and D by drag and scoped keyboard control. Narrow the pane so labels wrap, then cancel a drag with Escape and confirm the order stays as it was. Have B launch a fresh grandchild before closing B’s branch. Verify that grandchild closes and D stays reachable. Move A’s hierarchy to the other pane with D selected and confirm D remains visible in the destination. Close A from its main-strip × and confirm D closes and the separate shell survives.

Repeat the background launch and a disconnect/reconnect with a remote harness. Confirm each run gets a single tab and reconnect nests it only under the verified caller. If a displayed child becomes nested across panes, confirm its parent is visible in the destination pane. With the resulting hierarchy as the final user tab, attempt a root close and cancel the quit confirmation. Confirm the root, child, and run remain available. A duplicate tab for one run, a stranded child, a changed PTY on reselect, or a lost run result fails verification.
