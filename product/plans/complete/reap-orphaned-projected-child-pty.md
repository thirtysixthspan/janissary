# Reap the PTY of a projected child tab closed during creation

**Complexity: 2/10** — ~3 added production lines, 1 file, 5 requirements and 5 test scenarios (p=4.10).

## Goal

A delegated child's projected tab is created on the near side in two halves: the run is recorded in the projection map, then `HarnessManager.attachRemote` builds the tab's PTY session. During an attach hold, the PTY registration claims the frames the far side replayed for that process id, and a held `child-closed` frame for the same run is delivered to the projection inside that claim. The projection takes its ordinary close path, which removes the run and closes the tab, but `PseudoterminalManager.registerRemotePty` records its session only after the listener attach returns. The result is a PTY session owned by a tab that no longer exists: its output and exit are never routed and it survives until shutdown. This plan reaps that session once creation returns, so a tab closed during its own creation leaves nothing behind.

## Requirements

1. When a replayed `child-closed` frame is claimed while a projected child tab's PTY is being registered, the tab is closed exactly once through the ordinary close path and no PTY session remains registered for its label.
2. The creation path stops when the projected run is gone: it does not clear busy state on a tab that no longer exists.
3. A projected child whose tab survives creation keeps today's behavior: its PTY is registered, output streams, and busy state is cleared.
4. The terminal-frame close path keeps its current behavior: one tab close and one PTY release for a child closed after creation.
5. A held `child-created`/`child-closed` pair delivered when the attach settles (not inside creation) is still netted into one tab created and closed.

## Design decisions

- Re-check the projection map after `attachRemote` returns rather than guarding inside `close`: the re-entrant frame is legitimate and must take the ordinary close path, so the creation caller is the one that knows it may have been closed underneath itself.
- Reap with `this.managers.pty.closeTab(label)` rather than a per-id kill: the PTY registry is keyed by id, but the tab's label is the only identity the projection holds, and `closeTab` is the existing by-label reaper the ordinary close walk already uses.
- Return before `clearBusy`: the tab is gone, so its busy owner was deleted with it; clearing it would address a label that no longer exists.
- Add a PTY registry fake to the test setup so the assertion observes the effect the production registry would show, not just a call count.

## Preserved behavior

1. The terminal frame still closes the projected tab exactly once and releases its PTY once. Representative test: `closes the tab and releases it once on the terminal frame` in `src/remote/attach.test.ts`. Regression it guards: a second close or a lost release when the terminal status arrives after creation.
2. A held created and closed pair still nets into one created and one closed tab. Representative test: `nets a held created and closed pair into one tab created and closed` in `src/remote/attach.test.ts`. Regression it guards: double creation or a missed close when the pair is delivered at attach settlement.
3. A live projected child still streams output and applies lifecycle edges. Representative test: `streams the child output over the existing PTY` and `applies lifecycle edges to the projected tab in order` in `src/remote/attach.test.ts`. Regression it guards: the re-check accidentally reaping a tab that is still alive.

## Assumptions

1. `src/remote/child-tabs.ts:66` `children.set(frame.runId, { processId: frame.id, label });` runs before `attachRemote`, so the map entry identifies the run being created.
2. `src/remote/child-tabs.ts:97` `this.children(entry).delete(runId);` is the first act of `close`, so any close during creation empties the entry the creation set.
3. `src/pseudoterminal-manager.ts:125` `this.ptys.set(id, { session, tabLabel: label });` runs only after `createRemotePtySession` returns, and that function's `channel.attach(id, ...)` is where a held child frame is claimed and delivered.
4. `src/pseudoterminal-manager.ts:203` `closeTab(label: string): void` reaps every non-transport session whose `tabLabel` matches, so it removes the late-registered session by label.

## Existing functionality

1. `PseudoterminalManager.closeTab` (`src/pseudoterminal-manager.ts:203`) already reaps sessions by tab label and is called by the ordinary tab-close walk through `closeTabResources` (`src/tab/cleanup.ts:55`); the fix reuses it.
2. `RemoteChildTabs.close` (`src/remote/child-tabs.ts:96`) already owns the whole close of a projected child: map removal, channel detach, and the tab close. The fix adds no second close path.
3. The session router's hold (`src/remote/channel/sessions.ts:94`) already delivers claimed child frames to the process listener and then to the projection; the fix does not change routing.

## Implementation steps

1. In `src/remote/child-tabs.ts`, in `created()`, after `this.managers.harness.attachRemote(...)` returns, re-check `children.has(frame.runId)`. When the run is gone, call `this.managers.pty.closeTab(label)` and return before `this.managers.tab.clearBusy(label)`. Keep the existing `refresh` early return and the `remote.attach` failure branch untouched. Build: `$janissary/scripts/run.mjs check-diff`.
2. In `src/remote/attach.test.ts`, extend `setup()` with a PTY registry fake: `registerRemotePty` records `id -> label` only after it calls `channel.attach` (mirroring production order), and `pty.closeTab(label)` deletes the entries for that label. Add one projection test that opens the attach hold, holds `created` and `closed` for the same run, sends a `session-state-result` inventory naming that run so reconciliation creates the tab, and then asserts the tab was closed exactly once and the registry holds no entry for the child's label. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/remote/attach.test.ts`, new test `reaps the PTY a replayed close orphans while the projected tab is being created`: covers Requirements 1 and 2 by reproducing the re-entrant claim. Without the fix the PTY registry still holds the child's session after the tab closed; with it the registry is empty.
- `src/remote/attach.test.ts`, existing `closes the tab and releases it once on the terminal frame`: pins Requirement 4.
- `src/remote/attach.test.ts`, existing `nets a held created and closed pair into one tab created and closed`: pins Requirement 5.
- `src/remote/attach.test.ts`, existing `streams the child output over the existing PTY` and `applies lifecycle edges to the projected tab in order`: pin Requirement 3.

## Out of scope

- Reordering the re-entrant claim itself (for example delivering held frames after the PTY is recorded); the entry's own proposal risk note keeps that ordering out of this repair.
- Any change to the router's hold, discard, or child-frame routing.
- Documentation under `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the `src/remote/attach.test.ts` suite pass. Manually, run the new test alone with `npx vitest run src/remote/attach.test.ts -t "reaps the PTY a replayed close orphans"` first against the unfixed `created()` and confirm it fails with a registered PTY for the closed tab's label, then against the fixed code and confirm it passes; the visible failure without the fix is the non-empty registry assertion, and the expected result with it is an empty registry and a single tab close.
