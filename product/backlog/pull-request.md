<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Add a colocated test for the memory readiness listener that flips tab readiness and broadcasts state.

Existing Issue: The new `memory: store-ready` subscription in `src/controller/events.ts` matches a store id to a tab, mutates `memoryReady`, and emits `state: dirty`, but `src/controller/events.test.ts` was not extended to pin any of that behavior. Severity: 4/10

Existing Risk: 5/10 - A future change to the id match or the dirty broadcast would silently leave a local harness's Memory flag stale for every client, and no test would catch it because the emitter and the flag projector are each tested only in isolation.

Proposal Risk: 1/10 - The work adds only test cases around unchanged production code; the residual risk is a test that mirrors the implementation instead of the observable flag transition.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "add a colocated test for the memory readiness listener". In `src/controller/events.test.ts`, extend the existing "bus subscriptions the controller projects onto clients" describe with cases that call `wireControllerEvents` on managers whose `tab.tabs` holds two harness tabs, one carrying a `memoryStoreId` and one without, then emit `messageBus.emit('memory', { type: 'store-ready', memory: '<id>' })`. Assert that only the matching tab's `memoryReady` becomes true, that the unmatched tab is left alone, that an emission for an unknown id produces no `emitState`, and that a matching emission produces exactly one `emitState` call with no tab argument, meaning a full snapshot. Use the same `afterEach(() => messageBus.clear())` the file already relies on so subscriptions cannot leak between cases. Do not touch `src/controller/events.ts`, `src/memory/with-store.ts`, or `src/tab/view.ts`; their tests must keep passing unchanged.
