# Manage remote directory servers through shared session lifecycle

**Complexity: 7/10** — ~295 added lines, 8 existing production files and 30 test scenarios across remote acquisition, reconciliation and teardown (p=7.00)

## Goal

Connect both network halves to the registry using the originating remote entry and tab incarnation.

Canonical source: `product/plans/complete/serve-command.md`.

Dependencies: `serve-command-3-index-directory-servers.md`, `serve-command-4-own-directory-server-lifecycle.md`, `serve-command-6-expose-directory-server-capabilities.md`, `serve-command-13-admit-directory-server-frames.md`, `serve-command-14-serve-directories-on-remote-host.md`, and `serve-command-15-forward-directory-server-connections.md`.

## Requirements

1. Resolve the originating remote workspace target using the “Same rules and wording as files” (34). Return typed `outside-workspace` or `provisioning` without starting anything when the requested path leaves the grant or the workspace is unready (35–36).
2. Reuse an exact or covering far grant, keeping its original owner and the correct file or directory URL. An already served parent and a newly requested inner directory share one listener (10–13).
3. Publish the remote grant only once the local loopback tunnel is bound. A requested fixed port is “The local port in the URL” (38–39). Occupancy during a new acquisition releases the provisional far listener (16).
4. Preserve the running row and local URL across an automatic transport retry. The tunnel returns “502 Bad Gateway” while the server's connection is down (41).
5. Refuse explicit stop while disconnected and retain the row (42). If the remote host refuses, the request times out, or the connection drops while waiting for a successful stop result, return typed failure. Keep the row, local URL and remote listener, and serve again when the connection returns (44).
6. Report success only after receiving the matching successful stop result on the current connection. Then release the near and far resources. Stop by path, URL, stable ID or all uses the same manager operation (25–28, 44).
7. Silently release directory grants on owner close, deliberate session detach, terminal session end, and shutdown. Closing one owner keeps other grants on a surviving shared channel (31–33, 41).
8. Publish row membership, stopping and connectivity transitions through the existing directory snapshot. Keep activity sampling at snapshot read time (51, “Start/stop live; activity on refresh”).

Source requirements: 10–13, 16–17, 25–28, 31–36, 38–39, 41–42, 44, 51. Subplan 17 owns transcript and feed wording and public command activation.

## Design decisions

- Capture the issuing tab incarnation, its live `RemoteEntry` and session identity at the start. Use the path resolution behind `remoteCwd` for POSIX path, remote home and workspace expansion. Expose the provisioning and lexical-containment refusals structurally so the serve caller can preserve the resolved path and workspace. Retain the existing file command callback and wording. The peer checks physical containment and supplies the canonical root, target suffix, presentation kind, original owner and far server ID. Keep a registry scope per existing session, with `entry.address.hostName ?? entry.address.host` as the display name. A remote filesystem path is never inspected by the near machine.
- Serialize the start decision through record publication within one entry. Ask the far peer before reserving the local port so an exact or covered grant can return the existing URL or fixed-port conflict. For a new grant, call `startDirectoryTunnel` with the captured entry's directory adapter, far server ID, readiness predicate, optional port and abort signal. Roll back acquired local resources and send or retain `cancelStart` for that request if binding fails or the owner closes while starting. Cancellation never releases a reused grant. Recheck that the owner incarnation and entry still match before publishing. A reused result without the corresponding live local record fails safely and does not create a new tunnel for a stale owner.
- Use the canonical directory as the primary record path. An accepted directory spelling can be indexed as a same-session alias pointing to its proved suffix under the registered root. An empty suffix makes that alias eligible for exact stops. A covered directory alias contributes a covering URL only. A file result carries its encoded URL but never proves an alias for its lexical parent. Every alias is removed with its server ID. Replace a spelling when a later explicit start revalidates it. The served-page lookup uses lexical POSIX paths and registered grants, with physical containment enforced at the far listener for every HTTP request.
- Exact stops use the current entry's normalized origin path when available, with the registry's app-wide exact fallback. Absolute paths can still find an exact app-wide grant when the origin's workspace is unavailable. Path stops cannot match an ancestor or a covered nonroot alias. URL, stable ID and all select rows directly. Use one shared stop per grant. An unavailable connection before sending yields `disconnected`. While awaiting a stop result, keep the row and tunnel and mark the row pending. On refusal, timeout or an invalidated transport epoch, clear pending state, return `failed` once and discard the operation without releasing anything. A reconnect restores service at the same URL and a later explicit stop uses a fresh operation.
- Accept a successful stop result only for the pending operation, live grant and current transport epoch. Record its release token before yielding or sending another frame. This is the point at which the command succeeds and the manager removes the row and closes its tunnel. Send the remote release, retaining it until acknowledged. Retry it on the same entry after reconnect if necessary. This cleanup happens after confirmation and has no command or notification outcome of its own. Wait for outstanding confirmed releases to be acknowledged before sending another start on that entry so a closing grant cannot be returned as reusable. Clear outstanding releases on final entry disposal, when the peer's lifecycle owns any remaining cleanup.
- Keep pending controls and owner state on the entry. Replay canceled starts and owner revokes before granting new acquisitions after automatic attach. The adapter's send result only confirms enqueueing, so retain unconfirmed idempotent controls for later recovery and clear them on terminal entry disposal. No control or byte stream crosses into a new entry merely because it has the same host name or reused tab label. Preserve existing tunnel addresses across recoverable loss and clear connectivity before sending an application snapshot.
- For owner close, begin local tunnel teardown and enqueue only that incarnation's revocation while the shared channel can still send. For deliberate detach revoke all affected owners before the transport disconnects. Reuse the existing 250 ms drain when directory revokes were enqueued, then take the ordinary disconnect path. A down entry cannot send a revoke, so near tunnels close immediately and the far peer discards the grants on explicit restore or expiry. Terminal entry disposal aborts pending starts, removes all its rows and closes its tunnels. The ordinary terminal shutdown still governs unrelated remote processes and workspaces.

## Preserved behavior

1. Closing the creator while a joined tab survives keeps the shared transport. Guard against directory-owner release terminating it. `src/remote/manager.test.ts` pins “keeps the channel after the creator releases and closes it after the last release”.
2. Deliberate detach preserves the peer's running processes and workspace. Guard against revocation using the all-resource shutdown path. `src/remote/manager.test.ts` pins “drops the transport without sending kill, acp-close, or shutdown”.
3. A refused automatic reconnect retains the session's existing generic announcement. Guard against a directory cleanup path swallowing it or emitting a duplicate stop line. `src/remote/resume.test.ts` pins “keeps the generic announcement for a refusal on the automatic reconnect path”.
4. Remote file cwd resolution keeps its existing refusal conditions and wording when the structured resolver is added. `src/file-navigator/remote-cwd.test.ts` pins “refuses paths that escape the remote workspace”.

## Assumptions

1. `src/remote/manager.ts:201` `entryOf` returns the same entry for a joined label and its creator.
2. `src/remote/attach.ts:114` `markEntryEnded` is the single final local cleanup for an entry.
3. `src/remote/manager-closed.ts:21` `isEstablished` sends recoverable loss to `entry.attach.lost()`.
4. `src/remote/resume.ts:65` `frame.accepted` runs after the channel has accepted the attachment and distinguishes automatic recovery from restoration.
5. `src/remote/channel/ending.ts:36` `DISCONNECT_ENDING` can kill the transport immediately. A fire-and-forget write immediately before this call is insufficient to drain it.

## Existing functionality

1. `src/file-navigator/remote-cwd.ts:7` `remoteCwd` implements remote expansion and readiness wording.
2. `src/remote/manager.ts:116` `connectedOf` defines the existing attached, recovering and closed conditions. Use those conditions on the captured entry so reconnect and owner release cannot accidentally follow a replacement label.
3. `src/tab/runtime.ts:15` `tabIncarnation` provides owner identity that survives label reuse safely.
4. `src/remote/shutdown-drain.ts:1` `REMOTE_SHUTDOWN_DRAIN_MS` bounds the existing PTY flush grace.

## Implementation steps

1. Add `src/directory-server/remote-target.ts`, `src/directory-server/remote-service.ts` and `src/directory-server/remote-entry-state.ts`. Keep target resolution, pending control state and acquisition/stop orchestration in their respective modules. Extract the typed `resolveRemoteCwd` in `src/file-navigator/remote-cwd.ts`. Keep `remoteCwd` as a wrapper that emits the settled messages and returns its existing success or absence values, so current consumers retain their API. Add grant-bound alias matching in `src/directory-server/registry.ts` and `src/directory-server/registry-paths.ts`. Extend `src/directory-server/manager.ts` with an optional injected `RemoteDirectoryService` and adapt its existing `start`, `stop`, `list`, `closeTab` and `dispose` operations. Reuse the result contracts from `src/plugins/api-directory-server.ts` at the existing capability boundary. Add `servedRemoteUrl(originLabel, path)` on the manager for same-entry deepest covering lookup, returning absence on a missed or unready entry. Use NodeNext `.js` specifiers and type-only imports for the entry lifecycle contract. This checkpoint injects the adapter only in fixtures. Subplan 17 supplies the production adapter when it adds the command formatting and page route. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.
2. Add the optional directory lifecycle hooks to `RemoteEntry` in `src/remote/attach.ts`. The service registers them on first acquisition. Call the loss hook from the recoverable branch of `src/remote/manager-closed.ts`, and the recovery hook from the automatic-accept branch of `handleAttachResult` in `src/remote/resume.ts`. Call the final hook inside `markEntryEnded` for explicit termination, permanent channel failure, final release and close-all. Run explicit directory revocation inside `detachRemoteEntry` before marking the entry ended and invoking `RemoteChannel.disconnect`. Extend the disconnect route in `src/remote/channel/index.ts` with an optional bounded drain for an attached channel that just sent revocations. Keep the existing signature behavior for every caller without such writes. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.
3. Keep existing channel construction, the local capability façade, and production manager construction compatible with the optional adapter. Update `product/specs/remote-server.md` with the scoped lifecycle and pending-stop boundary. Verify the independent build against the listed directory, registry and existing remote lifecycle files and the updated fixtures. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.

## Tests

- `src/directory-server/remote-service.test.ts` and `src/file-navigator/remote-cwd.test.ts` cover remote cwd and home expansion, unready workspace, direct and physical escape, exact and ancestor reuse, file target URL, preferred conflict versus occupied port, local bind rollback, lost start result, reused label, and reuse with no local record. Keep the existing callback tests alongside the new typed results.
- `src/directory-server/registry.test.ts` covers canonical and lexical matching with encoded suffixes, exact-root versus covered alias, same-host separate sessions, deepest grant, and alias removal with the record.
- `src/directory-server/remote-service.test.ts` covers a stop refused before send, a typed far refusal, timeout, a drop before the far result is sent, a drop after it is sent but before local acceptance, and a response invalidated by transport replacement. For each unsettled stop assert one failure, the original row and URL, 502 while disconnected, working HTTP after reconnect and zero releases for the failed operation. Test confirmed stop followed by lost release send or acknowledgement, idempotent release retry, stale owner or entry, stable-ID stop, and pending cleanup before a new acquisition.
- `src/remote/manager.test.ts`, `src/remote/resume.test.ts` and `src/remote/channel/index.test.ts` cover owner close on a surviving shared entry, explicit detach and bounded drain, automatic reconnect versus terminal end, final close cleanup, and silent manager disposal alongside the named preserved behavior.

## Out of scope

Public remote command wiring, wording and remote page presentation belong to subplan 17. Remote bytes stay on the existing TCP tunnel. An explicit reattachment or application restart does not restore directory servers.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In the remote-manager integration fixture inject the remote service, join a second tab to the entry, start a grant for the first tab and fetch its local URL. Drop the link after the remote host sends a successful stop result but before the manager accepts it. Confirm one failure, the same row and URL, and a 502. Reconnect automatically and fetch the original URL. Explicitly stop again and confirm the row disappears after confirmation and the far listener closes on release. Start a second grant, close its owner and confirm its local port and far listener close silently while the joined tab still holds the channel. The fixture fails if an old operation reaches a new entry.
