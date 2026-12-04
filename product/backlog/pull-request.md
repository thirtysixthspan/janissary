<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Strengthen the new readiness test so its full-snapshot claim cannot be satisfied by a tab-targeted view.

Existing Issue: The added case in `src/controller/events.test.ts` asserts `emitState` was called once with no arguments, but it wires `wireControllerEvents` without a `tabView` and without a `sendTabView` spy, so the dirty handler always takes its fallback branch whether readiness emits an unlabelled or a tab-labelled dirty. Severity: 4/10

Existing Risk: 4/10 - A future change that makes the readiness broadcast target a tab would send a partial view to clients in production while this test stayed green, leaving the Memory flag stale for every client with no failing test to catch it.

Proposal Risk: 1/10 - The fix only adds a `tabView` spy and a `sendTabView` spy to the test setup; production code, the store-ready handler, and the other three cases stay untouched, so no new behavior is introduced.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "strengthen the readiness test so a tab-targeted broadcast cannot pass as a full snapshot". In `src/controller/events.test.ts`, change the `wireMemoryTabs` helper to call `wireControllerEvents(managers, sinks, tabView)` with a `tabView` spy that returns a `TabView` for any label, and add a `sendTabView` spy to the helper's `sinks`. In the case "broadcasts exactly one full state snapshot when a store becomes ready", keep the `emitState` called-once and no-argument assertions and add `expect(sinks.sendTabView).not.toHaveBeenCalled()`, so a tab-labelled dirty cannot take the tab-view branch unnoticed. Follow the pattern already used in `src/controller/tab-view-events.test.ts`, which supplies both spies to pin the same distinction for transcript dirty events. Do not edit `src/controller/events.ts`; the other three new cases and every existing case must keep passing unchanged.
