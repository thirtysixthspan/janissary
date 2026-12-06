# Route remote harness MCP file tools through the remote navigator

**Complexity: 6/10** — ~140 added lines, 3 production files edited, 9 requirements and 10 scenarios (p=5.79).

Source work item: `product/backlog/pull-request.md` — "Route remote harness file tools through the remote navigator cache so they open and save the source host's file."

## Goal

An `open` or `edit` call made by a remote harness must open the file on the harness's own host and save edits back to that host. Today the executor resolves the request against the local launch directory because a remote tab deliberately has no `workspaceDir`, so a same-named local file is opened and saves stay local. Route verified remote callers through the navigator's existing materialize-and-write-back path, leaving local callers untouched.

## Requirements

1. A verified file-tool call from a harness tab with no `workspaceDir` but a live remote entry resolves its path inside that entry's remote workspace, not the local launch directory.
2. A remote call reads the file over the channel and materializes it in the remote file cache before opening an editor, using the same record a navigator row leaves.
3. The materialized record and its editor carry the source-host `authorizedRoot` and the calling harness's `sourceId`, so an ordinary editor save writes back to the source host through the port rather than to the local cache alone.
4. A source-side size refusal arrives before any body transfer and is returned as the MCP error result, with the shared `limit 16 MB` wording.
5. A repeated call for the same remote file focuses the existing editor without a second transfer and keeps its draft and write-back route; the requested line still moves the cursor.
6. A new remote editor joins the calling harness's group, as a local MCP editor does.
7. A call from a local harness keeps today's resolution, open, dedupe, line, size and refusal behavior unchanged.
8. Paths that escape the remote workspace, or name secret/protected segments, are refused before any transfer.
9. A cancelled call or a closed remote entry opens no editor, and returns a short error result rather than a false confirmation.

## Design decisions

- Detect a remote caller from the verified identity's tab: it has `remote` set, no `workspaceDir`, and a non-closed `RemoteEntry` with a resolved workspace. Do not infer remoteness from the token or from a caller-supplied label.
- Keep one long-lived `RemoteFileSystemPort` per live channel in a label-keyed cache, replacing it when the channel changes. The cache record holds this port, so later saves and renames use the same route; a channel that ends answers with the connection's own reason, as a navigator port already does.
- Reuse `openNavigatorFile` as the single transfer path: it already owns source-side stat, the 16 MiB check, the deterministic cache path, existing-editor lookup and the post-transfer liveness check. Add additive options rather than a second materializer.
- Let the executor supply the editor-opening callback so the remote editor keeps the MCP `OpenContext` (group override, authorization fields, note capture) instead of the command-bar context. The navigator's own callers keep their current open gesture.
- Resolve remote paths lexically: normalize an in-root absolute request to a relative path, refuse `..` escapes, then apply the shared secret and protected-segment checks. Realpath and `existsSync` describe this machine and must not judge a file on the source host.
- Report refusals through the `note` option so the executor can return them as MCP error text; keep the navigator's notification for its own callers.

## Preserved behavior

1. A local MCP open still resolves under the harness root (or the project directory for an empty workspace) and returns `Opened <name> in Janissary.`; keep `opens an authorized file for the verified launch with the exact confirmation` in `src/mcp/executor.test.ts` passing.
2. A local MCP edit of a missing nested target still opens a new-file editor carrying the harness root and identity; keep `carries the harness root and launch identity into a new-file editor for a missing nested edit target` in `src/mcp/executor.test.ts` passing.
3. A navigator row still transfers and opens a remote file; keep `caches a remote file under the workspace the remote names` in `src/file-navigator/manager/files.test.ts` passing.
4. A save through an ended remote port reports `The remote connection ended.` and leaves the cached copy and draft alone; keep `reports the ended connection on a save through a released port and keeps the editor draft` in `src/file-navigator/remote/file-cache.test.ts` passing.
5. Replayed file calls still answer from the stored result without a second open; keep `replays a settled file open from its stored result without opening a second tab` in `src/remote/mcp-relay.test.ts` passing.

## Assumptions

1. `src/tab/types.ts` records that a remote tab's `workspaceDir` "deliberately stays undefined" beside `remote?: RemoteTarget`.
2. `src/remote/attach.ts` defines `remoteCacheOwner(entry)`, whose `workspaceRoot` is the resolved source host workspace and whose `destination`/`workspaceLabel` identify the cache namespace.
3. `src/file-navigator/manager/files.ts` `openNavigatorFile` already checks source size before `readFile`, finds an open editor with `findOpenEditor`, and checks entry liveness before commit.
4. `src/editor/save.ts` `writeRemoteFile` already forwards `authorizedRoot` and `sourceId` from `remoteFileFor` on every write.
5. `src/mcp/file-executor.ts` `fileContext` already carries the harness group and authorization into `managers.tab.openEditorTab`.
6. `src/mcp/file-target.ts` `OUTSIDE` is `Outside the workspace` and `checkProtectedPath` is the shared protected-segment gate.

## Existing functionality

1. `src/file-navigator/manager/files.ts` `openNavigatorFile` — the source-side transfer into a cache record.
2. `src/file-navigator/remote/file-cache.ts` `materializeRemoteFile` — deterministic cache path plus the record saves resolve through.
3. `src/plugins/remote-capabilities.ts` `resourceFor` — the precedent for a channel-backed port kept for a tab's lifetime.
4. `src/file-read/remote-tab-port.ts` `withRemoteTabPort` — the channel/ready/workspace lookup a remote caller needs.
5. `src/mcp/file-executor.ts` `fileContext` — group, authorization and refusal capture for MCP editors.
6. `src/editor/save.ts` `writeRemoteFile` — the existing write-back route.

## Implementation steps

1. Add a lexical remote-target resolver beside `resolveFileTarget` in `src/mcp/file-target.ts`, reusing `isSecretPath` and `checkProtectedPath` and refusing escaping relative paths with `Outside the workspace`. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Add `src/mcp/remote-file-port.ts`, a label-keyed cache of channel-backed `RemoteFileSystemPort`s that returns the entry's resolved root and cache owner, replaces a stale port when the channel changes, and disposes the old one. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Extend `openNavigatorFile` in `src/file-navigator/manager/files.ts` with additive options for authorization, group, line, refusal reporting and an editor-opening callback; put `authorizedRoot` and `sourceId` on the materialized record, stamp authorization on a reused editor, and report a closed entry through the refusal callback. Build and verify with `$janissary/scripts/run.mjs check-diff`.
4. In `src/mcp/file-executor.ts`, branch on a verified remote caller: resolve the remote target, obtain the tool port, call `openNavigatorFile` with a state built from the entry and with `fileContext` as the opening callback, await the transfer, and return the exact confirmation or the captured refusal. Leave the local branch byte-for-byte unchanged. Build and verify with `$janissary/scripts/run.mjs check-diff`.
5. Update `product/specs/mcp-server.md` with the remote file-tool behavior and add the tests below. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. A remote file tool opens the ordinary cached editor in the calling harness's group. A repeated call focuses that editor, keeping its draft and metadata, and a requested line moves its cursor as it does locally. No new loading state or view is introduced.

## Tests

- `src/remote/mcp-relay.test.ts` — a remote harness tab with no `workspaceDir`: an `open` reads through the remote port, materializes the source host's bytes, and a later editor save writes the new bytes back through that port with the source root and calling identity, while a same-named file in the local project directory stays untouched. Also cover an escaping path refusal and a size refusal returned before a body read. Covers requirements 1–4 and 8.
- `src/remote/mcp-relay.test.ts` — a repeated remote call focuses one editor with the line moved and its draft intact, a new remote editor joins the harness group, and an unavailable remote workspace returns an error without opening a tab. Covers requirements 5, 6 and 9.
- `src/file-navigator/manager/files.test.ts` — the new options put authorization on the materialized record and on a reused editor, and report a closed entry through the refusal callback. Covers requirements 3 and 9.
- `src/mcp/file-target.test.ts` — in-root absolute and relative requests, an escaping request, and secret/protected segments. Covers requirement 8.
- Preserved behavior is pinned by the existing tests named above.

## Out of scope

- Creating a new file on the source host from a remote `edit` of a missing target; the port's read refusal is returned instead.
- Streaming partial transfers, a second cache, or a new editor tab type.
- A description correction; the pull request text already describes the intended behavior.
- User and developer documentation under `documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manually, with a scratch project and a remote harness, call `open` on a file that exists only on the remote host and confirm the editor shows the remote bytes and not a local same-named file; edit and save, then read the file on the remote host to confirm the new bytes arrived and the local copy stayed unchanged. Repeat the call and confirm the same editor is focused with its draft intact, and call `edit` with a line to confirm the cursor moves.
