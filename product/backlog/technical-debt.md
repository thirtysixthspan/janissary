# technical-debt

<!-- Accepts Change Items. Format: ai/guidelines/backlog.md -->

## ready

## development

* Resolve each center strip slot once for its label and actions.
Complexity: 4/10, Risk: 3/10
In `web/src/center-panes.ts` replace `slotTabsInPane` and `slotDisplayedEntry` with one projection that pairs each root from `rootEntriesInPane` with its displayed entry and the view from `projectSlotTab`. Resolve the current root once and reuse the center tab list for busy checks. In `web/src/CenterActionArea.tsx` use those pairs in `renderPane` for selection, closing and renaming, and keep root indices for reorder, drop and opening the parent. Adapt `web/src/center-panes.test.ts` and run `web/src/CenterActionArea.test.tsx` and `web/src/shared/tab/hierarchy-busy.test.ts` for remembered children, stale identities, busy descendants and split panes. Add a rename case for a remembered child.
The strip computes the displayed descendant separately for rendering and for click handlers. A change to one branch can make a slot show a child while its close control targets the whole hierarchy. Each render also repeats the root scan and copies the full tab list per slot.
Confusing root and displayed indices could close or move the wrong branch. The projection still walks parent links and scans descendants, so deep hierarchies retain their traversal cost.


## deferred


## declined
