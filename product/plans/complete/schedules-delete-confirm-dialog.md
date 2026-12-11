# Replace the schedules delete dialog copy with the published confirm dialog

**Complexity: 3/10** — ~18 added production lines in 1 file, 5 requirements and 12 test scenarios (p=4.72); one wrapper body swapped for the published component, no new units.

## Goal

`DeleteScheduleDialog` in the schedules plugin hand-copies the shared confirm contract — its own key map, capture-phase keydown and click-outside listeners, focus-on-mount, and selected-button state — on the stale premise in its header that a plugin may not import the app's confirm shell. `ConfirmDialog` is already published from `web/src/plugins/api.ts` and used by the scripts and SQL delete dialogs, so the copy is pure drift. It also omits the one step that matters: registering as a modal through `openModal()`, which `useDialogKeyboard` does for every shared dialog. While the hand copy is open, the window's Cmd+W consults `isModalOpen()` rather than the dialog's own capture listener (same-target capture listeners cannot stop each other), so pressing Cmd+W closes the schedules tab behind the modal. Replace the copy's body with the published component, keeping the exported name and props so `SchedulesTab` is untouched, and pin the modal registration with a test.

## Requirements

1. `DeleteScheduleDialog` renders the published `ConfirmDialog` with title `Delete schedule "<id>"?`, `confirmLabel="Delete"`, and the existing `onConfirm`/`onCancel`, keeping its exported name and `{ id, onConfirm, onCancel }` props unchanged.
2. While the dialog is mounted it registers as a modal, so `isModalOpen()` is true and window shortcuts that consult it (Cmd+W through `keyboardCaptured`) leave the tab behind it alone; the registration releases when the dialog unmounts.
3. The keyboard and click contract is unchanged: cancel is selected by default, `y` confirms, `n` and Escape cancel, Left/Right move the selection, Enter runs the selected option, every other key is swallowed, a click outside is swallowed without cancelling, clicks inside are left alone, the dialog takes focus on mount, and unmounting releases the keyboard.
4. No hand-rolled key map, global listeners, or selected state remain in `web/src/plugins/schedules/DeleteScheduleDialog.tsx`.
5. `product/specs/scheduling.md` states that the open dialog registers as a modal so window shortcuts do not act on the tab behind it, and that a click outside is swallowed rather than cancelling.

## Design decisions

- Replace the body of `DeleteScheduleDialog` with `ConfirmDialog` imported from `../api`, mirroring `DeleteScriptDialog` and `DeleteRowDialog`, which already made this migration; its title casing (`Delete schedule "<id>"?`) and `Delete`/`Cancel` labels match those dialogs' shape.
- Keep the wrapper component and its props as the schedules plugin's own entry point, so `SchedulesTab.tsx` needs no edit and the dialog test suite keeps addressing the same component.
- Let the published shell own the keyboard map, focus-on-mount, click-outside swallow, and modal registration, rather than reproducing any of it beside the schedules copy.
- Add the modal assertion to the schedules dialog suite in the shape `DeleteScriptDialog.test.tsx` already uses, importing `isModalOpen` from the shared modal signal.

## Preserved behavior

1. The dialog names the schedule it is about to delete; the regression that must never occur is a title that no longer identifies the row. Pinned by `names the schedule it is about to delete` in `web/src/plugins/schedules/DeleteScheduleDialog.test.tsx`.
2. Cancel is selected by default, so a reflexive Enter cancels instead of deleting; the regression that must never occur is Delete becoming the default selection. Pinned by `offers both options, with cancel selected by default`.
3. `y` confirms and `n` and Escape cancel; the regression that must never occur is a shortcut changing sides. Pinned by the `answers %s` cases for `y`, `n`, and `Escape`.
4. Left/Right move the selection and mark the landed-on button, and Enter runs whichever option is selected; pinned by `moves the selection with Left and Right, and marks the button it lands on` and `runs the selected option on Enter, whichever that is`.
5. A key the dialog has no answer for is swallowed and never reaches the tab behind, and a key pressed on the tab behind is still taken by the dialog; pinned by `swallows a key it has no answer for, and stops it reaching the tab behind` and `takes the keyboard from a key pressed on the tab behind`.
6. A click outside the dialog is swallowed so the row behind is not activated, a click inside is left alone, and unmounting releases the keyboard; pinned by `swallows a click outside the dialog, so the row behind is not activated`, `leaves a click inside the dialog alone`, and `releases the keyboard when it unmounts`.

## Assumptions

1. `ConfirmDialog` is published to plugins from `web/src/plugins/api.ts:53` and renders `ConfirmDialogShell` with a fixed `Cancel` label (`web/src/shared/ConfirmDialog.tsx:40`), matching the copy's `Delete`/`Cancel` labels.
2. The shared key map is the copy's map: `y`/`n`/`Enter`/`Escape`/arrow keys with cancel selected by default in `web/src/shared/useConfirmDialogKeys.ts:14`.
3. `useDialogKeyboard` registers the modal while mounted and releases it on cleanup (`web/src/shared/useDialogKeyboard.ts:36` and `:49`), focuses the dialog on mount, and swallows outside clicks, so requirements 2 and 3 need no schedules-side code.
4. `keyboardCaptured` in `web/src/pickers/overlay-registry.ts:93` already consults `isModalOpen()`, so registering through the shared dialog is enough to close the Cmd+W path with no edit there.
5. `SchedulesTab` renders the dialog with only `id`, `onConfirm`, and `onCancel` (`web/src/plugins/schedules/SchedulesTab.tsx:145`), so keeping the wrapper's props leaves the tab untouched.
6. Publishing `ConfirmDialog` was additive and moved no API version (`web/src/plugins/api.ts:49`), so consuming it from another bundled plugin needs no manifest or version change.

## Existing functionality

1. `ConfirmDialog` from `web/src/plugins/api.ts:53`, as consumed by `DeleteScriptDialog` in `web/src/plugins/scripts/DeleteScriptDialog.tsx:16` and `DeleteRowDialog` in `web/src/plugins/sql/DeleteRowDialog.tsx:15`, is the component the schedules body becomes.
2. `useConfirmDialogKeys` in `web/src/shared/useConfirmDialogKeys.ts:9` owns the selected state, key map, and default-cancel selection the copy currently reproduces.
3. `useDialogKeyboard` in `web/src/shared/useDialogKeyboard.ts:27` owns focus-on-mount, the capture listeners, the outside-click swallow, and the `openModal()` registration.
4. The modal-signal test shape in `web/src/plugins/scripts/DeleteScriptDialog.test.tsx:195` (open reports `isModalOpen()`, unmount releases it) is the assertion this suite gains.

## Implementation steps

1. Replace the body of `DeleteScheduleDialog` in `web/src/plugins/schedules/DeleteScheduleDialog.tsx` with the published `ConfirmDialog` from `../api` — title `Delete schedule "<id>"?`, `confirmLabel="Delete"`, and the existing `onConfirm`/`onCancel` — deleting its key map, listeners, selected state, and the stale premise comment, and keeping the exported name and props. Build command for this step: `$janissary/scripts/run.mjs check-diff`.
2. Add the modal-registration assertion to `web/src/plugins/schedules/DeleteScheduleDialog.test.tsx`: while mounted `isModalOpen()` is true, and after unmount it is false again (requirement 2). The existing cases must pass unchanged (requirements 1 and 3, preserved behavior above). Build command for this step: `$janissary/scripts/run.mjs check-diff`.
3. Update the schedules-tab paragraph in `product/specs/scheduling.md` to state that the open dialog registers as a modal so window shortcuts such as Cmd+W do not close the tab behind it, and to describe a click outside as swallowed (the dialog stays open) rather than as cancelling. Build command for this step: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Surface: the schedules tab's delete confirmation, opened by Backspace/Delete on the selected row or by a row's trash icon. Its placement, backdrop, title, and `Delete`/`Cancel` buttons are unchanged because the published shell renders the same `modal` markup and classes the copy used.
2. Interaction: cancel starts selected; `y` confirms, `n` and Escape cancel, Left/Right move the highlight, Enter chooses it; every other key and any outside click is swallowed while it is open.
3. Window shortcuts: while mounted the dialog holds the app-wide modal registration, so Cmd+W/Ctrl+W is a no-op instead of closing the schedules tab underneath it. The registration releases on unmount, when the tab's own keys work again.

## Tests

1. `web/src/plugins/schedules/DeleteScheduleDialog.test.tsx`: add one modal-signal case asserting `isModalOpen()` is true while the dialog is mounted and false after unmount (requirement 2). This case fails against the hand copy, which never registers.
2. The existing cases in that suite — title, default-cancel, button clicks, `y`/`n`/Escape, arrow movement, Enter on the selected option, swallowing an unanswered key and an outside click, leaving an inside click alone, taking a key pressed on the tab behind, and releasing the keyboard on unmount — must pass unchanged, pinning requirements 1 and 3 and every preserved behavior above.
3. `web/src/plugins/schedules/SchedulesTab.test.tsx` must keep passing unchanged, pinning that the tab's confirm/cancel wiring through the wrapper is untouched.

## Out of scope

- `SchedulesTab.tsx` and every other schedules surface: no edit is needed or planned.
- Other hand-rolled dialogs elsewhere in the app: only the schedules copy named by the backlog item migrates here.
- The first ready backlog item (one failure policy for fire-and-forget plugin intents) is deferred separately in the backlog file; it is not part of this change.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (the `npm --silent run check:diff -- --quiet` gate) after each implementation step, and confirm the new modal case fails against the current hand copy and passes with the published dialog. Manual check: open the schedules tab, select a row, press Backspace, then press Cmd+W — before the fix the tab behind closes; after it, both the dialog and the tab stay, and Escape cancels leaving the entry in place.
