# Issue and release one scoped bearer per remote harness spawn

**Complexity: 3/10** — ~60 added lines across 5 files with 2 requirements and 6 scenarios (p=4.76).

Source plan: `./product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md`. Depends on: `expose-the-existing-open-and-edit-commands-over-mcp-6-scoped-harness-bearers.md`, `expose-the-existing-open-and-edit-commands-over-mcp-7-bearer-release-on-tab-close.md`.

## Goal

Make the far-side MCP endpoint issue a distinct scoped bearer for every harness it spawns rather than sharing one token across the remote session, and release each one when its process finishes or the session is disposed. The remote harness gets the same local and scoped credentials a local harness gets, without carrying a local port or token over the wire.

## Requirements

1. Each remote harness spawn with MCP gets its own scoped bearer from `FarSideMcp`, keyed by its spawn id; the existing endpoint, port and loopback rules stay as they are.
2. A scoped bearer is released when its process finishes, and every remaining one is cleared on `killAll` or `dispose`; a released token is refused before any tool runs.

## Design decisions

- `FarSideMcp` in `src/remote/serve-mcp.ts:35` currently holds one `private readonly token` at line 36 and is reused by every spawn through `RemoteProcesses.spawn` at `src/remote/serve-processes.ts:56`. Replace the single scoped value with a spawn-id keyed map, leaving the endpoint token and reservation untouched.
- Mint each value with `makeToken` at `src/security.ts:5`, matching the local path in `expose-the-existing-open-and-edit-commands-over-mcp-6-scoped-harness-bearers.md`.
- Call the release from `RemoteProcesses.finish` at `src/remote/serve-processes.ts:234`, which already deletes the entry and disposes process resources, and clear the whole map from `killAll` at line 139. Do not add a second process map.
- Extend `McpLaunch` from `src/mcp/manager.ts:21` with the scoped value that `launch` at `src/remote/serve-mcp.ts:78` returns; the existing environment builder in `harnessSpawnEnv` already carries launch fields to the harness.
- Keep the shared server token local: the remote endpoint's own token stays its own, as `product/specs/mcp-server.md#remote-relay` states. Hand the new scoped map to the guard used by `createMcpServer` at `src/remote/serve-mcp.ts:62` as well, so a scoped bearer verifies on the far side; the identity it sets is carried into the relay by `expose-the-existing-open-and-edit-commands-over-mcp-13-remote-relay-and-identity.md`.

## Preserved behavior

1. None found. Existing question, memory and web calls keep the same remote relay path.

## Assumptions

1. `src/remote/serve-mcp.ts:36` defines `private readonly token = makeToken();` as the endpoint's credential.
2. `src/remote/serve-mcp.ts:78` defines `launch(id, memory)` returning `{ url: mcpUrl(this.port), token: this.token }`.
3. `src/remote/serve-processes.ts:56` creates `this.mcp ??= new FarSideMcp(...)` once and reuses it for later spawns.
4. `src/remote/serve-processes.ts:234` defines `finish(id, exitCode)` and line 139 `killAll()`.
5. `src/mcp/manager.ts:21` defines `McpLaunch` with an optional field already added by the local scoped-bearer subplan.

## Existing functionality

1. `src/remote/serve-mcp.ts:35` `FarSideMcp` — the endpoint and launch issuance point.
2. `src/remote/serve-processes.ts:234` `finish` and line 139 `killAll` — the existing lifecycle hooks.
3. `src/security.ts:5` `makeToken` — the token primitive.
4. `src/mcp/guard.ts:12` `guard` — the verifier, extended locally by the earlier scoped-bearer subplan.
5. `src/harness/scratch-dir.ts` `harnessSpawnEnv` — the existing launch-environment publisher.

## Implementation steps

1. Replace the single scoped token in `FarSideMcp` with a spawn-id keyed map, minting one value per `launch(id, memory)` call and returning it on the launch record. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Release one entry from `RemoteProcesses.finish` and clear the map from `killAll` and `dispose`, reusing the existing lifecycle points. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Extend `src/remote/serve-mcp.test.ts` and `src/remote/serve-processes.test.ts` for two spawns with distinct credentials and refusal after one finishes or the session is killed. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. None. The scoped credential is launch configuration; no user-facing surface changes.

## Tests

- `src/remote/serve-mcp.test.ts` — two launches get distinct scoped values and the endpoint's own token is unchanged. Covers requirement 1.
- `src/remote/serve-processes.test.ts` — a finished spawn's value is refused, a sibling's still works, and `killAll` clears the rest. Covers requirement 2.
- `src/mcp/guard.test.ts` — a revoked remote scoped token is stopped at the same boundary as a local one. Covers requirement 2.
- Shared test fixtures that mock `FarSideMcp` need `revoke` and `revokeAll` stubs now that `RemoteProcesses.finish` and `killAll` call them: `src/remote/serve-sql.test.ts`, `src/sessions/harness-roundtrip.test.ts`, and `src/harness/tab-spawn.test.ts`. These pins keep existing lifecycle tests green; they add no behavior.

## Out of scope

- Registering `open` or `edit` on the remote endpoint; the later tool subplans own that.
- A new remote frame family for credentials.
- Changing the remote handshake version here.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch project start a remote harness with MCP and confirm its environment carries a scoped credential distinct from the endpoint token. Spawn a second harness in the same session and confirm a different value; end the first and confirm its old value is refused while the second keeps working.
