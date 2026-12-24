# Take keyboard focus as soon as a modal dialog appears

**Complexity: 1/10** — ~4 added lines, 1 file, 2 requirements (p=3.40).

## Goal

Stop the overwrite prompt from losing keyboard focus when it is answered right after it appears. The prompt takes focus in a passive effect, which React runs some time after it puts the prompt on screen. If Cancel is clicked in between, the buffer is focused first, the late effect then moves focus to the closing dialog, and removing the dialog drops focus on the page body. Typing goes nowhere until the user clicks the buffer. The EditorTab test "shows the existing prompt when a first save reports a create collision, and Cancel refocuses the dirty buffer" fails at random in CI because a loaded runner sometimes clicks inside that gap.

## Requirements

1. Answering the overwrite prompt returns keyboard focus to the buffer even when the answer arrives immediately after the prompt appears. The editor spec says: “Either answer returns keyboard focus to the buffer, so typing continues”.
2. A modal dialog holds focus and receives keys from the moment it is on screen. The editor spec says: “this prompt is modal — all keyboard and click input is trapped until a choice is made”.

## Design decisions

- Run the focus and listener setup of `useDialogKeyboard` in a layout effect, which React runs in the same commit that adds the dialog. No click or key can arrive between the two. See assumption 1.
- Fix the shared hook and not the editor's cancel handler. The late focus comes from the hook, so every dialog that hands focus back on close has the same gap.
- Keep the failing test as it is. Its assertion is correct, and a wait would hide the defect, because focus never returns by itself.
- Extend the hook's leading comment to say why it uses a layout effect, so that the choice is not reverted.

## Preserved behavior

1. A dialog's own first field still ends up focused. The dialog element must never take focus from it. Pinned by `focuses Name after the dialog takes focus` in `web/src/plugins/hosts/HostForm.test.tsx`.
2. A launch dialog with remembered settings still focuses its submit button. The dialog element must never keep focus instead. Pinned by `focuses the submit button on mount when a remembered selection was restored` in `web/src/shared/use-launch-dialog.test.tsx`.
3. Closing a dialog removes its listeners. A closed dialog must never swallow keys or clicks. Pinned by `removes both capture listeners on unmount` in `web/src/shared/useDialogKeyboard.test.tsx`.
4. Each prompt in a quit walk takes focus as it replaces the previous one. Pinned by `focuses each step dialog when it mounts` in `web/src/unsaved-work/CloseSaveGuard.quit-walk.test.tsx`.

## Assumptions

1. The hook does its setup in a passive effect: `web/src/shared/useDialogKeyboard.ts:34`, `useEffect(() => {`, followed by `dialogRef.current?.focus();`.
2. A refused save opens the prompt after an awaited reply, outside any input event, so React does not flush the passive effect with the commit: `web/src/editor/useEditorFile.ts:58`, `if (error === SAVE_CONFLICT_ERROR) {`.
3. Cancel focuses the buffer inside the click handler: `web/src/editor/EditorTab.tsx:188`, `onCancel={() => { file.dismissConflict(); refocusBuffer(); }}`.

## Existing functionality

1. `useDialogKeyboard` in `web/src/shared/useDialogKeyboard.ts:28` already owns focus, key, and click wiring for the modal dialogs.
2. `QuestionPanel` already uses a layout effect for focus work that must happen within a commit: `web/src/shared/questions/QuestionPanel.tsx:38`, `useLayoutEffect(() => {`.

## Implementation steps

1. In `web/src/shared/useDialogKeyboard.ts`, change the hook's `useEffect` to `useLayoutEffect` and extend the leading comment with the reason. Run `$janissary/scripts/run.mjs check-diff`.
2. Add the tests below and confirm that each fails with the old effect. Run `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/editor-tab.md`, say that focus returns to the buffer however soon the prompt is answered. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `web/src/editor/EditorTab.test.tsx`, requirement 1: a refused save raises the prompt, and Cancel is clicked in the same step that adds it to the page. The buffer has focus afterward. This forces the order that CI hits by chance.
- `web/src/shared/useDialogKeyboard.test.tsx`, requirement 2: a dialog is opened outside an input event. When it first appears in the page it has focus, and a mapped key reaches it.
- The existing test named in the goal stays unchanged and must pass in repeated runs under CPU load.

## Out of scope

- Focus handling in overlays that do not use `useDialogKeyboard`, such as pickers and the find overlay.
- Changes to the overwrite prompt's wording, choices, or key bindings.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then open a file in a scratch instance, type into it, change the file on disk, and save so that the server refuses the write. Click Cancel in the same moment the prompt appears and type again. The new text appears in the buffer. Before the fix the text is lost and focus is on the page body.
