<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Finish correcting the stale always-lit Memory flag claims left in the tab spec by the two-state repair.

Existing Issue: The repair rewrote only one paragraph of `product/specs/tabs.md`, but the flag-summary paragraph still calls Memory "lit for the tab's whole life" and the rewritten Metadata-row paragraph still says "it then stays for the tab's whole life", both contradicting the absent state a fresh local store projects. Severity: 4/10

Existing Risk: 4/10 - A reader of the flag summary still believes the Memory flag is fixed at launch, so they treat a missing local store's absent state as a deviation and may drop it, undoing the behavior the repair was meant to document.

Proposal Risk: 1/10 - These are text-only corrections to two paragraphs with no code or projection changes, so the only residual risk is later wording drift if a `memoryAbsent` display entry lands without a spec update.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "finish correcting the stale always-lit Memory flag claims in the tab spec". In `product/specs/tabs.md`, update the flag-summary paragraph that begins "Today there are seven possible flags" so the Memory entry no longer says it is "lit for the tab's whole life" and instead states that it is lit for a ready local store or a harness with no retained local id, with a fresh local store showing no lit flag until readiness. In the Metadata-row paragraph that now begins "The memory flag has two states", qualify or remove the clause "it then stays for the tab's whole life" so it does not contradict the following sentence about a store whose file has gone away projecting `memoryAbsent`. Keep both edits description-only: do not change the server projection in `src/tab/view.ts`, the readiness subscription in `src/controller/events.ts`, or the display table in `web/src/shared/tab/flag-display.ts`, and add no new test. Verify by reading both paragraphs against `memoryFlag` in `src/tab/view.ts`; no always-lit claim for the Memory flag should remain anywhere in the spec, and the existing flag-projection cases in `src/tab/view.test.ts` must keep passing unchanged.


* Strengthen the new readiness test so its full-snapshot claim cannot be satisfied by a tab-targeted view.

Existing Issue: The added case in `src/controller/events.test.ts` asserts `emitState` was called once with no arguments, but it wires `wireControllerEvents` without a `tabView` and without a `sendTabView` spy, so the dirty handler always takes its fallback branch whether readiness emits an unlabelled or a tab-labelled dirty. Severity: 4/10

Existing Risk: 4/10 - A future change that makes the readiness broadcast target a tab would send a partial view to clients in production while this test stayed green, leaving the Memory flag stale for every client with no failing test to catch it.

Proposal Risk: 1/10 - The fix only adds a `tabView` spy and a `sendTabView` spy to the test setup; production code, the store-ready handler, and the other three cases stay untouched, so no new behavior is introduced.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "strengthen the readiness test so a tab-targeted broadcast cannot pass as a full snapshot". In `src/controller/events.test.ts`, change the `wireMemoryTabs` helper to call `wireControllerEvents(managers, sinks, tabView)` with a `tabView` spy that returns a `TabView` for any label, and add a `sendTabView` spy to the helper's `sinks`. In the case "broadcasts exactly one full state snapshot when a store becomes ready", keep the `emitState` called-once and no-argument assertions and add `expect(sinks.sendTabView).not.toHaveBeenCalled()`, so a tab-labelled dirty cannot take the tab-view branch unnoticed. Follow the pattern already used in `src/controller/tab-view-events.test.ts`, which supplies both spies to pin the same distinction for transcript dirty events. Do not edit `src/controller/events.ts`; the other three new cases and every existing case must keep passing unchanged.
