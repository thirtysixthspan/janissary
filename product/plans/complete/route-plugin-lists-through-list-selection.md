# Route the remaining plugin record lists through the shared list-selection rule and hook

**Complexity: 6/10** — ~25 added production lines (the shared no-selection branch, the schedules hook adoption, and the scripts hook sync), 5 production files, 10 requirements and 18 test scenarios (p=5.83)

## Goal

Remove the three hand-rolled copies of the plugin list-selection rule and state that remain outside the published shared module, so a later fix to how a list moves its highlight reaches every list at once. The SQL grid reimplements the movement rule as `nextRowSelection` under a comment claiming a plugin cannot import the shared one, the schedules tab hand-rolls the scroll-into-view and clamp effects the shared hook already owns, and the scripts tab hand-rolls its scroll effect while projecting a name-keyed selection onto rows by hand. The copies have already diverged on the one case they disagree about: with nothing selected, ArrowDown steps to the second row through the shared rule but stays on the first row in the SQL grid.

## Requirements

1. The shared movement rule decides the no-selection start once: with no row selected in a non-empty list, ArrowDown, ArrowUp, and Home select the first row and End selects the last row; an unrelated key leaves the selection empty, and an empty list yields no selection for every key.
2. The SQL grid moves its highlighted row with the shared rule imported through the plugin API, and keeps answers only the grid's own keys: ArrowUp, ArrowDown, Home, and End are claimed, and the left and right arrows stay unclaimed.
3. After Escape clears the SQL grid's highlight, the next ArrowDown highlights the first row again, a shift-held arrow extends a run from there, and the run's rows copy as before.
4. The schedules tab gets its selection state, clamping, and scroll-into-view from `useListSelection` over its flat on-screen entry order: the first row is selected when the list arrives, arrows and Home/End move the selection without wrapping, and a row scrolled out of view is brought back.
5. In the schedules tab, a single click selects a row and returns focus to the list, Enter on the selected row focuses its owning tab, Delete and Backspace on the selected row open the delete confirmation, and Space or `p` on a selected recurring system row pauses or resumes it.
6. Pressing a schedules row's pause or delete icon does not move the selection, and Space or `p` with the list's focus on a button keeps acting on that button rather than on the selected row.
7. The scripts tab keeps name identity for its selection: a click, a keyboard move, or choosing a row after a delete selects by name; inserting a row above the selected name keeps the highlight on that name; a selected name that temporarily leaves the list highlights nothing; and the same name returning re-highlights.
8. In the scripts tab, with no row selected, ArrowDown, ArrowUp, and Home select the first row and End selects the last; Enter and Delete do nothing without a selected row; and keyboard movement scrolls through the shared hook's scroll rule rather than a local effect.
9. Deleting the selected scripts row moves the selection to the next row, or to the previous row when the deleted row was last, and clears it when no row is left; deleting a row that is not selected leaves the selection where it was; pressing a row's Run, Duplicate, or Delete button does not change the selection.
10. No other plugin list changes what a user sees: lists already driven by the shared hook start with their first row selected as before, and the shared rule's change is confined to the no-selection case those lists do not reach while rows exist.

## Design decisions

- The SQL copy's no-selection behavior wins over the shared rule's, per the backlog item: the shared rule is changed so a key from no selection starts on the first row (the last row for End), and every consumer of the rule then agrees. Assumption 3 names the SQL copy; requirement 1 states the decided rule.
- `nextRowSelection` and its import of the standalone-grid comment are deleted from the SQL keys module, leaving `GRID_NAVIGATION_KEYS` there because it is the set the grid answers. The grid's selection module imports `nextListSelection` from the plugin API beside its existing `tryCopyText` import. Assumption 5 names that precedent.
- The schedules tab adopts `useListSelection(entries.length)` exactly as the other hook-driven lists do, accepting the hook's settled initial state — the first row selected — rather than adding an unselected-start mode to a published hook for one list. Its `useState` selection, scroll effect, clamp effect, and local navigation-key set go away; clicks move the highlight through the hook's row-movement method and return focus to the list, and the arrow/Home/End branch goes through the hook's `navigate` with the shared rule, as `HostList` does. The Space/`p`, delete, and Enter branches keep their existing guards on the selected row.
- The schedules keys module keeps re-exporting the shared rule under its existing name, so its colocated test keeps importing `nextSelection` and only the no-selection expectation changes. The schedules tab itself imports the shared rule and hook from the plugin API directly, matching `HostList`.
- The scripts tab keeps its `selectedName` state as the source of truth, because name identity is what its rerender behavior promises (requirement 7) and a bare index in the hook cannot remember a name that is temporarily absent. `rowIndexOf` already projects the name to an index; an effect feeds that index to the hook's `select` method, so the hook owns the scroll-into-view and clamping of its index while the rendered highlight stays derived from the name. Keyboard movement still computes the next index with the shared rule from the name's current index and stores the resulting name, so the no-selection start is whatever requirement 1 decides.
- No change to the plugin API surface: both the rule and the hook are already published there, so `TAB_PLUGIN_API_VERSION` does not move. Assumption 1 names the rule's export.

## Preserved behavior

1. A highlighted SQL row that arrives again as a newly parsed object stays highlighted and keeps the frame's scroll position. The regression to avoid is a state broadcast snapping the highlight back to the first row. Representative test: `stays where the keys left it when the same page arrives again as a new object` in `web/src/plugins/sql/Selection.test.tsx`.
2. A shift-held arrow in the SQL grid extends a run of rows and shrinks it on the way back, and shift+Home/End reach the page ends. The regression to avoid is the shared-rule swap breaking run extension. Representative test: `is a run of rows with shift held, and shrinks again on the way back` in `web/src/plugins/sql/Selection.test.tsx`.
3. In the schedules tab, Home then Enter focuses the owner of the system row that is first on screen. The regression to avoid is keyboard navigation following section order rather than the flat on-screen order. Representative test: `follows the on-screen order for keyboard focus, so Home then Enter focuses the system row` in `web/src/plugins/schedules/SchedulesTab.test.tsx`.
4. Pressing a schedules row's delete icon opens that row's confirmation without moving the selection, and confirming it deletes that row. The regression to avoid is the hook adoption making an icon press select its row. Representative test: `asks before deleting only the schedule in the row whose icon was pressed` in `web/src/plugins/schedules/SchedulesTab.test.tsx`.
5. In the scripts tab, inserting a row above the selected name keeps the highlight on the same name. The regression to avoid is the hook projection turning the selection into a bare index that now names a different row. Representative test: `keeps the highlight on the same name when a row is inserted above it` in `web/src/plugins/scripts/ScriptsTab.test.tsx`.
6. A scripts name that leaves the list highlights nothing, and the same name returning re-highlights. The regression to avoid is the hook's clamping inventing a selection while the name is absent. Representative test: `highlights nothing when the selected name is removed, and highlights it again when the name returns` in `web/src/plugins/scripts/ScriptsTab.test.tsx`.
7. Confirming a delete of the selected scripts row in the middle selects the next row, including after a rerender drops the deleted row. The regression to avoid is the projection losing the post-delete name the confirm handler chose. Representative test: `moves the selection to the next row after a confirmed delete of a selected row in the middle` in `web/src/plugins/scripts/ScriptsTab.test.tsx`.
8. Pressing a scripts row's Run or Duplicate button sends its intent, keeps the selection, and returns focus to the tab. The regression to avoid is the hook sync effect moving the highlight when a row button is pressed. Representative test: `sends %s as %s with the row name, keeps the selection, and returns focus to the tab` in `web/src/plugins/scripts/ScriptsTab.test.tsx`.

## Assumptions

1. The shared rule is published from `web/src/plugins/api.ts:146`: `export { nextListSelection } from '../shared/list-selection';`.
2. The shared hook is published from `web/src/plugins/api.ts:181`: `useListSelection,` in the export block from `../shared/list-selection`.
3. The SQL copy's no-selection rule is `web/src/plugins/sql/sql-keys.ts:29`: `if (at === null) return key === 'End' ? rows - 1 : 0;`.
4. The shared rule's current no-selection rule steps from index 0 at `web/src/shared/list-selection.ts:9`: `const index = selected ?? 0;`, which makes ArrowDown from no selection yield index 1.
5. The SQL selection module already imports from the plugin API at `web/src/plugins/sql/selection.tsx:7`: `import { tryCopyText } from '../api';`.
6. The shared hook starts a non-empty list with its first row selected at `web/src/shared/list-selection.ts:46`: `useState<number | null>(length === 0 ? null : 0)`, and promotes a null selection to 0 when the length changes at line 59.
7. The scripts name-to-index projection exists at `web/src/plugins/scripts/scripts-keys.ts:13`: `export function rowIndexOf(rows: readonly { readonly name: string }[], name: string | null): number | null`.
8. The schedules tab's flat on-screen order is its `entries` value at `web/src/plugins/schedules/SchedulesTab.tsx:28`: `const entries = sections.ordered;`.
9. The hook's row-movement method for clicks is `select` at `web/src/shared/list-selection.ts:88`, and its keyboard method is `navigate` at line 79, both returned in the `ListSelection` type.

## Existing functionality

1. Hook-driven record lists to mirror: `useListSelection` at `web/src/plugins/hosts/HostList.tsx:34` with `navigate(event.key, nextListSelection)` at line 75, and the same shape in `ConversationList.tsx:22` and `SessionList.tsx:28`.
2. The renaming re-export pattern the schedules keys module already uses at `web/src/plugins/schedules/schedules-keys.ts:6`: `export { nextListSelection as nextSelection } from '../api';`.
3. The published-hook identity pin at `web/src/plugins/api.test.ts:247`: `expect(nextListSelection).toBe(sharedNextListSelection);`.
4. The hook's scroll and clamp effects at `web/src/shared/list-selection.ts:49` and line 57, which replace the schedules tab's two local effects and the scripts tab's local scroll effect.

## Implementation steps

Land in the order below, keeping the diff check green after each step. After each step, run `$janissary/scripts/run.mjs check-diff` and fix any failure before moving on.

1. In `web/src/shared/list-selection.ts`, decide the no-selection case in `nextListSelection` per requirement 1 and update its header comment. Update the pinned expectations in `web/src/shared/list-selection.test.ts` and `web/src/plugins/schedules/schedules-keys.test.ts` (ArrowDown from no selection now yields the first row). No other test file pins a non-null start from the shared rule.
2. In `web/src/plugins/sql/sql-keys.ts`, delete `nextRowSelection` and the comment claiming a plugin cannot import the shared rule, keeping `GRID_NAVIGATION_KEYS`. In `web/src/plugins/sql/selection.tsx`, import `nextListSelection` from `../api` and call it where `nextRowSelection` was called. In `web/src/plugins/sql/sql-keys.test.ts`, delete the `nextRowSelection` suite and keep the navigation-keys suites; the grid case pinning ArrowDown from no selection is the existing Escape case in `Selection.test.tsx`, which must keep passing.
3. In `web/src/plugins/schedules/SchedulesTab.tsx`, replace the `selected` state, its scroll effect, its clamp effect, and the local navigation-key set with `useListSelection(entries.length)` destructured as `listRef`, `selected`, `navigate`, and `select` (the list ref keeps the existing `containerRef` name so the focus calls below it do not change). Route the arrow/Home/End branch through `navigate(e.key, nextListSelection)` with the shared rule imported from `../api`, and a row click through `select(i)` followed by focusing the container. Drop the `nextSelection` import from the tab; `canPauseRow` still comes from `schedules-keys`. Update the pinned expectations in `SchedulesTab.test.tsx` that assumed no row is selected on arrival: the delete-icon and pause-button cases now assert the selection stays where it was (the first row), the keyboard-movement comment names the first row as selected on arrival, and the Space/`p` case drops its opening no-selection press while keeping the Home, modifier, and target assertions.
4. In `web/src/plugins/scripts/ScriptsTab.tsx`, keep `selectedName` and the `rowIndexOf` projection, delete the local scroll effect and its `useRef` container, and take `listRef` and `select` from `useListSelection(rows.length)` imported from `../api`. Add an effect that feeds the projected index to `select` whenever it is non-null. Keyboard movement keeps computing the next index through `nextListSelection` and storing the resulting name. Update the two no-selection ArrowDown expectations in `ScriptsTab.test.tsx` to the first row.
5. Update the specs and public documentation named in the Tests section. Run `$janissary/scripts/run.mjs check-diff` and confirm it is clean.

## UI design

1. The SQL grid looks and behaves as before: a page arrives with its first row highlighted, arrows move the highlight a row at a time and stop at the ends, Escape clears it, and the next arrow starts again from the first row.
2. The schedules tab now shows its first row selected when the list arrives (and when an empty list gains its first row), matching the sessions, conversations, and hosts lists. Enter, Delete, and Space/`p` therefore act on that first row without a preliminary click or Home press; on an empty list there is no selected row and those keys do nothing, as before.
3. The scripts tab looks as before — no row is highlighted until one is clicked or a navigation key selects it — except that the first ArrowDown from no selection now selects the first row instead of the second, so all three lists start a keyboard selection on the first row the same way.
4. Focus behavior is unchanged in all three tabs: row clicks and row-button presses return focus to the list container, and keys aimed at a focused button stay with that button in the scripts and schedules tabs.

## Tests

- **`web/src/shared/list-selection.test.ts`**: the no-selection case now expects the first row for ArrowDown, ArrowUp, and Home from no selection, the last row for End, `null` for an unrelated key, and `null` for an empty list (requirement 1).
- **`web/src/plugins/schedules/schedules-keys.test.ts`**: the `nextSelection` no-selection expectation follows requirement 1 (requirement 6's unchanged re-export).
- **`web/src/plugins/sql/sql-keys.test.ts`**: the `nextRowSelection` suite is deleted with the function; the navigation-keys cases (the claimed set, and no left/right arrows) stay (requirement 2).
- **`web/src/plugins/sql/Selection.test.tsx`**: unchanged and must stay green, including `is left by Escape, and starts again on the first row from the next arrow`, which pins ArrowDown from no selection in the grid (requirements 2 and 3).
- **`web/src/plugins/schedules/SchedulesTab.test.tsx`**: keyboard movement (first ArrowDown from the initially selected first row reaches the second row), Home/Enter owner focus, delete and pause icon presses leaving the selection in place, and Space/`p` target and modifier gating stay green with the arrival-selection expectations updated as step 3 describes (requirements 4–6).
- **`web/src/plugins/scripts/ScriptsTab.test.tsx`**: movement from a clicked row, Home/End, the name-identity rerenders, the absent-name round trip, post-delete selection, and row-button selection preservation stay green; the two first-ArrowDown-from-no-selection cases now expect the first row (requirements 7–9).
- **`web/src/plugins/api.test.ts`** and the other re-export suites (`sessions-keys.test.ts`, `conversation-list-keys.test.ts`, `hosts-keys.test.ts`, `connection-list-keys.test.ts`, `result-keys.test.ts`): unchanged and must stay green, pinning requirement 10.

## Out of scope

- The file navigator's own keyboard rule, which is not the shared list rule and whose no-selection ArrowDown behavior its spec states separately. It does not import `nextListSelection` and is untouched.
- Changing the shared hook's initial selection for the lists that already use it, or adding an unselected-start mode to the published hook.
- The schedules tab's known keyboard-target divergence from the scripts tab (keys on a focused button acting on the selection), which an earlier plan recorded as the owner's separate decision.
- Any change to the plugin API version or to what `../api` publishes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it is clean. Then confirm the three lists agree by hand in a running app: open the SQL tab, clear the highlight with Escape, and press ArrowDown (the first row highlights); open the schedules tab and press ArrowDown (the selection moves from the first row to the second) and Home then Enter (the first row's owner tab focuses); open the scripts tab, press ArrowDown with nothing selected (the first row selects), click the second row, and insert a create above it (the highlight stays on the clicked name). A list that still steps to the second row from no selection, or a schedules list with nothing selected on arrival, means its copy was missed.
