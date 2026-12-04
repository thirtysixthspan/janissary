# Bound near-side SQL artifact staging against peer-driven disk exhaustion

**Complexity: 4/10** — ~8 added production lines across 3 files, 8 requirements, 4 test scenarios (p=4.79).

## Goal

A remote memory store export or console result reaches the near host as acknowledged chunks that are staged in a private temporary directory. Today each chunk is checked against the 64 KiB per-chunk bound, but neither the declared chunk count nor the bytes accumulated across chunks are bounded, so a peer can keep the deadline alive while writing an unlimited amount of data to the near host's temp disk. The goal is to cap a staged artifact at a fixed size at both the frame decoder and the staging boundary, and to keep the existing single-settlement and cleanup behavior on rejection.

## Requirements

1. "Add a maximum artifact size beside `SQL_ARTIFACT_CHUNK_BYTES` in `src/remote/sql-frames.ts`" so both the decoder and the stager share one ceiling.
2. "reject an oversized `total` as a malformed frame in `decodeArtifactChunk` in `src/remote/frame/decode-sql.ts`" so a declared transfer larger than the ceiling never reaches staging.
3. "enforce the same ceiling in `SqlArtifactStaging.accept` ... by tracking cumulative accepted bytes" so a run of individually valid chunks cannot grow the staged file past the ceiling.
4. "On rejection, delete the staging directory through the existing `discard()` and settle the request once through `RemoteSqlRequests.acceptChunk` in `src/remote/channel/sql-requests.ts`" so no bytes or unresolved request survive a rejected chunk.
5. "a rejected chunk must not rearm the deadline" so a peer cannot hold the request open with chunks that fail validation.
6. "Extend `src/remote/protocol.test.ts` with an oversized-total decode case" proving the frame is malformed at ingress.
7. "and `src/remote/channel/sql-artifact-staging.test.ts` with a cumulative-limit case asserting the directory is gone" proving the staged bytes are removed when the ceiling is crossed.
8. "The accepted-chunk and deadline tests in `src/remote/channel/sql-requests.test.ts` must keep passing untouched" so established transfer and expiry behavior is unchanged.

## Design decisions

- One `SQL_ARTIFACT_MAX_BYTES` constant lives beside `SQL_ARTIFACT_CHUNK_BYTES`; the maximum legal `total` is derived as `Math.ceil(SQL_ARTIFACT_MAX_BYTES / SQL_ARTIFACT_CHUNK_BYTES)` at each use rather than becoming a second independently maintained constant.
- The ceiling is 64 MiB. It bounds a single staged artifact while leaving the existing 64 KiB chunk size and acknowledgement cadence untouched.
- The decoder rejects a `total` above the derived chunk count as another malformed-frame condition, so rejection uses the same error path as every other bad chunk field.
- The stager adds a cumulative byte counter alongside its declared-chunk-count field and includes the ceiling in its existing `valid` expression, so an invalid chunk follows the current `discard()`-and-`invalid` path without a second rejection branch.
- `RemoteSqlRequests.acceptChunk` needs no edit: its `invalid` branch already calls `failArtifact`, which finishes the entry, discards staging, and settles once, while only the `accepted` branch rearms the deadline.
- The remote memory store SQL spec gains one sentence about the transfer ceiling; no command, flag, or key binding changes, so no help page is touched.

## Preserved behavior

1. In-order chunks below the ceiling still append to the staged file and expose a path only on the final chunk. `appends ordered chunks and exposes the path only after the final validated chunk` must keep passing; a regression would withhold or corrupt a legitimate artifact.
2. Each accepted chunk still restarts the fifteen-second deadline and the final chunk still delivers the staged path. `restarts the deadline on each accepted chunk and delivers the staged path` must keep passing; a regression would time out a healthy transfer or change its reply.
3. A rejected chunk still discards its bytes and settles the request once with no acknowledgement. `settles once and leaves no staged file on a duplicate or out-of-order chunk` must keep passing; a regression would leave a staged file or settle twice.
4. Artifact bytes still travel verbatim through the base64 path. `carries artifact bytes verbatim rather than base64-encoding them twice` must keep passing; a regression would corrupt every remote download.

## Assumptions

1. `src/remote/sql-frames.ts:30` (`export const SQL_ARTIFACT_CHUNK_BYTES = 64 * 1024`) is the only existing artifact bound, and the new constant is added immediately beside it.
2. `src/remote/serve-sql-artifacts.ts:58` (`Math.ceil(size / SQL_ARTIFACT_CHUNK_BYTES)`) means `total` counts chunks, so the ceiling divided by the chunk size is the largest legal declared total.
3. `src/remote/channel/sql-requests.ts:89` (`if (outcome === 'invalid') { this.failArtifact(...) }`) is the only rejection path, and `failArtifact` at line 134 finishes and settles without calling `rearm`.
4. `src/remote/channel/sql-artifact-staging.ts:36` (`if (!valid) { this.discard(); return 'invalid'; }`) is the single validation rejection point, so the cumulative check belongs in `valid`.
5. `src/remote/channel/sql-artifact-staging.ts:18` (`private total = 0`) records the declared chunk count, not previously written bytes, so a separate counter is required.
6. `src/remote/protocol.test.ts:1700` is the existing malformed-chunk table and `src/remote/channel/sql-artifact-staging.test.ts:51` is the existing per-chunk bound case; both are the established homes for the new cases.

## Existing functionality

1. `src/remote/frame/decode-sql.ts:129` `malformed('sql-artifact-chunk')` already reports every bad chunk field; the new total check joins that expression.
2. `src/remote/channel/sql-artifact-staging.ts:48` `discard()` already closes the open handle and removes the temporary directory recursively.
3. `src/remote/channel/sql-requests.ts:134` `failArtifact` already discards staging and settles the pending request exactly once.
4. `src/remote/channel/sql-requests.ts:126` `rearm` is called only for requests and accepted chunks, so it is already absent from the rejection path.
5. `src/remote/channel/sql-artifact-staging.test.ts:11` `gone()` already asserts a staged directory was deleted, ready for the cumulative-limit case.

## Implementation steps

1. In `src/remote/sql-frames.ts`, declare `SQL_ARTIFACT_MAX_BYTES = 64 * 1024 * 1024` immediately after `SQL_ARTIFACT_CHUNK_BYTES`. Run `npm --silent run check:diff -- --quiet` before moving on.
2. In `src/remote/frame/decode-sql.ts`, import the new constant and add a condition to `decodeArtifactChunk`'s malformed check that rejects a `total` above `Math.ceil(SQL_ARTIFACT_MAX_BYTES / SQL_ARTIFACT_CHUNK_BYTES)`. Leave the per-chunk `length` bound and byte/length agreement checks as they are. Run `npm --silent run check:diff -- --quiet`.
3. In `src/remote/channel/sql-artifact-staging.ts`, import the new constant, add a private cumulative-byte counter initialized to zero, include `this.stagedBytes + bytes.length <= SQL_ARTIFACT_MAX_BYTES` in `valid`, and increment the counter only after validation succeeds and before the bytes are written. Keep the existing `discard()` call on invalid chunks. Run `npm --silent run check:diff -- --quiet`.
4. Read `src/remote/channel/sql-requests.ts` and confirm its existing `invalid` branch discards staging, settles once through `failArtifact`, sends no acknowledgement, and never calls `rearm`; make no edit if that holds. Run `npm --silent run check:diff -- --quiet`.
5. Read the three changed source files and confirm none crosses the 200-line `max-lines` limit; extract a focused module instead of compacting code if one does. Run `npm --silent run check:diff -- --quiet`.

## User interface

1. No new surface: the remote SQL tab keeps its grid, pager, console, export list, and notification feedback.
2. A transfer that declares more than 64 MiB, or that would cross that ceiling while staging, produces the existing transfer-failure feedback with no download link.

## Tests

- Add one case to the malformed-chunk table in `src/remote/protocol.test.ts` with an otherwise valid chunk whose `total` exceeds `Math.ceil(SQL_ARTIFACT_MAX_BYTES / SQL_ARTIFACT_CHUNK_BYTES)`; assert `decodeFrame` returns the malformed `sql-artifact-chunk` error. Ties to requirement 6 and covers requirement 2.
- Add one case to `src/remote/channel/sql-artifact-staging.test.ts` that accepts valid chunks up to the ceiling and asserts the next valid chunk is `invalid` and `gone(staging)` is true, tying to requirements 3 and 7.
- Preserved behavior is pinned by the four tests named in `Preserved behavior`; run `src/remote/channel/sql-requests.test.ts` unchanged, satisfying requirement 8.
- Run `npm --silent run check:diff -- --quiet` after writing the tests; all must pass.

## Out of scope

- Limiting the far side's file size or adding a far-side inactivity deadline; those are separate work items on this branch's backlog.
- Changing the 64 KiB chunk size, the acknowledgement protocol, the fifteen-second deadline, or the `/open/<id>` allow-list.
- Refiling completed staging artifacts on tab or channel close; that is a separate work item.
- Adding help or user/developer documentation pages; no command, flag, or key binding changes.

## Verification

- Run `npm --silent run check:diff -- --quiet` after each implementation step and after the tests; it must be green.
- Manually attach a harness with a memory store, request an export, and inject or generate a chunk stream declaring more than 64 MiB: the near host must report the transfer failure once, leave no `janus-sql-artifact-` directory behind, open no download link, and expire the request on its existing deadline rather than accepting further chunks.
