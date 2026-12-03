# expose the web search and web fetch commands over janissary mcp so that harnesses may use that functionality.

**Complexity: 7/10** — about 345 added lines across 13 existing modules for guarded fetch and local and remote MCP integration (p=7.58).

## Goal

Let harnesses use Janissary's existing web search and page fetch through the Janissary MCP connection. One `web` tool serves both actions on the local and far-side endpoints: the runners return typed outcomes that drive the tool's error flag, direct fetches are guarded to public destinations, and a conflicting offline remote spawn resolves to no MCP.

## Requirements

1. Harnesses run `web search` through the `search` action of “one `web` tool” with named arguments.
2. Harnesses run `web fetch` through the `fetch` action of the same tool with named arguments.
3. “Local harnesses use the local endpoint.”
4. “Remote harnesses use their remote endpoint, as memory does, with the remote host's network and workspace provider credentials.”
5. MCP fetch remains limited to public destinations, including for direct requests.
6. “Both providers” are available for public MCP fetch when configured, with guarded direct fallback in `auto` mode.
7. “Fetch can work without provider credentials.”
8. “Offer both public-web actions to every authenticated caller of an enabled MCP endpoint, as with the existing `memory` tool.”
9. “Return the current result text.”
10. “A search with no matches is successful.”
11. Invalid input uses “MCP’s error flag.”
12. Blocked fetch destinations use “MCP’s error flag.”
13. Provider failures use “MCP’s error flag.”
14. “Keep serving web calls through the remote endpoint during an SSH outage, as memory does.”
15. “A cancelled or disconnected MCP caller stops its own call.”
16. A destination blocked by the public-web policy returns `Web fetch: only public HTTP(S) URLs are allowed.`
17. The named `search` arguments retain the defaults and ranges in the `web search` command grammar.
18. The named `fetch` arguments retain the defaults and ranges in the `web fetch` command grammar.
19. `tools/list` includes `web` with one worked example per action.
20. Running `mcp` displays `tools: question, memory, web` when the server is running.
21. MCP startup instructions include the selected sentence introducing `web`.
22. “When a harness is launched with `--offline`, this should imply no MCP.” The far side applies that rule even when a spawn frame carries both `offline: true` and `mcp: true`.
23. The advertised schema `webInputSchema` in `src/mcp/web-tool.ts` is the single source for the tool's field names, their descriptions, and validation behavior.
24. The exported `urlHost` in `src/web/fetch/url-host.ts` gives the destination check and the connection lookup the same hostname derivation, including IPv6 bracket stripping.
25. A fetch whose pre-flight DNS lookup rejects returns an error result carrying the resolver error's first line, never the public-destination refusal.
26. The far-side endpoint uses the workspace's merged tokens and its own guarded fetch cache, and `normalizeSpawnFrame` writes `mcp: false` with no `memory` key before an offline frame allocates anything.
27. The one IPv6 exclusion table covers every IANA IPv6 special-purpose block the guard excludes, including the NAT64, benchmarking, and other prefixes, and a checked-in representative address per block makes a future IANA allocation fail the suite until the table follows.
28. A fetch URL whose host is a covered IPv6 literal is refused before a resolver call or a request is issued, while globally reachable IPv6 and IPv4-mapped literals stay fetchable.
29. A `fetch` action whose `url` is not an absolute `http:` or `https:` URL returns the exact `WEB_FETCH_USAGE` line from validation before any executor or destination-policy call; a blocked `http(s)` destination still returns `Web fetch: only public HTTP(S) URLs are allowed.`.

## Design decisions

- One `web` MCP tool dispatches the `search` and `fetch` actions to the corresponding existing web operations.
- MCP enablement and the endpoint’s bearer authentication control access. The existing Command settings govern typed and ACP use.
- Public MCP fetch can use both existing hosted providers. Janissary validates the input before delegating to the hosted APIs and checks reported destination URLs before returning their content. Hosted redirects follow each vendor’s own policy. [TinyFish Fetch API Reference](https://docs.tinyfish.ai/tinyfetch/reference#parameters), [Tavily’s guidance on retrieval and redirects](https://help.tavily.com/articles/4262628172-data-sources-crawling-technical-behavior).
- Reuse `runWebFetch` and the local provider with a guarded transport for MCP direct requests. Validate the address used by the connection on the initial request and each followed redirect. Give each MCP endpoint a fetch cache populated only by requests that used the MCP destination policy, because `runWebFetch` checks positive-offset cache hits before provider selection. [OWASP SSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html), [Microsoft SSRF mitigation guidance](https://www.microsoft.com/en-us/msrc/blog/2026/10/ssrf-impact-in-cloud-environments-beyond-network-reachability), [GitLab secure coding guidelines](https://docs.gitlab.com/development/secure_coding_guidelines/), [Stripe Smokescreen](https://github.com/stripe/smokescreen).
- Use the IANA special-purpose registries to define excluded address ranges, including multicast and address forms that can route to private networks. The single `IPV6_SUBNETS` table mirrors the IANA IPv6 Special-Purpose Address Registry: `64:ff9b::/96`, `100:0:0:1::/64`, `2001:1::1/128`, `2001:1::2/128`, `2001:1::3/128`, `2001:2::/48`, `2001:3::/32`, `2001:4:112::/48`, `2001:30::/28`, and `2620:4f:8000::/48` are excluded alongside the original entries, and a checked-in representative address for every registered block fails the suite when IANA adds a block the table does not cover. Treat a hostname with any excluded answer as blocked. [IPv4 registry](https://www.iana.org/assignments/iana-ipv4-special-registry), [IPv6 registry](https://www.iana.org/assignments/iana-ipv6-special-registry).
- When a web operation runs in its MCP endpoint’s process, pass the endpoint’s request signal into the existing provider attempt path so cancellation can stop the current attempt and subsequent fallback. [MCP cancellation](https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/cancellation), [TypeScript SDK cancellation guide](https://ts.sdk.modelcontextprotocol.io/v2/servers/logging-progress-cancellation), [Node.js AbortSignal](https://nodejs.org/api/globals.html#static-method-abortsignalanysignals), [FastMCP HTTP cancellation caveats](https://github.com/punkpeye/fastmcp#tool-timeouts-and-cancellation).
- Return a typed success or failure with the current rendered text from each shared runner. Keep the existing command-facing string wrappers. The MCP tool derives `isError` from the typed outcome. [MCP tool errors](https://modelcontextprotocol.io/specification/2025-11-25/server/tools#error-handling), [TypeScript SDK error guidance](https://ts.sdk.modelcontextprotocol.io/v2/servers/errors), [Python SDK migration guide](https://py.sdk.modelcontextprotocol.io/migration/), [UT Austin MCP interface lecture](https://www.cs.utexas.edu/~witchel/378AC/lectures/130_mcp_interfaces-slides.pdf#page=25).
- Name the runner outcomes `WebSearchOutcome` and `WebFetchOutcome`, each a two-member union on `kind` (`ok` or `failure`) whose members carry the rendered `text`; the string wrappers unwrap `text` without branching, so a failure line still prints exactly as before.
- Put the address policy in `src/web/fetch/public-addresses.ts`, the exported refusal `PUBLIC_FETCH_REFUSAL`, `isPublicFetchDestination`, `isPublicFetchRefusal`, and `resolveHostAddresses` in `src/web/fetch/public-destination.ts`, the streamed guarded request in `src/web/fetch/public-transport.ts`, and the registry wrapper in `src/web/fetch/public-registry.ts`. A blocked destination is a normal attempt failure through `ProviderRequestError`, so no provider is disabled; the refusal is exported verbatim so the tool returns the exact sentence instead of the wrapped `formatFailures` line.
- Derive the hostname once through `urlHost` in `src/web/fetch/url-host.ts`: both the initial destination check and the connection lookup strip IPv6 brackets the same way, so the address validated and the address pinned cannot disagree.
- Catch a rejected pre-flight DNS lookup in the executor and return `{ text: firstLine(error), isError: true }`, the same first-line formatting the CLI path uses. A resolver failure stays an ordinary network failure; it is never reclassified as a policy refusal and never reaches a second policy decision.
- Define `WEB_TOOL`, `WEB_DESCRIPTION`, `webInputSchema`, and `validateWebArgs` in `src/mcp/web-tool.ts`, and assemble the third `TOOLS` entry from them. The strict flat schema takes the command modules' exported bounds and defaults, refuses unknown fields and fields of the other action with the SDK's `Input validation error:` prefix, and maps `results` to `numResults` and `timeout` to `timeoutSeconds` while keeping the whole `query` string as data after whitespace normalization. Semantic refusals use `WEB_SEARCH_USAGE` and `WEB_FETCH_USAGE`.
- Give `createToolDispatch` an optional web executor so both endpoints share one registry and one unknown-tool fallback; `createLocalExecutor` supplies `createWebExecutor(getProjectTokens())` and the far side supplies its own built with the workspace's merged tokens.
- Own the startup sentence once as `WEB_STARTUP_SENTENCE` in `src/mcp/instructions.ts`, import it into `WEB_DESCRIPTION` so the first `tools/list` line cannot drift from the instructions, and derive the running `mcp` tools line from `TOOLS` so it tracks the registry.
- Normalize an offline remote spawn frame at the top of `RemoteProcesses.spawn` with `normalizeSpawnFrame` from `src/remote/process-state.ts`, before an endpoint is allocated, a store id is minted, or the launch is recorded, while keeping `withoutMcpEnvironment` in the spawn path.
- Name `webInputSchema` in `src/mcp/web-tool.ts` as the authoritative source for advertised fields and validation in the MCP and both web specs, so no spec hands those claims back to another spec, and restate no grammar, output, or refusal text in the MCP sections.
- Let `fetchRequest` in `src/mcp/web-tool.ts` be the authority for non-HTTP(S) fetch URLs: `isWebFetchUrl` rejects `file:` and other non-`http:`/`https:` URLs with the exact `WEB_FETCH_USAGE` line during validation, so no executor call, destination check, or socket follows; the public-destination refusal stays the separate path for a blocked `http(s)` URL.

## Preserved behavior

1. Typed web commands append one result to the originating transcript. Missing or duplicate output fails `runs the entry point and appends the input and output once` in `src/commands/web.test.ts`.
2. The existing direct provider fetches a typed localhost URL over HTTP. A refusal or forced HTTPS upgrade fails `keeps http for a localhost URL` in `src/web/providers/local.test.ts`.
3. ACP role sessions apply role grants to their web commands. Running either ungranted action fails `refuses a web fetch the role did not grant and a web search it did not grant` in `src/acp/tool-table.test.ts`.
4. ACP role sessions apply effective command settings to their web commands. Calling a disabled or agent-inaccessible fetch fails `refuses a disabled or agent-inaccessible web fetch before the role check` in `src/acp/tool-table.test.ts`.
5. Authentication protects the MCP handler. Invoking the handler without credentials fails `answers 401 for an unauthenticated /mcp request without reaching the MCP handler` in `src/mcp/listener.test.ts`.
6. A remote `question` call is relayed and receives the answer from the local Janissary session. Losing the relay frame or settling before the reply fails `relays a question as mcp-call and settles it when mcp-result arrives` in `src/remote/serve-mcp.test.ts`.
7. Remote `memory` works during a link outage. Sending a relay frame or refusing the call fails `answers a memory call while the link is down and sends no frame` in `src/remote/serve-mcp.test.ts`.
8. Harness launches omit both provider keys. Either key appearing in the harness environment fails `leaves both web search keys out of a configured spawn` in `src/sandbox/harness-spawn.test.ts`.
9. An offline local harness starts without the MCP fragment or environment. Supplying either fails `passes no MCP variables or fragment with --offline` in `src/harness/tab-spawn.test.ts`.
10. A fresh offline SSH harness launch sends `mcp: false`. Forwarding an enabled request fails `forwards mcp false for a remote launch with --offline` in `src/harness/tab-spawn.test.ts`.
11. Globally reachable IPv6 literals stay accepted by the guard. A new refusal fails `accepts a globally reachable IPv6 address` in `src/web/fetch/public-addresses.test.ts`.
12. Globally reachable IPv4-mapped IPv6 literals stay accepted by the guard. A new refusal fails `accepts a globally reachable IPv4-mapped IPv6 literal` in `src/web/fetch/public-addresses.test.ts`.
13. A blocked `http(s)` destination such as `http://localhost/` still returns the exact public-destination refusal through the executor. Replacing it with the usage text fails `refuses an authenticated localhost fetch through the real executor` in `src/mcp/manager-http.test.ts`.

## Assumptions

1. MCP-enabled harnesses discover the server under the name `janissary`. `product/specs/mcp-server.md:77`, “lists the server under the name `janissary`”.
2. Search output is a Markdown list. `product/specs/web-search.md:51`, “a Markdown list with no header line”.
3. The ordinary direct provider may reach private destinations. `product/specs/web-fetch.md:41`, “public, loopback, LAN, and link-local alike”.
4. The remote process owner holds the merged workspace tokens. `src/remote/serve-processes.ts:60`, `private tokens: ProjectTokens`.
5. Offline launches already suppress MCP in the caller-side launch path. `src/harness/tab-spawn.ts:37`, `!options.offline`.
6. The advertised JSON Schema is the tool's field contract, so a pointed-at `webInputSchema` is a terminal source while a spec-to-spec pointer is not.

## Existing functionality

1. `src/mcp/handler.ts:17` registers tools from `TOOLS`.
2. `src/mcp/handler.ts:24` forwards `ctx.mcpReq.signal` to the tool executor.
3. `src/mcp/dispatch.ts:8` defines `createToolDispatch` for the local and far-side endpoints.
4. `src/remote/serve-mcp.ts:59` constructs the far-side endpoint with `createFarSideExecutor`.
5. `src/web/tab-web.ts:6` defines `runWebInTab` for the existing web command dispatch.
6. `src/web/fetch/fetch.ts:44` accepts a caller-supplied cache in `runWebFetch`.
7. `src/web/providers/local.ts:67` sends direct requests through `capability.fetch` with manual redirect handling.
8. `src/remote/serve-provision.ts:104` supplies merged workspace `tokens` to `RemoteProcesses`.
9. `src/web/providers/fetch-resolution.ts:61` applies the catalog ordering, configured credentials and requested format in `resolveFetchAttempts`.
10. `src/commands/mcp.ts:6` renders the MCP status command as a plain text block.
11. `src/project/tokens.ts:134` provides the local process’s tokens via `getProjectTokens`.
12. `src/remote/mcp-relay.ts:19` refuses every relayed name except `QUESTION_TOOL` before dispatch.
13. `src/web/providers/attempt-guards.ts:62` classifies `ProviderRequestError` as a normal attempt failure.
14. `src/web/fetch/command.ts:58` provides the existing HTTP(S) scheme check in `isWebFetchUrl`.
15. `src/web/providers/http.ts:23` uses `attemptSignal` to combine cancellation with each provider’s deadline.
16. `src/mcp/environment.ts:8` strips launch credentials through `withoutMcpEnvironment`.

## Implementation steps

1. `src/web/search/search.ts` and `src/web/fetch/fetch.ts` return `WebSearchOutcome` and `WebFetchOutcome` from their lower-level runners; `webSearch` and `webFetch` still return the rendered text. A valid empty search, an empty or exhausted fetch slice, and a redirect response to a public URL are successes; a resolution refusal line, an exhausted provider chain, and an unavailable provider are failures; cancellation rethrows through the existing signal path.
2. `src/web/fetch/public-addresses.ts` holds the excluded IPv4 and IPv6 ranges built from the IANA special-purpose registries, including multicast, loopback, private, link-local, shared, documentation, benchmarking, reserved, and mapped equivalents; `IPV6_SUBNETS` includes NAT64 `64:ff9b::/96` and the nine other IANA prefixes `100:0:0:1::/64`, `2001:1::1/128`, `2001:1::2/128`, `2001:1::3/128`, `2001:2::/48`, `2001:3::/32`, `2001:4:112::/48`, `2001:30::/28`, and `2620:4f:8000::/48`; one excluded answer blocks the whole destination. `src/web/fetch/public-destination.ts` exports `PUBLIC_FETCH_REFUSAL` with the exact text `Web fetch: only public HTTP(S) URLs are allowed.`, the async `isPublicFetchDestination` check over the URL, credentials, and every DNS answer, `resolveHostAddresses`, and `isPublicFetchRefusal` for rendered failure text. `src/web/fetch/url-host.ts` exports `urlHost`, the one bracket-stripping hostname derivation both guards call. `src/web/fetch/public-transport.ts` validates the URL before any socket opens, pins the connection lookup to revalidated addresses while keeping the hostname for TLS, forwards the caller's headers and signal, honors manual redirects, and returns a web-streamed `Response`. `src/web/fetch/public-registry.ts` substitutes that transport only for the `local` manifest, checks each reported destination, and delegates every other registry member so the disabled set stays shared. Each endpoint gets one cache from `createFetchCache` populated only through the guarded policy. `src/web/fetch/public-addresses.test.ts` carries the named `64:ff9b::7f00:1`, `64:ff9b::a00:1`, and `2001:2::1` literals plus one checked-in representative address for every IANA IPv6 block the table excludes, and the destination or transport suite pins a covered-literal URL refused with the exact refusal and no resolver call or request.
3. `src/mcp/web-tool.ts` exports `WEB_TOOL`, `WEB_DESCRIPTION`, `webInputSchema`, and `validateWebArgs`: one flat strict object whose only required field is `action`, with the grammar's bounds and defaults from the command modules and a description on every property; `.refine` refuses a field of the other action; `validateWebArgs` returns the mapped `WebSearchCommand` or `WebFetchCommand` beside `action`, normalizes `query` as data, and returns `WEB_SEARCH_USAGE` or `WEB_FETCH_USAGE` for semantic refusals; `fetchRequest` refuses a missing or non-HTTP(S) URL with the exact `WEB_FETCH_USAGE` line during validation, before the executor's destination check, while a blocked `http(s)` destination still reaches the public-destination refusal. `src/mcp/tools.ts` registers it third; `src/mcp/dispatch.ts` takes the optional web executor; `src/mcp/executor.ts` supplies the local one from `getProjectTokens()`.
4. `src/mcp/web-executor.ts` exports `WEB_CANCELLED` (`Web call cancelled.`) and `createWebExecutor(tokens)`, which allocates one cache and one guarded registry per factory, returns the cancelled error before any work for an already-aborted signal, pre-flights every fetch URL, returns a typed first-line failure when the DNS lookup rejects, returns the refusal constant verbatim for a blocked destination or a classified wrapped refusal, maps typed outcomes to `isError`, and forwards the request signal to the runners. A runner that rejects after an abort maps to the cancelled text; any other rejection propagates.
5. `src/mcp/instructions.ts` exports `WEB_STARTUP_SENTENCE` and appends it to `MCP_INSTRUCTIONS`; `WEB_DESCRIPTION` opens with that sentence and carries exactly one `search example:` and one `fetch example:` line. `src/commands/mcp.ts` derives its running tools line from `TOOLS`, printing `tools: question, memory, web`. `help/mcp.md` and the MCP, web search, and web fetch specs record the three-tool contract; the MCP sections name `webInputSchema` in `src/mcp/web-tool.ts` as the source for advertised fields and validation.
6. `src/remote/process-state.ts` exports `normalizeSpawnFrame`, and `RemoteProcesses.spawn` applies it before allocation so an `offline: true` frame carries `mcp: false` and no `memory` key. `src/remote/serve-mcp-executor.ts` takes the workspace tokens and supplies the web executor to `createToolDispatch`; `FarSideMcp` takes an optional token record and passes it through, so the remote endpoint advertises and serves `web` with its own guarded cache and no relay frame, including through a link outage.

## UI design

1. The harness discovers `web` through `tools/list`. Its description starts with the startup sentence and carries one worked example per action.
2. The application’s `mcp` command prints `tools: question, memory, web` on the fourth line of the running status block, derived from the registry.
3. The MCP server’s startup instructions end with ``Use `web` with action `search` to search the public web or action `fetch` to read a public page.``
4. A harness calls `web` from its own MCP view; a pending call, its result text including the fetch continuation note, and its cancellation stay there. No new panel, key binding, or focus behavior is added.
5. Policy refusals use `Web fetch: only public HTTP(S) URLs are allowed.`; cancellation uses `Web call cancelled.`; a resolver failure uses the resolver error's first line.
6. A non-HTTP(S) fetch URL surfaces the fetch usage line as the tool error before any destination check, while a blocked `http(s)` destination still surfaces the policy refusal; neither opens a panel.

## Tests

- `src/web/search/search.test.ts` and `src/web/fetch/fetch.test.ts` pin typed outcome kinds beside the unchanged rendered text: results, a valid empty search, cache hits, a fetched page, an empty page, a past-the-end offset, a redirect answer, resolution refusal lines, exhausted chains, a tokenless `local` success, a rethrown abort, and the unchanged string wrappers.
- `src/web/fetch/public-addresses.test.ts`, `public-destination.test.ts`, `public-transport.test.ts`, `public-registry.test.ts`, and `url-host.test.ts` pin every excluded IPv4 and IPv6 form and mapped literals, embedded credentials and non-HTTP(S) schemes, one excluded answer among several, an empty answer set, resolver errors as ordinary failures, the exact refusal constant, its recognition in both `formatFailures` shapes, URL validation before any socket, socket pinning and TLS hostname preservation, blocked redirects, the `local`-only transport substitution, reported-destination refusal, provider state delegation, the cache boundary, and the four hostname cases. `public-addresses.test.ts` also pins the NAT64 literals `64:ff9b::7f00:1` and `64:ff9b::a00:1` and `2001:2::1`, one representative address per IANA IPv6 block through a checked-in registry mirror, a covered-literal URL refused with no resolver call or request, and the accepted globally reachable IPv6 and IPv4-mapped literals.
- `src/mcp/web-tool.test.ts` pins action and field sets, unknown and cross-action fields, types and ranges, grammar defaults and boundaries, query data with quotes and operators, semantic refusals, the mapped record, and the advertised schema's ten described properties and fetch enum; the `file:///tmp/page` case pins a non-HTTP(S) URL to the exact `WEB_FETCH_USAGE` line, and the `http://localhost/` case stays a public-destination refusal in `src/mcp/manager-http.test.ts`.
- `src/mcp/handler-schema.test.ts` pins the SDK input-validation prefix for schema refusals, the exact usage texts for semantic refusals, a valid call forwarded under `web`, the description's startup sentence and one example per action, and the startup sentence in the initialize result. `src/mcp/handler.test.ts` pins the third registration and its schema and description.
- `src/mcp/web-executor.test.ts` pins outcome-to-error mapping, the verbatim refusal for a wrapped refusal text, the private-IP pre-flight refusal, the typed first-line resolver failure, one cache per factory, token and signal forwarding, the guarded-versus-process registry split, and both cancellation paths. `src/mcp/manager-http.test.ts` pins an authenticated localhost refusal, a provider-resolution refusal, an invalid call, and caller disconnection over the real listener. `src/mcp/manager.test.ts` pins `tools/list` as `question`, `memory`, `web`. `src/commands/mcp.test.ts` pins the exact four-line status block.
- `src/remote/serve-mcp.test.ts`, `src/remote/serve-processes.test.ts`, and `src/remote/process-state.test.ts` pin far-side search and fetch with merged tokens, no relay frame, answers through link loss and after the grace window, one cache per endpoint, a question-only relay, offline frame normalization with no endpoint or store id, and the endpoint's token handoff. The question-relay and memory-outage cases stay unchanged.
- The destination, transport, registry, and local-rules suites named in the hostname work (`public-destination`, `public-transport`, `public-registry`, and `local-rules`) stay unchanged and keep passing; `public-addresses.test.ts` gains the IANA mirror and covered-literal cases while its accepted public cases stay unchanged.

## Out of scope

Batch fetch, combined search and fetch, a web activity indicator, structured search results, private-destination access, new provider credentials, changes to how ACP roles invoke web tools, a second destination-policy decision, changes to the ordinary local provider's reachable hosts, a persistent cache, a new relay frame type, a second exclusion table or policy derivation, a new refusal path for non-HTTP(S) fetch URLs beyond the existing usage text, a change to the blocked `http(s)` refusal, spec or help edits for the guard table itself, and changes under `documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Start Janissary with one configured search provider. Run `mcp` and confirm the running block ends with `tools: question, memory, web`. Launch `harness codex as web-check -w` and have it list the `janissary` tools; confirm `web` carries one `search example:` and one `fetch example:` and that the instructions include ``Use `web` with action `search` to search the public web or action `fetch` to read a public page.`` In that harness, call `web` with `{"action":"search","query":"IANA example domains","results":3}` and confirm it returns a Markdown list with at most three items. Then call `web` with `{"action":"fetch","url":"https://example.com/","provider":"local"}` and confirm a `Fetched https://example.com/ (local).` line and page text. Call the same action with `http://localhost/` and confirm an error result whose text is exactly `Web fetch: only public HTTP(S) URLs are allowed.` Call it with `https://no-such-host.invalid/page` and confirm an error result carrying the resolver's first line, such as `getaddrinfo ENOTFOUND no-such-host.invalid`, not the policy refusal. A missing tool, command output in lieu of a tool result, a successful localhost fetch, or a dropped resolver failure fails the check.

Read `src/web/fetch/public-addresses.ts` and confirm `IPV6_SUBNETS` carries all ten IANA prefixes alongside the original entries with `isExcludedAddress` unchanged. Call `web` with a fetch of `http://[64:ff9b::7f00:1]/` and confirm the exact policy refusal with no request or resolver call. Call it with `file:///etc/passwd` and confirm an error result whose text is exactly the `WEB_FETCH_USAGE` line `Usage: web fetch <url> [--format markdown|text|html] [--timeout <1-120>] [--max-chars <200-100000>] [--offset <n>] [--provider <name>]`, with no executor call; the `http://localhost/` refusal above stays unchanged. A permitted NAT64 literal, a destination refusal for `file:`, or a changed `http(s)` refusal fails the check.

Launch `harness codex as remote-web-check on <configured-host>`. Ask it to wait 20 seconds, then make the public fetch call and print the tool result. Open `sessions`, select **Detach** for that harness, and wait for the call to finish. Use **Attach** to inspect its retained terminal output. A result from the remote `web` tool is a pass. A relay error or a missing result is a failure.

Launch `harness codex as offline-web-check -w --offline` and `harness codex as remote-offline-web-check on <configured-host> --offline`. Confirm each launch omits the MCP server flag and the configured `janissary` tool list. Any offline launch provisioned with `web` fails the check.

Read `help/mcp.md`, `product/specs/mcp-server.md`, `product/specs/web-search.md`, and `product/specs/web-fetch.md` and confirm the three-tool contract, the worked examples, the far-side cache and outage behavior, and that all three MCP sections name `webInputSchema` in `src/mcp/web-tool.ts` as the single advertised-field source with no circular handoff.
