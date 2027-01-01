# technical-debt

<!-- Accepts Change Items. Format: ai/guidelines/backlog.md -->

## ready

## development

* Share tab group matching between existing group lookup and group creation.
Complexity: 2/10, Risk: 2/10
In `src/tab/groups.ts` extract the common first-match lookup from `findExistingTabGroup` and `resolveTabGroup`. Use `positiveInteger` in `src/positive-integer.ts` for numeric validation and keep the separate invalid selector and creation policies. Check `resolveAgentGroup` in `src/agent/group-selector.ts`, `requestedTabGroup` in `src/tab/group-placement.ts`, and `parseGroup` in `src/commands/parse/tab.ts` against `src/commands/agent.test.ts`, `src/tab/groups.test.ts`, `src/harness/command-parse.test.ts` and `src/commands/parse/tab.test.ts`. Add direct lookup tests for duplicate names, leading zeros and invalid IDs.
The lookup for an agent and the lookup for a tab launch repeat the numeric conversion, case folding and group projection. A change to name matching can make an existing group reachable from a launch but invisible to an agent.
Treating a rejected number as a name could create the wrong group. Empty selectors still have different meanings for direct lookup and creation, and the new lookup must preserve that distinction.


* Resolve each center strip slot once for its label and actions.
Complexity: 4/10, Risk: 3/10
In `web/src/center-panes.ts` replace `slotTabsInPane` and `slotDisplayedEntry` with one projection that pairs each root from `rootEntriesInPane` with its displayed entry and the view from `projectSlotTab`. Resolve the current root once and reuse the center tab list for busy checks. In `web/src/CenterActionArea.tsx` use those pairs in `renderPane` for selection, closing and renaming, and keep root indices for reorder, drop and opening the parent. Adapt `web/src/center-panes.test.ts` and run `web/src/CenterActionArea.test.tsx` and `web/src/shared/tab/hierarchy-busy.test.ts` for remembered children, stale identities, busy descendants and split panes. Add a rename case for a remembered child.
The strip computes the displayed descendant separately for rendering and for click handlers. A change to one branch can make a slot show a child while its close control targets the whole hierarchy. Each render also repeats the root scan and copies the full tab list per slot.
Confusing root and displayed indices could close or move the wrong branch. The projection still walks parent links and scans descendants, so deep hierarchies retain their traversal cost.


## deferred


## declined
