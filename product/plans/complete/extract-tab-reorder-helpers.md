# Extract the tab-strip drag helpers and pin their slot math with unit tests

**Complexity: 5/10** — ~55 added production lines (the moved helpers and types in the new module), 1 existing production file edited, 8 requirements and 19 scenarios (p=5.46)

## Goal

Cover the tab-strip drag's slot math and stale-strip guard with unit tests before the next change touches it. `web/src/useTabReorder.ts` holds the drag gesture's geometry and guards (`measuredTabs`, `allowedRange`, `nearestSlot`, `previewOrder`, `dragMatchesStrip`) in one untested hook, while the sibling file-navigator drag has `web/src/file-navigator/useFileNavigatorDrag.test.ts` and nothing else verifies the rectangles the strip's preview reads. Moving the pure helpers into their own module and pinning them directly makes a future change to the slot math or the guard fail a named unit test instead of relying on dragging a tab by hand — the guard exists because indexing frozen rectangles with a slot from a changed live list reads past their end and blanks the window with a render throw.

## Requirements

1. `nearestSlot` picks the closest rectangle center for the pointer, measuring distance to the center on both axes.
2. `nearestSlot` never returns a slot outside the allowed range it was given, even when the pointer is closest to a rectangle outside that range.
3. `allowedRange` spans the whole strip, `[0, tabs.length - 1]`, for a docked tab and for a group-0 tab.
4. `allowedRange` spans only the dragged tab's contiguous group run otherwise, stopping at the first tab of a different group on each side and at the strip ends.
5. `previewOrder` returns a permutation of `0..size-1` that moves the entry at `from` to `to` and leaves every other entry's relative order unchanged, for a forward move, a backward move, and a no-op move (`from === to`).
6. `dragMatchesStrip` accepts a drag only when the live tab list has the same length as the drag's measured rectangles and the entry at `from` still carries the dragged tab's label.
7. `dragMatchesStrip` rejects a shorter live list, a longer live list, and a same-length list whose entry at `from` carries another label.
8. `measuredTabs` returns one rectangle per direct `.tab` child of the strip, carrying its left/top and its center, and no rectangle for a nested or non-tab child.

## Design decisions

- The five helpers and their `Point`/`Rect`/`Drag` types move unchanged into `web/src/tab-reorder.ts` and are exported from there; `web/src/useTabReorder.ts` imports them and keeps the hook, its gesture listeners, `TabDragTransform`, and `CrossStripDrop` exactly as they are. Assumption 1 names the helpers' current home; assumption 5 names the exported types that stay in the hook, so `web/src/TabItem.tsx` and `web/src/TabStrip.tsx` do not change.
- The moved helpers keep their signatures, comments, and bodies byte-for-byte apart from gaining `export`, because the point is to pin current behavior before any later change, not to improve the math in the same pass. Requirement 5's permutation property and requirement 6's guard are statements about that current code.
- The new test file is `web/src/tab-reorder.test.ts`, colocated with the new module as testing practices require for a pure module, and exercises the helpers with direct calls rather than through the rendered strip. Assumption 4 names the colocated precedent.
- Test fixtures are plain values cast to the shapes the helpers read: rectangles and points built as literals, and tab lists carrying only `label`, `group`, and `dock` cast to `TabView`, because the helpers read nothing else. Assumption 2 names the fields `allowedRange` reads; assumption 6 names the label the guard reads.
- No spec or documentation changes: the extraction changes no user-visible behavior, so `product/specs/tabs.md` § Dragging tabs to reorder already states what the helpers implement and stays as it is.

## Preserved behavior

1. Dragging a tab label past the threshold and releasing commits one reorder to the previewed slot. The regression to avoid is the extraction changing which slot the hook commits. Representative test: `reorders once after movement passes the drag threshold` in `web/src/TabStrip.test.tsx`.
2. A drag is clamped to the dragged tab's group, so releasing beyond the group edge commits the group edge. The regression to avoid is the moved `allowedRange` using a different run than the hook used. Representative test: `clamps a drag to the dragged tab group` in `web/src/TabStrip.test.tsx`.
3. When a tab appears mid-gesture, the strip renders without throwing, the preview unwinds, and the release reorders nothing. The regression to avoid is the moved guard letting `transformFor` index the frozen rectangles with a live-list slot. Representative test: `renders without throwing when a tab appears mid-gesture, and reorders nothing` in `web/src/TabStrip.test.tsx`.
4. Escape cancels a drag, restores the original positions, and sends no reorder. The regression to avoid is the hook losing its cancel path while its helpers move. Representative test: `cancels a drag on Escape and restores the original positions` in `web/src/TabStrip.test.tsx`.

## Assumptions

1. The helpers and types live in `web/src/useTabReorder.ts:8`: `type Point = { x: number; y: number };`, with `measuredTabs` at line 30, `allowedRange` at line 42, `nearestSlot` at line 52, `dragMatchesStrip` at line 72, and `previewOrder` at line 76.
2. `allowedRange` reads only `dock` and `group` from each tab, per `web/src/useTabReorder.ts:44`: `if (tab.dock || tab.group === 0) return [0, tabs.length - 1];`.
3. The hook calls the helpers at `web/src/useTabReorder.ts:152`: `current.to = nearestSlot(current.rects, pointer, allowedRange(tabsRef.current, current.from));`, with `measuredTabs` at line 143, `dragMatchesStrip` at lines 151, 156, and 172, and `previewOrder` at line 180.
4. The sibling pure-module test precedent is `web/src/tab-label.test.ts:2`: `import { truncateTabLabel } from './tab-label';`, and client imports are extensionless.
5. `TabDragTransform` is consumed from the hook module at `web/src/TabItem.tsx:9`: `import type { TabDragTransform } from './useTabReorder';`, and `CrossStripDrop` likewise at `web/src/TabStrip.tsx:4`.
6. The guard compares labels per `web/src/useTabReorder.ts:73`: `return tabs.length === drag.rects.length && tabs[drag.from]?.label === drag.label;`.
7. The tab fixture already exists in `web/src/TabStrip.test.tsx:8`: `function makeTab(overrides: Partial<TabView> = {}): TabView`, and its rectangle mock at line 40 shows the `getBoundingClientRect` shape `measuredTabs` consumes.

## Existing functionality

1. The rectangle mock to mirror for `measuredTabs`: `mockTabRects` at `web/src/TabStrip.test.tsx:40`, which stubs `getBoundingClientRect` per tab element.
2. The integration coverage that must stay green through the extraction: the drag cases in `web/src/TabStrip.test.tsx`, starting at line 384 (`reorders once after movement passes the drag threshold`) and the `a drag whose strip changes underneath it` suite at line 501.
3. The spec the helpers implement, unchanged: `### Dragging tabs to reorder` in `product/specs/tabs.md:121`.

## Implementation steps

Land in the order below, keeping the diff check green after each step. After each step, run `$janissary/scripts/run.mjs check-diff` and fix any failure before moving on.

1. Create `web/src/tab-reorder.ts` holding `Point`, `Rect`, and `Drag` plus `measuredTabs`, `allowedRange`, `nearestSlot`, `dragMatchesStrip`, and `previewOrder`, moved unchanged from `web/src/useTabReorder.ts` apart from `export` on each declaration and an import of `TabView` from `@shared/protocol`. Keep the comments that explain the guard and the dragged tab's identity label with the code they describe.
2. In `web/src/useTabReorder.ts`, delete the moved declarations and import the five helpers and the `Drag` and `Point` types from `./tab-reorder`; keep `TabDragTransform` (defined from the imported `Point`), `CrossStripDrop`, `DRAG_THRESHOLD_PX`, `isOtherStripInZone`, and the hook body otherwise unchanged, so the hook's behavior and its exported types do not move.
3. Add `web/src/tab-reorder.test.ts` covering the scenarios in the Tests section with direct calls and literal fixtures: rectangle/point literals for `nearestSlot`, partial-tab casts for `allowedRange` and `dragMatchesStrip`, and a strip element with stubbed `getBoundingClientRect` for `measuredTabs`.
4. Confirm `web/src/TabStrip.test.tsx` stays green unchanged, pinning preserved behavior 1–4 through the imported helpers. No spec, help, or documentation file changes, because no observable behavior changes.

## Tests

- **`web/src/tab-reorder.test.ts`**, `nearestSlot`: the closest center wins (requirement 1); a pointer nearer to a center below the range still returns the range's first slot, and a pointer nearer to a center above the range still returns the range's last slot (requirement 2); a pointer offset on the vertical axis picks the nearer center by both axes (requirement 1).
- **`web/src/tab-reorder.test.ts`**, `allowedRange`: a docked tab spans the whole strip (requirement 3); a group-0 tab spans the whole strip (requirement 3); a tab in the middle of a group run spans only that run (requirement 4); runs touching the strip start and the strip end stop at the strip ends (requirement 4); a lone group member spans only itself (requirement 4).
- **`web/src/tab-reorder.test.ts`**, `previewOrder`: a forward move carries the entry from `from` to `to`, a backward move does the same in the other direction, and `from === to` returns the identity order; each result is a permutation of the same entries (requirement 5).
- **`web/src/tab-reorder.test.ts`**, `dragMatchesStrip`: a same-length list whose `from` entry keeps the label matches; a shorter list, a longer list, and a same-length list whose `from` entry carries another label each reject (requirements 6 and 7).
- **`web/src/tab-reorder.test.ts`**, `measuredTabs`: direct `.tab` children map to left/top/center rectangles in document order while a nested `.tab` descendant and a non-tab child contribute nothing, and a strip with no tab children returns an empty list (requirement 8).
- **`web/src/TabStrip.test.tsx`**: unchanged and must stay green, including the threshold reorder, the group clamp, the Escape cancel, and the three mid-gesture strip-change cases (preserved behavior 1–4).

## Out of scope

- Any change to the slot math, the guard, the drag threshold, or the hook's gesture handling — the helpers move unchanged so the new tests pin today's behavior, and a later math change can then be judged against them.
- Moving `TabDragTransform` or `CrossStripDrop` out of the hook, or adding a tab-strip feature directory; both types stay where their consumers import them today.
- Any change to `product/specs/tabs.md`, `help/`, or `documentation/user-documentation/`, none of which describe anything this extraction changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it is clean. Then confirm the drag still behaves by hand in a running app: drag a tab label in the strip past a neighbour and release — the neighbours shift live to preview and the tab lands in the previewed slot; drag a tab from a grouped run beyond the run's edge and release — it lands at the group edge, not beyond. A preview that jumps to a slot outside the dragged tab's group, or a window that blanks when a tab arrives mid-drag, means the moved math or guard diverged from the hook's.
