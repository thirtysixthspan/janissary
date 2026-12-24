# Focus a launch dialog's submit button as soon as it appears

**Complexity: 1/10** — ~5 added lines, 1 file, 2 requirements (p=3.44).

## Goal

Stop a reopened launch dialog from taking focus away from the field the user has just moved to. The New harness and New schedule dialogs focus their submit button when they reopen with remembered settings. They do it in a passive effect, which React can run after the dialog is on screen. If the user clicks or tabs to a field in between, the late effect moves focus to the submit button, and typing is lost until they click the field again. The shared dialog hook had the same gap and now uses a layout effect. This moves the submit focus into the same step.

## Requirements

1. A launch dialog reopened with remembered settings has focus on its submit button from the moment it appears. The harness spec says: “When the dialog reopens with remembered settings, keyboard focus lands on **Create** so hitting Return relaunches immediately”.
2. Focus stays in a field the user moves to right after the dialog appears. The work item says these effects “may have the same late-focus gap that PR #2729 fixed in useDialogKeyboard”.

## Design decisions

- Run the submit focus in a layout effect. It sits after the `useDialogKeyboard` call in the same hook, and React runs one component's layout effects in the order they are declared. So the dialog element takes focus first and the submit button keeps it. See assumptions 1 and 2.
- Fix the shared hook and not its two consumers. Neither consumer sets focus itself.
- Leave `web/src/plugins/hosts/HostForm.tsx` alone. Its Name effect is passive too, but the form opens only from a click or key press. React runs passive effects together with the commit for those, so the user has no gap to act in. See assumption 3.
- Add a short comment that says why the effect is a layout effect and why it must follow `useDialogKeyboard`, so that neither choice is reverted.

## Preserved behavior

1. A launch dialog with remembered settings ends up with focus on its submit button. The dialog element must never keep focus instead. Pinned by `focuses the submit button on mount when a remembered selection was restored` in `web/src/shared/use-launch-dialog.test.tsx`.
2. A launch dialog with nothing remembered must never focus its submit button. Pinned by `leaves the submit button unfocused when nothing was remembered` in `web/src/shared/use-launch-dialog.test.tsx`.
3. The New harness dialog must never lose its focus on Create when it reopens. Pinned by `focuses the Create button when reopened with remembered settings` in `web/src/harness/HarnessLaunchDialog.test.tsx`.
4. The New schedule dialog must never lose its focus on Schedule when it reopens. Pinned by `focuses the Schedule button when reopened with remembered settings` in `web/src/ScheduleLaunchDialog/ScheduleDialog.test.tsx`.
5. The host form must never open with focus anywhere but Name. Pinned by `focuses Name after the dialog takes focus` in `web/src/plugins/hosts/HostForm.test.tsx`.

## Assumptions

1. The submit focus runs in a passive effect: `web/src/shared/use-launch-dialog.ts:24`, `useEffect(() => {`, followed by `if (hadRemembered) submitButtonRef.current?.focus();`.
2. The dialog element takes focus in a layout effect: `web/src/shared/useDialogKeyboard.ts:38`, `useLayoutEffect(() => {`, followed by `dialogRef.current?.focus();`.
3. The host form is rendered only by the host list, from state set in click and key handlers: `web/src/plugins/hosts/HostList.tsx:163`, `{editing !== null && (`.
4. Both launch dialogs open from a server message, outside any input event, so React does not run their passive effects with the commit: `web/src/useServerState.ts:68`, `setHarnessLaunch(nextHarnessLaunch);`. Opening from a focused command bar hides the gap, because losing focus there updates state and makes React finish its effects early: `web/src/plugins/shell/ShellTab.tsx:195`, `onBlur={() => { appBar.onFocusChange(false); }}`. The New schedule button in the Schedules tab has no such handler, so the gap shows there.

## Existing functionality

1. `useLaunchDialog` in `web/src/shared/use-launch-dialog.ts:5` owns the submit focus for both launch dialogs.
2. `useDialogKeyboard` in `web/src/shared/useDialogKeyboard.ts:32` already does its focus work in a layout effect for the same reason.

## Implementation steps

1. In `web/src/shared/use-launch-dialog.ts`, change the submit focus from `useEffect` to `useLayoutEffect` and add the comment. Run `$janissary/scripts/run.mjs check-diff`.
2. Add the tests below and confirm that each fails with the old effect. Run `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/harness.md` and `product/specs/scheduling.md`, say that a reopened dialog has focus on its submit button from the moment it appears. The scheduling spec does not mention the submit focus yet, so state it there. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

Both go in `web/src/shared/use-launch-dialog.test.tsx` and open the dialog from a timer, the way a server message does.

- Requirement 1: when the dialog first appears in the page, the submit button has focus.
- Requirement 2: a text field in the dialog is focused in the same step that adds the dialog to the page. The field still has focus after React has finished its effects.

## Out of scope

- `web/src/plugins/hosts/HostForm.tsx`, for the reason given above.
- Other surfaces that take focus on mount in a passive effect, such as the question forms and the context menu.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then, in a scratch instance, open New schedule, fill in a name, and press Escape. Run `schedules`, press its New schedule button, and focus the Name field in the same moment the dialog appears. Type two letters. They appear in the field. Before the fix focus is on the Schedule button and the letters are lost.
