# Keep each session row's last-activity stamp on its tab

**Complexity: 3/10** — ~12 added production lines across 2 files for 7 requirements and 4 scenarios (p=4.67).

## Goal

`SessionsManager` holds the first-seen stamp for each live session row in a map keyed by tab label. Nothing ties an entry to the tab's life, so a tab closed and a new tab opened under a reused label such as `claude` inherits the old stamp: it then shows an old last activity and sorts below older rows although `product/specs/sessions-tab.md` orders the list by most recent activity. The map also grows for the whole run. This plan moves the stamp onto the tab itself, in memory, so a reused name starts fresh with its new tab.

## Requirements

1. The stamp is held on the tab that owns the row, not in a map keyed by tab label, so closing a tab discards its stamp with it.
2. The first time the sessions list sees a tab, its stamp is set to the current time; every later listing of that same tab returns the same stamp.
3. A new tab opened under a previously used label gets a new stamp of its own when first listed, never the stamp of the tab that held the label before it.
4. A label with no open tab stores nothing and returns the current time, because the member row for it is dropped anyway.
5. The signatures of `channelOf` and `sshTabs` do not change, and `src/sessions/snapshot.test.ts` and `src/sessions/rows.test.ts` pass unedited.
6. A reused-label case in `src/sessions/manager.test.ts` lists a remote tab, closes it, opens another under the same label later, and expects the new time.
7. Only in-memory state changes: no wire shape or persisted record changes, and the spec and user documentation gain a sentence recording that a reused label takes its activity from the new tab.

## Design decisions

- The stamp is per-tab state in memory on `TabRuntime`, beside `lastActivity`, because architecture principle 2 puts new per-agent state on the `Tab` record and `TabRuntime` already holds the tab's other in-memory-only timing and identity fields.
- The field is named `sessionSeenAt` and commented as when the sessions list first saw this tab, because the value records the first listing of the row, not the tab's own output activity.
- The `activity` closure resolves the tab through `managers.tab.byLabel(label)` and writes through `tabRuntime` from `src/tab/runtime.ts` only when the field is absent, so the tab's own runtime object is created and reused on later reads.
- For a label with no tab, the closure returns `Date.now()` and stores nothing, because `memberOf` in `src/sessions/snapshot.ts` drops that label anyway and storing it would recreate the unbounded label-keyed map this removes.
- The `stamps` map, its explanatory comment, and its `clear()` line in `dispose()` are deleted, because no label-keyed first-seen state remains for the manager to own.
- The replacement-tab stamp starts fresh even when a tab is replaced in place under the same label, while the stamp still records first-seen rather than last-changed for a live row; that remaining gap is out of scope and kept as stated in the backlog item.

## Preserved behavior

1. A live channel member keeps one stable activity value across repeated listings of the same tab — the regression to avoid is a row's age resetting on every read of the list. Representative test: `lists a live channel as an active row` in `src/sessions/manager.test.ts`, with the member activity pinned by `uses a surviving harness label when it has no title and excludes legacy neutral tabs` in `src/sessions/snapshot.test.ts`.
2. A label whose tab has closed contributes no member row — the regression to avoid is the no-tab branch resurrecting a row for a closed tab. Representative test: `drops a label whose tab has since closed` in `src/sessions/snapshot.test.ts`.
3. An ssh tab row carries the activity the snapshot supplies for its label — the regression to avoid is the ssh listing losing its stamp when it moves onto the tab. Representative test: `lists each ssh tab with its host stripped of the user` in `src/sessions/snapshot.test.ts`.
4. Rows are ordered by most recent activity, newest first, with a group under its launching row — the regression to avoid is regrouping or reordering rows beyond the reused-label correction. Representative test: `orders groups by their launching row, newest first` in `src/sessions/rows.test.ts`.
5. Detached and terminated rows keep the activity their record already carries — the regression to avoid is the live stamp leaking into rows that are no longer live tabs. Representative test: `interleaves live, detached, and terminated groups on one activity ordering` in `src/sessions/rows.test.ts`.

## Assumptions

1. The first-seen map today is `private stamps = new Map<string, number>();` at `src/sessions/manager.ts:38`, with its explanatory comment at lines 35–37.
2. The `activity` closure today is `const stamp = this.stamps.get(label) ?? Date.now();` at `src/sessions/manager.ts:222`, followed by `this.stamps.set(label, stamp)` at line 223, and `dispose()` clears the map at `src/sessions/manager.ts:163` in `this.stamps.clear()`.
3. `TabRuntime` is the tab's in-memory runtime record and already carries `lastActivity?: number` at `src/tab/types.ts:282`, documented there as in-memory only.
4. `tabRuntime(tab)` at `src/tab/runtime.ts:4` lazily creates and returns the tab's runtime object, so writing through it persists on that tab.
5. `memberOf` at `src/sessions/snapshot.ts:32` looks the tab up with `managers.tab.byLabel(label)` and returns nothing when there is no tab, at line 33.
6. `channelOf` calls `activity(label)` for each ordered label at `src/sessions/snapshot.ts:49`, and `sshTabs` calls `activity(tab.label)` at `src/sessions/snapshot.ts:70`, so both paths share the one closure in `snapshot()`.
7. The spec promises the ordering this fixes at `product/specs/sessions-tab.md:66`: `Rows are ordered by most recent activity, newest first.`

## Existing functionality

1. `tabRuntime` in `src/tab/runtime.ts:4` — the lazy runtime accessor the closure writes the new field through.
2. `TabManager.byLabel` in `src/tab/manager.ts:119`, backed by `byLabel` in `src/tab/lookup.ts:18` — returns the live tab for a label, or nothing when no tab bears it.
3. The `activity` closure in `snapshot()` at `src/sessions/manager.ts:221` — the one place both `channelOf` and `sshTabs` receive the stamp function from, so only its body changes.
4. `TabRuntime.lastActivity` at `src/tab/types.ts:282` — the neighbouring in-memory timing field whose placement and comment style the new field follows.

## Implementation steps

Step 1 — add the field. In `TabRuntime` in `src/tab/types.ts`, beside `lastActivity`, add an in-memory `sessionSeenAt?: number` field with a comment saying it is when the sessions list first saw this tab. Build command: `$janissary/scripts/run.mjs check-diff`.

Step 2 — move the stamp onto the tab. In `src/sessions/manager.ts`, import `tabRuntime` from `../tab/runtime.js`, delete the `stamps` map and its explanatory comment, and delete its line in `dispose()`. Change the `activity` closure in `snapshot()` to find the tab with `managers.tab.byLabel(label)`: when there is no tab, return `Date.now()` and store nothing; otherwise read the runtime's `sessionSeenAt`, set it through `tabRuntime` when it is absent, and return it. The signatures of `channelOf` and `sshTabs` do not change. Build command: `$janissary/scripts/run.mjs check-diff`.

Step 3 — pin the reused label with the new test in `src/sessions/manager.test.ts` (see Tests), keeping the fake tab manager's labels backed by persistent tab objects so a close and a reopen under the same label are distinct objects. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Placement and layout: the sessions list keeps its table and docked renderings, its columns, and its grouping; no heading, control, or column changes.
2. Visible effect: a row for a freshly opened tab under a reused label shows a recent last activity and sorts by that new time instead of inheriting the closed tab's older stamp, exactly as a first-opened label already does today.
3. Interaction and accessibility: no new control, label, state word, or key binding is introduced; rows keep their existing actions and tooltip.

## Tests

1. `src/sessions/manager.test.ts`: list a remote tab and record its row's activity, close that tab, open another tab under the same label later with the clock advanced, and expect the new row's activity to be the later time and not the first tab's stamp — requirement 3. On the old code the label-keyed map returns the first stamp, so this case fails before the fix. The same case re-lists the new tab and expects the same new stamp again, pinning requirement 2 for the replacement tab.
2. `src/sessions/snapshot.test.ts` unedited: member rows, dropped closed labels, and ssh rows keep the activity the supplied callback returns — requirements 4 and 5 and preserved behaviors 1–3.
3. `src/sessions/rows.test.ts` unedited: ordering and interleaving of live, detached, and terminated groups are unchanged — requirement 5 and preserved behaviors 4–5.
4. Existing `src/sessions/manager.test.ts` cases keep passing, including `lists a live channel as an active row`, so the fake tab manager change made for case 1 does not alter what the other cases assert.

## Out of scope

- Changing what the stamp means for a live row: it still records when the row was first seen and not when it last changed, so the gap between the column and its spec remains for live rows.
- Persisting the stamp, or carrying it across a restart, a detach, or a reattach as anything other than the new tab's own field.
- Any wire, protocol, persisted-record, client, or help/documentation change: no documented behaviour changes beyond a reused label no longer inheriting a closed tab's stamp.
- The other backlog items, including the remaining label-keyed or positional-argument cleanups.

## Verification

1. `$janissary/scripts/run.mjs check-diff` after each implementation step and again after the tests: lint, typecheck, and the related tests for the changed paths must pass.
2. Spec: `product/specs/sessions-tab.md` gains one sentence beside its ordering sentence at line 66 recording that a tab reusing a closed tab's label takes its activity from when the list first sees the new tab. Reading the section after the edit must show no sentence promising that a reused label keeps the old tab's activity.
3. Manual check: in a scratch instance, open a remote or ssh tab under a label, open the sessions tab and note its last activity, close the tab, open a new tab under the same label, and confirm its row shows a recent activity and sorts as newest. The visible failure this guards against is the new tab showing the closed tab's old activity and sorting below older rows.
4. Documentation: `documentation/user-documentation/tab-types/sessions.md` gains the same sentence beside its sorting sentence. No `help/` page states the old inherited-stamp behaviour, so none changes there.
