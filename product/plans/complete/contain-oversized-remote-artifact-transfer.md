# Contain an oversized remote artifact transfer to its own request

**Complexity: 3/10** — ~2 added production lines across 2 production files, 7 behavioral requirements, and 5 test scenarios (p=4.42).

## Goal

An export or console result larger than the 64 MiB artifact ceiling is currently rejected by the frame decoder, and the channel treats every malformed frame as fatal, so one oversized transfer kills the transport and settles every unrelated in-flight SQL request. The goal is to let the frame decode normally, refuse the transfer on the per-request staging path, delete its staged bytes, and settle only that request while the channel stays attached.

## Requirements

1. "Remove the total bound from `decodeArtifactChunk` ... so an oversized declared count still decodes as a normal frame."
2. "add the equivalent bound to the valid expression in `SqlArtifactStaging.accept`" so a first chunk declaring more than the ceiling is refused before any bytes are staged.
3. "Keep `SQL_ARTIFACT_MAX_BYTES` in `src/remote/sql-frames.ts` as the single ceiling and derive the chunk-count bound from it at each use."
4. "the existing `discard()` removes the directory" when the oversized first chunk is refused.
5. "`RemoteSqlRequests.acceptChunk` ... settles the request once through `failArtifact` with no acknowledgement and no deadline restart."
6. "asserting the transport is NOT killed and an unrelated in-flight request still settles" normally after the oversized refusal.
7. The oversized-total protocol case expects "a decoded frame rather than a malformed error".

## Design decisions

- The decoder keeps validating byte-level shape — index, total as a non-negative integer, `index < total`, base64 round-trip, declared length, chunk size, and `final` — and drops only the count-against-ceiling condition.
- `SqlArtifactStaging.accept` owns the ceiling because it holds the per-request state and can refuse a transfer before writing a byte, while the channel's malformed-frame path remains reserved for genuinely invalid wire data.
- The chunk-count ceiling is computed from `SQL_ARTIFACT_MAX_BYTES` and `SQL_ARTIFACT_CHUNK_BYTES` in the staging expression rather than introduced as a new constant or a literal count.
- `RemoteSqlRequests.acceptChunk` needs no production change: its invalid path already calls `failArtifact`, returns before sending an acknowledgement or rearming the deadline, and `finish` discards staging; the new channel-level test pins that existing behavior.
- The spec gains one clause about the channel surviving a refused transfer; no command, flag, or key binding changes, so no help page is touched.

## Preserved behavior

1. Ordered valid chunks still stage to a file exposed only after the final validated chunk. `appends ordered chunks and exposes the path only after the final validated chunk` must keep passing; a regression would break legitimate exports.
2. A chunk whose bytes, declared length, or per-chunk size disagree still fails at the decoder. `refuses a chunk whose bytes do not match the declared length and bound` must keep passing; a regression would let malformed frames onto the channel.
3. A duplicate or out-of-order chunk still settles once and leaves no staged file. `settles once and leaves no staged file on a duplicate or out-of-order chunk` must keep passing; a regression would double-settle or leak bytes.
4. Accepted chunks still restart the fifteen-second inactivity window and deliver the staged path. `restarts the deadline on each accepted chunk and delivers the staged path` must keep passing; a regression would change capture timeouts, which are out of scope.
5. A `sql-reply` still routes to its waiting request over the channel. `routes a sql-reply to the waiting request and writes the sql-request frame` must keep passing; a regression would make unrelated requests unanswerable.

## Assumptions

1. `src/remote/sql-frames.ts:31` (`export const SQL_ARTIFACT_MAX_BYTES = 64 * 1024 * 1024`) is the one artifact ceiling, and `src/remote/sql-frames.ts:30` (`SQL_ARTIFACT_CHUNK_BYTES = 64 * 1024`) is the chunk size used to derive the count.
2. `src/remote/channel/index.ts:237` (`if (!('type' in frame)) { this.fail(frame.error); return; }`) followed by `this.transport.kill()` at line 257 is why the decoder's total bound currently severs the channel.
3. `src/remote/channel/sql-requests.ts:96` (`if (outcome === 'invalid')`) already calls `failArtifact`, returns `false`, and never reaches the acknowledgement at line 100 or `rearm` at line 104; `failArtifact` at line 150 calls `finish`, which discards staging at line 162.
4. `src/remote/channel/sql-artifact-staging.ts:28` (`accept(chunk: SqlArtifactChunk)`) validates the first chunk before writing it, and `discard()` at line 51 removes the private temporary directory recursively.
5. `src/remote/entry-factory.ts:173` (`onSqlFrame: (frame) => {`) routes `sql-artifact-chunk` frames into `channel.requests.sqlArtifactChunk(frame)`, which is the path a decoded oversized chunk takes.
6. `product/specs/sql-database.md:71` and `product/specs/remote-server.md:1022` already describe the 64 MiB ceiling and per-request rejection, so only the channel-survival clause is missing.

## Existing functionality

1. `src/remote/channel/sql-artifact-staging.ts:38` `if (!valid) { this.discard(); return 'invalid'; }` is the existing refusal and cleanup path the new bound joins.
2. `src/remote/channel/sql-requests.ts:150` `failArtifact` is the existing once-only settlement and staging disposal mechanism.
3. `src/remote/channel/index.ts:242` (`frame.type === 'store-ready' || frame.type === 'sql-artifact-chunk'`) is the existing dispatch that hands chunk frames to the SQL handler instead of faulting the channel.
4. `src/remote/protocol.test.ts:1710` already builds an oversized-total frame from the two ceiling constants, so the case can be inverted without new fixtures.
5. `src/remote/channel/sql-requests.test.ts:46` `channelFixture` already supplies a transport with a `kill` spy for the channel-level assertion.

## Implementation steps

1. In `src/remote/frame/decode-sql.ts`, remove the `total > Math.ceil(SQL_ARTIFACT_MAX_BYTES / SQL_ARTIFACT_CHUNK_BYTES)` condition from `decodeArtifactChunk`'s validation and drop the now-unused `SQL_ARTIFACT_MAX_BYTES` import, leaving every other validity check and the frame shape unchanged. Run `npm --silent run check:diff -- --quiet`.
2. In `src/remote/channel/sql-artifact-staging.ts`, add `chunk.total <= Math.ceil(SQL_ARTIFACT_MAX_BYTES / SQL_ARTIFACT_CHUNK_BYTES)` to the `valid` expression in `accept`, keeping the existing cumulative-byte guard as a second line of defense, and confirm the first oversized chunk returns `invalid` with no write and with `discard()` having removed the directory. Run `npm --silent run check:diff -- --quiet`.
3. Confirm `src/remote/channel/sql-requests.ts` already settles an invalid chunk through `failArtifact` with no acknowledgement and no deadline restart; change no production code there and leave capture timeouts untouched. Run `npm --silent run check:diff -- --quiet`.
4. Wire the new test fixture's `onSqlFrame` handler to `channel.requests.sqlArtifactChunk` so channel-level chunk frames take the production route, then verify no changed production file crosses the 200-line `max-lines` limit. Run `npm --silent run check:diff -- --quiet`.

## User interface

1. No new surface. An oversized export or console result shows the existing `Remote SQL artifact transfer failed.` feedback in the SQL tab and leaves no download link.
2. The SQL tab and its harness connection remain attached after the refusal, so its grid, pager, console, and export controls keep working.
3. Other in-flight SQL requests on the same channel answer normally instead of failing with a malformed-frame error.

## Tests

- In `src/remote/protocol.test.ts`, invert the `refuses a chunk declaring more than the artifact size ceiling` case to assert that the oversized-total frame decodes to itself rather than returning `Malformed remote frame "sql-artifact-chunk".`, tying to requirement 1 and requirement 7.
- In `src/remote/channel/sql-artifact-staging.test.ts`, replace the cumulative-overflow case with one that feeds an oversized declared total as the first chunk, expects `invalid`, and asserts the temporary directory is gone, tying to requirements 2, 3, and 4.
- In `src/remote/channel/sql-requests.test.ts`, add a channel-level case with two in-flight requests: resolve one into artifact staging, feed a decoded oversized chunk, assert that request settles once with `Remote SQL artifact transfer failed.`, assert no acknowledgement was written, assert `kill` was not called and the channel is still attached, then settle the unrelated request with its own reply, tying to requirement 5 and requirement 6.
- Preserved behavior is pinned by the five tests named in `Preserved behavior`; run them unchanged.
- Run `npm --silent run check:diff -- --quiet` after writing the tests; all must pass.

## Out of scope

- Changing `CAPTURE_REPLY_TIMEOUT_MS`, `SQL_ARTIFACT_TIMEOUT_MS`, or the fifteen-second inactivity schedule in either direction.
- Changing the wire frame shapes, protocol version, or the far-side artifact sender.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, or `ai/`.
- Adding help pages for behavior no command, flag, or key binding describes.
- Correcting the pull request description; the work item asks for none.

## Verification

- Run `npm --silent run check:diff -- --quiet` after each implementation step and after the tests; it must be green.
- Manually attach a remote harness, start a normal export and a second SQL request, then send an export result declaring more than 64 MiB whose first chunk is validly framed: the export reports `Remote SQL artifact transfer failed.` with no link, the second request answers normally, the SQL tab stays open, and the transport is not killed.
