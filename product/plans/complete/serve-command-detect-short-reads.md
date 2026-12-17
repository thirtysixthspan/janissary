# Detect short reads when a directory file shrinks during streaming
**Complexity: 2/10** — About 15 added production lines in one module, with six HTTP scenarios (p=4.17).

## Goal

Make an incomplete directory file transfer fail visibly so a client can retry after the file finishes changing.

## Requirements

1. “Use the expected byte count and matching Content-Length for full and partial GET responses.” Base the full length on the opened file's size and the partial length on the selected byte window.
2. “Detect early EOF” before headers. If the file shrinks and the first read yields no bytes, return a complete 500 response with `internal error`.
3. “Distinguish failure before and after headers consistently with the previous repair.” If the response has started, interrupt it when EOF arrives before the promised byte count.

## Design decisions

- Set the descriptor-backed body length from the same count used to validate stream completion.
- Reject EOF before the first chunk through the existing error handler. Check subsequent chunks in the existing pipeline so a short response is interrupted before a normal end.
- Use actual file truncation at controlled read boundaries in the temporary HTTP fixture.

## Preserved behavior

1. “Serves a byte window with range and safety headers” pins the exact byte window and its 206 metadata.
2. “Closes the handle after a client aborts with headers %o” pins descriptor cleanup on full and range disconnects.
3. “Closes the stream and handle if the client aborts before the first chunk” pins cleanup while awaiting the initial read.
4. “Answers %s %s without opening a body stream” pins the HEAD and empty-body shortcuts.
5. “Answers the whole body with 200 when no Range header is sent” pins the legacy registered-file response.
6. “Answers a satisfiable Range with 206, Content-Range, and just that slice” pins the legacy registered-file range response.

## Assumptions

1. `src/directory-server/request.ts:60` closes the accepted descriptor with `file.handle.close()` when serving finishes or fails.
2. `src/open/route.ts:41` and `src/open/route.ts:42` bound the stream to the selected range or the opened file's original size.

## Existing functionality

1. `src/open/route.ts:51` reads the first chunk before sending success headers through `await chunks.next()`.
2. `src/directory-server/request.ts:17` defines `answerFailure`, which selects a complete HTTP error or closes a started response.
3. `src/directory-server/request.test.ts:122` defines `controlStreamReads` for deterministic read scheduling.

## Implementation steps

1. Update `streamOpenFile` in `src/open/route.ts` to declare and validate the expected byte count. Keep the bounded descriptor stream and its cleanup. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/directory-server/request.test.ts`, truncate a temporary file before its first read and after the client receives the first chunk. Test full and partial GETs at both boundaries and assert the lengths on successful file responses. Run `$janissary/scripts/run.mjs check-diff`.
3. Document the HTTP behavior in `product/specs/serve.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. A directory GET announces its body size via `Content-Length`. A client receives `500 Internal Server Error` before any file bytes are sent, or an interrupted response if bytes have already arrived.

## Tests

`src/directory-server/request.test.ts` checks the declared length and exact bytes for successful full and ranged GETs. Four truncation cases cover both request types before the first read and after the first chunk, and verify descriptor cleanup and a successful subsequent request.

## Out of scope

HTTP method handling, range parsing, MIME lookup, the legacy registered-file path, and the canonical feature plan.

## Verification

Run `$janissary/scripts/run.mjs check-diff` through the PR task's scoped check command. Against the scratch loopback fixture, request `/style.css` with and without a byte range. Truncation before the first read must give a complete 500 response, and truncation after the first chunk must interrupt the transfer while it is still short of its declared length. Verify the next GET returns the fixture bytes.
