# Keep the active tab when a tab is inserted into an earlier group

**Complexity: 2/10** — ~4 added lines in 1 file, 4 requirements, 4 scenarios (p=3.95)

## Goal

A delegated child harness opens in the background in its caller's tab group, and the harness spec promises that "the caller keeps its active tab and keyboard focus". Inserting the child mid-list, when a later group exists, shifts every later tab one index to the right, but the tab manager's active selection is a plain numeric index that the insert does not re-resolve. When the user is viewing a tab after the caller's group, the index then points one tab earlier, often at the new child itself, and the visible tab changes on every background launch. The fix re-resolves the active index by label after every group insert, so the user's view stays put.

## Requirements

1. When a tab is inserted into a group that sits before the active tab, the same tab (by label) stays active afterwards ("Keep the active tab and keyboard focus where they are").
2. When a tab is inserted into the active tab's own group, or a group after it, or appended as a new group, the active tab is unchanged.
3. A background delegated launch whose caller's group precedes the tab the user is viewing leaves that tab active and does not call `setActiveTab` ("the caller keeps its active tab and keyboard focus").
4. Write a test that pins requirement 1 with a real `TabManager` and two groups.

## Design decisions

- Fix `insertTab` in `src/tab/operations.ts`, the single entry point behind `TabManager.insertTabInGroup`, rather than `HarnessTabSpawn.spawnTab`, so every caller (harness launches, ssh tabs, projected remote children) gets the same guarantee. This matches how `moveTabToOtherPane` and `closeTab` re-resolve the active index by label through `port.findIndex`.
- Remember the label at `port.tabs[port.activeTab]` before the insert and reset `port.activeTab` to `port.findIndex(label)` afterwards; when there was no active tab (empty strip), leave the index untouched.
- Foreground launches are unaffected because they call `setActiveTab` on the new tab right after inserting it (see Assumption 2).

## Preserved behavior

1. A new center tab still takes the focused pane: inserting while the right pane is focused gives the tab `pane: 'right'`. Pinned by `insertTab > puts a new tab in the focused pane` in `src/tab/operations.test.ts`.
2. A background delegated launch still opens the child in the caller's group without activating it. Pinned by `HarnessManager delegated launch > creates a fresh workspace clone in the caller group and leaves the active tab alone` in `src/harness/manager.test.ts`.
3. `insertTabInGroup` still places a tab beside its group so the group stays contiguous. Pinned by `insertTabInGroup > inserts a new tab next to its group so the group stays connected` in `src/tab/index.test.ts`.

## Assumptions

1. `src/tab/operations.ts:118` — `insertTab` only does `port.tabs = insertTabInGroup(port.tabs, tab);` and never touches `port.activeTab`.
2. `src/harness/tab-spawn.ts:203` — `if (background === undefined) this.managers.tab.setActiveTab(this.managers.tab.findIndex(label));` — only foreground launches re-select after the insert.
3. `src/tab/utils.ts:31` — `insertTabInGroup` splices the tab after the last member of its group, so tabs of later groups shift right by one.
4. `src/tab/manager.ts:193` — `TabManager.insertTabInGroup` delegates to `tabOperations.insertTab(this, tab)`, and `TabManager` implements `findIndex` on the port.

## Existing functionality

1. `src/tab/operations.ts:76` — `moveTabToOtherPane` sets `port.activeTab = port.findIndex(result.activeLabel)`; the same label re-resolution is reused here.
2. `src/tab/operations.ts:17` — `TabOperationsPort.findIndex(label)` is already part of the port, so no port change is needed.

## Implementation steps

1. In `insertTab` (`src/tab/operations.ts`), capture the active tab's label before calling `insertTabInGroup`, and after assigning `port.tabs`, set `port.activeTab` to `port.findIndex` of that label when a label was captured. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the tests below. Build: `$janissary/scripts/run.mjs check-diff`.
3. Add one sentence to the delegated-child paragraph of `product/specs/harness.md` stating that the caller keeps its active tab even when the user is viewing a tab in a later group.

## Tests

- `src/tab/operations.test.ts` (`insertTab`): with groups 1 = [a] and 2 = [b] and `b` active, inserting a group-1 tab keeps `b` active (requirement 1); inserting a group-2 tab keeps `b` active (requirement 2).
- `src/tab/manager.test.ts`: a real `TabManager` with the seeded root tab in group A and a later group-B tab active; `insertTabInGroup` of a group-A tab leaves the group-B tab active by label (requirements 1 and 4).
- `src/harness/manager.test.ts` (`HarnessManager delegated launch`): with the fake `insertTabInGroup` replaced by one that runs the real `insertTab` over the fake's tabs, and a later-group tab active, a background delegated launch leaves that tab active and never calls `setActiveTab` (requirement 3). The existing fake appends to the end and cannot show the bug.

## Out of scope

- The stale local `tab` reference in `HarnessTabSpawn.spawnTab` after `renumberTabs` copies tabs; unrelated to the active index.
- Any change to `insertTabInGroup` placement rules or to the client.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manually: open two tab groups, run a harness in group 1 that launches a delegated child through the `harness` MCP tool, then switch to a tab in group 2. When the child tab appears in group 1, the group-2 tab must remain the visible, focused tab; a failure shows the view jumping to the new child or to the tab before the one you were on.
