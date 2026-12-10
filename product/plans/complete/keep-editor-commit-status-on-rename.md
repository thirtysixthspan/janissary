# Keep editor commit status on the tab through a rename

**Complexity: 4/10** — five production files, five requirements, and seven test scenarios (p=5.14).

## Goal

Keep the editor's commit indicator attached to the tab while a Git operation runs. Renaming the file currently replaces its served-file reference, so the editor can keep spinning after the commit settles. Share the outcome messages already used by the file navigator.

## Requirements

1. Show the outcome and return the indicator to rest if a rename replaces the file reference during a commit. This addresses the item's description of the button becoming "permanently stuck in the `committing` spinner state."
2. Give each new result its own three-second flash, as required by "starting a new commit clears any previous flash timer."
3. Return directly to rest after `Nothing to commit`, following "skip arming the timer when `state === undefined`."
4. Keep a result and its timer tied to their original open tab even when the tab list is reordered or a later editor reuses the label. The item requires updating the "live tab" with the outcome, and the tab's runtime identifies that open incarnation.
5. Test that the existing remote-editor refusal still routes the user to the navigator, as the editor spec states that "the attempt is refused with a notifications line pointing at the navigator."

## Design decisions

- Capture the label, original Git path, and live tab runtime when the commit starts, from the item's requirement to snapshot the label and file path at entry. Resolve the editor by label for each status change and verify the runtime before applying it.
- Track the commit's timer with the tab runtime and release it on a new commit, close, and shutdown. Clearing that record also revokes a pending status callback.
- Use the file navigator's four outcome formatters. Pass the original Git error to the shared formatter and preserve the existing full-output attachment.

## Preserved behavior

1. The click commits exactly the selected file after saving. The `arms committing, runs the commit cycle on the single file, and reports success` test in `src/editor/commit.test.ts` catches a wider Git path or missing success notification. The `arms the commit only after the save resolves, with a sync message naming the file` test in `web/src/editor/editor-file-commands.test.ts` catches a premature commit.
2. Concurrent clicks while Git is running yield one operation. The `ignores a second call while one is already committing` test in `src/editor/commit.test.ts` catches overlapping commits.
3. A failure shows the first error line and links the complete output. The `reports only the first line of a multi-line git failure, linking its full output` test in `src/editor/commit.test.ts` catches a changed report or lost attachment.

## Assumptions

1. `src/tab/runtime.ts:4` gives each open tab its own `tabRuntime` object. `src/tab/utils.ts:3` uses a shallow spread in `renumberTabs`, preserving that object through reorder and placement changes.
2. `src/tab/rename-editor.ts:72` updates `tab.editor` and replaces its `url` while spreading the rest of the editor state.
3. `src/editor/commit.ts:51` supplies the initial file path to `commitRoot`. The fix affects status tracking and leaves Git to report the actual outcome for that path.

## Existing functionality

1. `src/file-navigator/commit-report.ts:11` defines `commitSuccessText` with the common success, failure, staging-left-in-place, and nothing-to-commit messages nearby.
2. `src/tab/manager.ts:128` exposes `editorTab` for lookup by label.
3. `src/tab/cleanup.ts:24` handles close lifecycle and `src/tab/manager.ts:40` handles manager-wide disposal.

## Implementation steps

1. Switch `commitEditorFile` to the shared report functions. Add the tracked editor commit record and its release function to tab runtime. Use the record and the runtime's identity to settle and restore the current editor, and release the record on close and shutdown. Run `$janissary/scripts/run.mjs check-diff`.
2. Add regressions in `src/editor/commit.test.ts` and a close cleanup case in `src/tab/cleanup.test.ts`. Update `product/specs/editor-tab.md` and `documentation/user-documentation/tab-types/editor.md` to document status across a rename. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The existing metadata icon spins during the commit. An editor rename keeps that same icon on the operation, so its success or error color appears on the renamed tab and clears after three seconds. A no-change outcome returns directly to the ordinary icon.

## Tests

1. In `src/editor/commit.test.ts`, queue a Git result, rename the editor, and let tab placement create a new record for the same runtime. Check the rename changes the served reference, the result still settles, the renamed path survives, and the flash clears at three seconds.
2. In the same suite, settle two successful commits two seconds apart and advance across the first deadline. The second flash must last its own full three seconds.
3. Extend the existing no-change test to check the timer count against the starting count. The result must return to rest and leave no flash timer.
4. Let an old commit finish after a new editor reuses its label, and check the replacement is unaffected. Check that manager disposal revokes a pending commit's indicator callback.
5. In `src/tab/cleanup.test.ts`, close a tab with an armed flash and verify teardown cancels its timer.
6. In `src/editor/commit.test.ts`, use an isolated cache fixture to verify a remote editor still refuses the local commit and directs the user to its navigator.

## Out of scope

Changing the Git path used by an operation that already started, cancellation of Git operations, modifying commit behavior in the file navigator, and changing editor rename controls.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, the editor commit and file navigator formatters, and the tab close tests. In a scratch Git checkout with a local bare origin, hold a commit briefly with a local pre-commit hook, start a commit from the editor, and rename the file while the icon is spinning. The renamed tab should flash a result and return to rest once the Git command finishes, with a notification for that result. A spinner that remains after settlement indicates the old file reference still owns the status.
