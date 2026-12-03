# expose the web search and web fetch commands over janissary mcp so that harnesses may use that functionality.

**Complexity: 7/10** — about 345 added lines across 13 existing modules for guarded fetch and local and remote MCP integration (p=7.58).

## Goal

Let harnesses use Janissary’s existing web search and page fetch through the Janissary MCP connection.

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

## Design decisions

- One `web` MCP tool dispatches the `search` and `fetch` actions to the corresponding existing web operations.
- MCP enablement and the endpoint’s bearer authentication control access. The existing Command settings govern typed and ACP use.
- Public MCP fetch can use both existing hosted providers. Janissary validates the input before delegating to the hosted APIs and checks reported destination URLs before returning their content. Hosted redirects follow each vendor’s own policy. [TinyFish Fetch API Reference](https://docs.tinyfish.ai/tinyfetch/reference#parameters), [Tavily’s guidance on retrieval and redirects](https://help.tavily.com/articles/4262628172-data-sources-crawling-technical-behavior).
- Reuse `runWebFetch` and the local provider with a guarded transport for MCP direct requests. Validate the address used by the connection on the initial request and each followed redirect. Give each MCP endpoint a fetch cache populated only by requests that used the MCP destination policy, because `runWebFetch` checks positive-offset cache hits before provider selection. [OWASP SSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html), [Microsoft SSRF mitigation guidance](https://www.microsoft.com/en-us/msrc/blog/2026/10/ssrf-impact-in-cloud-environments-beyond-network-reachability), [GitLab secure coding guidelines](https://docs.gitlab.com/development/secure_coding_guidelines/), [Stripe Smokescreen](https://github.com/stripe/smokescreen).
- Use the IANA special-purpose registries to define excluded address ranges, including multicast and address forms that can route to private networks. Treat a hostname with any excluded answer as blocked. [IPv4 registry](https://www.iana.org/assignments/iana-ipv4-special-registry), [IPv6 registry](https://www.iana.org/assignments/iana-ipv6-special-registry).
- When a web operation runs in its MCP endpoint’s process, pass the endpoint’s request signal into the existing provider attempt path so cancellation can stop the current attempt and subsequent fallback. [MCP cancellation](https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/cancellation), [TypeScript SDK cancellation guide](https://ts.sdk.modelcontextprotocol.io/v2/servers/logging-progress-cancellation), [Node.js AbortSignal](https://nodejs.org/api/globals.html#static-method-abortsignalanysignals), [FastMCP HTTP cancellation caveats](https://github.com/punkpeye/fastmcp#tool-timeouts-and-cancellation).
- Return a typed success or failure with the current rendered text from each shared runner. Keep the existing command-facing string wrappers. The MCP tool derives `isError` from the typed outcome. [MCP tool errors](https://modelcontextprotocol.io/specification/2025-11-25/server/tools#error-handling), [TypeScript SDK error guidance](https://ts.sdk.modelcontextprotocol.io/v2/servers/errors), [Python SDK migration guide](https://py.sdk.modelcontextprotocol.io/migration/), [UT Austin MCP interface lecture](https://www.cs.utexas.edu/~witchel/378AC/lectures/130_mcp_interfaces-slides.pdf#page=25).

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

## Assumptions

1. MCP-enabled harnesses discover the server under the name `janissary`. `product/specs/mcp-server.md:71`, “lists the server under the name `janissary`”.
2. Search output is a Markdown list. `product/specs/web-search.md:51`, “a Markdown list with no header line”.
3. The ordinary direct provider may reach private destinations. `product/specs/web-fetch.md:41`, “public, loopback, LAN, and link-local alike”.
4. The remote process owner holds the merged workspace tokens. `src/remote/serve-processes.ts:60`, `private tokens: ProjectTokens`.
5. Offline launches already suppress MCP in the caller-side launch path. `src/harness/tab-spawn.ts:37`, `!options.offline`.

## Existing functionality

1. `src/mcp/handler.ts:17` registers tools from `TOOLS`.
2. `src/mcp/handler.ts:24` forwards `ctx.mcpReq.signal` to the tool executor.
3. `src/mcp/dispatch.ts:7` defines `createToolDispatch` for the local and far-side endpoints.
4. `src/remote/serve-mcp.ts:59` constructs the far-side endpoint with `createFarSideExecutor`.
5. `src/web/tab-web.ts:6` defines `runWebInTab` for the existing web command dispatch.
6. `src/web/fetch/fetch.ts:38` accepts a caller-supplied cache in `runWebFetch`.
7. `src/web/providers/local.ts:67` sends direct requests through `capability.fetch` with manual redirect handling.
8. `src/remote/serve-provision.ts:104` supplies merged workspace `tokens` to `RemoteProcesses`.
9. `src/web/providers/fetch-resolution.ts:61` applies the catalog ordering, configured credentials and requested format in `resolveFetchAttempts`.
10. `src/commands/mcp.ts:5` renders the MCP status command as a plain text block.
11. `src/project/tokens.ts:134` provides the local process’s tokens via `getProjectTokens`.
12. `src/remote/mcp-relay.ts:19` refuses every relayed name except `QUESTION_TOOL` before dispatch.
13. `src/web/providers/attempt-guards.ts:62` classifies `ProviderRequestError` as a normal attempt failure.
14. `src/web/fetch/command.ts:58` provides the existing HTTP(S) scheme check in `isWebFetchUrl`.
15. `src/web/providers/http.ts:23` uses `attemptSignal` to combine cancellation with each provider’s deadline.
16. `src/mcp/environment.ts:8` strips launch credentials through `withoutMcpEnvironment`.

## Implementation steps

1. Add typed outcomes in `src/web/search/search.ts` and `src/web/fetch/fetch.ts`, adapting the existing string entry points for typed, ACP, and remote file-operation callers. A valid empty search, an empty or exhausted fetch slice, and a redirect response to a public URL are successes. An unavailable provider or exhausted provider chain is a failure. Cancellation propagates through the existing signal path. Add or update the runner tests at this checkpoint. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Add `src/web/fetch/public-destination.ts` for URL and address policy and `src/web/fetch/public-transport.ts` for the guarded, streamed direct request. Validate absolute HTTP(S) URLs without embedded credentials before cache access or provider dispatch. Reject nonpublic and special-use addresses, including loopback, private, link-local, and mapped equivalents. Use Node HTTP(S) connection lookup to constrain direct sockets to validated addresses and preserve hostname and TLS verification. Adapt the response to the local provider’s `capability.fetch` path so its redirect limits, body cap, and content-type handling still apply. Apply the destination check on every direct request, including followed redirects. Check reported result and redirect destinations before returning or storing content. A blocked destination ends the call with the agreed MCP error. Hosted providers use their existing fixed API origins. Reuse `createFetchCache` for an instance allocated once per endpoint. Add guard and cache tests at this checkpoint. Build and verify with `$janissary/scripts/run.mjs check-diff`.

   Reuse `isWebFetchUrl` for the scheme check. Use Node’s URL, address and streaming APIs for the added checks and transport, including `Readable.toWeb` for the HTTP response body. Apply the guarded transport only to the local attempt selected by ordinary provider resolution. Fold a blocked destination into the request’s typed outcome, using the existing `ProviderRequestError` path at the provider boundary so the registry keeps the provider enabled.

3. Add the `web` definition and worked examples in `src/mcp/web-tool.ts`, execution in `src/mcp/web-executor.ts`, registration in `src/mcp/tools.ts`, and dispatch in `src/mcp/dispatch.ts`. Validate a flat object with exact `action` values `search` and `fetch`. Map the appropriate fields directly to `WebSearchCommand` or `WebFetchCommand`, using their limits and defaults. Keep a `query` string as query data, preserving quotes and operators after whitespace normalization. Reject unknown fields, fields for the other action, missing or blank required fields, and invalid types before provider dispatch. Use the SDK’s `Input validation error:` prefix for schema errors. Use `WEB_SEARCH_USAGE` or `WEB_FETCH_USAGE` for semantic validation errors. Pass `getProjectTokens` from the local MCP listener and merged workspace tokens from `RemoteProcesses` through `FarSideMcp` for its executor. Allocate web execution state at those endpoints and forward the MCP request’s signal. `createMcpRelay` continues to use the question-only path. In `src/remote/serve-processes.ts`, normalize offline PTY harness frames to disabled MCP and memory before allocating an endpoint or recording the launch, even when a frame requests both. Reuse the environment scrub path. Keep the offline gate when `launchDecision` restores the metadata for a recorded offline harness. Land the matching MCP tests, startup sentence, and `mcp` status change in this checkpoint, with `tools/list` and the status line sharing the registry. Update `help/mcp.md` and the MCP, web search, and web fetch specs for this contract. Build and verify with `$janissary/scripts/run.mjs check-diff`.

   Use the installed Zod and MCP SDK for schema validation and the existing tool result adapter. Pass the request signal into `attemptSignal` through the existing runner dependencies. Reuse `withoutMcpEnvironment` for offline launches. Put the far-side offline normalization beside `spawnFrameState` in `src/remote/process-state.ts`; `serve-processes.ts` has four counted lines of headroom. Use NodeNext `.js` extensions for relative server imports.

## UI design

1. The harness discovers `web` through `tools/list`. Use the startup sentence below also as the first sentence of its description. Follow the existing `question` tool’s example format with `search example: {"action":"search","query":"IANA example domains","results":3}` and `fetch example: {"action":"fetch","url":"https://example.com/","provider":"local"}`.
2. The application’s `mcp` command prints `tools: question, memory, web` on the fourth line of the running status block.
3. The harness calls the `web` tool from its existing MCP interface. The tool returns the current text through that request, uses the harness’s cancellation control, and reports policy refusals as `Web fetch: only public HTTP(S) URLs are allowed.`
4. The MCP server’s startup instructions add ``Use `web` with action `search` to search the public web or action `fetch` to read a public page.``
5. The `search` action uses flat fields `query`, `results`, `maxChars`, `depth`, and `provider` next to `action`.
6. The `fetch` action uses flat fields `url`, `format`, `timeout`, `maxChars`, `offset`, and `provider` next to `action`.
7. A pending request stays in the harness’s own MCP view. Results use the web commands’ text limits, including the existing fetch continuation line. Cancellation uses the harness’s own control. The `mcp` status continues to use the existing command bar and transcript focus behavior.

## Tests

- Extend `src/mcp/manager.test.ts`, `src/mcp/handler.test.ts`, and `src/mcp/handler-schema.test.ts` for advertisement, examples, the startup hint, action discrimination, default and boundary values, and malformed fields. Invalid arguments make zero provider requests. Covers requirements 1, 2, 11, 17–19, and 21.
- Extend the web runner tests in `src/web/search/search.test.ts` and `src/web/fetch/fetch.test.ts` to pin success, valid empty output, provider refusal, provider fallback, exhausted attempts, and cancellation while preserving existing rendered text. Covers requirements 6, 9, 10, 13, and 15.
- Add tests beside the MCP fetch policy for private and special-use input, private DNS answers, blocked redirects, and reported nonpublic destinations. Simulate address changes at connection lookup and assert the transport can connect only to a validated public address. Seed the ordinary cache and assert the MCP route never serves it. Exercise an MCP positive-offset continuation from its own cache. Covers requirements 5, 7, 12, and 16.
- Extend `src/mcp/manager-http.test.ts` and `src/remote/serve-mcp.test.ts` to exercise authenticated `web` calls over the actual HTTP listener, local versus remote tokens, request cancellation or HTTP disconnect, and the remote endpoint during link loss. A remote web call emits no MCP relay frame. Covers requirements 3, 4, 8, 14, and 15.
- Extend `src/commands/mcp.test.ts` to assert exact status output in both running and stopped states. Covers requirement 20.
- Extend `src/remote/serve-mcp.test.ts` and `src/harness/tab-spawn.test.ts` for a conflicting offline spawn and restored offline metadata. An offline harness receives no MCP fragment, store id, or bearer environment, including when an online peer already owns a far-side endpoint. Covers requirement 22.

## Out of scope

Batch fetch, combined search and fetch, a web activity indicator, structured search results, private-destination access, new provider credentials, and changes to how ACP roles invoke web tools.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Start Janissary with one configured search provider. Run `mcp` and confirm the running block ends with `tools: question, memory, web`. Launch `harness codex as web-check -w` and have it list the `janissary` tools. In that harness, call `web` with `{"action":"search","query":"IANA example domains","results":3}` and confirm it returns a Markdown list with at most three items. Then call `web` with `{"action":"fetch","url":"https://example.com/","provider":"local"}` and confirm a `Fetched https://example.com/ (local).` line and page text. Call the same action with `http://localhost/` and confirm an error result whose text is exactly `Web fetch: only public HTTP(S) URLs are allowed.` A missing tool, command output in lieu of a tool result, or a successful localhost fetch fails the check.

Launch `harness codex as remote-web-check on <configured-host>`. Ask it to wait 20 seconds, then make the public fetch call and print the tool result. Open `sessions`, select **Detach** for that harness, and wait for the call to finish. Use **Attach** to inspect its retained terminal output. A result from the remote `web` tool is a pass. A relay error or a missing result is a failure.

Launch `harness codex as offline-web-check -w --offline` and `harness codex as remote-offline-web-check on <configured-host> --offline`. Confirm each launch omits the MCP server flag and the configured `janissary` tool list. Any offline launch provisioned with `web` fails the check.
