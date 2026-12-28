# Use navigator-relative paths for copies and tab drops
**Complexity: 4/10** — 8 production files, 3 requirements and 11 scenarios (p=5.03)

## Goal

Keep the directory names that identify a local file when users copy its path or drag it into a harness or editor.

## Requirements

1. “when copying” means Copy and Copy file path put navigator-relative text on the system clipboard, one path per line.
2. “dragging and dropping file ... to a harness” inserts paths relative to the navigator root, separated by spaces, without submitting them.
3. “or editor tab” inserts the same paths on separate lines, including nested directories such as “ai/tasks/documentation/record-demo-from-script”.

## Design decisions

- Use the row paths for local text as established in assumption 1. Keep host-qualified remote paths under assumption 2.
- Remove the workspace directory from the harness drop handle because the navigator supplies the base.

## Preserved behavior

1. Copy still arms file paste with absolute paths. “arms the file clipboard with the absolute paths in copy mode” guards against losing the source directory.
2. Command bars still insert basenames. “inserts every selected file name with target-specific separators for a command-bar drop” guards against adding directories.
3. Remote paths retain their host. “a remote tree types host-qualified absolute paths, as it does into a command bar” guards against losing the host.
4. A missing editor handle inserts nothing. “drops nothing over an editor body whose label has no registered handle” guards against routing to another editor.

## Assumptions

1. web/src/file-navigator/file/navigator-relative-path.ts:43 uses “sourcePaths.join” for local clipboard text.
2. product/specs/file-navigator-tab.md:703 specifies “<host>:<absolute-remote-path>” for remote copies.

## Existing functionality

1. web/src/file-navigator/useFileNavigatorDrag.ts:81 supplies “gesture.sourcePaths” for text drops.
2. web/src/file-navigator/file/navigator-copy.ts:19 uses “joinEditorPaths” for ordinary Copy.

## Implementation steps

1. Generalize joinEditorPaths into joinNavigatorPaths in navigator-relative-path.ts with a separator argument. Use it for both clipboard actions in navigator-copy.ts and navigator-menu-actions.ts and both tab drops in useFileNavigatorDrag.ts. Remove workspaceDir from HarnessDropHandle, useHarnessPtyDrop, HarnessTab and HarnessTabLayer. Check with $janissary/scripts/run.mjs check-diff.
2. Update the clipboard and drag tests and remove the obsolete workspace handle assertion. Check with $janissary/scripts/run.mjs check-diff.
3. Update file-navigator-tab.md and harness.md in product/specs and the corresponding file navigator and harness user guides. Check with $janissary/scripts/run.mjs check-diff.

## UI design

1. Copy file path writes text without changing file paste marks. Empty selections leave the clipboard alone.
2. The visible editor or harness under the pointer receives text at its caret and takes focus. Escape cancels the drag. A missing target receives nothing.

## Tests

- navigator-copy.test.ts and FileNavigatorTab.test.tsx cover ordinary Copy, Copy file path, remote copy and empty input for requirement 1.
- useFileNavigatorDrag.test.ts covers multiple paths, workspace roots, remote paths and missing targets for requirements 2 and 3. Keep command bar coverage.
- navigator-relative-path.test.ts checks separator choice and remote roots. useHarnessPtyDrop.test.ts checks focus and PTY input.

## Out of scope

File moves, shell command bar formatting and remote path resolution.

## Verification

Run $janissary/scripts/run.mjs check-diff. Open a tree containing docs/notes.md, copy its path and drag it into an editor and a harness. Each should show docs/notes.md. A missing directory, root prefix or submitted command signals failure.
