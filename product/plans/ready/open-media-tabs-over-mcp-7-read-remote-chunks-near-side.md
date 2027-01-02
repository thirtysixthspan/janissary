# Read remote files in chunks from the near side

**Complexity: 3/10** — ~14 added lines, 2 files, 4 requirements (p=4.46)

Source plan: `./product/plans/complete/open-media-tabs-over-mcp.md`. This subplan depends on `open-media-tabs-over-mcp-6-add-far-side-chunk-read.md`.

## Goal

The concrete remote port gains a `readFileChunk` method that asks the far side for one chunk at a mapped path and offset and decodes the reply, so the remote-media copy in the next subplan can request chunks one at a time through the port the MCP file tools already hold. Nothing copies or opens a file yet.

## Requirements

1. `readFileChunk` takes the tree root, the tree-relative path and the offset, in that order. It maps the path, sends the mapped path and the offset unchanged to the `read-file-chunk` operation, and resolves to an object carrying the decoded bytes, the size and the modification time from the reply, under the names `bytes`, `size` and `modified`. An empty reply content resolves to empty bytes with the reported size and modification time; it is not an error.
2. A far-side error reply for a missing file, a non-regular target or a secret target rejects with an error whose message is exactly the far-side text. The method never resolves with that text wrapped, prefixed or rewritten, and never converts it into a failure value, so requirement wording written on the far side reaches the caller unchanged.
3. When the connection closes while a chunk request is in flight, the method rejects with the connection-ended reason, `The remote connection ended.`, instead of hanging or resolving.
4. The method is not added to the `FileSystemPort` interface or to `LocalFileSystemPort`, because only the MCP file tools use it and they hold the concrete port.

## Design decisions

- Add `readFileChunk` to `RemoteFileSystemPort` in `src/file/navigator/remote/port/index.ts` as one delegating method immediately after the `readFile` delegate, with its body as a `remoteReadFileChunk` helper in `src/file/navigator/remote/port/reads.ts` beside the port's other reads. The helper takes the port's bound request sender, its path mapper, the root, the relative path and the offset, in that order, following the extracted-module pattern the reads already use (Assumptions 1 and 2).
- The port class file counts 196 code lines today, four under the 200-line limit. The delegate follows the neighbouring one-line read delegates and its name joins the existing reads import, so the class file gains one code line and nothing else. If even that takes it over the limit, extract a cohesive piece into a focused sibling module first and import it back, following the split the reads module already records. Compacting code to fit is not an acceptable remedy.
- Map the path through `paths.to` and send the offset exactly as given through the port's existing request sender (Assumption 4). There is no local absolute-path or escaping-path pre-check and no local offset validation: the result has nowhere to put a refusal, the sole caller passes an already resolved relative path, and the far side validates containment, secrecy and the offset. The generic request machinery decodes the reply through the chunk operation's decoder from `open-media-tabs-over-mcp-6-add-far-side-chunk-read.md`; the helper itself only converts the base64 content to bytes, following `remoteReadFile`, and carries the reply's size and modification time through as `size` and `modified` without rechecking them (Assumption 3). Each chunk is an ordinary filesystem request, so no acknowledgement frames or transfer table are needed.
- Give `read-file-chunk` no refusal shape and do not add it to the long-running deadline set: it stays an ordinary read operation like `read-file`, so a far-side error, a timeout, a request after close and a close during the request all reject with the exact reason text through the existing settlement (Assumptions 5 and 6). This is what makes requirements 2 and 3 hold.
- Do not add the method to the `FileSystemPort` interface. The MCP file tools hold the concrete port typed on `RemoteFileToolPort` and constructed by `remoteFileToolPort`, so no other implementer needs a stub (Assumptions 7 and 8).

## Preserved behavior

1. The existing whole-file `readFile` delegate keeps decoding its base64 reply to bytes exactly as today. Adding the chunk delegate beside it, and any extraction it forces in the class file, must never divert whole-file callers to chunk reads or change that answer. Pinned by `decodes a read file from its base64 payload` in `src/file/navigator/remote/port/index.test.ts`.
2. An existing raw-data operation replying with a far-side error still rejects with that error instead of resolving as a failure value. The chunk method must reuse that settlement unchanged and must never make an existing operation swallow its error text into a result. Pinned by `still rejects an error reply for an operation with nowhere to put a reason` in `src/file/navigator/remote/port/index.test.ts`.

## Assumptions

1. The remote port's reads already live in an extracted sibling module, at `src/file/navigator/remote/port/reads.ts:12`, `line read, glob, write, text edit and patch, extracted so that file stays under the size limit`.
2. The extracted read helpers take the port's bound request sender and its path mapper as parameters, at `src/file/navigator/remote/port/reads.ts:21`, `export async function remoteReadLines(`.
3. Base64 reply content is turned into bytes with `Buffer.from(result.content, 'base64')`, at `src/file/navigator/remote/port/mapped.ts:101`.
4. The path mapper resolves the requested path against the tree root and relativizes it against the workspace, at `src/file/navigator/remote/port/paths.ts:7`, `path.posix.relative(await this.workspace, path.posix.resolve(root, relPath))`.
5. A filesystem operation outside the long-running set gets the ordinary deadline, chosen at `src/file/navigator/remote/port/requests.ts:45`, `return LONG_RUNNING.has(operation) ? LONG_REQUEST_DEADLINE_MS : REQUEST_DEADLINE_MS;`, where `REQUEST_DEADLINE_MS = GIT_READ_TIMEOUT_MS` at `src/file/navigator/remote/port/requests.ts:38` and `GIT_READ_TIMEOUT_MS = 60_000` at `src/git/timeouts.ts:4`, so such a request fails after 60 seconds without a reply.
6. Read operations name no refusal shape because none can express one, at `src/remote/filesystem/operations.ts:36`, `None of them can express a refusal in its own result, so none`, so their failures reject with the exact reason text, at `src/file/navigator/remote/port/requests.ts:98`, `if (!refusal.classified) return { reason: new Error(reason) };`.
7. The port the MCP file tools hold is typed as the concrete class, at `src/mcp/remote-file-port.ts:10`, `port: RemoteFileSystemPort;`.
8. `remoteFileToolPort` constructs that concrete port, declared at `src/mcp/remote-file-port.ts:15`, `export function remoteFileToolPort`, and constructed at `src/mcp/remote-file-port.ts:33`, `const port = new RemoteFileSystemPort(channel, session, ready);`.
9. The port class is declared at `src/file/navigator/remote/port/index.ts:36`, `export class RemoteFileSystemPort implements FileSystemPort, NavigatorListener`.
10. Existing port read methods take the root before the relative path, at `src/file/navigator/filesystem-port.ts:96`, `readFile(root: string, relPath: string): Promise<Uint8Array>;`.

## Existing functionality

1. The extracted near-side read pattern in `remoteReadLines` at `src/file/navigator/remote/port/reads.ts:21`, `export async function remoteReadLines(`, whose bound-request and path-mapper parameters the chunk helper follows.
2. The whole-file base64 decode in `remoteReadFile` at `src/file/navigator/remote/port/mapped.ts:101`, `return Buffer.from(result.content, 'base64');`, which the chunk helper repeats for one chunk's content.
3. The result decoder for the chunk operation from `open-media-tabs-over-mcp-6-add-far-side-chunk-read.md`, registered beside the `read-file` decoder at `src/remote/filesystem/result-decoders.ts:56`, `'read-file': decodeResult<{ content: string }>`, which this method's reply passes through in the generic request machinery at `src/file/navigator/remote/port/index.ts:229`, `return decodeFilesystemResult(operation, await result);`.
4. The path mapper in `RemotePortPaths.to` at `src/file/navigator/remote/port/paths.ts:6`, `async to(root: string, relPath: string): Promise<string>`, reused unchanged to map the requested path.
5. The refusal settlement for operations with no refusal shape at `src/file/navigator/remote/port/requests.ts:98`, `if (!refusal.classified) return { reason: new Error(reason) };`, together with `failAll` at `src/file/navigator/remote/port/requests.ts:74`, which the chunk method relies on for requirements 2 and 3.

## Implementation steps

1. In `src/file/navigator/remote/port/reads.ts`, add the `remoteReadFileChunk` helper: it maps the path, sends the mapped path and the offset to `read-file-chunk` through the bound request sender, converts the reply's base64 content to bytes, and carries the reply's size and modification time through as `size` and `modified`. In `src/file/navigator/remote/port/index.ts`, join the helper to the existing reads import and add the one-line `readFileChunk` delegate immediately after `readFile`. If the class file would pass the 200-code-line limit, extract a cohesive piece into a focused sibling module first and import it back; do not compact code to fit. Change neither the `FileSystemPort` interface, nor the refusal settlement, nor the deadline classification. This step needs `open-media-tabs-over-mcp-6-add-far-side-chunk-read.md` landed first, so the operation, its argument type and its decoder already exist for the typed request. Build and check with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. No user-facing surface changes. No existing caller calls the new method yet, so nothing appears or changes for a user.

## Tests

- `src/file/navigator/remote/port/index.test.ts`, reusing its fake-channel harness: with the tree root below the workspace root, `readFileChunk` sends a `read-file-chunk` frame carrying the workspace-mapped path and the given non-zero offset exactly (requirement 1); a successful reply resolves to the decoded bytes with the reported size and modification time under `bytes`, `size` and `modified` (requirement 1); an empty-content reply resolves to empty bytes with the reported size and modification time (requirement 1); a far-side error reply rejects with the exact error text for each of the missing-file, non-regular-target and secret-target texts, and never resolves (requirement 2); and a connection close while the request is in flight rejects with the connection-ended reason (requirement 3).
- `src/file/navigator/remote/port/index.test.ts`, unchanged: `decodes a read file from its base64 payload` and `still rejects an error reply for an operation with nowhere to put a reason` keep passing (preserved behavior 1 and 2).

## Out of scope

- The far-side chunk operation and protocol version. Those are `open-media-tabs-over-mcp-6-add-far-side-chunk-read.md`.
- Copying chunks into the local cache, applying the 64 MiB opening limit, cancelling a copy between chunks, or opening a tab. Those are `open-media-tabs-over-mcp-8-copy-remote-media-to-cache.md` and `open-media-tabs-over-mcp-9-open-remote-media-over-mcp.md`.
- Adding the method to the `FileSystemPort` interface or to any other port implementer.
- Changing the shared refusal settlement or the deadline classification in `src/file/navigator/remote/port/requests.ts`. The chunk method reuses both unchanged.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then read `src/file/navigator/remote/port/index.ts`, `src/file/navigator/remote/port/reads.ts`, `src/file/navigator/remote/port/requests.ts` and `src/file/navigator/filesystem-port.ts` and confirm three things: the class file gained only the one delegating method (plus its name in the existing reads import) and stays at or under the 200-code-line limit without compaction, with the helper the only addition to the reads file; `FileSystemPort` between its declaration and its closing brace declares no chunk method; and the chunk operation appears in neither the long-running deadline set in `requests.ts` nor a refusal shape in its registered descriptor, so far-side errors and a close reject with their exact reason text. A widened interface, a compacted file, or a classified chunk refusal is a failure.
