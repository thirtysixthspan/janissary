# Add the far-side remote chunk read operation

**Complexity: 5/10** — ~65 added lines, 4 files, 8 requirements, 13 scenarios (p=5.73)

Source plan: `./product/plans/complete/open-media-tabs-over-mcp.md`. This subplan depends on no earlier subplan.

## Goal

The remote host gains a `read-file-chunk` filesystem operation that answers one 512 KiB chunk at a named offset together with the file's size and modification time from the same open file, so a later subplan can copy a remote media file without ever holding it in one frame. No near-side caller uses it yet.

## Requirements

1. The operation takes a path and a whole-number offset of at least 0, refuses a secret target first with `createRequestedTargetCheck`, then opens the file and answers with `{ content, size, modified }`: `content` is up to 512 KiB of base64 bytes, `size` is the file's size in bytes and `modified` is its modification time in whole milliseconds, all three from the same open file. Source requirements 13 and 16, enabling halves.
2. A short file answers whole at offset 0, a read at the end or past it answers empty content with the file's size and modification time still reported, first, middle and last chunks of a longer file answer their own bytes, and an empty file answers empty content with size 0 and its own modification time.
3. A missing file answers with the error `open: <path>: no such file`, where the path is the one the request named, exactly as sent. Source requirement 12, far-side half.
4. A target that is not a regular file answers as an error with `open: <name>: not a media file.`, where the name is the basename of the requested path, and no content. Source requirement 11, far-side half.
5. A path that resolves to a secret file, directly or through a link, is refused with the error `Secret file: <requested path>.` and no bytes are read.
6. A file inside a workspace clone under `.janissary` can be read in chunks. The remote host does not apply the local authorization refusal for `.janissary` folders, because a delegated child's own clone lives there.
7. An invalid offset — negative, fractional, non-number, missing, or over the largest safe whole number — is refused as invalid arguments before the file is opened.
8. The remote protocol version rises from 57 to 58, so a peer that does not know this operation refuses the handshake instead of dropping it.

## Design decisions

- Add `src/remote/filesystem/read-file-chunk-operation.ts` exporting `readFileChunkOperation`, registered in `TYPED_READ_OPERATIONS`, following the descriptor pattern of `headLinesOperation` in `src/remote/filesystem/head-lines-operation.ts`: `valid` requires a string path and an offset the `boundedInteger` check bounds from 0 to `Number.MAX_SAFE_INTEGER`, `decode` uses `requireString` and `requireBoundedInteger` with the same bounds (both in `src/remote/filesystem/argument-checks.ts`), and `paths` returns the one path so the containment gate applies. It names no `rootDestination` and no refusal shape: an empty path is refused by the containment gate as it is for `read-file` in `src/remote/filesystem/operations.ts`, the root-destination pin in `operations.test.ts` stays unchanged, and every failure travels as a `filesystem-reply` error text because the result has nowhere to put a reason.
- In `run`, refuse first with `createRequestedTargetCheck(context.root)`, the check the remote `file stat` and `file list` reads already make: any failure it returns is thrown in the wording `readWorkspaceLines` uses in `src/file/read/read.ts` — the failure text, a colon, the requested path and a period — so a secret target answers `Secret file: <path>.`. Do not add `checkProtectedPath`, the protected-segment refusal the local MCP authorization layers on in `src/mcp/file/target.ts`: on the far side it is mutation-only and readers never call it (`src/file/read/policy.ts`), which is what lets a file under `.janissary` read. Then open the file without blocking on a FIFO (a non-blocking open flag), take size, modification time and regular-file-ness from that handle's `stat()` (links follow, so a link to a regular in-workspace file reads its target), read up to 512 KiB at the offset from the same handle, and close the handle in a `finally` on every path. An `ENOENT` or `ENOTDIR` from the open answers requirement 3, a non-regular handle answers requirement 4, and any other error propagates to the serve layer's error reply unchanged.
- Its argument type (a `path` string and an `offset` number), operation name `read-file-chunk` and result decoder go beside the others in `src/remote/protocol-frames.ts` and `src/remote/filesystem/result-decoders.ts`. The decoder requires a string `content` field and number `size` and `modified` fields, mirroring `read-file`'s single `content` field plus the `size`/`modified` pair of `RowStat` in `src/file/navigator/stats.ts`, where `modified` is `mtimeMs`. The operation encodes `content` as base64 itself, as `read-file` does, so `src/remote/base64-fields.ts` needs no entry: `filesystem-reply` carries no binary fields.
- Registering the descriptor is the whole wiring: `TYPED_READ_OPERATIONS` spreads into the operation table in `src/remote/filesystem/operations.ts`, the frame decoder rejects bad arguments through the descriptor's `valid` in `src/remote/frame/decode/filesystem.ts`, and the serve layer's containment gate reads the descriptor's `paths` in `src/remote/filesystem/refusal.ts`. No edit to `operations.ts`, the dispatch helpers, the frame decoder or the type tables is needed or wanted; the table's `satisfies` over the operation union is what fails the build until the descriptor exists.
- Raise `REMOTE_PROTOCOL_VERSION` from 57 to 58 in `src/remote/protocol.ts` and change the `Version 57 is the current version` line above it to 58 — a pin test reads that history — while the version's rationale goes in `product/specs/remote-server.md`, in both the Protocol versions history after the version 57 entry and the Behavior specified per version account after its version 57 paragraph, following the version 48 pattern there. Move the pinned literal and its refusal case in `src/remote/protocol.test.ts` from 57 to 58 with it.
- Use 512 KiB chunks. In base64 that is about 700 KB, under the 1,000,000-byte buffer a detached remote host keeps, so a reply is not evicted for its own size. `src/remote/protocol-frames.ts` stands at about 178 lines of code today, so its two added lines stay under the 200-line limit with no extraction; the other touched files are smaller still.
- Do not change the whole-file `read-file` operation or the navigator's 16 MiB limit for remote rows.

## Preserved behavior

1. The existing whole-file `read-file` operation's own answers stay unchanged — its path-only argument shape, its single `content` result, and its rejection of arguments with no path — and the chunk operation must never change those answers or be substituted for them. Pinned by the existing `read-file` rows in `src/remote/filesystem/operations.test.ts` (`PATH_CASES`, `INVALID_CASES` and `VALID_RESULTS`).

## Assumptions

1. A remote read returns the whole file in one reply today, at `src/remote/serve/file-navigator.ts:139`, `Buffer.from(content).toString('base64')`.
2. A detached remote host keeps at most this much output, at `src/remote/channel/pending.ts:40`, `PENDING_BUFFER_BUDGET_BYTES = 1_000_000`.
3. The remote host already refuses a path that leaves the workspace through a link, at `src/remote/filesystem/refusal.ts:23`, `physicallyContainedPath(root, relative)`.
4. The remote protocol requires an exact version match, at `src/remote/protocol.ts:17`, `REMOTE_PROTOCOL_VERSION = 57`.
5. Read operations live one file each in the remote table, at `src/remote/filesystem/typed-read-operations.ts:7`, `TYPED_READ_OPERATIONS`.
6. The typed table spreads into the full operation table, at `src/remote/filesystem/operations.ts:80`, `...TYPED_READ_OPERATIONS`, so a registered descriptor needs no dispatch edit.
7. A filesystem reply carries no wire-encoded binary fields, at `src/remote/base64-fields.ts:65`, `'filesystem-reply': []`, so an operation's base64 content crosses as ordinary JSON text, as `read-file`'s already does.
8. The protected-segment refusal is mutation-only and readers never call it, at `src/file/read/policy.ts:110`, `export function checkProtectedPath`, so the requested-target check alone leaves `.janissary` and `.git` paths readable.

## Existing functionality

1. The descriptor shape every typed read follows, at `src/remote/filesystem/operation-types.ts:31`, `export function descriptorFor`, as `headLinesOperation` uses it at `src/remote/filesystem/head-lines-operation.ts:7`, `descriptorFor<'head-lines'>()`: one module per operation carrying `valid`, `decode`, `paths`, `decodeResult` and `run`.
2. Bounded whole-number argument checks, at `src/remote/filesystem/argument-checks.ts:31`, `export function boundedInteger`, with the throwing form `requireBoundedInteger` at `src/remote/filesystem/argument-checks.ts:35` for the decoder.
3. The remote host's check for links that lead to secret files, at `src/file/read/policy.ts:95`, `export function createRequestedTargetCheck`.
4. The size and modification-time pair the result mirrors, at `src/file/navigator/stats.ts:6`, `export type RowStat = { size: number; modified: number; mode: number }`, where `modified` is the file's `mtimeMs` from `readRowStat` at `src/file/navigator/stats.ts:20`.

## Implementation steps

1. Add `read-file-chunk-operation.ts` with the descriptor above, register it in `TYPED_READ_OPERATIONS`, add its operation name and its `path`/`offset` argument type in `src/remote/protocol-frames.ts` and its `content`/`size`/`modified` decoder in `src/remote/filesystem/result-decoders.ts`, and add the operation to every table in `src/remote/filesystem/operations.test.ts` (`ALL_OPERATIONS`, `PATH_CASES`, `INVALID_CASES` and `VALID_RESULTS`, leaving the classified-refusal and root-destination pins unchanged), with its unit tests in the new test file below. Leave `operations.ts`, the dispatch helpers, the frame decoder and `base64-fields.ts` untouched. Build and check with `$janissary/scripts/run.mjs check-diff`.
2. Raise `REMOTE_PROTOCOL_VERSION` to 58 and the current-version line above it in `src/remote/protocol.ts`, describe version 58 in both places in `product/specs/remote-server.md` named in the design decisions, and move the pinned literal and refusal case in `src/remote/protocol.test.ts` to 58. Build and check with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. No user-facing surface changes. A file navigator row for a remote text file behaves exactly as today.

## Tests

- `src/remote/filesystem/read-file-chunk-operation.test.ts`, built on `createWorkspace` in `src/remote/filesystem/descriptor-test-workspace.ts` as the other typed-read operation tests are: first, middle and last chunks of a binary file larger than two chunks, a short file answered whole at offset 0, an offset at the end and one past it answering empty content with size and modification time, an empty file answering size 0, a missing nested path answering `open: <path>: no such file` with the path as named, a directory named like a media file answering the basename `not a media file` refusal, a secret file by its own path and one through a link refused with no bytes read, a link to a regular in-workspace file answering its target's bytes, a file inside a clone under `.janissary` answering normally, and invalid offsets (negative, fractional, non-number, missing and over the largest safe whole number) refused by `valid` and `decode` before any open (requirements 1 to 7).
- `src/remote/filesystem/operations.test.ts`: add the new operation to `ALL_OPERATIONS`, `PATH_CASES`, `INVALID_CASES` and `VALID_RESULTS` so the registered operation set, its path extraction, its argument validation and its result shape stay pinned, and confirm the existing `read-file` rows, the classified-refusal list and the root-destination list still pass unchanged (requirements 1 and 7, preserved behavior 1). Running `src/remote/mcp-relay.test.ts` through check-diff is regression cover only; the preserved remote-text route entries it pins are owned by `open-media-tabs-over-mcp-9-open-remote-media-over-mcp.md`, not by this subplan.
- `src/remote/protocol.test.ts`: the pinned version literal and the older-peer refusal case moved to 58 (requirement 8).

## Out of scope

- Calling this operation from the near side. That is `open-media-tabs-over-mcp-7-read-remote-chunks-near-side.md`.
- Copying a remote file into the local cache, applying the 64 MiB opening limit, or opening any tab. Those are `open-media-tabs-over-mcp-8-copy-remote-media-to-cache.md` and `open-media-tabs-over-mcp-9-open-remote-media-over-mcp.md`.
- Changing the whole-file `read-file` operation or the navigator's 16 MiB limit.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then, as regression cover only, check against a scratch instance of the app with a remote workspace: open a remote text file from the file navigator and confirm it still opens in an editor and saves back to its host under protocol version 58. The preserved route-level entries for that check are owned by `open-media-tabs-over-mcp-9-open-remote-media-over-mcp.md`; this subplan's preserved entry is only the unchanged `read-file` answers pinned by the existing rows in `src/remote/filesystem/operations.test.ts`. An editor that cannot save, a changed `read-file` answer, or a version 57 handshake accepted instead of refused, is a failure.
