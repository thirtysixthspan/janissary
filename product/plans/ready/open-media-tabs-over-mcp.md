# Open image, video and audio tabs over MCP

**Complexity: 7/10** — ~380 added lines, 19 files, 25 requirements (p=7.96)

## Goal

"support openning audio, video and image tabs over MCP trigered by local and remote workspaces with files located in local or remote workspaces." A harness can already show the user a text file with the MCP `open` tool, but an image, video or audio file is refused as `Not a text file`. This change lets a harness on this machine or on a remote host show the user a screenshot, a recording or a narration track in the tab that already exists for it, so the user can review it without hunting for the file.

The planning run was told to "accept the recommended choices instead of asking the user". An answer quoted below as a "recommended answer" was settled that way.

## Requirements

1. `open` on an image file opens it in the image tab. Source: "openning audio, video and image tabs over MCP".
2. `open` on a playable video file opens it in the video tab. Source: the same text.
3. `open` on a playable audio file queues it in the single audio tab and makes it the current track. Source: the same text, and recommended answer, "the same tab a typed `open` reaches, with the same behavior".
4. A harness in a local workspace, or a local harness without a workspace clone, can open a media file from its own root. Source: "trigered by local and remote workspaces with files located in local or remote workspaces".
5. A harness on a remote host can open a media file from its own remote workspace, and the tab appears in the local UI. Source: the same text.
6. A new media tab joins the calling harness's group and takes focus. Source: recommended answer, "where the MCP editor tabs already go".
7. A successful call answers `Opened <name> in Janissary.`, and only after the tab exists. Source: recommended answer, "the same confirmation, and only once it is true".
8. The type is decided by the file extension of the resolved file, ignoring case, so a link is shown by what it points at. On a remote host the extension of the requested path decides, because this machine cannot resolve a remote link. Source: recommended answer, "by extension, as `open` decides today".
9. `open` on an `.svg` file opens the image tab instead of the text editor. Source: recommended answer, "an SVG is an image to `open`, and `edit` still reaches its text".
10. `open` on a container the app cannot play (`.mkv`, `.avi`, `.wmv`, `.flv`, `.mpg`, `.mpeg`, `.wma`) is refused with `open: <name>: no in-app player for <extension> files.` and starts no program. This is decided from the extension alone, before the file is looked for. Source: recommended answer, "refuse it; an agent call never launches an outside program".
11. `open` on a directory or other non-regular file with a media extension is refused with `open: <name>: not a media file.` and opens nothing. Source: recommended answer, "say plainly that it is not a media file".
12. `open` on a missing media file is refused with a message that contains `no such file` and opens nothing, on either host. Source: recommended answer, "the same as a missing text file".
13. A remote media file of up to 64 MiB opens. Source: recommended answer, "64 MB, the limit remote SQL exports already have".
14. A remote media file over 64 MiB is refused with `open: <name> is <size> — too large to open from a remote workspace (limit 64 MB).` after at most one chunk has crossed the connection. Source: the same answer.
15. Terminal output and other remote requests keep flowing while a remote media file is being copied. Source: recommended answer, "copy in chunks so the session stays responsive".
16. A remote file that changes while it is being copied is refused with `open: <name> changed while it was being copied. Try again.` and leaves any earlier local copy as it was. Source: recommended answer, "never show a half-old, half-new file".
17. Cancelling the call during a remote copy stops it before the next chunk, answers `File call cancelled.`, and opens nothing. Source: recommended answer, "stop at the next chunk".
18. If the calling harness's tab closes, or its remote session ends, during a remote copy, no tab opens and the call reports an error. Source: recommended answer, "report it rather than claim success".
19. Opening an image or video that is already open focuses its tab instead of adding a second one. Source: recommended answer, "one tab per file, as `open` does today".
20. If the file changed since its image or video tab last loaded it, opening it again shows the new bytes. This holds for every route that opens it, typed `open` included. Source: recommended answer, "reload when the file changed, otherwise only focus".
21. If a queued audio file changed, opening it again plays the new bytes from the start, in the same playlist position. Source: the same answer.
22. Opening an unchanged image, video or track again reloads nothing, so playback position stays as it was. Source: the same answer.
23. Opening an unchanged remote media file again sends one chunk request and copies nothing further. Source: recommended answer, "compare size and modification time before copying again".
24. When the image, video or audio plugin is disabled or fails, the call returns that failure text as an error. Source: recommended answer, "report it rather than claim success".
25. The `open` tool description and the MCP instructions say that images, video and audio open in their own tabs, and that video and audio start playing. Source: recommended answer, "tell the agent what it can open and that it makes sound".

## Design decisions

- Extend the existing `open` tool and answer with text only. Its name, `path` argument, identity check and remote relay all stay as they are, and media bytes never enter the agent's context. Sources: https://www.anthropic.com/engineering/writing-tools-for-agents, https://modelcontextprotocol.io/specification/2025-11-25/server/tools, https://github.com/microsoft/playwright-mcp
- A harness opens files from its own workspace, wherever that workspace is. Letting it name a file in another harness's workspace would widen the containment rule `open` enforces today, so it is out of scope.
- Media means the three bundled plugins `image`, `video` and `audio`, named in one constant. Look up the opener with `openerForExtension` and ask `servesContentType` whether the plugin can show that extension in the app.
- Dispatch through `OpenFileManager.openResolved` without `editorOnly`, and give the MCP open context a `runPluginOpener` that records the plugin's outcome. The MCP path and the typed `open` then share one dispatch and one plugin handler.
- Split path authorization from the text check. Today `resolveFileTarget` always ends by classifying the file as text. The authorization half moves into its own function, which the local media path and the editor path both use. The remote host does not use it, because it also refuses anything under `.janissary`, and a delegated child's own clone lives there (Assumption 15).
- Copy remote media with reads the near side asks for one at a time, each naming an offset, like SFTP. Each chunk is an ordinary filesystem request, so matching, deadlines and failure on close already work (Assumptions 12 and 16), and no acknowledgement frames or transfer table are needed. Sources: https://datatracker.ietf.org/doc/html/draft-ietf-secsh-filexfer-02, https://man.openbsd.org/sftp.1, https://github.com/rclone/rclone/blob/master/vfs/vfs.md
- Put no size limit on a local media file. The tab reads it from disk in byte ranges, as it does for a typed `open`.
- Use 512 KiB chunks. In base64 that is about 700 KB, which fits under the 1,000,000-byte buffer a detached remote host keeps, so a reply is not evicted for its own size (Assumption 10). Reading one chunk at a time limits speed on a slow link to one chunk per round trip, about 5 MB/s at 100 ms. If that proves too slow, allow several requests at once.
- Hold the chunks in memory and publish the finished file with `atomicWriteFile`, so an open tab never reads a partial copy. This is acceptable at 64 MiB. Raising the limit much further means writing to a temporary file as chunks arrive. Source: https://download.samba.org/pub/rsync/rsync.1
- Give the local copy the source file's modification time. Size and modification time, in whole milliseconds, then say whether the copy is current, with no extra bookkeeping.
- Serve changed bytes under a new reference. `FileRegistry` never reuses an id, so a fresh registration is enough to make the browser fetch again. Each media plugin remembers the size and modification time it last showed for a path and registers again only when they differ. Sources: https://html.spec.whatwg.org/multipage/images.html, https://github.com/chromium/chromium/blob/main/third_party/blink/renderer/platform/media/url_index.cc
- Video and audio start playing when the agent opens them, as they do for a typed `open`. The tabs already handle a browser that refuses to autoplay.

## Preserved behavior

1. `open` on a text file still opens the plain-text editor in the harness's group. It must never land in another tab type. Pinned by `opens a local editor in the calling harness group for a background harness` in `src/mcp/file/tools.test.ts`.
2. A file with a non-media extension that is not text is still refused. It must never open a tab. Pinned by `refuses $label as a non-text file` in `src/mcp/file/tools.test.ts`.
3. A file tool still requires the harness's own bearer. A call without that identity must never open a file. Pinned by `refuses a file tool called without a verified scoped identity` in `src/mcp/executor.test.ts`.
4. A path outside the harness's root is still refused. It must never be read. Pinned by `refuses an absolute target that escapes the root` in `src/mcp/file/tools.test.ts`.
5. A secret path is still refused. It must never be read. Pinned by `refuses a secret path` in `src/mcp/file/tools.test.ts`.
6. A remote text file still opens in an editor that saves back to its host. The change must never break that route. Pinned by `reads a remote harness file through the port and saves edits back to the source host` in `src/remote/mcp-relay.test.ts`.
7. A remote text file over 16 MiB is still refused before its body is read. The media limit must never apply to it. Pinned by `returns the source size refusal before transferring a remote body` in `src/remote/mcp-relay.test.ts`.
8. A typed `open` on a container the app cannot play still goes to the configured player. The MCP refusal must never reach it. Pinned by `routes external-only containers without opening a tab` in `src/plugins/video/activate.test.ts`.
9. Opening an image in the viewer for the first time makes no tab update. It must never switch the tab to edit mode. Pinned by `leaves the viewer presentation free of a mode and of any tab update` in `src/plugins/image/activate.test.ts`.
10. Opening a queued track again jumps to it. It must never be queued twice. Pinned by `jumps to a track already queued instead of queueing it twice` in `src/plugins/audio/playlist.test.ts`.
11. A re-render does not restart a playing video. It must never call `play` again for the same reference. Pinned by `does not restart the video when the view re-renders` in `web/src/plugins/video/VideoTab.test.tsx`.

## Assumptions

1. Both MCP paths force the text editor today, at `src/mcp/file/executor.ts:85` and `src/mcp/file/executor.ts:123`, `editorOnly: true`.
2. The MCP open context ignores plugin openers today, at `src/mcp/file/executor.ts:44`, `runPluginOpener: () => Promise.resolve()`.
3. Local resolution ends in the text check, at `src/mcp/file/target.ts:93`, `classifyTextFile(realTarget)`.
4. A plugin tab joins the group of the tab that asked for it, at `src/tab/openers.ts:194`, `requestedTabGroup(target.tabs, preset?.group, source)`.
5. Opening a plugin tab that exists only focuses it and never calls the factory, at `src/tab/openers.ts:182`, `if (existing)`.
6. A plugin opener silently does nothing when the asking tab is gone, in `openOrFocusTab` at `src/plugins/context.ts:147`, `managers.tab.tabs.every((tab) => tab.label !== origin.label)`.
7. The host drops a plugin opener's outcome today, at `src/plugins/host/index.ts:74`, `async runOpener(`.
8. A remote read returns the whole file in one reply, at `src/remote/serve/file-navigator.ts:139`, `Buffer.from(content).toString('base64')`.
9. Frames are found by searching the whole unfinished line again on every read, at `src/remote/frame/lines.ts:17`, `rest.indexOf('\n')`, so one very large frame is slow to receive as well as slow to send.
10. A detached remote host keeps at most this much output, at `src/remote/channel/pending.ts:40`, `PENDING_BUFFER_BUDGET_BYTES = 1_000_000`.
11. The remote host already refuses a path that leaves the workspace through a link, at `src/remote/filesystem/refusal.ts:23`, `physicallyContainedPath(root, relative)`.
12. A filesystem request other than the long-running ones fails after 60 seconds without a reply, at `src/file/navigator/remote/port/requests.ts:38`, `REQUEST_DEADLINE_MS = GIT_READ_TIMEOUT_MS`.
13. The image view keeps its edits when the server replaces the payload for the same file, at `web/src/plugins/image/ImageTab.tsx:33`, `[image.mode, image.path]`.
14. The audio player starts a track when its path changes, not its reference, at `web/src/plugins/audio/AudioTab.tsx:50`, `track?.path`.
15. The local authorization refuses every path with a `.janissary` or `.git` folder in it, at `src/file/read/policy.ts:14`, `new Set(['.janissary', '.git'])`.
16. Closing a remote entry fails the file tools' pending requests with the connection-ended text, at `src/remote/attach.ts:120`, `port.dispose({ reason: ENDED_REASON, closeRemote })`.

## Existing functionality

1. One dispatch for a resolved path, at `src/open/file-manager.ts:96`, `this.dispatchOpener(label, file, context, options)`.
2. Opener lookup by extension, at `src/openers/index.ts:28`, `export function openerForExtension`.
3. Whether a plugin shows an extension in the app, at `src/plugins/files.ts:79`, `export function servesContentType`.
4. A plugin call that returns its outcome, at `src/plugins/host/index.ts:83`, `runCommandResult`.
5. The remote port the file tools already share, at `src/mcp/remote-file-port.ts:15`, `export function remoteFileToolPort`.
6. The local path a remote file is cached at, at `src/file/navigator/remote/file-cache.ts:37`, `export function remoteCacheFilePath`.
7. Atomic replacement, at `src/atomic-write.ts:23`, `export function atomicWriteFile`.
8. Byte-range serving of an opened file, at `src/open/route.ts:35`, `export async function serveOpenFile`.
9. Read operations in the remote table, one file each, at `src/remote/filesystem/typed-read-operations.ts:7`, `TYPED_READ_OPERATIONS`.
10. Bounded whole-number argument checks, at `src/remote/filesystem/argument-checks.ts:31`, `export function boundedInteger`.
11. The remote host's check for links that lead to secret files, at `src/file/read/policy.ts:95`, `export function createRequestedTargetCheck`.
12. The wording to copy for a size refusal, at `src/openers/editor.ts:24`, `export function editorSizeRefusal`.

## Implementation steps

The steps land in this order, and each leaves the tree green. Step 2 needs the reload in step 1, and step 4 needs steps 2 and 3.

1. **Show changed media on reopen.** In `src/plugins/files.ts`, add a helper that opens or focuses a file tab and refreshes it when the file changed. It takes the file, the capabilities, a map of last-shown stamps the plugin's `activate` owns, and the function that builds the payload. A stamp is the file's size and its modification time rounded to whole milliseconds. When the tab is created, it records the stamp. When the tab already existed and the stamp differs or none is recorded, it records the new stamp and calls `updateTab` with a freshly built payload. An unreadable file has no stamp and never triggers a refresh. Use the helper for the image viewer and the video opener, and add `updateTab` to the capabilities in `src/plugins/video/manifest.ts`. The image `edit` presentation and the `save-edit` intent record the current stamp too, so the user's own save does not count as a change. In the audio plugin, keep the same stamps for queued tracks, treating a queued track without one as changed, and have `appendTrack` in `src/plugins/audio/playlist.ts` put the track it is given in place of the queued entry with the same path. The caller registers the file again only when it changed, and otherwise passes the queued entry as it is. In `web/src/plugins/video/VideoTab.tsx`, remember a playback failure by the reference that failed, so a new reference shows the player again, and run the start-on-open effect once per reference instead of once per mount. The effect starts playback only if the tab is visible at that moment, so switching to a tab later still never starts it. In `web/src/plugins/audio/AudioTab.tsx`, key the start effect on the track's reference instead of its path. Update `product/specs/image-tab.md`, `video-tab.md`, `audio-tab.md` and `open.md` with the reload rule, and the sentence about an image that is already open in `help/image.md`. Build and check with `$janissary/scripts/run.mjs check-diff`.
2. **Open local media over MCP.** In `src/mcp/file/target.ts`, move the authorization half of `resolveFileTarget` into an exported `authorizeFileTarget` beside it. It takes a root and a requested path and returns the canonical path or the refusal reason. `resolveFileTarget` calls it and then applies the text check as now. Split `runOpener` in `src/plugins/host/index.ts` into `runOpener` and `runOpenerResult`, the way `runCommand` and `runCommandResult` are split. Add `src/mcp/file/media.ts`, which holds the media plugin list, decides whether a path is media and playable in the app, writes the refusals of requirements 10 and 11, leaves a missing file to the existing refusal in `openResolved`, and opens an already resolved file through `openResolved`. Its context awaits `runOpenerResult` and turns a failed outcome into the standard plugin failure message and a rejected one into its reason. A plugin opener silently does nothing when the calling tab is gone (Assumption 6), so after a successful outcome the module checks that the calling tab still exists and answers `File call cancelled.` when it does not. In `src/mcp/file/executor.ts`, a local `open` call authorizes the path first and goes to this module when the canonical path has a media extension. `edit` never does. Update the tool description in `src/mcp/file/tools.ts`, the `open` sentence in `src/mcp/instructions.ts`, and the `open` and file-target sections of `product/specs/mcp-server.md`. Build and check with `$janissary/scripts/run.mjs check-diff`.
3. **Add the chunk read.** Add a `read-file-chunk` operation in its own file under `src/remote/filesystem/`, registered in `TYPED_READ_OPERATIONS`. It takes a path and a whole-number offset of at least 0. It refuses a path that resolves to a secret file with `createRequestedTargetCheck`, the check the remote `file stat` and `file list` reads already make, then opens the file, and answers with up to 512 KiB of base64 content, the file's size and its modification time. Everything in one answer comes from the same open file. A missing file answers with the error `open: <path>: no such file`, where the path is the one the request named, and a target that is not a regular file answers with the text of requirement 11. The near side passes these errors through unchanged. Its argument type, operation name and result decoder go beside the others in `src/remote/protocol-frames.ts` and `src/remote/filesystem/result-decoders.ts`. Add `readFileChunk` to `RemoteFileSystemPort`, with its body in `src/file/navigator/remote/port/reads.ts`. Do not add it to the `FileSystemPort` interface, because only the MCP file tools use it and they hold the concrete port. The port class is four lines under the 200-line limit, so it gains one delegating method and nothing else. Raise `REMOTE_PROTOCOL_VERSION` to 58, update the version comment above it, and describe version 58 in `product/specs/remote-server.md`. Build and check with `$janissary/scripts/run.mjs check-diff`.
4. **Open remote media over MCP.** Add `src/mcp/file/remote-media.ts`, which copies one remote file into the remote-file cache and returns its local path or a refusal. It requests the chunk at offset 0 and applies the size limit to the size that comes back. If the cached copy has the same size and modification time, it returns that copy. Otherwise it requests the following chunks in order, checking the cancel signal before each one and refusing when a reply's size or modification time differs from the first or when a chunk arrives empty before the end. It then writes the file with `atomicWriteFile`, creating the folder first, and sets the source's modification time on it. It adds no write-back record, because only editors save back. In `openRemoteFile` in `src/mcp/file/executor.ts`, after the existing child, port and path checks, an `open` call on a media extension uses this module and then the same opening function as step 2. Just before opening, it refuses with `File call cancelled.` when the call was cancelled. A closed entry needs no check of its own, because closing it fails the pending chunk request (Assumption 16), and nothing is awaited between the last chunk and the open. Update the remote paragraphs of `product/specs/mcp-server.md`. Build and check with `$janissary/scripts/run.mjs check-diff`.

Examples of what the harness sees:

```
open {"path":"shots/home.png"}         → Opened home.png in Janissary.
open {"path":"out/demo.mkv"}           → open: demo.mkv: no in-app player for .mkv files.
open {"path":"out/long-take.mp4"}      → open: long-take.mp4 is 212 MB — too large to open from a remote workspace (limit 64 MB).
```

## UI design

1. **Image, video and audio tabs.** They keep their layout, controls, key bindings and accessible names. The new tab is placed in the calling harness's group and takes focus, exactly as an editor opened by the same tool does. No key binding is added.
2. **Reload on reopen.** The tab stays in place and is focused. An image swaps to the new picture and keeps any edits in progress. Its zoom returns to 100% when the tab becomes active, as it does on every tab switch today. A video loads the new file and starts from the beginning. An audio track keeps its place in the playlist and starts from the beginning. A video or image that did not change is only focused.
3. **While a remote file is being copied.** Nothing appears until the copy is complete. The harness shows its own pending tool call, and the tab then opens with the file ready. A refused or cancelled call leaves the tabs and focus as they were.
4. **Failed media.** A file the browser cannot decode shows what it shows today: the video message with its button, or the dropped-track notification for audio.

Client changes stay in `web/src/plugins/video/` and `web/src/plugins/audio/`. The server keeps deciding which file a tab shows and when it reloads.

## Tests

- `src/plugins/files.test.ts`: the open-or-refresh helper records a stamp on create, refreshes once when the file changes, does nothing when it is unchanged, and ignores an unreadable file (19, 20, 22).
- `src/plugins/image/activate.test.ts` and `src/plugins/video/activate.test.ts`: reopening a changed file updates the tab with a new reference, and reopening an unchanged one makes no update (20, 22). For the image, a reopen after `save-edit` makes no update (22).
- `src/plugins/audio/playlist.test.ts` and `src/plugins/audio/activate.test.ts`: a changed queued track gets a new reference in the same position and becomes current, and an unchanged one keeps its reference (21, 22).
- `web/src/plugins/video/VideoTab.test.tsx`: a new reference starts playback when visible, does not when hidden, and clears an earlier playback failure (20).
- `web/src/plugins/audio/AudioTab.test.tsx`: a new reference for the same path starts playback (21).
- `src/mcp/file/target.test.ts`: `authorizeFileTarget` on in-root, escaping, secret, protected, missing and in-root link targets (4, 8).
- `src/mcp/file/media.test.ts`: each media type opens its tab in the harness's group with focus and the exact confirmation (1, 2, 3, 6, 7); uppercase extensions and a link to an image (8); `.svg` opens the image tab with `open` and the editor with `edit` (9); every container the app cannot play is refused and launches nothing (10); a directory named like an image (11); a missing file (12); a calling tab that closes while the plugin loads gets an error and no tab (7); a second open focuses the same tab (19); a disabled plugin returns its failure text (24).
- `src/mcp/file/tools.test.ts`: `edit` on a `.png` file is still refused as not a text file (9).
- `src/remote/filesystem/read-file-chunk-operation.test.ts`: first, middle and last chunks, an offset at the end, an empty file, a missing file, a directory, a link to a secret file, a file inside a clone under `.janissary`, and invalid offsets (5, 11, 12, 13, 16). Add the operation to the tables in `src/remote/filesystem/operations.test.ts`.
- `src/file/navigator/remote/port/index.test.ts`: `readFileChunk` sends the mapped path and offset, decodes the bytes, and rejects when the connection closes (5, 18).
- `src/mcp/file/remote-media.test.ts`: a file of several chunks arrives intact (5, 13); exactly 64 MiB passes the limit and one byte more is refused after one request (13, 14); requests go out one at a time (15); a file that changes midway is refused and the earlier copy survives (16); cancelling stops further requests (17); an unchanged file sends one request (23).
- `src/remote/mcp-relay.test.ts`: a relayed `open` on remote media opens the tab in the harness's group (5, 6), and a harness tab or session that ends during the copy opens nothing and answers with an error (18).
- `src/mcp/handler-schema.test.ts`: the new instruction sentence replaces the pinned one and the description names images, video and audio (25).

## Out of scope

- Naming a file in another harness's workspace, or on another host than the caller's own. That changes the security boundary of `open` and needs its own decision.
- PDF, rendered Markdown, terminal recording, SQLite and web page tabs over MCP. Text files among them keep opening in the editor.
- Editing media with the `edit` tool.
- Saving image edits back to a remote host. Saving in the image tab writes only the local cached copy of a remote image, as it does today for an image opened from a remote file navigator. Opening that image again over MCP copies the source over the saved local copy, as opening its navigator row does now. Closing this gap needs a write-back route for images.
- Saving a captured video frame to a remote host, for the same reason.
- Keeping a remote video playable after its session ends. The cached copy is removed with the session, as it is for the file navigator.
- Reloading a tab by itself when its file changes. Only opening the file again reloads it.
- Streaming a remote file without a local copy, and remote files over 64 MiB.
- Changing the whole-file `read-file` operation or the navigator's 16 MiB limit for remote rows.
- Options on the tool for opening paused, at a given time, or without focus.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then check against a scratch instance of the app:

1. In a local Claude harness, ask it to call `open` on a PNG, an MP4 and an MP3 in its workspace. Each opens in its own kind of tab beside the harness, and the video and audio start playing. A text editor full of errors, or an answer of `Not a text file`, is a failure.
2. Ask it to overwrite the PNG with a different picture and call `open` again. The same tab shows the new picture. A second tab, or the old picture, is a failure.
3. Repeat step 1 from a harness started with `on <address>`, using an MP4 between 20 and 60 MB, while another remote shell in the same session prints continuously. The video opens and seeks, and the shell keeps printing during the copy. A frozen shell is a failure.
4. From the remote harness, call `open` on a file over 64 MB and on an `.mkv` file. Both return their refusal text, no tab opens, and no outside player starts.
