# Restore scoped bearer registration for reattached harnesses

**Complexity: 5/10** — ~40 added lines across 12 production files with 12 test scenarios (p=5.715).

## Goal

A harness that is detached and later reattached keeps the scoped MCP bearer it was launched with, but a freshly started McpManager has no registration for it, so the harness's file tools are refused with `Unauthorized` until it is relaunched. Carry the minted value with the harness's session record and re-register it on the far-side endpoint when the adopted tab's spawn frame arrives, so reattaching restores access without minting a second credential or weakening the life-cycle revocation rules.

## Requirements

1. A fresh MCP-enabled remote launch records the scoped value it hands to the harness in that harness's session record, and the same value is registered with the local MCP manager.
2. Reattaching a recorded MCP harness passes its recorded scoped value through the spawn options and re-registers it with the local MCP manager after the resumed tab is adopted.
3. The far-side endpoint re-registers the recorded scoped value when the adopted spawn frame arrives, so file tools succeed with the resumed credential.
4. A harness recorded without a scoped value gains no registration; its file tools stay refused.
5. A credential stays refused after its tab closes, after its process finishes, and after the session is killed; closing or ending one harness leaves its siblings' credentials working.

## Design decisions

- Mint the scoped value with `makeToken` once per launch in `launchDecision` and carry it on the spawn frame, the tab's launch decision and the session record rather than minting a second value on the far side. The value is a per-harness credential, not the local server's persisted token, so shipping it to the host that runs the harness is the same as publishing it in that harness's environment.
- Add one optional `mcpScope` field to the `spawn` frame and to `RemoteProcessState`, on the same lines as their existing optional fields to stay within the 200-line ceiling of `src/remote/protocol-frames.ts`. A version-51 peer would drop the field, so move `REMOTE_PROTOCOL_VERSION` to 52 and narrate the bump in `product/specs/remote-server.md`.
- Store the value in `RemoteSessionProcess.mcpScope`, validated as an optional non-empty string in `isProcess` so a corrupt record is dropped rather than trusted. `spawnFrameState` and `processOf` carry it from the recorded spawn frame into the record; `isRemoteSessionRecord` needs no new top-level field.
- On an adopt (`resumePtyId` present), `launchDecision` uses the recorded value from `SpawnTabOptions.mcpScope` instead of minting one, so the existing `registerScope` call in `finishSpawn` restores the local registration. The recorded value also travels in the spawn frame, which the far side already ignores for an adopted id.
- In `RemoteProcesses.spawn`, an already-known id carrying `mcpScope` is the reattach case: call a new `FarSideMcp.restoreScope(id, scope)` before returning, rather than skipping the frame entirely. `FarSideMcp.launch` accepts an optional supplied scope and registers it, falling back to minting when none was supplied so existing callers and tests keep working.
- Leave `McpManager.closeTab`, `RemoteProcesses.finish`, `killAll` and `FarSideMcp.dispose` exactly as they are; restoration is additive and never re-registers a value for a process that has finished or been killed.

## Preserved behavior

1. A fresh local MCP launch still gets one scoped bearer per launch, registered only after its PTY starts, with the shared launch object untouched. Keep `mints one scoped bearer per MCP launch, registers it, and leaves the shared launch unchanged` in `src/harness/tab-spawn.test.ts` passing.
2. A harness launched without MCP, offline, or while the local server is down still gets no scoped value and no registration. Keep `mints no scoped bearer with --no-mcp` in `src/harness/tab-spawn.test.ts` passing.
3. A finished remote process's credential stays refused while a sibling's works, and `killAll` clears the rest. Keep `revokes only the finished spawn and leaves its sibling registered` in `src/remote/serve-processes.test.ts` passing.
4. Closing a tab still revokes the credential through `MANAGER_TAB_RELEASE`. Keep the close/release assertions in `src/mcp/manager.test.ts` passing.
5. Reattaching a non-MCP harness still reports the recorded MCP and memory flags off. Keep `keeps a harness launched without MCP flagged off through an attach once the local server runs` in `src/sessions/harness-roundtrip.test.ts` passing.

## Assumptions

1. `src/harness/tab-spawn.ts:34` `launchDecision` returns `{ enabled, launch, memory }` and `finishSpawn` at line 155 registers `mcp.launch.scope` after the PTY starts.
2. `src/remote/pty-session.ts:124` builds the `spawn` frame and `src/remote/frame/decode-lifecycle.ts:72` decodes it; both carry optional per-process facts the same way `memory` does.
3. `src/sessions/store.ts:29` defines `RemoteSessionProcess` and `isProcess` at line 88 validates every optional process field.
4. `src/sessions/snapshot.ts:77` `processOf` copies process facts from the far-side state into the persisted process record.
5. `src/remote/serve-processes.ts:41` `spawn` returns early for an id already in `this.entries`, and `src/remote/serve-mcp.ts:82` `launch` mints and registers a scoped bearer keyed by spawn id.
6. `src/remote/protocol.ts:290` pins `REMOTE_PROTOCOL_VERSION = 51` and `src/remote/protocol.test.ts` asserts the literal version in the handshake.

## Existing functionality

1. `src/security.ts:5` `makeToken` — the existing credential primitive.
2. `src/harness/tab-spawn.ts:34` `launchDecision` and line 155 `finishSpawn` — the minting and registration points for every launch.
3. `src/remote/pty-session.ts:124` and `src/remote/process-state.ts:9` `spawnFrameState` — the spawn frame and its process-state projection already carry optional per-process facts.
4. `src/sessions/store.ts:29` and `src/sessions/snapshot.ts:77` — the persisted session record and the projection that writes it.
5. `src/remote/serve-mcp.ts:38` `FarSideMcp` and `src/remote/serve-processes.ts:41` `spawn` — the far-side registration map and the adopted-spawn boundary.
6. `src/mcp/manager.ts:125` `registerScope` and line 129 `closeTab` — the local registration and its release.

## Implementation steps

1. Add `mcpScope` to the `spawn` frame and `RemoteProcessState` on their existing `mcp` lines in `src/remote/protocol-frames.ts`, accept it in `decodeSpawn` and `decodeSessionStateResult`, and bump `REMOTE_PROTOCOL_VERSION` to 52 with its narrative in `product/specs/remote-server.md` and the pinned handshake literal in `src/remote/protocol.test.ts`. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Carry `mcpScope` through `RemotePtyOptions` into the `spawn` frame, mint it for fresh MCP-enabled remote launches in `launchDecision`, and use the recorded value on an adopt; pass it to `registerRemotePty` from `finishSpawn`. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Persist the value: add the optional field and its validation to `RemoteSessionProcess`, copy it in `processOf` and `spawnFrameState`, and pass it from the recorded process through `SpawnTabOptions` in `src/sessions/attach.ts`. Build and verify with `$janissary/scripts/run.mjs check-diff`.
4. Restore on the far side: have `FarSideMcp.launch` accept a supplied scope and add `restoreScope`, then have `RemoteProcesses.spawn` restore the recorded value for an already-known id and pass the fresh value into `launch`. Build and verify with `$janissary/scripts/run.mjs check-diff`.
5. Add the regression and boundary cases in the named test files and update `product/specs/mcp-server.md`. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. None. The scoped bearer is a launch credential carried in a harness environment variable; no user-facing control, row, or badge changes.

## Tests

- `src/sessions/harness-roundtrip.test.ts` — the named regression: launch a remote MCP harness, detach and reattach it, and confirm its recorded scoped value is restored on the far side and a file tool with that credential succeeds; a harness whose tab was closed keeps its credential refused. Covers requirements 2, 3 and 5.
- `src/harness/tab-spawn.test.ts` — a fresh remote MCP launch mints and registers a scoped value that reaches the spawn frame; an adopt with a recorded value reuses it and mints none; an adopt without one mints none. Covers requirements 1, 2 and 4.
- `src/sessions/store.test.ts` and `src/sessions/snapshot.test.ts` — a record keeps `mcpScope`, and a malformed one is dropped. Covers requirement 1.
- `src/remote/serve-processes.test.ts` and `src/remote/serve-mcp.test.ts` — a launch with a supplied scope registers that exact value, an adopted spawn restores it, and finish, killAll and dispose still revoke. Covers requirements 3 and 5.
- `src/remote/protocol.test.ts` — the handshake carries version 52 and round-trips a spawn frame with `mcpScope`. Covers requirement 3.

## Out of scope

- Generating, rotating, or logging credentials, and storing them in any shared memory note or agent-visible artifact.
- Changing revocation on tab close, process finish, `killAll`, or disposal.
- Changing the endpoint token, the harness MCP environment variables, or local file-tool authorization rules.
- Editing user or developer documentation trees; a spec change in `product/specs/` is the only documentation here.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch project launch one remote harness with MCP, detach it, close and reopen janissary, then reattach from the sessions tab: an `open` file call from that harness succeeds with the credential it already holds, while the same call after the harness's tab is closed returns `Unauthorized`. Launch a second harness in the same session and close the first to confirm the second's credential keeps working.
