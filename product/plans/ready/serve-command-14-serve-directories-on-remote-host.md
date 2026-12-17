# Serve confined directories inside remote-serve

**Complexity: 7/10** — ~277 added lines, 11 requirements and 28 test scenarios (p=6.55)

## Goal

Give each far-side session a workspace-confined listener and owner-scoped cleanup.

Canonical source: `product/plans/complete/serve-command.md`.

Dependencies: `serve-command-2-bind-directory-listener.md`, `serve-command-13-admit-directory-server-frames.md`.

## Requirements

1. Resolve a start within the provisioned remote workspace and return its canonical directory and file-relative suffix, when applicable (13, 34, “Same rules and wording as files”).
2. Refuse a direct or symlink escape with `"<path>" is outside the remote workspace <workspace>.` (35).
3. Refuse a premature start with `The remote workspace is not ready yet.` (36).
4. Serve HTTP from the workspace inside `janus remote-serve`, on a drawn `127.0.0.1` port, and exchange TCP bytes over the existing peer (37, “run a http server on the remote server instead”).
5. Return a correlated typed failure when the remote host refuses a stop. Keep serving until a release proves the near side received the matching successful stop result, including if the result was lost in transit (44).
6. Release an owner's listeners on revocation, and all peer-owned listeners before explicit reattach, expiry, or shutdown. A recoverable drop releases the old transport's streams while preserving the listener for automatic reconnect (31–33, 41, source Out of scope).

Source requirements: 10–13, 31–37, 41, 44. The source plan is authoritative for quoted acceptance wording.

## Design decisions

- The local request supplies the absolute POSIX target resolved by `remoteCwd`. The receiving peer uses only its own `ProvisionedWorkspace.dir` as the grant boundary. Check lexical containment first, then resolve the grant root, target and served directory physically. Accept a directory or a regular file, including the workspace root as a directory. Use the nearest existing ancestor from the shared containment check to distinguish a missing child of an escaped symlink from an ordinary missing target. Return the existing transcript wording as a typed refusal and keep the peer available for subsequent commands.
- Serialize canonical start decisions on the provisioned peer. An exact or deepest covering grant returns that handle's server ID and a relative suffix, while a newly served parent gets its own listener. Return a canonical directory and the target's suffix with every success. For a new acquisition draw the far port through the existing directory listener. Register each newly acquired handle against its start request and owner. `directory-server-cancel-start` aborts that pending acquisition or releases its new handle if the start succeeded before cancellation. An exact or covered result grants no cancellation authority over the reused handle. Treat repeated cancellations, request IDs from another owner, and late binds as scoped cleanup.
- An attached peer can open a tunnel stream only against the current directory-server handle identified on that peer. The dial endpoint is always the handle's stored `127.0.0.1` port. Use the admitted flow-control, binary and directional EOF contract. Close streams when their transport is replaced or lost, and discard their late events by transport identity. Exclude directory frames from detached replay at `DetachedPeer.emit`, before a frame can enter the pending queue.
- A stop request checks the live server identity and completes all checks that can refuse a stop before returning a result. A successful result contains a fresh release token bound to that operation and grant. Keep one current token per grant. Leave the handle and its streams live until a release with matching IDs and token arrives, even if the result was sent just before the link dropped. A fresh explicit request can replace an abandoned token. A stale release for a live grant has no effect. A valid release closes the handle and its streams, waits for port release, and then acknowledges. A repeated release for the same closing handle joins its cleanup. A release for an already absent ID acknowledges completion because grant IDs are never reused within the session. Revoke by owner incarnation independently of an explicit stop.
- A replacement transport destroys streams from the previous transport before frame dispatch. `restore: true` also revokes every old directory grant before the peer sends an accepted attach result. Owner revoke releases only matching grants even on a shared connection. A pure loss parks grants with the existing peer, and expiry or shutdown drains them before workspace removal. These lifecycle releases are silent.

## Preserved behavior

1. A detached peer replays existing application events on attach. Keep directory traffic from displacing or suppressing normal replay. Representative test `src/remote/serve.test.ts`, “queues a gate-event frame emitted while detached and replays it on attach, like output/exit”.
2. Remote navigator operations retain their own workspace boundary. Extracting frame dispatch must keep escaped navigator directory links refused. Representative test `src/remote/serve-file-navigator.test.ts`, “refuses a directory symlink that resolves outside the workspace”.

## Assumptions

1. `src/remote/serve-provision.ts:27` `ProvisionedWorkspace` owns the peer's clone directory independently of its launch root.
2. `src/remote/serve-detach.ts:135` `classifyPreAttachFrame` carries `restore` from the admitted attach frame.
3. `src/remote/serve-detach.ts:105` `REMOTE_DETACH_TIMEOUT_MS` schedules expiry while the peer is parked.

## Existing functionality

1. `src/remote/serve.ts:112` `dispatchAcpFrame` is a precedent for separate dispatch.
2. `src/file-navigator/remote-cwd.ts:35` `outside the remote workspace` is the existing refusal wording.
3. `src/path-containment.ts:16` `containedAbsolute` admits the grant root and rejects sibling prefixes.
4. `src/remote/serve-shutdown.ts:15` `tearDownTargets` coordinates resource release before `finishShutdown` can remove workspaces.
5. `src/remote/serve-root-settle.ts:60` `PeerHooks` derives the hook tuple from `DetachedPeer`, so a trailing defaulted hook keeps existing callers valid.

## Implementation steps

1. Add `src/remote/directory-server-target.ts` for workspace admission and canonical target description, `src/remote/directory-server-sockets.ts` for TCP stream ownership, and `src/remote/serve-directory-server.ts` for the peer's listener and control operations. Give `RemoteServer` one directory owner and create it before dispatch, so a directory start can return the specific provisioning refusal without `workspace-failed`. Put it behind a typed pre-switch dispatch in `src/remote/serve.ts`. Extract the three existing navigator frame cases into `src/remote/serve-file-navigator.ts`, preserving their existing startup refusal and close behavior. Update the `RemoteServer` class comment to describe its new confined capability. Use the shared listener and frame types delivered by the dependencies and verify with `$janissary/scripts/run.mjs check-diff`.
2. In `src/remote/serve-detach.ts`, connect the owner's transport replacement and restore hook before `attach-result` is written, when the `restore` flag is known. Keep the socket paused while any restore cleanup settles and accept subsequent input only for that socket. Preserve the existing generic replay ordering and attached/capture routing. Connect link loss through `RemoteServer.linkChanged`, and add an awaited directory disposal action to `src/remote/serve-shutdown.ts` so pending binds and listener teardown settle before workspace removal. Document the scoped far listener and peer lifecycle in `product/specs/remote-server.md` without describing a public command that has yet to be wired. Buildability covers the three new host modules, `serve.ts`, `serve-file-navigator.ts`, `serve-detach.ts`, and `serve-shutdown.ts` in this unit. No outbound production directory requests are needed for these changes to compile or be verified with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/remote/serve-directory-server.test.ts` exercises provisioning, non-absolute input refusal, workspace root, regular file suffix, direct outside path, outside link and its missing child, ordinary missing path, duplicate/ancestor/parent starts, cleanup racing a bind, cancellation of a newly published handle after a lost result, canceled reuse leaving the old owner's handle running, remote loopback and range serving, bidirectional byte relay, unknown server IDs, and isolation between owners. Exercise a typed stop refusal, a sent stop result lost before near-side receipt, continued serving after reattachment in both cases, stale-token refusal, release during cleanup, repeated release after cleanup, and scoped revocation.
- `src/remote/serve.test.ts` exercises live dispatch without poisoning the provision handshake, stream teardown on replacement and loss, grant retention on automatic reconnect, exclusion of tunnel data from detached replay, explicit restore, and orderly shutdown and peer expiry before workspace removal. Keep the representative navigator and replay tests passing.

## Out of scope

Local tunnel binding, remote command presentation, and restoration after application restart belong outside this far-side unit. Directory listings and file-by-file relay are excluded from the feature.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch `janus remote-serve` session driven by the existing framing fixture, start before provisioning and check the exact refusal. Provision, start the workspace's `site/index.html`, and confirm the port is remote loopback and the target suffix is `index.html`. Drop the transport, attach automatically, and request the fixture through a new stream on the same grant. Repeat with explicit restore and confirm that grant is gone. End the peer and verify the clone disappears after its sockets close.
