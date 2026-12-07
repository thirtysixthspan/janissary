# Pin the projected child tab release path

**Complexity: 1/10** — test-only: 0 production lines, 0 files, 2 requirements, 1 scenario (p=2.61).

## Goal

`RemoteChildTabs.tabReleased` is the bookkeeping drop that runs when the ordinary tab-close walk releases a projected child tab's label: it deletes the run-id entry and detaches the child's process id from the shared channel. No test exercises its matching branch today, because the only close test sends the terminal child frame, whose path deletes the run entry before the close walk runs. A regression in the release ordering could leave the channel listener attached or the run entry pointing at a closed tab with no failing test. This change adds one regression test that closes the projected tab directly and pins those effects.

## Requirements

1. After a projected child tab is closed directly through the tab manager, an output frame for the child's process id reaches no PTY data listener. (Backlog entry: "output for the child process id reaches no PTY data listener after the detach".)
2. After that direct close, a later child-closed frame for the same run closes no tab a second time. (Backlog entry: "a later child-closed for the same run calls no second closeTab".)
3. The existing terminal-frame close case keeps passing. (Backlog entry: "Keep the existing terminal-frame close case passing.")

## Design decisions

- Add the test to the existing `delegated child projection` describe in `src/remote/attach.test.ts`, reusing its `setup()` fixture and `created`/`closed` frame constants; the caller tab is index 0 and the projected child is index 1.
- Close the projected tab with `h.managers.tab.closeTab(1)` rather than sending child-closed. The fixture's tab mock removes the tab, closes its PTY, and calls `remote.release(label)`, and `RemoteManager.release` is what invokes `RemoteChildTabs.tabReleased`.
- Observe the detach through its effect, not the router's private listener table: subscribe to `messageBus` `pty` `data`, deliver one output for the child id before the close to prove its listener is live, then assert the same output after the close is not delivered.
- Keep the later child-closed assertion as the guard that a stale run entry must not drive a second close.

## Preserved behavior

1. The terminal child-closed frame closes the projected tab and releases it exactly once: `src/remote/attach.test.ts` "closes the tab and releases it once on the terminal frame" must keep passing.
2. A projected child's output streams over the existing PTY while its tab is open: `src/remote/attach.test.ts` "streams the child output over the existing PTY" must keep passing.

## Assumptions

1. `src/remote/manager.ts:200` `release(label)` calls `this.childTabs.tabReleased(label, entry)` for the released label.
2. `src/remote/attach.test.ts:71` the tab mock's `closeTab` splices the tab, calls `managers.pty.closeTab(closing.label)`, then `remote.release(closing.label)`.
3. `src/remote/child-tabs.ts:48` `tabReleased` matches the map entry by the child tab's label, deletes the run entry, and calls `entry.channel.detach(child.processId)`.
4. `src/remote/attach.test.ts:41` the mocked `registerRemotePty` attaches the PTY listener under the recorded child process id (`child1`), so an output frame for that id reaches it until the detach.

## Existing functionality

1. `src/remote/attach.test.ts:21` `setup()` builds the caller tab, the mock managers, the real `RemoteManager`, and the frame helper; the new test reuses it unchanged.
2. `src/remote/attach.test.ts:323` the child-output test subscribes to `messageBus` `pty` `data`; the new test uses the same subscription shape and cleanup.

## Implementation steps

1. Add one test, "detaches a projected child when its tab is closed directly", to the `delegated child projection` describe in `src/remote/attach.test.ts`: frame `created`, subscribe to PTY data, frame an output for `child1` and assert it is delivered, call `h.managers.tab.closeTab(1)`, frame another output for `child1` and then `closed`, unsubscribe, and assert the second output was never delivered, `h.managers.tab.closeTab` was called exactly once with `1`, and one tab remains. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/remote/attach.test.ts`:

- "detaches a projected child when its tab is closed directly": requirement 1 - the pre-close output is delivered and the post-close output is not; requirement 2 - the later child-closed adds no second `closeTab` call.
- Preserved: "closes the tab and releases it once on the terminal frame" (requirement 3) and "streams the child output over the existing PTY".

## Out of scope

- Any production change to `src/remote/child-tabs.ts`; the release path already behaves correctly and this pass only pins it.
- Re-projection or inventory reconciliation after a manual close, which the existing inventory tests cover.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then read the new test and confirm it fails if `entry.channel.detach(child.processId)` is removed from `tabReleased`: the post-close output would reach the still-registered PTY listener and the exact-array assertion would see a second event.
