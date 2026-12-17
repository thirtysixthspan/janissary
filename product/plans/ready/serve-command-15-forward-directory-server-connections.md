# Forward remote HTTP through a local loopback tunnel

**Complexity: 6/10** — ~248 added lines for the relay and channel adapter, 8 behaviors and 25 test scenarios (p=6.06)

## Goal

Give an existing far-side directory server a stable local address, with TCP relay and control requests on the SSH channel the tab already owns.

Canonical source: `product/plans/complete/serve-command.md`.

Dependencies: `serve-command-2-bind-directory-listener.md`, `serve-command-13-admit-directory-server-frames.md`, `serve-command-14-serve-directories-on-remote-host.md`.

## Requirements

1. Bind and publish a `http://127.0.0.1:<port>/` tunnel address. Source requirement 38 specifies “Local loopback URL, forwarded”.
2. Relay TCP bytes in both directions on the existing session, preserving ordinary HTTP requests including `Range`. Source requirement 38 and the forwarding decision specify “TCP tunnel over the existing channel”.
3. Accept the requested local port or return the typed occupied-port result without taking a second lease. Source requirement 39 specifies “The local port in the URL”.
4. Answer each new connection with `502 Bad Gateway` while the peer is not ready. Source requirement 41 specifies “Keep running; fail requests until reconnect”.
5. Keep the local URL bound over automatic reconnect. Old streams end on loss, and new requests use the reattached peer (41).
6. Cancel the local bind and destroy its active sockets on teardown, then release the port exactly once (source listener stop decision and requirement 31).
7. Correlate and bound directory control requests, settling once on reply, refusal, timeout, or transport end so the service can distinguish a dropped stop from a refusal (source requirement 44).
8. Measure remote Last activity from the latest accepted local TCP connection, using the bind time before the first connection (source forwarding decision and requirement 51).

Source requirements: 6, 16, 31, 38, 39, 41, 44, 51. The source plan is authoritative for quoted acceptance wording.

## Design decisions

- Use `bindDirectoryServerPort` from subplan 2 to bind a paused, half-open TCP listener on `127.0.0.1`. Its drain callback destroys every accepted socket, including a socket awaiting its far dial or streaming a 502. Timestamp acceptance, including while down, without publishing a notification per connection. Keep the local listener and lease across a recoverable SSH drop. Stop goes through the shared binder even during an open, a stalled stream, or an abort during initial bind.
- Open a connection only after the existing channel is attached and the entry reports the same workspace session ready. If unavailable, end the socket with a complete HTTP 502 response carrying `Connection: close` and a zero body. While opening, keep the ingress socket paused and use a fresh connection ID tied to the server ID and channel generation. Refusal or open timeout returns 502 if no bytes have been relayed. Loss after streaming begins destroys the socket because a synthetic HTTP response would corrupt that stream.
- Use the version-55 frame families from subplan 13 and the corresponding peer implementation from subplan 14. After accepted open, relay the raw buffers with at most 16 KiB per frame and the 64 KiB credit window in each direction. Pause the reader when credit runs out. Replenish credit after local writes complete or drain, retaining at most the advertised window per stream. Directional EOF follows preceding bytes and ends only the matching destination write side. Close ends both directions and removes the registration once. A stale or mismatched server/connection pair never reaches a socket. Credit violations close the affected stream. In-flight relay frames and open registrations expire when the transport ends or is replaced.
- Put correlation and stream admission on `RemoteChannel.directoryServers`. The adapter accepts stable control IDs from the service and records the expected response kind, ownership and current transport epoch before sending. Settle missing attachment immediately, use `PendingRequests` to fail unanswered calls after 10 seconds, and clear their entries on write failure, timeout, or transport end. Match replies by operation and, where present, server ID. Ignore replies from a stale epoch. Return the stop result's epoch to the owning service so it can validate the epoch when accepting that result. The service can resend only a confirmed stop's release, with the same IDs and token, on a fresh channel epoch. Ordinary requests and TCP bytes are never replayed by the adapter.

## Preserved behavior

1. Existing ACP/agent, SQL, and navigator traffic continues to use its existing routing and failure boundaries. Pin navigator isolation with `src/remote/channel/index.test.ts`, “keeps navigator reply and event routing through the extracted dispatcher”.
2. Reconnect allows new control requests while already-settled requests stay gone. Pin the existing request lifetime with `src/remote/channel/index.test.ts`, “does not resend an old request after a reconnect and lets a fresh call succeed”.

## Assumptions

1. `src/remote/channel/index.ts:46` `attached` is false until a replacement transport's attach is accepted.
2. `src/remote/manager.ts:116` `connectedOf` consults the existing entry and distinguishes attached transport from recovery.
3. `src/remote/entry-factory.ts:203` `current === generation` already prevents an old PTY from delivering bytes into a new transport. The directory adapter only needs to invalidate its own registrations when that transport changes.

## Existing functionality

1. `src/remote/channel/pending-requests.ts:20` `PendingRequests` owns exactly-once correlation, deadline cleanup, and bulk settlement.
2. `src/remote/channel/index.ts:153` `end` settles pending calls on every ending. `replaceTransport` at line 117 also invalidates any prior directory transport registrations before the next handshake.
3. `src/remote/channel/index.ts:223` `this.requests.resolve(frame)` is the existing control-reply seam. `src/remote/channel/dispatch.ts:19` `dispatchNavigatorFrame` shows how to isolate a frame family from the normal channel switch.

## Implementation steps

1. Add `src/remote/channel/directory-server-requests.ts` for the directory adapter and its control/stream registries. Export the typed operation methods `start`, `cancelStart`, `requestStop`, `releaseStop`, and `revokeOwner`, taking the correlation fields from the admitted client frame contracts. Typed promises resolve the corresponding start result, stop result with its epoch, or release acknowledgement. Unavailable or dropped transport and timeouts reject as transport failures. Cancel and revoke report whether they could be sent, so the owner can retry them when applicable. In `src/remote/channel/index.ts`, expose the adapter as `directoryServers` and reuse `send` while attached. Route the validated server family from `src/remote/channel/dispatch.ts` before the ordinary frame switch, preserving the default refusal of unexpected client frames. Give the directory adapter its own settlement hook at channel end and replacement. Advance its transport epoch and invalidate sending through it before notifying stream callbacks. Keep `src/remote/channel/requests.ts` in charge of its existing control families. Keep existing `RemoteChannel` constructor callers compatible. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.
2. Add `startDirectoryTunnel` in `src/directory-server/tunnel.ts` accepting the channel's directory adapter, stable far server ID, current entry-readiness predicate, optional fixed port and owner abort signal. Return `port`, root `url`, `lastActivity()` in epoch milliseconds, and idempotent asynchronous `stop()`. Add `src/directory-server/tunnel-connection.ts` for the accepted-socket flow, consuming the adapter's connection registration and send port. Settle socket open within 10 seconds, remove the timer on acceptance or any failure, and close the far stream if its successful open arrives after the local registration is gone. Keep ordinary HTTP serving and filesystem access on the far host. These files and the channel integration contain all production imports at this checkpoint. Subplan 16 will call the tunnel acquisition API and manage the handle alongside the remote row. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.

## Tests

- `src/directory-server/tunnel.test.ts` uses the real loopback bind and a framed peer fixture. Cover fixed-port success and collision, bind cancellation, HTTP ranges via the far listener, bidirectional binary buffers, concurrent isolated connections, open followed by directional EOF and writes in the opposite direction, bounded slow-consumer flow and replenished credit, open refusal and timeout, disposal while accepting and streaming, and a freed lease after repeated stop. Assert pre-attach and post-drop requests receive 502, while a recovered request uses the original URL with a fresh stream ID. Check the activity timestamp before connection and after acceptance.
- `src/remote/channel/directory-server-requests.test.ts` covers positive start, stop and release results, remote refusal, unavailable send, write failure, timeout, late, duplicate or mismatched replies, a stop result from an invalidated epoch, replacement with a fresh stream, and owner cancel/revoke dispatch. `src/remote/channel/index.test.ts` pins frame admission in the correct direction and proves a channel ending settles the new family while the existing fixtures continue to pass.

## Out of scope

Subplan 16 owns registry publication, release retry after a confirmed stop, and owner lifecycle. The tunnel uses the existing SSH channel.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch remote protocol fixture, proxy a ranged file through an assigned local port, pause the transport and request the same URL to observe 502. Resume the same session and fetch successfully without changing the URL.
