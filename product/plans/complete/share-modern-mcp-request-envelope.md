# Share the modern MCP request envelope through the shared HTTP test fixture

**Complexity: 1/10** — Test-only refactor with no production lines or files changed, 6 requirements and 2 pinned scenarios (p=3.36)

## Goal

The catalog subscription tests each declare their own copy of the modern-era MCP protocol version, the three `io.modelcontextprotocol/*` metadata entries, and the `mcp-method` header handling, even though the branch already has a shared in-process HTTP test fixture for request plumbing. When the SDK's modern envelope rules change, one copy can drift from the other and a subscription test either fails with an unhelpful `-32602` or `-32020` rejection or keeps passing against a shape real clients no longer send. Define the envelope once in the shared fixture and have both suites import it, without adding production imports to the fixture so it stays out of the production build.

## Requirements

1. The modern protocol version string is declared once, in `src/mcp/http.test.fixture.ts`, so that "`git grep -e 2026-07-28 -- src` should then name only the fixture".
2. The fixture exports "a function that builds the `_meta` envelope from a client name (protocol version, client info, and empty client capabilities under the `io.modelcontextprotocol/*` keys)".
3. The fixture exports "a modern request helper equivalent to `modernRpc` in `src/mcp/catalog-resource.test.ts`, which sets the `mcp-protocol-version` and `mcp-method` headers and folds `_meta` into `params`", returning the JSON-RPC reply from either an SSE data line or a plain JSON body.
4. `src/mcp/catalog-resource.test.ts` no longer declares `MODERN_VERSION`, `MODERN_META`, or `modernRpc`, and imports the shared versions instead.
5. `src/mcp/manager-http.test.ts` no longer declares `MODERN_VERSION` or `MODERN_META`; its listener test "keeps its own `fetch` call because it streams over a real socket with a bearer, but takes its version header and `_meta` from the fixture".
6. The fixture keeps only test-runner and type-only imports: "Keep the fixture free of production imports so it stays out of the production build as the earlier fixture fix requires."

## Design decisions

- Name the shared exports `MODERN_PROTOCOL_VERSION`, `modernMeta(clientName)`, and `modernRpc(handler, method, params, clientName)`, so the fixture states which protocol era each belongs to beside the existing legacy `rpc` helper.
- Give `modernRpc` a `clientName` parameter with a neutral default, since the client name is not asserted by any test; the catalog suite relies on the default and the listener suite passes its existing `catalog-listener-test` name to `modernMeta` (Assumption 3).
- Move the `RpcReply` reply type into the fixture and export it, because `modernRpc` returns it and the catalog suite's legacy `rpcEnvelope` helper keeps using the same shape; the catalog suite imports the type instead of re-declaring it.
- Reuse the fixture's existing `DATA_PREFIX` constant for SSE data-line parsing in `modernRpc`.
- Leave the catalog suite's legacy `rpcEnvelope` helper and the listener suite's legacy `fetch` helpers in place; the backlog entry names only the modern envelope.

## Preserved behavior

1. A modern-era handler with a catalog reader advertises `resources.subscribe` and `resources.listChanged`, while modern handlers without a reader and legacy handlers with one do not. `advertises resource subscriptions only to modern-era instances` guards against the shared helper sending an envelope the SDK rejects or misroutes.
2. The running local listener acknowledges a modern `subscriptions/listen` request and streams resource-updated and list-changed notifications as the catalog changes. `streams catalog resource updates from the running local listener` guards against the shared version header or `_meta` drifting from what the listener accepts.
3. Legacy-era requests through the existing shared `rpc` helper keep their status, SSE data, and result assertions. `lists the catalog and one entry per harness key` guards against the fixture edit breaking the legacy helper.

## Assumptions

1. `src/mcp/http.test.fixture.ts:1` imports only `import type { McpHttpHandler } from '@modelcontextprotocol/server'` and `import { expect } from 'vitest'`, and the earlier fix excluded `*.test.*` files from the server build, so adding code with no new imports keeps the fixture out of the production build.
2. `src/mcp/catalog-resource.test.ts:43` defines `modernRpc` with headers `'mcp-protocol-version': MODERN_VERSION` and `'mcp-method': method`, body `params: { ...params, _meta: MODERN_META }`, and a plain-JSON fallback when no `data: ` line is present.
3. `src/mcp/manager-http.test.ts:187` declares `const MODERN_VERSION = '2026-07-28'` and `MODERN_META` with client name `'catalog-listener-test'`, used at lines 982 and 988 only.
4. `git grep -e 2026-07-28 -- src` currently names only `src/mcp/catalog-resource.test.ts:10` and `src/mcp/manager-http.test.ts:187`.

## Existing functionality

1. `src/mcp/http.test.fixture.ts:6` defines the shared legacy `rpc` helper and `DATA_PREFIX`, the home for the new modern helper.
2. `src/mcp/catalog-resource.test.ts:17` declares `type RpcReply`, the reply shape the shared modern helper returns.
3. `src/mcp/handler-schema.test.ts:3` and `src/remote/serve-mcp.test.ts:17` import `rpc` from the fixture and must keep compiling unchanged.

## Implementation steps

1. In `src/mcp/http.test.fixture.ts`, add the exported `MODERN_PROTOCOL_VERSION` constant, the exported `RpcReply` type, `modernMeta(clientName)`, and `modernRpc(handler, method, params, clientName)` equivalent to the catalog suite's helper, adding no imports. In `src/mcp/catalog-resource.test.ts`, delete `MODERN_VERSION`, `MODERN_META`, the local `RpcReply` type, and `modernRpc`, and import `modernRpc` and `type RpcReply` from `./http.test.fixture.js`. Verify the checkpoint with `$janissary/scripts/run.mjs check-diff`.
2. In `src/mcp/manager-http.test.ts`, delete `MODERN_VERSION` and `MODERN_META`, import `MODERN_PROTOCOL_VERSION` and `modernMeta` from `./http.test.fixture.js`, and use them for the `mcp-protocol-version` header and `params._meta` (`modernMeta('catalog-listener-test')`) in the listener test, keeping its own `fetch` call and every assertion unchanged. Verify the checkpoint with `$janissary/scripts/run.mjs check-diff`.

## Tests

This is a test-only refactor with no application behavior change, so it adds no new cases. Run `src/mcp/catalog-resource.test.ts`, where `advertises resource subscriptions only to modern-era instances` must pass through the shared `modernRpc` with unchanged assertions (Requirements 3 and 4). Run `src/mcp/manager-http.test.ts`, where `streams catalog resource updates from the running local listener` must pass with its version header and `_meta` taken from the fixture (Requirement 5); it is skipped where loopback is unreachable, so confirm it on a host that permits loopback. Run `src/mcp/handler-schema.test.ts` and `src/remote/serve-mcp.test.ts` to confirm the legacy `rpc` helper still works. Requirements 1 and 6 are checked by `git grep` and by reading the fixture's imports.

## Out of scope

Consolidating the legacy `rpcEnvelope` helper, the listener suite's legacy `fetch` helpers, or the separate root `src/http-test-fixture.ts`; changes to production handlers, the build, or lint configuration; spec changes, since no user-visible behavior changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `npm exec -- vitest run --project server src/mcp/catalog-resource.test.ts src/mcp/manager-http.test.ts src/mcp/handler-schema.test.ts src/remote/serve-mcp.test.ts` and expect the same passing case counts as before the change, with the two named cases passing. Run `git grep -e 2026-07-28 -- src` and expect only `src/mcp/http.test.fixture.ts`; any other file in the output means a copy survived. Read the fixture's import lines and confirm they are still only the type-only SDK import and `vitest`.
