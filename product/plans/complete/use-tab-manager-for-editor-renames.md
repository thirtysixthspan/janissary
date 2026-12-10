# Use the tab manager for editor file renames

**Complexity: 2/10** — two production files, three requirements, and one regression scenario (p=3.78).

## Goal

Make the editor metadata row apply the same rename rules as the tab strip. A metadata rename to the reserved name `system` currently renames the file on disk even though the tab strip refuses that name.

## Requirements

1. Refuse the exact name `system` from the editor metadata row, matching the item's requirement that renaming an editor file to `"system"` via `renameEditorFile` be refused. Apply the same case and whitespace normalization as the tab strip.
2. Leave the file and the editor's name, path, and open reference intact after that refusal, as required by "without touching the file on disk."
3. Show `Cannot use "system": that name is reserved for the system tab.` as a file-operation notification and refresh the editor after refusal, matching the item's requirement to post the notification and emit `state:dirty` consistently.

## Design decisions

- Resolve the current editor from the file reference and delegate its index and new name to `TabManager.renameTab`, as the item specifies. The same operation can handle future changes to file-rename policy for both entry points.
- Emit the editor refresh when the reserved-name check refuses an editor rename, alongside the existing refresh for other editor rename rejections.

## Preserved behavior

1. An unknown editor reference leaves the file and editor unchanged. The `is a no-op for an unknown file ref` test in `src/editor/rename.test.ts` catches a rename reaching an unrelated editor.
2. A saved editor rename moves the file and retargets its served reference. The `renames a saved file on disk and retargets the ref` test in `src/editor/rename.test.ts` catches a move that leaves the editor on its old file reference.
3. A renamed remote file follows its new name when saved. The `still saves the renamed file to the remote workspace` test in `src/editor/rename-remote.test.ts` catches loss of remote rename and writeback.
4. The tab strip already refuses the normalized reserved name. The `refuses the normalized reserved system alias before changing an editor path or file` test in `src/tab/rename-editor.test.ts` catches a change to its refusal or notification.

## Assumptions

1. `src/tab/lookup.ts:83` resolves `editorTabByUrl` to a live editor tab from the served-file reference.
2. `src/tab/manager.ts:109` resolves `findIndex` synchronously from the tab's stable label.

## Existing functionality

1. `src/tab/operations.ts:111` implements `renameTab` with the editor's watcher, transcript guard, remote-file retargeting, and refusal notification.
2. `src/tab/rename.ts:23` already checks `isReservedTabLabel` after trimming the requested name.

## Implementation steps

1. Route `renameEditorFile` through `TabManager.renameTab`. In `renameTabOp`, emit the editor refresh on the reserved-name refusal and return the established refusal text. Run `$janissary/scripts/run.mjs check-diff`.
2. Add the metadata rename regression in `src/editor/rename.test.ts`. Document the refusal in `product/specs/editor-tab.md` and `documentation/user-documentation/tab-types/editor.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The metadata filename still accepts a rename on Enter and returns focus to the buffer. After typing `system`, the current filename stays visible and the existing file-operation notification explains the refusal.

## Tests

1. In `src/editor/rename.test.ts`, submit `  SyStEm  ` through `renameEditorFile`. Check the canonical notification, the editor refresh, the old reference and disk contents, and the absence of a new file.

## Out of scope

File-navigator rename commands, editor rename gestures, and tab alias policy.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and the editor, remote, and tab-strip rename suites. Open an existing `notes.md` in the scratch app, double-click its metadata filename and enter `  SyStEm  `. Verify the editor still shows `notes.md`, its contents remain on disk, and the notifications feed shows the reserved-name message. A renamed file or missing refusal indicates a regression.
