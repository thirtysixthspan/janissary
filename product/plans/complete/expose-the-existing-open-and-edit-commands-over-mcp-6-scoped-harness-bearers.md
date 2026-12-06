# Issue and verify a scoped bearer for each eligible harness

**Complexity: 4/10** — ~70 added lines across 6 files with 3 requirements and 8 scenarios (p=5.15).

Source plan: `./product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md`. Depends on: none.

## Goal

Give every MCP-enabled harness its own scoped bearer on the existing local endpoint, minted from the launch record and revoked with it, while the server-wide bearer keeps answering the existing question, memory and web tools. A file tool called with the shared bearer is refused as `Unauthorized`, and a verified scoped bearer carries the calling launch identity into tool execution.

## Requirements

1. A harness launched with MCP receives a scoped bearer in addition to the server-wide credential; the scoped value is minted with `makeToken` and bound to the server-owned launch record, never to an argv value or a tab label alone.
2. The existing bearer check still refuses a missing or wrong credential before dispatch: an HTTP 401 must never reach a tool handler.
3. A scoped bearer verified by the guard sets the request identity so `createHandler` passes it into tool execution; the shared bearer sets no file identity, and a file tool invoked with it returns `Unauthorized`.

## Design decisions

- Extend `guard` in `src/mcp/guard.ts:12` additively with an optional map of scoped tokens to launch identity. `McpManager` owns that map and hands it to `createMcpServer` at `src/mcp/manager.ts:81`, so the map can later be revoked from `closeTab`. Keep its existing single-token check first so the server-wide credential and every existing refusal path are unchanged; a scoped token is accepted only when it is present in that map.
- Use `makeToken` at `src/security.ts:5` to mint the scoped value and `tokenMatches` at line 48 to compare it in constant time. Do not derive a scoped token from the tab label or the shared token.
- Carry the identity through the SDK's existing auth pass-through: `toNodeHandler` in `src/mcp/listener.ts:10` forwards a `request.auth` assignment as the server factory's `ctx.authInfo`. Extend `ToolExecutor` in `src/mcp/tools.ts:10` with a fourth optional `identity?: { sourceId: string }` argument and have `createHandler` in `src/mcp/handler.ts:14` pass `ctx.authInfo` there. A three-argument function is assignable to that type, so the existing question, memory and web handlers need no change.
- Add the scope value to `McpLaunch` in `src/mcp/manager.ts:21` as an optional field and mint it in `HarnessTabSpawn.launchDecision` at `src/harness/tab-spawn.ts:33`, where the existing per-launch memory id is already minted on a copy of the manager's launch value.
- Keep `memory` launches unchanged: a scoped bearer does not replace the memory store id or the startup instructions.

## Preserved behavior

1. The existing MCP bearer check still refuses missing or wrong credentials before dispatch, and such a request never reaches a tool handler. Keep `answers 401 for a missing or wrong bearer token (%s)` in `src/mcp/guard.test.ts` passing.

## Assumptions

1. `src/mcp/guard.ts:12` defines `guard(handler, token)` with `tokenMatches(token, bearerToken(request))` at line 19.
2. `src/mcp/listener.ts:10` wraps `toNodeHandler(handler)` with `guard`, so the guard can set request state before the SDK builds the context.
3. `src/mcp/manager.ts:21` defines `export type McpLaunch = { url: string; token: string; memory?: string };`.
4. `src/security.ts:5` exports `makeToken` and line 48 exports `tokenMatches`.
5. `src/harness/tab-spawn.ts:33` defines `launchDecision`, whose local-launch branch copies the launch value to mint a per-launch memory id at line 40.

## Existing functionality

1. `src/mcp/guard.ts:12` `guard` — the single authentication boundary to extend.
2. `src/security.ts:5` `makeToken` and line 48 `tokenMatches` — the token primitives.
3. `src/mcp/handler.ts:14` `createHandler` — the tool executor seam that receives the SDK context.
4. `src/mcp/manager.ts:21` `McpLaunch` — the launch record to extend.
5. `src/harness/tab-spawn.ts:33` `launchDecision` — the existing per-launch minting point.

## Implementation steps

1. Extend `guard` with an optional scoped-token map and set the request identity for a verified scoped bearer, leaving the shared-token refusal path exactly as it is. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Add the optional scoped field to `McpLaunch` and mint it in `launchDecision` for eligible local launches, passing it through `harnessSpawnEnv` as the existing MCP variables are passed. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Add the optional fourth `identity` argument to `ToolExecutor` in `src/mcp/tools.ts:10` and pass `ctx.authInfo` from `createHandler` in `src/mcp/handler.ts`; leave the three existing handlers' signatures unchanged. Build and verify with `$janissary/scripts/run.mjs check-diff`.
4. Add tests in `src/mcp/guard.test.ts` and `src/mcp/handler.test.ts` for a scoped token reaching execution with identity, a shared token yielding no identity, and a missing or wrong token returning 401 without dispatch. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. None. The harness metadata row's MCP flag keeps its existing meaning; a scoped bearer is a launch credential, not a new user-facing control.

## Tests

- `src/mcp/guard.test.ts` — keep `answers 401 for a missing or wrong bearer token (%s)` passing, and add scoped-token acceptance and identity assertions. Covers requirements 2–3.
- `src/mcp/handler.test.ts` — a shared bearer reaches the existing tools but carries no file identity; a scoped bearer carries it. Covers requirement 3.
- `src/mcp/manager-http.test.ts` — the local launch exposes the scoped credential only in the launch record, never in command output. Covers requirement 1.
- `src/harness/tab-spawn.test.ts` — an MCP launch mints one scoped bearer per launch and a `--no-mcp` launch mints none. Covers requirement 1.

## Out of scope

- Revoking the credential on tab close; the next subplan owns it.
- Remote per-launch bearers; a later subplan owns them.
- Registering the `open` and `edit` tools.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch project launch one harness with MCP and inspect its environment: it has the shared URL and token plus its own scoped credential, and `mcp` still prints only the shared server state without any token. Send a request with no bearer and with a wrong bearer and confirm 401 before any tool runs.
