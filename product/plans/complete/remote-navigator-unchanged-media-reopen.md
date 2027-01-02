# Reuse an unchanged remote media copy from the file navigator

**Complexity: 4/10** — ~55 added production lines, 3 files, 6 requirements (p=5.11)

## Goal

Reactivating an unchanged remote image, video or audio file from a remote file navigator should only focus its existing media tab, so playback position stays as it was. Today the navigator route always transfers the whole remote file and rewrites the cached copy with a fresh modification time before the media plugin's reopen check runs, so the plugin registers a fresh reference and video or audio restarts from the beginning. The MCP remote route already avoids this by comparing size and modification time with the cached copy; this fix gives the navigator route the same check, before any transfer, and publishes navigator copies with the remote modification time so the two routes can reuse each other's copies.

## Requirements

1. Opening an unchanged remote media file again from a remote file navigator transfers nothing and rewrites nothing: no whole-file read crosses the channel, the cached copy's contents and modification time are untouched, and the cached path is opened again so the image or video tab is only focused and an audio track keeps its reference and place. Source: "Opening an unchanged image, video or track again reloads nothing, so playback position stays as it was".
2. A remote media file first opened through the navigator is published into the cache with the remote file's modification time, rounded to whole milliseconds, so a later navigator or MCP open can match it by size and modification time. Source: "alternating navigator and MCP opens likewise recopies instead of reusing the cached copy".
3. A remote media file whose size or modification time differs from the cached copy is transferred again through the navigator, the cached copy is updated to the new contents with the new modification time, and the cached path is opened again so the changed bytes are shown. Source: "If the file changed since its image or video tab last loaded it, opening it again shows the new bytes. This holds for every route that opens it".
4. A remote media copy published by the MCP route, which already carries the remote modification time, is reused by the navigator route under the same check when it is unchanged. Source: requirement 1 read across both routes.
5. The navigator's existing size refusal still applies before any transfer, including on an activation that would otherwise reuse the cached copy, and a closed remote entry reached through a reused copy still answers with the ended reason and opens nothing. Source: the preserved limits of the current navigator transfer path.
6. Opening a remote file for editing, editing it as text, or opening a non-media file through the navigator is unchanged: it always transfers the file as today. The existing-editor focus without a second transfer is likewise unchanged. Source: the entry's scope is reactivating a media tab, not the editor routes.

## Design decisions

- Check before transfer, in the navigator's remote open path, using the row stat the transfer already takes: size and modification time from the source host compared with the cached copy's. A match opens the cached path directly; a mismatch falls through to today's whole-file transfer and materialisation. This mirrors the MCP route's cache check, which requirement 23 of the feature plan already settled as size and whole-millisecond modification time.
- Reuse applies only to a media file opened, not edited: the navigator sends `open` for a media row's ordinary activation, and the media classification is the one `isMediaFile` definition the MCP route uses, so a file classified as media is acted on as media on both routes. Editor and edit-as-text routes keep transferring, so an edit gesture never finds a cached copy where it expects fresh remote bytes.
- One shared cache-match predicate lives with the cache it describes, comparing whole-millisecond modification times by rounding both sides: the MCP chunk route reports a rounded modification time while the navigator's row stat carries the raw time, and rounding both makes a copy published by either route match the other's check. The MCP route's own predicate is replaced by this shared one with no behaviour change for its integer modification times.
- Publishing through the navigator sets the cached copy's times to the rounded remote modification time, as the MCP copy already does, and only for the media-open activation that reuse serves; other navigator opens keep today's fresh modification time.
- A reused copy still takes a write-back record for the current navigator, exactly as a freshly materialised copy does, so opening through the navigator leaves the same record behind whichever path served the file.
- The reuse check runs after the size refusal and the closed-entry answer is still given before anything opens, so neither the 16 MB navigator limit nor a dead session changes meaning.

## Preserved behavior

1. A remote text file still opens in an editor that saves back to its host. It must never be served a reused copy through the focus-only media path. Pinned by `reads a remote harness file through the port and saves edits back to the source host` in `src/remote/mcp-relay.test.ts`.
2. Reopening a remote file whose editor is already open still focuses that editor without a transfer and without rewriting its cached copy or draft. Pinned by `focuses an existing editor without transferring or rewriting its cached file` in `src/file/navigator/remote/file-cache.test.ts` and `stamps authorization on a reused editor without a second transfer` in `src/file/navigator/manager/files.test.ts`.
3. A remote file over the navigator's size limit is still refused before its body is read. Pinned by `refuses a remote open one byte over the ceiling before transferring the body` in `src/file/navigator/remote/file-cache.test.ts`.
4. Opening an unchanged remote media file through MCP still sends one chunk request and reloads nothing. Pinned by `sends exactly one chunk request and reloads nothing when an unchanged remote file opens again` in `src/remote/mcp-relay.test.ts`.
5. Opening an unchanged image or video tab again still makes no tab update, and an unchanged queued audio track still keeps its reference. Pinned by the reopening cases in `src/plugins/image/activate.test.ts`, `src/plugins/video/activate.test.ts` and `src/plugins/audio/activate.test.ts`.

## Assumptions

1. The navigator's remote open is the route at `src/file/navigator/manager/files.ts:41`, `export function openNavigatorFile(`, and its only existing-tab dedupe is the editor lookup at `src/file/navigator/manager/files.ts:58`, `findOpenEditor(managers.tab.tabs, cached)`.
2. The transfer it always performs goes through `readAcceptedRemoteFile` at `src/file/navigator/manager/files.ts:26`, whose stat is `filesystem.statRows(root, [relPath])` at line 30, and `materializeRemoteFile` writes the cache with `writeFileSync(file, content)` at `src/file/navigator/remote/file-cache.ts:54`, giving the copy a fresh modification time.
3. The row stat carries the fields the reuse check needs, `size` and `modified`, at `src/file/navigator/stats.ts:6`, `export type RowStat = { size: number; modified: number; mode: number }`.
4. The cached path for a remote file is `remoteCacheFilePath` at `src/file/navigator/remote/file-cache.ts:37`, and the MCP route already matches a cache copy by size and truncated modification time in `cachedCopyMatches` at `src/mcp/file/remote-media.ts:46`, publishing with `utimesSync(destination, new Date(modified), new Date(modified))` at line 43.
5. The chunk route reports `modified: Math.round(stats.mtimeMs)` at `src/remote/filesystem/read-file-chunk-operation.ts:33`, while the row stat's `modified` is the raw `stat.mtimeMs` from `readRowStat` at `src/file/navigator/stats.ts:20`, so both sides of a shared comparison must be rounded to agree.
6. Media classification is the one definition `isMediaFile` at `src/mcp/file/media.ts:16`, and a media row's ordinary activation sends the `open` command, at `src/file/navigator/openers-for-row.ts:30`, `if (opener) return { command: edit ? 'edit' : 'open', choices: [] }`.
7. The plugin reopen check the rewrite defeats is `openOrRefreshFileTab` at `src/plugins/files.ts:90` comparing `sameFileStamp` at line 79 against the stamp of the cached file, so leaving the cached file untouched is what makes an unchanged reopen focus only.

## Existing functionality

1. The MCP cache check and publish-with-source-time in `copyRemoteMedia` at `src/mcp/file/remote-media.ts:55` are reused: the shared predicate moves beside the cache, and the navigator publish adopts its `utimesSync` step.
2. The navigator's stat-before-transfer and size refusal in `readAcceptedRemoteFile` at `src/file/navigator/manager/files.ts:26` are reused: the reuse check consumes the same stat row and answers the same refusal before deciding.
3. The editor dedupe at `src/file/navigator/manager/files.ts:58` is the pattern for answering from the cache without a transfer, including its closed-entry note with `ENDED_REASON`.
4. Materialisation's record-keeping in `materializeRemoteFile` at `src/file/navigator/remote/file-cache.ts:47` is reused for a reused copy through a small recorded-copy helper in the same module, so both paths leave the same record.
5. The unchanged-remote-reopen case in `src/remote/mcp-relay.test.ts:1042` is the behaviour this plan extends to the navigator route; its assertions on one chunk request, one tab, the same reference and focus become the navigator test's assertions on no whole-file read, an untouched cache and the same opened path.

## Implementation steps

1. **Shared cache-match predicate and recorded copies.** In `src/file/navigator/remote/file-cache.ts`, add an exported predicate that answers whether a cached file still matches a remote file's size and whole-millisecond modification time, rounding both modification times, and an exported helper that records a cached copy for a navigator record and answers its path without writing it. Have `materializeRemoteFile` keep its behaviour. In `src/mcp/file/remote-media.ts`, replace the local `cachedCopyMatches` with the shared predicate. Write the navigator tests first so they fail against today's always-transfer route: in `src/file/navigator/manager/files.test.ts`, a remote media file opened twice through the navigator with an unchanged stat transfers once, is opened from the same cached path both times, and keeps the remote modification time on the cached copy after the first open; a changed stat transfers again and updates the copy; a non-media or edit activation still transfers on the second open; a closed entry over a matching copy opens nothing. Build and check with `$janissary/scripts/run.mjs check-diff`.
2. **Navigator reuse before transfer.** In `src/file/navigator/manager/files.ts`, thread the stat row's modification time through the accepted-read helper and let it answer a reused cached copy instead of content when the activation is a media `open` and the shared predicate matches the cached copy against that row. In the open callback, answer a closed entry before opening anything as today; for a reused copy, record it with the current navigator record and open the cached path by the caller's open hook or the ordinary materialised route; for transferred content, materialise as today and, for a media `open` with a known modification time, set the cached copy's times to the rounded remote modification time before opening it. Update the remote-opening paragraph of `product/specs/file-navigator-tab.md` to state that reopening an unchanged remote media file from a remote tree reuses the cache and only focuses its tab. Build and check with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/file/navigator/manager/files.test.ts`: opening a remote media file through the navigator publishes the cached copy at the remote modification time, and opening it again with the same size and modification time performs no second whole-file read, invokes the opener with the same cached path, and leaves the cached contents and modification time untouched (requirements 1, 2). The same test's first open fails on today's code, which rewrites the copy with a fresh modification time.
- `src/file/navigator/manager/files.test.ts`: a remote media file whose size or modification time has changed is read again on the next navigator open, and the cached copy shows the new contents at the new modification time (requirement 3).
- `src/file/navigator/manager/files.test.ts`: a matching cached copy published at the remote modification time, as the MCP route publishes it, is reused by a navigator media open with no whole-file read (requirement 4).
- `src/file/navigator/manager/files.test.ts`: a non-media file opened through the navigator and a media file edited as text still transfer on every open even when a matching cached copy exists, and a closed entry over a matching media copy answers the ended reason and opens nothing (requirements 5, 6).
- Existing suites that must stay green: `src/mcp/file/remote-media.test.ts` for the shared predicate through the MCP copy, `src/remote/mcp-relay.test.ts` for the unchanged and changed remote media reopens over MCP, `src/file/navigator/remote/file-cache.test.ts` for the editor focus, size refusal and materialisation behaviour, and the image, video and audio plugin reopening cases for focus-only behaviour on an untouched file.

## Out of scope

- Lifting or changing the navigator's 16 MB whole-file limit for remote rows, including for media files the MCP route would copy up to 64 MB.
- Reusing the cache for editor, edit-as-text or non-media opens, or for any other materialisation caller such as a plugin's remote-workspace read.
- Saving image edits back to a remote host, and every other behaviour the feature plan put out of scope.
- Detecting a same-size remote rewrite whose modification time is restored, which the size-and-modification-time check cannot distinguish from an unchanged file within the same whole millisecond.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then, against a scratch instance with a remote workspace holding a playable video: open the video from the remote file navigator row so it starts playing, note the playback position, switch to another tab and activate the same row again without changing the file. The video tab is focused and playback continues from the noted position with no restart and no second tab; the cached copy under the project's remote-file cache keeps the remote file's modification time. Activating the row a third time after replacing the remote file with different bytes reloads the tab from the beginning with the new contents. A reload, a restart or a second tab on the unchanged activation is a failure.
