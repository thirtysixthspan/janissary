# Release tab drag listeners when a strip unmounts
**Complexity: 2/10** — ~12 added lines across 2 production files for 3 requirements (p=4.01)

## Goal

A tab strip can disappear while the mouse button is down. End the gesture when the strip unmounts so a later release cannot reorder tabs using the old strip's last known entries.

## Requirements

1. As requested by “return an idempotent function that removes both mouse listeners without calling `onEnd`”, callers can stop a drag repeatedly without reporting a drop.
2. Cover “before and after crossing the threshold” by ignoring movement and release after a strip unmounts below the threshold. A later move cannot start a drag.
3. Honor “Assert that neither gesture calls `onEnd`” after a preview has started. Removing the strip abandons the preview and prevents any reorder or pane move.

## Design decisions

- Give `startDrag` a single cleanup function for both mouse listeners. The browser ignores repeated removals of the same listener. Use the function before notifying the caller on mouseup.
- Keep the cleanup in a ref from the initial press, since the listeners already exist before the preview starts. Clear the ref on release and run it with the Escape cleanup on unmount.
- Keep the shared hook responsible for both strips. Each consumer already decides how to handle a completed gesture.

## Preserved behavior

1. A short press still ends once without committing a reorder. `publishes no transform and commits nothing below the drag threshold` catches lost click handling.
2. A valid main-strip drop outside the strip still commits the previewed slot. `commits the last previewed slot when released outside the strip` catches a premature cancellation.
3. A cross-pane drop still moves the tab. `moves a dragged tab to another strip in the same drop zone` catches a lost pane move.
4. Escape clears the preview and prevents a reorder. `cancels on Escape, clears the transforms, and commits nothing on release` catches a cancelled drag that still commits.
5. A nested child drag still suppresses the click that would open it. `suppresses the click-open after a committed drag released over its own open button` catches an unintended open.
6. Resize handles still release both listeners on mouseup. `resize button mouseup removes listeners` catches a resize that continues after release.

## Assumptions

1. `web/src/shared/tab/useStripDrag.ts:69` calls `startDrag` before measuring tabs. Both mouse listeners need cleanup even if the pointer never moved.
2. `web/src/shared/drag-resize.ts:27` calls `startDrag` without an end callback. Resize callers rely on automatic cleanup on release.

## Existing functionality

1. `web/src/shared/tab/useStripDrag.ts:50` already removes the Escape listener in the effect cleanup. Use this lifecycle for the mouse listeners and drag ref.
2. `web/src/useTabReorder.ts:37` and `web/src/harness/useNestedStripReorder.ts:63` both use `useStripDrag`. One fix covers main, sidebar, reporting and nested strips.
3. `web/src/shared/tab/useStripDrag.test.ts:24` provides `setup` with measured tabs, a live list and an end callback that records commits.

## Implementation steps

1. In `web/src/shared/drag-resize.ts`, extract the two listener removals into a local cleanup function and return it from `startDrag`. Call it before `onEnd` on mouseup. Update the existing comment to describe early cleanup. Run `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/tab/useStripDrag.ts`, retain the cleanup in a ref when `begin` starts listening. Clear both refs on release before calling `onEnd`. On unmount, remove the mouse and Escape listeners and clear both refs. Run `$janissary/scripts/run.mjs check-diff`.
3. Add the two unmount cases in `web/src/shared/tab/useStripDrag.test.ts`. Run `$janissary/scripts/run.mjs check-diff`.
4. Update `product/specs/tabs.md` and the drag description in `documentation/user-documentation/getting-started/tabs.md` to explain what happens when a strip disappears. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- In `web/src/shared/tab/useStripDrag.test.ts`, press at x=40 and move to x=43 before unmounting. Move to x=240 and release. The movement must remain unhandled and the end callback must stay silent.
- In the same file, move from x=40 to x=240 and confirm the preview before unmounting. Move again and release. The movement must remain unhandled and neither the end callback nor a reorder may fire.
- Run the existing threshold and Escape cases in that file, main drops in `web/src/TabStrip.test.tsx`, nested clicks in `web/src/harness/NestedHarnessStrip.test.tsx` and resize cases in `web/src/ReportingSection.test.tsx`.

## Out of scope

Resize lifetime, drag thresholds, group boundaries, keyboard shortcuts and server reorder rules.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch session, open two local shells with `shell alpha --no-workspace` and `shell beta --no-workspace`, then use `tab split alpha` and `tab pane beta right`. Start dragging a right-pane tab toward its neighbor. Close the split by moving both tabs left while holding the mouse button, then release. The right strip should disappear and the release should send no reorder or pane move. A stale request or a second change in tab order indicates failure. Drag a tab in the remaining strip and confirm the previewed order commits once.
