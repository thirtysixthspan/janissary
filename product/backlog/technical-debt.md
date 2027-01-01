# technical-debt

<!-- Accepts Change Items. Format: ai/guidelines/backlog.md -->

## ready

## development

* Parse the target and remaining text once for both send and queue.
Complexity: 3/10, Risk: 2/10
Extract a pure target parser in `src/commands/parse/target-text.ts` for `parseSendCommand` in `src/commands/send.ts` and `parseQueueCommand` in `src/commands/queue.ts`. Keep each optional verb and error message local. Read just the first token with `readToken` from `src/command/quoted-token.ts` and collapse whitespace in the remaining text. Make `readWords` private to `parseTabCommand` in `src/commands/parse/tab.ts`. The tests in `src/commands/send.test.ts` and `src/commands/queue.test.ts` cover quoted names, missing arguments and delivery. Add cases for omitted verbs, unmatched quotes in the payload and malformed targets.
Both commands call the tab subcommand parser to collect every token and then discard all but the first. A long prompt allocates a token per word even though the remaining text is opaque. Each command also implements its own whitespace handling, so a change to either can send different text to the same shell queue.
A token boundary error could truncate a quoted alias or change the delivered text. The parser still collapses whitespace inside quoted payloads, so callers must account for that behavior.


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
