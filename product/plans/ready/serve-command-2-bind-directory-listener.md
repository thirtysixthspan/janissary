# Bind and stop a loopback directory listener

**Complexity: 5/10** — ~142 added lines across the listener and shared binder, 16 test scenarios and 6 requirements (p=5.42)

## Goal

Give the local and remote hosts a reusable listener with a port lease and symmetric teardown.

Canonical source: `product/plans/complete/serve-command.md`.

Dependencies: `serve-command-1-handle-directory-requests.md`.

## Requirements

1. Bind on a dedicated `127.0.0.1` origin and expose its plain HTTP root URL after successful bind (7, “Each server listens on its own port”).
2. Bind the exact requested valid port for a fixed-port start (15, “Fixed port option”).
3. Refuse a fixed port claimed in the process reservation pool or already bound at the OS with the typed occupied-port result used for `serve: port <n> is already in use` (16, “Refuse both, start nothing”).
4. Draw another candidate after an OS bind collision on a random port, up to a fixed attempt limit, and release each failed attempt's reservation (source listener implementation step).
5. Start Last activity at listener acquisition and update it on each HTTP request (source servers-tab UI design).
6. Stop accepting requests, end existing HTTP connections, and release the port once, including when owner cancellation interrupts acquisition (source decision “Stopping closes live connections”).

Source requirements: 7, 15, 16. The source plan is authoritative for quoted acceptance wording.

## Design decisions

- Bind explicitly to the numeric IPv4 loopback address. Construct the URL from that address and the bound port. The application and directory have separate origins.
- Follow the MCP random-bind policy in Existing functionality 2. Limit random attempts to 16, retry only `EADDRINUSE`, release each unsuccessful reservation, and make one attempt for a fixed port. Translate fixed-port pool refusal and OS `EADDRINUSE` to the same typed result. Propagate other startup errors as failures.
- Add an exclusive fixed-port claim based on Assumption 1. Its release is single-use, including if it is called again after a different listener has obtained the same port. Preserve the existing reservation pool and the semantics of `reservePort`.
- Capture the canonical real-directory path and directory identity before binding, then pass that grant to `createDirectoryRequestHandler` from the earlier subplan. Check that the supplied absolute path still resolves to itself and names a directory during acquisition. Keep per-request checks and file lifetime in the earlier handler.
- Make the shared binder pair server creation with socket drainage. On stop, call `close` first, immediately drain existing connections, and release the reservation after the close callback. Repeated stops await the same settlement. Use `closeAllConnections` for the HTTP listener and let a raw TCP caller supply a drain callback for its tracked sockets.
- Set the initial activity timestamp on successful bind. Update it when the HTTP server receives a request, with no notification per request. Remove startup error and cancellation handlers when acquisition settles. If an owner aborts while binding, close an acquired socket and return no handle.

## Preserved behavior

1. A duplicate call to the existing `reservePort` still receives a no-op release. Releasing that duplicate must never free the earlier holder's port. Test: `src/browser/e2e-ports.test.ts` “leaves the earlier holder in place when a repeat reservation is released”.

## Assumptions

1. `src/browser/e2e-ports.ts:113` `reservePort` returns a no-op release when already reserved.
2. `src/browser/e2e-ports.ts:28` `reserved` is process-wide and shared with the browser and MCP consumers.
3. `src/mcp/start-listener.ts:78` `server.address()` is read after successful bind, when a TCP address can be checked.

## Existing functionality

1. `src/browser/e2e-ports.ts:104` `reserveReachablePort` draws from the existing coordinated pool.
2. `src/mcp/start-listener.ts:87` `startListener` demonstrates distinct fixed/drawn bind attempts and lease rollback.
3. `src/mcp/listener.ts:6` `MCP_HOST` is an example of a numeric loopback bind. The directory listener keeps its own shared loopback constant in the feature module.

## Implementation steps

1. Add `tryReservePort` to `src/browser/e2e-ports.ts` with the existing reservation handle on success and an absent result on collision. Leave existing callers on `reservePort` and `reserveReachablePort`. Cover the new claim in `src/browser/e2e-ports.test.ts`, including that releasing one lease twice cannot undo a subsequent lease. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.
2. Add `bindDirectoryServerPort` to `src/directory-server/port.ts`. Accept a factory for a fresh HTTP or TCP server on each retry, its socket-drain callback, optional fixed port, and optional owner-cancellation signal. Return the bound server, bound port and asynchronous idempotent stop to feature internals only. Add `startDirectoryListener` to `src/directory-server/listener.ts` over that binder and the earlier request-handler factory. Accept the caller's canonical absolute directory, optional fixed port and owner-cancellation signal. Return only the port, root URL, Last activity accessor and stop. An HTTP server's loopback handle never escapes into a plugin. Name the real-socket harness in `src/directory-server/listener.test.ts`. Add `src/directory-server/` to the project structure in `AGENTS.md` and amend `ai/guidelines/architecture-principles.md` §9 in this checkpoint. The exception permits only separate loopback listeners that apply the existing Host/Origin guard and real-path containment, and requires tab-owned teardown before production callers expose the listener. The application's own file routes still require their original allowlist. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.

## Tests

- `src/directory-server/listener.test.ts` uses real temporary loopback sockets to prove explicit bind and the URL, fixed-port success, occupied OS port and pool refusal, random retry and exhaustion, a non-address-in-use failure, owner cancellation during bind, and absence of a port lease after failure or cancellation (requirements 1–4 and 6).
- Test that a changed canonical root refuses startup, activity changes on a request, and stop ends both a live response and an idle keep-alive connection. Repeated stops settle once. A listener can acquire the same fixed port after stop (requirements 1, 5 and 6).
- `src/browser/e2e-ports.test.ts` proves a second exclusive claim cannot acquire a held port and a stale release cannot free a replacement claim. Keep its existing duplicate-reservation case green.

## Out of scope

Command dispatch, manager ownership, the remote tunnel, and registry integration land in later subplans.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In the listener integration fixture, bind a temporary site, fetch its index and a byte range from the reported URL, then stop and repeat the request. The HTTP responses should be 200 and 206 respectively, followed by a refused connection. A bound non-loopback address, an existing connection that survives stop, or a fixed port that cannot be acquired again fails this checkpoint. Read the architecture exception beside the application's existing file route and confirm it leaves that route's allowlist in force.
