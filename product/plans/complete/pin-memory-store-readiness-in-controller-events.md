# Pin memory store readiness in controller event tests

**Complexity: 1/10** — test-only change: 0 production lines/files, 4 requirements and 4 scenarios (p=3.31).

## Goal

The controller's `memory: store-ready` subscription matches a store id to a tab, flips that tab's `memoryReady`, and asks for a full state broadcast. Nothing currently pins that wiring, so a future change to the id match or the dirty broadcast could silently leave a local harness's Memory flag stale for every client while every existing test stayed green. Add colocated cases that pin the observable flag transition and broadcast at the controller boundary. No production behavior changes.

## Requirements

1. "only the matching tab's `memoryReady` becomes true" when a store-ready event names that tab's retained store id.
2. "the unmatched tab is left alone" when a store-ready event names another tab's store.
3. "an emission for an unknown id produces no `emitState`" and leaves both tabs' readiness untouched.
4. "a matching emission produces exactly one `emitState` call with no tab argument, meaning a full snapshot".

## Design decisions

- This is a test-only repair: production files stay byte-for-byte unchanged, and the cases are added to the existing `src/controller/events.test.ts`.
- The cases go inside the existing `describe('the bus subscriptions the controller projects onto clients', ...)`, because this listener is another bus event projected onto what clients see.
- Each case wires managers whose `tab.tabs` holds two harness tabs — one carrying a `memoryStoreId`, one without — leaving the existing single-tab `wire()` helper untouched for the tests that already use it.
- The producer is exercised through the typed bus with `messageBus.emit('memory', { type: 'store-ready', memory: '<id>' })`, not through a real SQLite store.
- The broadcast is pinned by call count and arguments, so a tab-targeted view cannot pass in place of a full snapshot.
- The file's existing top-level `afterEach(() => messageBus.clear())` isolates subscriptions between cases; no new cleanup is introduced.
- No spec change is needed: `product/specs/tabs.md` and `product/specs/agent-memory.md` already state the readiness behavior that these cases pin.

## Preserved behavior

1. The controller's layout and selection projections keep reaching their sinks unchanged, with no existing case rewritten or removed. The existing test `it('projects a layout update field for field')` pins this.
2. The PTY exit path keeps broadcasting before recovery and closing only the matched local tab, with its existing cases untouched. The existing test `it('broadcasts a server PTY exit before handing its id to system-shell recovery')` pins this.
3. The tab view keeps store id and readiness off the wire while projecting the flag, with `src/tab/view.ts` unedited. The existing test `it('never puts the store id or readiness on the wire')` in `src/tab/view.test.ts` pins this.
4. A memory action keeps publishing readiness when it closes its store handle, with `src/memory/with-store.ts` unedited. The existing with-store tests pin this.

## Assumptions

1. `src/controller/events.ts:27` — `messageBus.on('memory', 'store-ready', ({ memory }) => {` is the only subscriber that mutates `memoryReady` in response to this event.
2. `src/memory/with-store.ts:19` — `messageBus.emit('memory', { type: 'store-ready', memory });` is the event's producer.
3. `src/bus.ts:178` — `type MemoryEvent = { type: 'store-ready'; memory: string };` fixes the payload shape, and `src/bus.ts:200` fixes the `memory` channel.
4. `src/tab/types.ts:450-452` — `memory`, `memoryStoreId`, and `memoryReady` are plain `Tab` fields, so a test can set them directly on a tab made by `makeTab`.
5. `src/controller/events.test.ts:9` — `afterEach(() => messageBus.clear());` already runs after every case in the file.
6. `src/controller/types.ts:6` — `emitState: () => void;` takes no argument, so a zero-argument call is a full snapshot.

## Existing functionality

1. `src/controller/events.test.ts:45` — the describe block `'the bus subscriptions the controller projects onto clients'` is the home for the new cases.
2. `src/controller/events.test.ts:2` — `wireControllerEvents` is the existing entry point the cases call directly.
3. `src/controller/events.test.ts:4` — `makeTab` from `../tab/index.js` creates the harness tabs the cases mutate.
4. `src/controller/events.test.ts:56-66` — `vi.fn()` sink spies are the existing pattern for observing what the controller emits.
5. `src/bus.ts:206` — `messageBus` supplies the typed emit and the `clear()` used by the file's `afterEach`.

## Implementation steps

1. In `src/controller/events.test.ts`, add four cases at the end of the existing `'the bus subscriptions the controller projects onto clients'` describe. Each builds its own `managers` with `tab.tabs` holding two harness tabs (view `harness`, `memory: true`): one with `memoryStoreId: 'store-1'` and no `memoryReady`, one with no store id. Wire it with `wireControllerEvents(managers, sinks)` where `sinks.emitState` and `sendPty`/`sendPtyExit` are `vi.fn()` spies, then emit the `memory` `store-ready` event with the chosen id. Keep the existing `wire()` helper and every existing case unchanged. The file is 133 lines and the addition stays under the 200-line limit, so no new module is needed. Build command: `npm --silent run check:diff -- --quiet` — rerun it after the edit and fix any failure before reporting the step done.

## UI design

1. None — no user-facing surface changes; the existing Memory flag's ready and absent states are unchanged.

## Tests

- `src/controller/events.test.ts`, requirement 1: emit `store-ready` with `memory: 'store-1'` and assert the tab carrying that id has `memoryReady === true`.
- `src/controller/events.test.ts`, requirement 2: the same emission leaves the tab without a store id with `memoryReady` unset.
- `src/controller/events.test.ts`, requirement 3: emit `store-ready` with an id no tab carries and assert `emitState` was not called and neither tab's readiness changed.
- `src/controller/events.test.ts`, requirement 4: on a matching emission assert `emitState` was called exactly once with zero arguments.
- All four rely on the file's existing `afterEach(() => messageBus.clear())`; no additional test file is created.

## Out of scope

Edits to `src/controller/events.ts`, `src/memory/with-store.ts`, `src/tab/view.ts`, any functional spec, help page, or user/developer documentation; any PR description correction; and every other backlog entry.

## Verification

Run `npm --silent run check:diff -- --quiet` after the test edit; it must be green. Then read the four cases and confirm each assertion would fail if the id match were removed, if the wrong tab were flipped, or if the dirty broadcast were dropped or given a tab argument. Confirm the diff changes only `src/controller/events.test.ts` plus this plan and the PR backlog entry.
