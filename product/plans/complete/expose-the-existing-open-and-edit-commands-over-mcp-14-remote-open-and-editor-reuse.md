# Cache an accepted remote file and reuse its existing editor

**Complexity: 5/10** — ~80 added lines across 6 files with 4 requirements and 9 scenarios (p=5.38).

Source plan: `./product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md`. Depends on: `expose-the-existing-open-and-edit-commands-over-mcp-4-remote-writeback-and-lifecycle.md`, `expose-the-existing-open-and-edit-commands-over-mcp-5-rename-policy.md`, `expose-the-existing-open-and-edit-commands-over-mcp-13-remote-relay-and-identity.md`.

## Scope expansions

Files this work unit touches beyond those named in the original steps, each with its reason:

- `src/file-navigator/manager/files.ts` — `openNavigatorFile` is the remote file-tool path that already owns the full-body transfer into the cache. Steps 1, 2 and 4 need the source-side size ceiling, the existing-editor lookup and the post-transfer liveness check at the one place that holds the port, the owner, the relative path and the open gesture together; the named cache module only receives bytes after a transfer and cannot refuse one.
- `src/file-navigator/manager/files.test.ts` — its `openNavigatorFile` fixtures supply only a `readFile` stub; they need a `statRows` stub now that the path stats the source before transferring a body, so the existing cases stay green.

## Goal

Transfer an accepted remote text file into the local editor cache with its ordinary write-back route, and find an already-open editor by canonical remote file and workspace identity before creating a new cache entry. Reusing that editor must keep its cached bytes, dirty draft and write-back state, and write-back stays unavailable once the original harness has closed.

## Requirements

1. An accepted remote file is transferred once into the local editor cache with a `RemoteFileRecord` that holds the port, root and relative path, and later saves take the ordinary remote write-back route to the source host.
2. A remote open above 16 MiB is refused on the source host before any content transfer, using the shared `editorSizeRefusal` wording with `limit 16 MB`.
3. An existing editor for the same canonical remote file and workspace identity is focused rather than duplicated, with its cache bytes, draft and write-back route left untouched.
4. If a different authorized harness opens the same remote file after the original harness has closed, the old editor is focused and its write-back stays unavailable. An external-open gesture on a remote file still refuses without reading or transferring it.

## Design decisions

- Use `materializeRemoteFile` at `src/file-navigator/remote/file-cache.ts:32`, whose owner identity is a hash of destination, workspace root and workspace label (`ownerDirectory` at line 23). That identity is the lookup key for an existing editor: walk open `EditorView` records, resolve each cached path with `remoteFileFor` at line 50, and match its `relPath` plus the `authorizedRoot` and `sourceId` fields added in `expose-the-existing-open-and-edit-commands-over-mcp-2-editor-policy-wiring-and-types.md`. Do not introduce a second label-keyed map.
- For an existing editor, call `openEditorTab` from `src/tab/open-editor-tab.ts:14` with the same canonical path so its dedupe branch focuses the tab, and do not call `materializeRemoteFile` — rewriting the cached file would discard a draft and could clear a retired port route.
- Apply the source-side 16 MiB check from `src/openers/editor.ts:23` against the remote `stat` size before issuing the `read-file` transfer, matching the local `openInEditor` order. Transfer the whole buffer; the source plan excludes streaming.
- Serve the registered MCP editor reference as UTF-8 plain text through `serveOpenFile` at `src/open/route.ts:32`, keeping the session-token check and allow-list in `src/serve-static.ts:59` and rechecking the source policy at serve time.
- Perform a final liveness and cancellation check immediately before focusing or creating the tab, so an aborted or closed launch cannot leave a new tab.

## Preserved behavior

1. The remote file navigator still refuses an external open without transferring the file or launching anything. Keep `refuses open external without reading or opening the remote file` in `src/file-navigator/remote/file-cache.test.ts` passing.

## Assumptions

1. `src/file-navigator/remote/file-cache.ts:23` defines `ownerDirectory(owner)` from `[destination, workspaceRoot, workspaceLabel]`.
2. `src/file-navigator/remote/file-cache.ts:32` defines `materializeRemoteFile(owner, relPath, content, record): string`.
3. `src/tab/open-editor-tab.ts:18` focuses an existing editor whose `view.path` matches and whose `newFile` is false.
4. `src/open/route.ts:32` defines `serveOpenFile(request, res, filePath, headers)` and line 37 stats the file before reading it.
5. `src/openers/editor.ts:23` defines `editorSizeRefusal` from `EDITOR_MAX_BYTES`.

## Existing functionality

1. `src/file-navigator/remote/file-cache.ts:32` `materializeRemoteFile` — the full-file transfer into the cache.
2. `src/file-navigator/remote/file-cache.ts:50` `remoteFileFor` — the record lookup used by saves.
3. `src/file-navigator/remote/file-cache.ts:75` `forgetRemoteFilesOf` — route retirement on port release.
4. `src/tab/open-editor-tab.ts:14` `openEditorTab` — focus and dedupe.
5. `src/open/route.ts:32` `serveOpenFile` — the authenticated registered-file serve path.
6. `src/editor/save.ts:42` `saveRemote` — the ordinary write-back route.

## Implementation steps

1. Add the source-side size check and the bounded full transfer in the remote file-tool path, using the shared refusal wording; refuse before any `read-file` request is sent. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Add the existing-editor lookup by canonical remote file and workspace identity, and route a hit through `openEditorTab` without rematerializing the cache entry. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Keep the registered reference served as UTF-8 plain text with the session-token and allow-list checks, and recheck the source policy at serve time. Build and verify with `$janissary/scripts/run.mjs check-diff`.
4. Add the final liveness and cancellation check before tab creation or focus, and test the closed-original-harness reopen case with write-back still unavailable. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. A reopened remote editor is focused in place with its existing draft and metadata row; no new tab or loading state replaces it. A fresh remote open shows the ordinary editor at `web/src/editor/EditorTab.tsx` with `Edit <name>` as its accessible name.

## Tests

- `src/remote/mcp-relay.test.ts`, `src/remote/serve-file-navigator.test.ts` and `src/remote/protocol.test.ts` — authenticated source, bounded full 16 MiB transfer, source refusal at 16 MiB plus one byte before transfer, cache identity isolation, cancellation and launch closure before commit, and replay without a second tab. Covers requirements 1–2.
- `src/file-navigator/remote/file-cache.test.ts` — existing editor reuse keeps cache bytes, draft and route, and the closed-harness reopen focuses it with write-back unavailable. Covers requirements 3–4.
- `src/open/route.test.ts` and `src/index.test.ts` — a registered MCP editor reference still requires the session token, serves UTF-8 plain text, and refuses a target that stops meeting the source policy. Covers requirements 1 and 4.

## Out of scope

- Streaming or partial reads.
- A new cache or a new editor tab type.
- Specs and help text; the last subplan owns them.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch project open a remote `notes.txt` and confirm its editor writes back to the remote host. Open the same file from a second authorized harness and confirm the first editor is focused, not duplicated, with its draft intact. Close the original harness, reopen from the second, and confirm Save still reports `The remote connection ended.`. Try a 16 MiB plus one byte remote file and confirm the size error arrives with no body transfer.
