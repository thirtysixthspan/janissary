# Let the diff tab own each file’s view
**Complexity: 6/10** — ~110 added lines, 15 requirements and 25 scenarios (p=6.42)

## Goal

Give the keyboard and the header a common source for file visibility. The diff tab can then act on the file containing the selected hunk even when the page layout changes.

## Requirements

1. “Let the diff tab own whether each file is open, closed or showing in full” means the keys use the selected file even if the entries appear in a different order on the page.
2. “Left only closes” means a second Left leaves the entry closed.
3. “Without asking the server to drop the full file” means Right after Left reopens the full view without a request.
4. “As a header double-click does” means a double-click closes the full view locally and another restores it.
5. “The button also asks the server to drop the full file” means cycling an open full view by button or Right closes it and requests compact context.
6. “Right does nothing to a file whose `expandingContext` is set” applies even when the header is closed.
7. “The rule for which files start closed” covers whole-file changes and the 400-line cap. A change with surviving context starts open at 400 changed lines and closed at 401.
8. “Returns the next step” includes closing compact added, deleted, binary and hunkless entries locally.
9. “Key the stored choices by root, source and path” means a choice follows its path through reordered refreshes and changes to the default.
10. “Key the stored choices by root, source and path” means switching roots resets the view even for the same path.
11. “Drop choices for paths that are no longer listed” means a returning file takes its initial view while the other entries keep their choices.
12. “A request refused after a key press must still show its message in that file's header” applies to both expansion and reduction, including a closed header.
13. “Preserve that formatting in FileViewControl” means show the message of an Error or the string form of another rejection beneath the existing failure label.
14. “Keep the refused error for each file” means retrying clears only that file’s refusal. A server error takes precedence.
15. “Drop choices for paths that are no longer listed” includes errors and late refusals from a removed entry.

## Design decisions

- Derive the default and cycle action in a pure module. Use the current payload for full context so a compact request can finish after the header closes.
- Keep user overrides and raw request failures together by entry key in the tab hook. Prune absent keys after each list change and match late failures to the request that started them.
- Share the cycle between Right and the control. Use a local flip for double-click and guard Left against reopening a closed entry.
- Leave scroll capture and restoration in the tab. Pass the refusal to the control for formatting with the shared helper.

## Preserved behavior

1. A compact file reveals its changes before requesting full context. “uses Left to collapse the selected file and Right to reveal its changes then the full file” guards against a premature request.
2. Switching sources resets the view. “starts every file entry over when the change source changes” guards against carrying a manual opening across sources.
3. The button restores the scroll position and requests compact context on close. “expands the file and returns to compact view without losing the scroll position” guards against losing the scroll offset or skipping the reduction.
4. The walked file stays marked while closed. “keeps the walked file marked when the selected change is collapsed” guards against losing the selection indicator.
5. Focused controls keep their keyboard events. “leaves keyboard events on file controls to those controls” guards against moving the walk from a button.

## Assumptions

1. web/src/plugins/diff/DiffTab.tsx:117 uses `JSON.stringify([payload.root, payload.source, file.path])` for entry identity.
2. src/plugins/diff/shared.ts:53 supplies `contextLines` separately from `expandingContext`.
3. web/src/plugins/diff/FileViewControl.tsx:6 uses `1_000_000` for full context.

## Existing functionality

1. web/src/plugins/diff/FileEntry.tsx:38 combines `isWholeFileChange(file)` with the size cap. Reuse both checks for defaults.
2. web/src/plugins/diff/DiffTab.tsx:62 supplies `walk.spot.file` for direct lookup in the payload.
3. web/src/plugins/diff/DiffTab.tsx:128 saves `fullFileScroll.current` before the request. Reuse this callback for both directions.
4. web/src/plugins/diff/FileViewControl.tsx:18 calls `errorText(error_)` for rejected requests. Keep the formatting at the header.

## Implementation steps

1. Add web/src/plugins/diff/file-view.ts with the full-context check, initial visibility and next action. Add useFileViews.ts beside it with keyed visibility, pruning, flip and cycle. A closed file reopens locally. Run `$janissary/scripts/run.mjs check-diff`.
2. Wire DiffTab.tsx and FileEntry.tsx to the hook and pass the failure into FileViewControl.tsx. Replace the simulated events with direct actions on the walked file. Supply the new props in split-styles.test.tsx and diff-syntax.test.tsx. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- In web/src/plugins/diff/file-view.test.ts cover whole-file and size defaults, closed, compact and full transitions, and the four ineligible kinds from requirements 7 and 8.
- In web/src/plugins/diff/DiffTab.test.tsx exercise reordered headers, repeated Left, both local close paths, Right from full context and pending Right for requirements 1–6. Refresh, change root, remove and restore files for requirements 9–11. Reject expansion and reduction, check per-file messages, server precedence, retries and late failures for requirements 12–15.
- Run the existing button, scroll and focus cases in unified-review.test.tsx and the direct rendering cases in split-styles.test.tsx and diff-syntax.test.tsx.

## Out of scope

Server context loading, hunk navigation, layout and comment storage.

## Verification

Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet` and the diff client tests. Check the file views section of product/specs/diff-tab.md against the controls. In a diff with a tracked text change, press Right to load the full file, Left to hide it, and Right to reopen it. Check that the full context returns immediately. Press Right again and reopen the file after the request finishes. Seeing the full file again at that point would indicate a missed reduction.
