# Add keyboard selection and stop confirmation to server rows

**Complexity: 5/10** — ~120 added lines, 5 requirements and 19 test scenarios (p=5.63)

## Goal

Complete keyboard and pointer operation for the dockable servers list.

Canonical source: `product/plans/complete/serve-command.md`.

Dependencies: `serve-command-11-operate-servers-list.md`.

## Requirements

1. Backspace or Delete opens `Stop serving <dir>?` for the current row. Confirming calls the same stop intent as the immediate button (48).
2. Open the selected server through the row-open intent on second click or Enter (49).
3. Maintain keyed selection and modal focus when rows change, including a busy or disconnected row (source UI design 3).

Source requirements: 48, 49. The source plan is authoritative for quoted acceptance wording.

## Design decisions

- Use stable row IDs for current selection and modal confirmation, including after a same-length reorder. When current disappears, select the former position or previous at the end. An in-flight, down or disappeared row cannot send another stop.
- Use the published list selection helper for clamped navigation and `ConfirmDialog` for modal registration, focus containment and cancellation. Track the selected ID, clicked ID, and confirmation ID separately. The preselected first row still needs a first click. Clear click confirmation after keyboard movement or tab deactivation.

## Preserved behavior

None found

## Assumptions

1. `web/src/plugins/api.ts:53` `ConfirmDialog` is published for plugins and takes `confirmDisabled` when the action has become unavailable.

## Existing functionality

1. `web/src/plugins/sessions/SessionList.tsx:38` `listRef` is focused on activation.
2. `web/src/shared/list-selection.ts:8` `nextListSelection` clamps positions and is published at `web/src/plugins/api.ts:145`.
3. `web/src/plugins/schedules/DeleteScheduleDialog.tsx:10` `ConfirmDialog` provides the global modal keyboard behavior.

## Implementation steps

1. Add `web/src/plugins/servers/useServerSelection.ts` for selected, clicked and confirmation IDs, previous selected index, and focus restoration. Update `web/src/plugins/servers/ServerList.tsx`, `ServerRow.tsx` and `servers.css`. Keep the list focusable when empty. Handle recognized list keys when focus is on the list or row so native buttons retain keyboard activation. Dismiss a confirmation if its row disappears and disable confirm if it becomes unavailable. Revalidate its ID before sending `stop`. Describe list keys in `product/specs/servers-tab.md`, `help/servers.md` and `help/keys.md`. Use the open and stop intents the earlier list already owns. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.

## UI design

1. First click selects, second or Enter opens, Up/Down clamp, Home/End jump. Backspace/Delete opens `Stop serving <dir>?` with Stop and Cancel, captive focus and Escape/outside-click/global-close handling like Schedules. Restore list or tab focus on dismissal or removal. Pending and disconnected stops remain disabled. Open always uses the existing `open` intent. Use the shared modal defaults so the confirmation starts with Cancel selected, swallows outside clicks, and protects the underlying tab from Cmd+W. When the selected row disappears choose its former index or previous at the end.

## Tests

`web/src/plugins/servers/ServerList.test.tsx` covers initial selection, first and second click, Enter, clamped arrows and Home/End, both delete keys, Escape, Cancel, default Enter cancellation, outside click, and the global modal close guard. Exercise same-length reorder, removal, empty-to-nonempty and last-row removal, disconnected or busy transitions with a dialog open, and native Stop button keyboard activation.

## Out of scope

Server intent protocol, listener lifecycle, and sessions-list behavior stay with their existing owners.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a two-row docked list use End and Enter, return focus to the servers list, then use Delete, Escape, Backspace and Stop. Check one open, no stop on cancel, then correct selection and focus after removal.
