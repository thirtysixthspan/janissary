# Copy a remote media file into the local cache in chunks

**Complexity: 4/10** — ~110 added lines, 8 requirements, 13 scenarios (p=5.15)

Source plan: `./product/plans/complete/open-media-tabs-over-mcp.md`. This subplan depends on `open-media-tabs-over-mcp-7-read-remote-chunks-near-side.md`.

## Goal

One module copies a single remote file into the remote-file cache chunk by chunk, publishes it atomically only when every chunk agrees, and refuses oversized, changed or cancelled copies without disturbing any earlier cached copy. Far-side refusals and connection failures reach its caller unchanged as rejections. Wiring it into the MCP executor is the next subplan, so nothing opens a tab yet.

## Requirements

1. The module requests the chunk at offset 0 first and applies the limit to the size that reply reports: up to and including 64 MiB (`64 * 1024 * 1024` bytes) copies, and larger is refused with `open: <name> is <size> — too large to open from a remote workspace (limit 64 MB).` after at most one chunk has crossed the connection, leaving any earlier cached copy untouched and winning even when a cached copy matches the reported size and modification time. `<name>` is the basename of the relative path and `<size>` is that count rendered as `humanSize` renders it, as the editor size refusal does. Source requirements 13 and 14.
2. If the cached copy already has the same size and modification time, in whole milliseconds, as the first reply reports, the module returns that copy after exactly one request and writes nothing. Source requirement 23, copy half.
3. Otherwise the module requests the following chunks in order, one at a time and never several at once, each next offset advancing by the bytes just received, so terminal output and other remote requests keep flowing during the copy. Source requirement 15.
4. A later reply whose size or modification time differs from the first reply, a chunk that arrives empty while bytes remain, or a chunk whose bytes run past the reported end refuses the copy with `open: <name> changed while it was being copied. Try again.`, publishes nothing, and leaves any earlier cached copy as it was. Source requirement 16.
5. The module checks the cancel signal before each chunk request and again after each reply, before that reply is trusted or published. Aborted at any check, the copy answers `File call cancelled.`, requests nothing further, publishes nothing, and leaves any earlier cached copy as it was. Source requirement 17, copy half.
6. The module does not catch a rejection from the port: a missing file, a non-regular target or any other far-side refusal reaches the caller with its text unchanged, and nothing is copied or published. Source requirements 11 and 12, remote halves.
7. A finished copy creates the cache folder first, publishes the held bytes with `atomicWriteFile`, sets the source file's reported modification time on the copy, and adds no write-back record, because only editors save back. Source plan step 4.
8. A connection that closes during a chunk request rejects the copy with the port's error, publishes nothing, and leaves any earlier cached copy as it was. Source requirement 18, copy half.

## Design decisions

- Add `src/mcp/file/remote-media.ts` exporting `copyRemoteMedia`. It takes the `RemoteFileToolPort` value `remoteFileToolPort` returns — the concrete remote port, its root and its cache owner — the relative path the executor resolved, and the call's `AbortSignal`. It resolves a discriminated result carrying either the local cache path or a refusal text for the outcomes it decides itself (oversized, changed, cancelled); port rejections are not part of that result and propagate, per the error rule below. Executor wiring is `open-media-tabs-over-mcp-9-open-remote-media-over-mcp.md`.
- Derive the destination with `remoteCacheFilePath(owner, root, relPath)`. An `undefined` result rejects the copy and publishes nothing: the executor has already confined the relative path to the root, so `undefined` means the cache was never initialised, an internal failure rather than a refusal in far-side wording.
- Request offset 0 before the cache check or any further request, then apply the module's limit constant, `REMOTE_MEDIA_MAX_BYTES` at `64 * 1024 * 1024`, to the reported size. Over the limit, refuse with the basename and `humanSize(size)` in the editor refusal's rendering. This ordering caps oversized traffic at one chunk and makes the limit win over a matching cache hit.
- Only then check the cache: stat the cached file, where any stat failure is a miss, and return it unchanged when it is a regular file whose size equals the reported size and whose modification time, truncated to whole milliseconds, equals the reported one. Size and modification time are the currency rule, with no extra bookkeeping.
- Copy the remaining chunks one at a time, awaiting each before requesting the next — one request per round trip on a slow link, which keeps the session responsive as required and is acceptable for this feature. Check the signal before each request and after each reply. Compare every later reply's size and modification time with the first; an empty reply while the offset is still below the first size, or bytes running past the reported end, is the same changed-file refusal. Completion is holding exactly the first reply's size, so an empty file completes on its first empty reply. Hold the chunks in memory; at 64 MiB that is acceptable, and publication happens only at the end.
- Catch nothing around `readFileChunk`. The port settles a far-side error and an ended connection alike as a rejection carrying the reason text, and the near-side subplan passes far-side text through unchanged, so catching here could only reword it or swallow a close. Missing and non-regular refusals therefore propagate unchanged, a closed connection rejects, and the executor in the next subplan already turns a thrown error into its text.
- Publish only after the loop completes: create the folder with a recursive `mkdirSync` of the cache path's directory, as the cache's own materialisation does, then `atomicWriteFile` the held bytes, then `utimesSync` the copy's access and modification times to the reported modification time. Register no write-back record, so the copy has no route back and no editor can save over the remote source through it. Because publication is atomic and happens only after every chunk agrees and the signal was last checked, a refused, cancelled or interrupted copy leaves any earlier local copy as it was and no open tab ever reads a partial copy.
- Answer a cancellation with the existing `FILE_CANCELLED` constant rather than a second copy of the wording.

## Preserved behavior

None found.

## Assumptions

1. The cache destination for a remote file comes from `remoteCacheFilePath(owner, root, relPath)`, which returns `undefined` when the cache is not initialised or the path lies outside the root, at `src/file/navigator/remote/file-cache.ts:37`, `export function remoteCacheFilePath`.
2. Atomic publication is available as a temp-file-then-rename write, at `src/atomic-write.ts:23`, `export function atomicWriteFile`.
3. Size refusals render the count with `humanSize` and take a caller-supplied name, at `src/openers/editor.ts:24`, `export function editorSizeRefusal`.
4. The cancelled-call wording is already defined and shared by the executor's paths, at `src/mcp/file/executor.ts:16`, `export const FILE_CANCELLED = 'File call cancelled.'`.
5. Closing a remote entry fails the file tools' pending requests with the connection-ended text, at `src/remote/attach.ts:120`, `port.dispose({ reason: ENDED_REASON, closeRemote })`.
6. The same 64 MiB byte count is already the remote SQL exports' cap, at `src/remote/sql-frames.ts:31`, `export const SQL_ARTIFACT_MAX_BYTES = 64 * 1024 * 1024`.

## Existing functionality

1. `readFileChunk` from `open-media-tabs-over-mcp-7-read-remote-chunks-near-side.md`, called through the concrete remote port from `remoteFileToolPort` at `src/mcp/remote-file-port.ts:15`, `export function remoteFileToolPort`.
2. The tool-port bundle the copy inputs come from, at `src/mcp/remote-file-port.ts:7`, `export type RemoteFileToolPort`, carrying the port, root and cache owner together.
3. The remote-file cache path at `src/file/navigator/remote/file-cache.ts:37` and its folder creation, `mkdirSync(path.dirname(file), { recursive: true })` at `src/file/navigator/remote/file-cache.ts:53`, in `materializeRemoteFile`.
4. `atomicWriteFile` at `src/atomic-write.ts:23` for the atomic publication.
5. `humanSize` at `src/openers/size.ts:2`, `export function humanSize`, for rendering the reported size and the limit in the oversized refusal.

## Implementation steps

1. Add `src/mcp/file/remote-media.ts` exporting `copyRemoteMedia(tool, relPath, signal)`: derive the cache path and reject when it is `undefined`; request offset 0 and apply `REMOTE_MEDIA_MAX_BYTES` to the reported size; return the cached copy on a size-and-whole-millisecond-modification-time match; otherwise copy the remaining chunks in order, one at a time, with a signal check before each request and after each reply, a changed refusal on any stamp disagreement, an empty reply before the end or an overrun, and port rejections propagated uncaught; then create the cache folder, publish the held bytes with `atomicWriteFile`, set the source modification time with `utimesSync`, and register no write-back record. Do not route the executor through it yet. Build and check with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. No user-facing surface changes yet. Nothing appears while a copy runs, and a later refusal publishes nothing, so tabs and focus are untouched by this module alone.

## Tests

- `src/mcp/file/remote-media.test.ts`, driving the module with a fake `readFileChunk` port that records requests and in-flight counts and can be programmed with replies or rejections, against a real temporary cache initialised with `initRemoteFileCache` as `src/file/navigator/remote/file-cache.test.ts:26` does, with earlier copies seeded at the path `remoteCacheFilePath` returns: a file of several chunks arrives intact with the published copy's modification time equal to the reported one (requirements 1, 3 and 7); exactly 64 MiB passes the limit and one byte more is refused with the exact text after one request, a seeded matching oversized cache untouched (requirement 1); requests never overlap (requirement 3); a midway size or modification-time change is refused with the earlier copy surviving byte for byte (requirement 4); an empty chunk before the end is refused the same way (requirement 4); cancelling after a chunk stops further requests, answers `File call cancelled.` and publishes nothing, and cancelling during the final chunk publishes nothing either (requirement 5); an unchanged seeded copy sends one request, returns the cached path and keeps its bytes and modification time (requirement 2); a size-0 file publishes an empty copy (requirements 1 and 7); a missing file and a directory reject with the fake port's far-side text unchanged (requirement 6); a connection-ended rejection mid-copy rejects and the earlier copy survives (requirement 8).

## Out of scope

- Routing an MCP `open` call through the copy, deciding a remote type from its requested extension, or opening a tab. Those are `open-media-tabs-over-mcp-9-open-remote-media-over-mcp.md`.
- Streaming a remote file without a local copy, holding several chunk requests at once, writing chunks to a temporary file as they arrive, and remote files over 64 MiB.
- Saving image edits or captured frames back to the remote host, and keeping a cached copy playable after its session ends. The cached copy is removed with the session, as it is for the file navigator.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then read `src/mcp/file/remote-media.ts` against requirements 1 to 8 and confirm that the size limit is decided from the first reply before any further request and before the cache check, that port rejections are caught nowhere and reworded nowhere, that publication happens only after the last chunk agrees and the signal was rechecked, and that no path writes the cache file except the final atomic publication and no write-back record is registered. A second chunk requested for an oversized file, a partial file ever published, an earlier copy changed by a refused copy, or a far-side refusal returned in different words is a failure.
