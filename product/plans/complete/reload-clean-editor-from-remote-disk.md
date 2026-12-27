# Reload clean editors when a remote or symlinked file changes on disk

**Complexity: 5/10** — ~140 added lines, 9 requirements and 14 test scenarios, concentrated in one edited file (p=5.60).

## Goal

An editor tab with no unsaved changes should show what is on disk. Ordinary local files already do, but a file opened from a remote navigator never reloads even though the navigator beside it refreshes, and a file opened through a symlink misses edits made to its target. This change closes both gaps, from the issue "when a file in the project is updated, the file navigator refreshes. If the file is open in an editor tab, and has no changes yet, refresh the buffer with the changes from disk."

## Requirements

1. A change to a remote file on its host reloads a clean editor holding that file. ("If the file is open in an editor tab, and has no changes yet, refresh the buffer with the changes from disk.")
2. A remote change under an editor with unsaved changes leaves the buffer alone and raises the overwrite prompt on the next save. ("has no changes yet"; editor spec, "Live reload of external changes")
3. A change to another file in the same remote directory does not read or reload the open file.
4. The editor's own remote save never triggers a reload.
5. A remote read that began before a save or a newer change never replaces newer content.
6. Reload continues after the remote file is renamed from its editor.
7. Closing the editor, or losing the file's route to its host, stops the reload without an error.
8. A remote file that is unreadable, missing or over the editor size limit leaves the last content in place.
9. A clean editor opened through a symlink reloads when the link's target changes.

## Design decisions

- Refresh the cached copy on the server and let the existing watcher see that write. The client already decides between reload and overwrite prompt from `mtimeMs`, so no wire or client change is needed (Assumption 1).
- Use the port recorded for the cached file. It is the route saves already use, and its directory watch is the one that refreshes the navigator (Assumptions 2 and 3).
- Compare the remote size and modified time before reading, because directory events fire for every sibling.
- Keep the remote watch across saves and renames instead of re-arming it with the local watcher. A rename stays in the same directory (Assumption 4).
- Watch the directory of a symlink's target as well as the directory of the link.

## Preserved behavior

1. A local external change still pushes a new modified time onto the tab. Regression: local live reload stops. Test: `watches the file and pushes a new mtimeMs onto the tab after an external change`.
2. The app's own save is not reported as external. Regression: a save causes a reload or a conflict prompt. Test: `markSaved moves the baseline forward so the app's own write is not reported as external`.
3. Observation survives atomic replacement. Regression: the second replacement is missed. Test: `continues observing after successive atomic replacements and a later edit`.
4. A dirty buffer is never replaced. Regression: unsaved text is lost. Test: `does not reload a dirty buffer, remembering the conflict for the next save instead`.
5. A renamed remote editor saves to the confirmed name. Regression: a save goes to a stale path. Test: `still saves the renamed file to the remote workspace`.

## Assumptions

1. The client reloads on a modified time change: `web/src/editor/useEditorWatchReload.ts:29` `if (mtimeMs === seenMtimeRef.current) return;`.
2. Each cached file records its port, root and relative path: `src/file-navigator/remote/file-cache.ts:62` `export function remoteFileFor`.
3. The port can watch a directory: `src/file-navigator/remote/port/index.ts:94` `async watch(root: string, relPath: string, onChange: () => void)`.
4. A rename re-arms the watcher before the cache record moves, and stays in one directory: `src/tab/rename-editor.ts:74` `rewatch(tab.label, newPath)`.

## Existing functionality

1. Local watch, debounce and baseline handling: `src/editor/watch-manager.ts:16` `export class EditorWatchManager`.
2. Per-path listeners shared by navigators and editors on one session: `src/file-navigator/remote/port/watchers.ts:4` `export class RemotePortWatchers`.
3. Atomic replacement: `src/atomic-write.ts` `export function atomicWriteFile`.
4. Size limit: `src/openers/editor.ts` `export function editorSizeRefusal`.

## Implementation steps

First add `src/editor/remote-watch.ts` with a `RemoteEditorWatch` class owned by `EditorWatchManager`. It holds one record per editor label, watches the remote file's directory through the recorded port, debounces events, compares size and modified time, then reads the file and atomically replaces the cached copy only if the bytes differ. A generation counter discards superseded reads. Failures are contained, because reload is best effort. Run `$janissary/scripts/run.mjs check-diff`.

Then extend `EditorWatchManager` in `src/editor/watch-manager.ts`. `watch` arms the remote watch, `markSaved` tells it that older reads are stale, and `closeTab` and `dispose` release it. The local watch state holds a list of watchers so a symlink can watch both directories, and a link pointed at a new target is re-armed. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/editor/remote-watch.test.ts`, driving the real `EditorWatchManager` and cache with a fake port: a remote change updates the cached copy and the tab's modified time (1, 2); a sibling event reads nothing (3); a saved file's own event writes nothing (4); a read superseded by a save or a newer event is dropped (5); reload after a rename (6); close, close while the watch is being acquired, and a forgotten route (7); failed read, missing file, and the size limit at and one byte over (8).
- `src/editor/watch-manager.test.ts`: a symlinked file watches both directories, reports a target edit, and follows a link to its new target (9).

## Out of scope

- Git-synced editors, which show the shared sync clone rather than the project file and refresh when that clone is pulled.
- Remote symlinks whose target is in another directory.
- Markdown, image and other viewer tabs.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then open a file from a remote navigator, append a line to it on the host, and confirm the clean editor shows the line within a second. Type in the editor, change the file on the host again, and confirm the typed text stays and saving asks whether to overwrite. If the buffer keeps the old text in the first case, or loses typed text in the second, the change has failed.
