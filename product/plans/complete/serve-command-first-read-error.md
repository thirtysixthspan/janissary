# Return an error status when the first directory file read fails
**Complexity: 3/10** — Two production files, five behavioral requirements, and six test scenarios (p=4.80).

## Goal

Give clients an HTTP error when an opened directory file cannot supply its first body chunk. If streaming has already begun, end the incomplete response and keep the server available.

## Requirements

1. “Keep descriptor-backed responses uncommitted until initial data is available.” Commit the success status only when the first body chunk is available.
2. “Return the expected 500 for a first-read error.” A full or ranged request whose first read fails receives `500 Internal Server Error` with `internal error` in the body.
3. “Tear down a response on a later read failure.” Once the client receives body bytes, a subsequent read error interrupts the response.
4. “Preserve HEAD/empty responses.” Verify that HEAD and a zero-length file finish without creating a body stream.
5. “Preserve … abort and descriptor cleanup.” Verify that a disconnect before the first chunk stops the stream and closes the file. Verify that read failures close the file and the next request succeeds.

## Design decisions

- Read the first chunk through the existing descriptor stream and pass the remaining chunks through the existing response pipeline. Use the response close event to destroy the stream while waiting for its first chunk and during delivery.
- Classify filesystem errors as missing-file responses only during lookup and open. An error reading a successfully opened file is an internal error if headers are still pending.
- Preserve current completion on end-of-file, including when end-of-file arrives before the first chunk.

## Preserved behavior

1. “Serves a byte window with range and safety headers” pins the directory response status, exact range bytes and headers.
2. “Closes the handle after a client aborts with headers %o” pins descriptor cleanup after delivery starts, including a ranged request.
3. “Closes the native descriptor after the client aborts” protects the native descriptor path.
4. “Ends only that response when the file disappears after stat, and keeps serving” pins the registered-file route's existing ranged error handling.

## Assumptions

1. The directory handler owns the accepted descriptor. `src/directory-server/request.ts:59` calls `file.handle.close()` in its cleanup.
2. The string-path route shares `serveOpenFile` but takes its own branch. `src/open/route.ts:92` checks `typeof file !== 'string'`.

## Existing functionality

1. `src/open/route.ts:31` defines `streamOpenFile`, which creates a bounded descriptor stream and already uses the response pipeline.
2. `src/directory-server/request.ts:17` defines `answerFailure`, which selects an HTTP error before headers or destroys the response after headers.

## Implementation steps

1. Update `streamOpenFile` to defer success headers for bodies and keep disconnect handling active while the first chunk is pending. Adjust the directory handler to use missing-path error codes during file lookup and open. Run `$janissary/scripts/run.mjs check-diff`.
2. Add HTTP regressions in `src/directory-server/request.test.ts` using controlled reads on synthetic files. Run `$janissary/scripts/run.mjs check-diff`.
3. Clarify the initial and later failure cases in `product/specs/serve.md` and run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The directory HTTP endpoint sends a plain `internal error` body and status 500 when the first body read fails. A client that already received file bytes sees an interrupted transfer if a later read fails.

## Tests

`src/directory-server/request.test.ts` covers first-read failure on a full and a ranged GET, a later failure after a client receives bytes, disconnect before the first chunk, and stream-free HEAD and empty-file responses. The failure cases verify file cleanup and a healthy subsequent GET.

## Out of scope

Short-read detection, method restrictions, range parsing, MIME additions, the registered-file route, and the canonical feature plan.

## Verification

Run `$janissary/scripts/run.mjs check-diff` through the PR task's scoped command. Against the test's scratch loopback server, request the temporary stylesheet with a first-read failure, then with a failure after the first chunk. Expect a complete 500 response in the first case and an incomplete success response in the second. Verify the next GET returns status 200 and the fixture bytes in both cases.
