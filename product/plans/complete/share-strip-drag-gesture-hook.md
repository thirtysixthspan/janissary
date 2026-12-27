# Share one strip-drag gesture hook between the main and nested tab strips
**Complexity: 5/10** — ~170 added production lines, 2 existing files edited, 8 requirements, 12 scenarios (p=5.70)

### Goal

Replace the two near-identical implementations of the tab-strip drag gesture in `useTabReorder` and `useNestedStripReorder` with one shared hook, `web/src/shared/tab/useStripDrag.ts`, so a correction to threshold, Escape, list-change, slot-tracking, or preview behavior is made and tested once. The feature rules that differ between the strips stay in their callers, and no user-visible behavior changes.

### Requirements

1. The shared hook owns the drag ref and drag state, the `DRAG_THRESHOLD_PX` gate, measuring through `measuredTabs`, the Escape keydown listener and its unmount cleanup, slot tracking through `nearestSlot`, and preview transforms built from `previewOrder`.
2. The shared hook takes what differs as options: the strip ref, the item selector, a snapshot of the dragged items taken at drag start (returning no snapshot starts no drag), a check that the snapshot still matches the live list, the allowed slot range, a callback for the end of a drag that receives the mouse event, and a callback for cancellation.
3. The shared hook carries no strip-specific flag and no feature rule: it must not know about tab groups, cross-strip drop zones, nested parent/source/destination identities, click suppression, or Ctrl+Arrow keys.
4. `useTabReorder` keeps its signature and keeps the group range from `allowedRange`, the `dragMatchesStrip` check, and the cross-strip drop from `CrossStripDrop`; it creates the strip ref it returns today.
5. `useNestedStripReorder` keeps its signature and keeps the ordered-identity check, the parent/source/destination intent, click suppression, and the Ctrl+Arrow key handling.
6. `TabStrip.tsx`, `TabItem.tsx`, and `NestedHarnessStrip.tsx` do not change, and `TabDragTransform` remains exported from `useTabReorder` for `TabItem`.
7. The shared preview transform returns no transform when a measured rectangle for the index or its preview slot is missing, instead of indexing the rectangles unchecked.
8. A colocated `web/src/shared/tab/useStripDrag.test.ts` covers the threshold rule, Escape cancellation, and the list-change rule (no preview update and no end commit after the live list stops matching).

### Design decisions

- One options object per caller, read through a latest-value ref inside the shared hook, so the stable `begin` callback and the window listeners always see the caller's current snapshot, match check, range, and callbacks without re-binding listeners.
- The caller's snapshot function is the begin gate: it returns `undefined` when the drag must not start, which absorbs the main strip's missing-callback and missing-label checks and the nested strip's out-of-range check in their callers.
- The shared hook still calls the end callback with the drag and the mouse event and lets the caller decide the commit, because the main strip re-checks `dragMatchesStrip` and routes cross-strip drops at release while the nested strip arms click suppression and sends its intent only when the drag started and was not cancelled.
- The shared move handler refuses to track a slot when the allowed range reaches past the measured rectangles, which keeps the nested strip's measured-count guard and cannot change the main strip, whose match check already ties the live length to the measured length.
- Cancellation is a shared callback because the nested strip arms click suppression there while the main strip does nothing extra.

### Preserved behavior

1. A press below the 5px threshold stays an ordinary click and starts no preview or commit. Regression prevented: a rename or open breaking after a plain press. Representative test: `still renames after a press with no drag movement` in `web/src/TabStrip.test.tsx`, and the nested press-below-threshold open cases in `web/src/harness/NestedHarnessStrip.test.tsx`.
2. Releasing past the threshold commits the previewed slot once, clamped to the allowed range. Regression prevented: a reorder to the wrong slot or outside the group/run. Representative tests: `reorders once after movement passes the drag threshold` and `clamps a drag to the dragged tab group` in `web/src/TabStrip.test.tsx`; the forward and backward sibling drag cases in `web/src/harness/NestedHarnessStrip.test.tsx`.
3. Escape mid-drag clears the preview, sends no reorder or intent, and (nested strip) suppresses the following click until a later detail-0 activation. Regression prevented: a cancelled drag reopening an entry or committing. Representative tests: `cancels a drag on Escape and restores the original positions` in `web/src/TabStrip.test.tsx` and `sends nothing on Escape mid-drag, clears the preview, and suppresses the following click` in `web/src/harness/NestedHarnessStrip.test.tsx`.
4. A live list that stops matching the snapshot mid-drag ends the preview and the release commits nothing, including no cross-strip drop. Regression prevented: committing against a stale list or indexing frozen rectangles past their end. Representative tests: the `a drag whose strip changes underneath it` cases in `web/src/TabStrip.test.tsx` and the mid-drag identity-change cases in `web/src/harness/NestedHarnessStrip.test.tsx`.
5. Releasing over another strip in the same drop zone routes to the cross-strip drop instead of a same-strip reorder. Regression prevented: the split-pane move breaking. Representative test: `moves a dragged tab to another strip in the same drop zone` in `web/src/TabStrip.test.tsx`.
6. The nested strip still sends one intent naming parent, source, and destination identities, suppresses the click that ends a committed drag, and answers Ctrl+Arrow on nested controls. Regression prevented: nested reordering or click suppression breaking. Representative tests: `sends one sibling intent naming parent, source, and destination on a forward drag to the last sibling` and the Ctrl+Arrow cases in `web/src/harness/NestedHarnessStrip.test.tsx`.

### Assumptions

1. `web/src/useTabReorder.ts:6`: `allowedRange, DRAG_THRESHOLD_PX, dragMatchesStrip, measuredTabs, nearestSlot, previewOrder` are already shared in `web/src/shared/tab/tab-reorder.ts`; only the stateful gesture is duplicated.
2. `web/src/useTabReorder.ts:99`: the main transform indexes `drag.rects[slot]` directly and relies on `dragMatchesStrip` tying `tabs.length` to `drag.rects.length`; `web/src/harness/useNestedStripReorder.ts:147` instead returns `undefined` when a rectangle is missing. Unifying on the guarded form changes no rendered transform for a matched drag.
3. `web/src/TabItem.tsx:9`: `import type { TabDragTransform } from './useTabReorder';` — the type stays exported from the caller hook module.
4. `web/src/harness/NestedHarnessStrip.tsx:33`: the component owns one `stripRef` shared by its sibling and child hook instances and passes a per-run selector; the shared hook therefore receives the strip ref rather than creating it, while the main strip keeps creating its own inside `useTabReorder`.
5. `web/src/shared/useLatestRef.ts:5`: `useLatestRef` is the existing shared mechanism for reading the latest value from stable callbacks, and the main hook already relies on it for `tabs`, the reorder callback, and the cross-strip drop at `web/src/useTabReorder.ts:31`.

### Existing functionality

1. `web/src/shared/tab/tab-reorder.ts:20`: `measuredTabs(strip, selector)` — the shared hook measures through it, passing the caller's selector or the default `:scope > .tab`.
2. `web/src/shared/tab/tab-reorder.ts:42`: `nearestSlot(rects, pointer, range)` and `web/src/shared/tab/tab-reorder.ts:73`: `previewOrder(size, from, to)` — slot tracking and preview order stay in the pure module.
3. `web/src/shared/tab/tab-reorder.ts:62`: `dragMatchesStrip(drag, tabs)` and `web/src/shared/tab/tab-reorder.ts:66`: `orderedIdentitiesMatch(expected, actual)` — the callers keep using these as their options' match checks.
4. `web/src/shared/drag-resize.ts:7`: `startDrag(onMove, onEnd)` — the shared hook drives the window mousemove/mouseup gesture through it, as both callers do today.
5. `web/src/shared/useLatestRef.ts:5`: `useLatestRef` — used inside the shared hook for the options object.

### Implementation steps

1. Create `web/src/shared/tab/useStripDrag.ts` holding the drag state type, the options type, the transform type, and `useStripDrag`: drag ref and state, threshold gate, measuring, Escape listener with unmount cleanup, slot tracking with the range-within-rectangles guard, end-of-drag and cancellation callbacks, and the guarded preview transform. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Rewrite `web/src/useTabReorder.ts` onto the shared hook: it keeps `CrossStripDrop`, `isOtherStripInZone`, and `TabDragTransform`; creates its strip ref; and supplies the label snapshot (gated on the reorder callback existing), the `dragMatchesStrip` match over the latest tabs, the `allowedRange` range, and an end callback that routes the cross-strip drop or the same-strip reorder. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Rewrite `web/src/harness/useNestedStripReorder.ts` onto the shared hook: it keeps `claimedDirection`, `refocusControl`, the intent sender, click suppression (cleared when a snapshot is taken, armed on cancel and on a started drag's release), and the Ctrl+Arrow handler; it supplies the identities-and-parent snapshot, the ordered-identity match over the latest entries, the full-run range, and the end and move-intent callbacks. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Add `web/src/shared/tab/useStripDrag.test.ts` with hook-level cases for the threshold, Escape, and list-change rules. Build command: `$janissary/scripts/run.mjs check-diff`.

### Tests

- `web/src/shared/tab/useStripDrag.test.ts` (new): a press below the threshold publishes no transform and releases to no end commit; a move past the threshold publishes the dragged and shifted transforms and commits the tracked slot on release; Escape after the threshold clears the transforms and the release commits nothing; after the match check starts failing mid-drag, further moves publish no new transform and the release commits nothing.
- `web/src/TabStrip.test.tsx` (unedited): the drag threshold, Escape, group-clamp, cross-strip, and strip-changed-mid-drag cases named under Preserved behavior must pass unchanged.
- `web/src/harness/NestedHarnessStrip.test.tsx` (unedited): the forward/backward drag, Escape, stale-list, click-suppression, and Ctrl+Arrow cases named under Preserved behavior must pass unchanged.
- `web/src/shared/tab/tab-reorder.test.ts` (unedited): the pure helpers the shared hook composes must pass unchanged.

### Out of scope

- Any change to `TabStrip.tsx`, `TabItem.tsx`, `NestedHarnessStrip.tsx`, `tab-reorder.ts`, or their tests.
- Any change to drag behavior, thresholds, ranges, messages, or the nested click-suppression and keyboard rules.
- Sharing the gesture with any third strip or with the file-navigator drag.
- Spec or documentation changes: `product/specs/tabs.md` already describes the preserved behavior (Requirement: no user-visible change), so nothing is written there.

### Verification

- `$janissary/scripts/run.mjs check-diff` is clean for the changed paths.
- Manual check: start the app, drag a main-strip tab toward another slot and release — the tab moves to the previewed slot; repeat and press Escape mid-drag — the strip returns to its original order with no move. Failure looks like: a transform that sticks after Escape, a reorder to an unpreviewed slot, or a blank window when a tab arrives mid-drag.
