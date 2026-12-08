# test(mcp): pin rejected Host for the harness tool and run resource

**Complexity: 1/10** — test-only change with 0 production lines or files, 3 requirements, 2 scenarios (p=2.96)

## Goal

The harness-delegation plan's Tests item 5 promises that the new harness tool and `harness://runs/<runId>` resource paths are covered for a "rejected Host and Origin", but the MCP suites only send a rejected `Origin` for those paths. The run resource is new ingress, so a later change that reordered the guard for resource reads could drop the Host check with no MCP test failing. This plan pins the rejected-Host half of the boundary at the guard that applies it, using a scoped bearer as a harness would send, for both a `tools/call` of `harness` and a `resources/read` of a run link. It is a test-only change; no production behavior moves.

## Requirements

1. A `tools/call` request for the `harness` tool that carries a valid scoped bearer and a non-loopback `Host` (`evil.com`) is answered `403` and never reaches the handler ("Test rejected Host on the MCP harness tool and run resource paths").
2. A `resources/read` request for a `harness://runs/<runId>` link that carries a valid scoped bearer and a non-loopback `Host` (`evil.com`) is answered `403` and never reaches the handler (same entry).
3. The rejected request is not stamped with a launch identity, so no scoped identity leaks into tool execution for a refused Host (follows from the guard refusing before bearer resolution).

## Design decisions

- Place the cases in `src/mcp/guard.test.ts`, because testing practices say "Tests of the boundary belong with the code that applies it" and `guard` is where `originAllowed` checks Host (see Assumptions 1 and 2).
- Use the file's existing fake-request style rather than an HTTP round trip, because Node's `fetch` cannot override `Host` (Assumption 3), and the fake request lets the case set `host: 'evil.com'` directly.
- Express the two request kinds as one `it.each` table whose rows carry the JSON-RPC payload on the fake request, so each row names which path it pins while the guard, which never reads the body, is exercised identically.
- Qualify the spec sentence on refused requests so it names a rejected `Host` beside a rejected `Origin`, because the spec currently mentions only `Origin` while the guard enforces both (Assumption 4).

## Preserved behavior

1. A present non-loopback `Origin` is still refused with `403` before dispatch; must never start reaching the handler. Pinned by `guard > answers 403 for a present origin the loopback check rejects` in `src/mcp/guard.test.ts`.
2. A valid scoped bearer still reaches the handler with its launch identity stamped; must never be refused when Host and Origin are loopback. Pinned by `guard > accepts a scoped bearer and stamps its launch identity on the request` in `src/mcp/guard.test.ts`.
3. The harness tool and run resource still refuse a rejected `Origin` end to end over HTTP. Pinned by `applies the existing bearer and origin rules to harness calls` and `applies the existing bearer and origin rules to the run resource` in `src/mcp/manager-http.test.ts`.

## Assumptions

1. `src/mcp/guard.ts:27` — `guard` calls `if (!originAllowed(request))` and answers `response.writeHead(403)` before reading the bearer or calling `handler`.
2. `src/security.ts:16` — `originAllowed` begins with `const host = request.headers.host ?? '';` and `if (!LOOPBACK.test(host)) return false;`, so a `Host` of `evil.com` is rejected regardless of `Origin`.
3. `src/mcp/manager-http.test.ts:626` — the HTTP cases use `bearerStatus`/`resourceStatus` over `fetch`, where `Host` is a forbidden header the client sets itself; the guard test's `request(headers)` helper at `src/mcp/guard.test.ts:8` spreads caller headers over `host: '127.0.0.1:1234'`, so a case can override it.
4. `product/specs/mcp-server.md:7` — "A request with a missing or wrong token is refused, as is a request whose `Origin` is rejected or whose POST body is not JSON."

## Existing functionality

1. `src/mcp/guard.test.ts:8` — the `request(headers, method)` fake and `response()` fake; reuse both for the new cases.
2. `src/mcp/guard.test.ts:75` — the scoped-bearer map shape `new Map([['build', { token: 'scoped-1', sourceId: 'build' }]])`; reuse for the valid scoped bearer.

## Implementation steps

1. In `src/mcp/guard.test.ts`, add one `it.each` over two rows — a `tools/call` of `harness` with `{ action: 'status', runId: 'run-1' }` and a `resources/read` of `harness://runs/run-1` — each building a fake request with `authorization: 'Bearer scoped-1'`, `content-type: application/json`, and `host: 'evil.com'`, passing a scoped-bearer map, and expecting status `403`, body `Forbidden`, the handler not called, and no `auth` on the request. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/mcp-server.md`, change the refused-request sentence to name a rejected `Host` or `Origin`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/mcp/guard.test.ts` — `answers 403 for a rejected Host on a scoped %s request` row `harness tool call` covers Requirements 1 and 3; row `run resource read` covers Requirements 2 and 3.

## Out of scope

- An HTTP round-trip test of a rejected Host in `src/mcp/manager-http.test.ts`; Node's `fetch` cannot set `Host`, and the guard is where the rule is applied.
- Any production change to `guard` or `originAllowed`.
- The far-side endpoint's guard in `src/remote/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm the new guard cases pass. Then temporarily remove the `LOOPBACK.test(host)` line from `originAllowed` in `src/security.ts`, rerun `npx vitest run src/mcp/guard.test.ts`, and confirm both new rows fail with status `0` (handler reached) instead of `403`; restore the line. Read `product/specs/mcp-server.md` and confirm the refused-request sentence names both `Host` and `Origin`.
