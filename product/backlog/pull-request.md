<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Update the memory-flag descriptions that still claim one always-lit state now that local stores project an absent state.

Existing Issue: The tab metadata spec and the client flag-display comment still describe the Memory flag as a single green state fixed at launch, while the commit makes a fresh local harness project a distinct absent state until a memory action creates the store. Severity: 5/10

Existing Risk: 4/10 - An implementer or reviewer reading those descriptions will treat the absent state as a deviation and drop it, leaving a fresh local harness with no way to show that its store does not exist yet.

Proposal Risk: 1/10 - These are description-only corrections; the state projection and client rendering stay exactly as shipped, so the only residual risk is a wording mismatch with a future display change.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "update the memory flag descriptions that still claim one always-lit state". In `product/specs/tabs.md`, rewrite the Metadata-row paragraph that begins "The memory flag has one state" so it describes the two states the server now projects from `memoryFlag` in `src/tab/view.ts`: `memory` for a ready local store or a harness with no retained local id, and `memoryAbsent` for a local store whose file has not been created or has gone away, and state that the id is never on the wire. In `web/src/shared/tab/flag-display.ts`, correct the `tabFlagDisplay` header comment that calls `memory` "lit for the tab's whole life" so it no longer contradicts the absent state; leave the `memory` entry itself unchanged, because adding a display entry for the absent state is a separate change. In `src/tab/types.ts`, clarify the comment above the `memory` field so "never the id itself" does not imply the tab holds no id beside the new `memoryStoreId` field. Do not change any flag projection or client rendering here. Verify by reading the three files against `src/tab/view.ts` and `src/controller/events.ts`; the existing flag-projection cases in `src/tab/view.test.ts` must keep passing unchanged.


* Add a colocated test for the memory readiness listener that flips tab readiness and broadcasts state.

Existing Issue: The new `memory: store-ready` subscription in `src/controller/events.ts` matches a store id to a tab, mutates `memoryReady`, and emits `state: dirty`, but `src/controller/events.test.ts` was not extended to pin any of that behavior. Severity: 4/10

Existing Risk: 5/10 - A future change to the id match or the dirty broadcast would silently leave a local harness's Memory flag stale for every client, and no test would catch it because the emitter and the flag projector are each tested only in isolation.

Proposal Risk: 1/10 - The work adds only test cases around unchanged production code; the residual risk is a test that mirrors the implementation instead of the observable flag transition.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "add a colocated test for the memory readiness listener". In `src/controller/events.test.ts`, extend the existing "bus subscriptions the controller projects onto clients" describe with cases that call `wireControllerEvents` on managers whose `tab.tabs` holds two harness tabs, one carrying a `memoryStoreId` and one without, then emit `messageBus.emit('memory', { type: 'store-ready', memory: '<id>' })`. Assert that only the matching tab's `memoryReady` becomes true, that the unmatched tab is left alone, that an emission for an unknown id produces no `emitState`, and that a matching emission produces exactly one `emitState` call with no tab argument, meaning a full snapshot. Use the same `afterEach(() => messageBus.clear())` the file already relies on so subscriptions cannot leak between cases. Do not touch `src/controller/events.ts`, `src/memory/with-store.ts`, or `src/tab/view.ts`; their tests must keep passing unchanged.
