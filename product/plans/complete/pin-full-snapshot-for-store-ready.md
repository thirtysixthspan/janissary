# Pin a full snapshot for the store-ready broadcast

**Complexity: 1/10** — test-only change: 0 production lines/files, 4 requirements and 4 readiness scenarios (p=3.31).

## Goal

The readiness case added to `src/controller/events.test.ts` claims a store-ready event broadcasts exactly one full state snapshot, but it wires `wireControllerEvents` without a `tabView` or a `sendTabView` sink. The dirty handler therefore always takes its full-snapshot fallback, so a future change that labels the readiness dirty with a tab would send a partial view to clients while this case stayed green. Strengthen the case so it can tell the two paths apart. No production behavior changes.

## Requirements

1. "change the `wireMemoryTabs` helper to call `wireControllerEvents(managers, sinks, tabView)` with a `tabView` spy that returns a `TabView` for any label".
2. "add a `sendTabView` spy to the helper's `sinks`".
3. "keep the `emitState` called-once and no-argument assertions".
4. "add `expect(sinks.sendTabView).not.toHaveBeenCalled()`".

## Design decisions

- This is a test-only repair: `src/controller/events.ts` and every other production file stay byte-for-byte unchanged.
- The change lands in `src/controller/events.test.ts`, in the existing `wireMemoryTabs` helper and its one readiness case, so the other three readiness cases and every pre-existing case keep their current setup and assertions.
- The tab view spy returns a `TabView` for any label, making the tab-view branch reachable if a readiness dirty ever carries a `tab`.
- Supplying a `sendTabView` spy keeps the negative assertion observable; without the sink the handler would fall back to `emitState` even for a tab-labelled dirty.
- The pattern comes from `src/controller/tab-view-events.test.ts`, which supplies both spies to pin the same tab-view versus full-snapshot distinction for transcript dirty events.
- No spec or help change is needed: the repair adds no user-visible behavior, and the readiness and broadcast behavior is already described in `product/specs/agent-memory.md` and `product/specs/tabs.md`.

## Preserved behavior

1. A store-ready event still flips only the tab that carries the matching store id, and leaves the tab without a store id untouched. The existing test `it('marks the tab carrying the ready store id as memory ready')` in `src/controller/events.test.ts` pins this.
2. A store id no tab carries still produces no state emission. The existing test `it('broadcasts no state for a store id no tab carries')` in `src/controller/events.test.ts` pins this.
3. A transcript dirty naming a tab still sends one tab view and no full snapshot. The existing test `it('sends only the named tab view for a transcript dirty')` in `src/controller/tab-view-events.test.ts` pins this.
4. A server PTY exit still broadcasts before recovery claims its id. The existing test `it('broadcasts a server PTY exit before handing its id to system-shell recovery')` in `src/controller/events.test.ts` pins this.

## Assumptions

1. `src/controller/events.ts:16-19` — the dirty handler takes the tab-view branch only when `tabView?.(tab)` returns a view and `sinks.sendTabView` exists: `if (view && sinks.sendTabView) sinks.sendTabView({ tab: view }); else sinks.emitState();`.
2. `src/controller/events.ts:31` — the readiness producer emits an unlabelled dirty: `messageBus.emit('state', { type: 'dirty' });`.
3. `src/controller/types.ts:6-7` — `emitState: () => void;` takes no argument and `sendTabView?` is optional, so a zero-argument `emitState` call is the full snapshot.
4. `src/controller/tab-view-events.test.ts:11-17` — `const view = { label: 'work' } as TabView;` and the sinks object holding `sendTabView: vi.fn()` are the established spy pattern for this distinction.
5. `src/controller/events.test.ts:137-160` — `wireMemoryTabs` owns the two harness tabs, the managers, and the sinks used by all four readiness cases, so changing it strengthens only the shared setup.
6. `src/controller/events.test.ts:9` — `afterEach(() => messageBus.clear());` isolates subscriptions between cases; no new cleanup is needed.

## Existing functionality

1. `src/controller/events.ts:12` — `wireControllerEvents` already accepts `tabView?: (label: string) => TabView | undefined` as its third argument.
2. `src/controller/events.ts:18` — the existing `sinks.sendTabView` branch is what a tab-labelled dirty would reach.
3. `src/controller/events.test.ts:137` — `wireMemoryTabs` is the helper used by all four store-ready cases.
4. `src/controller/tab-view-events.test.ts:6` — `import type { TabView } from '../protocol.js';` provides the type to reuse with the repository's NodeNext import extension.
5. `src/bus.ts` — `messageBus.emit` and `messageBus.clear()` drive the event and isolate the cases.

## Implementation steps

1. In `src/controller/events.test.ts`, import `type { TabView } from '../protocol.js'` alongside the existing imports. In `wireMemoryTabs`, create `const tabView = vi.fn(() => ({ label: 'work' } as TabView));`, add `sendTabView: vi.fn()` to the `sinks` object, and pass `tabView` as the third argument of `wireControllerEvents(managers, sinks, tabView)`. Leave the tabs, managers, other sinks, and the helper's return unchanged. The file is 196 lines and gains only a few, so it stays under the 200-line limit and no module extraction is needed. Build command: `npm --silent run check:diff -- --quiet`; fix any failure before continuing.
2. In the case `it('broadcasts exactly one full state snapshot when a store becomes ready')`, keep both `emitState` assertions as they are and add `expect(sinks.sendTabView).not.toHaveBeenCalled()`. A tab-labelled readiness dirty would now resolve through the `tabView` spy and reach the `sendTabView` spy, failing this new assertion, while an unlabelled dirty still reaches `emitState`. Build command: `npm --silent run check:diff -- --quiet`; rerun it after the edit and fix any failure before reporting the step done.

## UI design

1. None — no user-facing surface changes; the Memory flag's ready and absent states are unchanged.

## Tests

- `src/controller/events.test.ts`, requirement 1: the `wireMemoryTabs` setup supplies a `tabView` spy that returns a `TabView` for any label and passes it to `wireControllerEvents`.
- `src/controller/events.test.ts`, requirement 2: the same setup supplies a `sendTabView` spy among its sinks.
- `src/controller/events.test.ts`, requirement 3: the readiness case still asserts `emitState` was called once and with no arguments.
- `src/controller/events.test.ts`, requirement 4: the readiness case asserts `sendTabView` was not called, so a tab-targeted broadcast cannot pass as a full snapshot.
- The three other store-ready cases and every pre-existing case keep running unchanged; no new test file is created.

## Out of scope

Edits to `src/controller/events.ts`, any other production file, any functional spec, help page, or user/developer documentation; any PR description correction; and every other backlog entry.

## Verification

Run `npm --silent run check:diff -- --quiet` after each implementation step; it must stay green. Then read `src/controller/events.test.ts:188-195` together with `src/controller/events.ts:16-19` and confirm that a readiness dirty carrying a `tab` would call the new `sendTabView` spy and fail the new negative assertion, while the current unlabelled dirty still calls `emitState` once with no arguments. Confirm the diff touches only `src/controller/events.test.ts`, this plan, and the pull request backlog entry.
