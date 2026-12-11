# Register the static roles://catalog resource behind an optional handler source

**Complexity: 3/10** — ~31 added lines across 2 files, 6 requirements, 4 scenarios (p=4.78)

Source plan: `./product/plans/complete/add-roles-as-mcp-resoource.md`. Depends on: `add-roles-as-mcp-resoource-2-roles-listing-core.md`.

## Goal

Serve `roles://catalog` on any MCP handler built with a roles source: a fixed-URI read-only resource whose read returns the source's listing text unchanged. Registration goes through the shared `createHandler` seam beside the model catalog resources, so the local endpoint in `add-roles-as-mcp-resoource-5-local-endpoint-roles-wiring.md` and the far-side endpoint in `add-roles-as-mcp-resoource-6-relayed-roles-far-side.md` later register the identical resource with identical metadata and errors. The per-role template is the next subplan; production callers do not pass a source yet.

## Requirements

1. `resources/list` includes the static entry for `roles://catalog` with registered name `roles`, title `Roles`, the exact description `The roles in effect, each with its description, the harness, model, and effort choices the model catalog enables, and its command grants. It sends no change notifications, so read it again for current roles.`, and mime type `application/json`, so a client that never sends `resources/templates/list` still discovers it (source requirements 1 and 11).
2. Reading `roles://catalog` returns one `application/json` content item echoing the requested URI, whose text is exactly the text the roles source resolved, unchanged (source requirement 2, observable half; the text itself is produced by `add-roles-as-mcp-resoource-1-shared-listing-reader-and-segment-codec.md`).
3. Every read passes the request's abort signal to the source: the read callback hands `ctx.mcpReq.signal` to `RolesSource.read`, and the handler calls `read` on every read with no caching of an earlier text (source requirement 8, handler half).
4. A source `read` that rejects fails the resource read with a JSON-RPC `-32603` error whose message is the rejection's message; the static read never consults `lastKnown` (source requirement 17's error shape, handler half).
5. `createHandler` accepts the roles source as an optional fifth parameter `roles?: RolesSource`: when it is defined the static roles resource is registered, and when it is undefined no roles resource is registered and handler behavior is identical to today for every existing caller (source requirement 14, registration half).
6. `tools/list` is identical with and without a roles source: no roles tool is registered in either case, and the catalog and run resources keep registering exactly as before when their readers are supplied (source requirement 14).

## Design decisions

- Add `registerRolesResources(server, roles)` to `src/mcp/roles-resource.ts`, typing `server` as the SDK's `McpServer` imported as a type from `@modelcontextprotocol/server` exactly as `src/mcp/catalog-resource.ts:1` does, registering the static resource now under the registered name `roles` with requirement 1's metadata and `application/json`. The per-role template joins this same function in `add-roles-as-mcp-resoource-4-per-role-resource-template.md`; deciding both registrations in one function keeps one owner for the roles resource set. Registering a fixed URI beside the template, as `registerCatalogResources` does for `models://catalog`, is what makes the catalog discoverable to clients that never list templates.
- `createHandler` in `src/mcp/handler.ts` gains the optional fifth parameter after `readCatalog`, and calls `registerRolesResources(server, roles)` immediately after the catalog registration when the source is defined, following the existing conditional at `src/mcp/handler.ts:89`. No existing four-argument call site changes, and the far-side test mock that captures four arguments keeps working until `add-roles-as-mcp-resoource-6-relayed-roles-far-side.md` extends it.
- The static read callback is async, receiving `(uri, ctx)`, and returns the single content item with `uri: uri.href`, the JSON mime type and `text` awaited from `roles.read(ctx.mcpReq.signal)`. The SDK's read callback type admits a promise result [Assumption 3], and a thrown or rejected error without a numeric `code` is answered as `-32603` with the error's message [Assumption 4], which is requirement 4 with no error translation code of our own.
- The handler's subscription advertisement does not change: `subscribable` stays gated on a catalog reader at `src/mcp/handler.ts:68`, and the roles resources send no change notifications, so a subscription to a roles URI is still acknowledged endpoint-wide and then receives nothing. No caller identity is consulted by the registration itself, matching the catalog resources; the live bearer and origin enforcement is the listener's existing guard and is pinned on the live endpoint in `add-roles-as-mcp-resoource-5-local-endpoint-roles-wiring.md`.
- Counted-line impact is small by construction: the registration adds roughly 25 counted lines to `src/mcp/roles-resource.ts` (about 85 today after the second subplan) and about 6 to `src/mcp/handler.ts` (84 today), so neither file approaches the 200-line limit and no extraction is planned.

## Preserved behavior

1. Run resource content: `harness://runs/{runId}` still returns exactly the `result` action's JSON on a handler that also carries a roles source. The regression to guard against is the roles registration reshaping or displacing the run resource on the same server instance. Keep `serves the run resource with exactly the result action JSON for a settled run` in `src/mcp/manager-http.test.ts` passing.

## Assumptions

1. `createHandler` registers the catalog resources only when given a reader, the seam this subplan extends: `src/mcp/handler.ts:89` `if (readCatalog !== undefined) registerCatalogResources(server, readCatalog);`.
2. The subscription capability is catalog-gated today and stays so: `src/mcp/handler.ts:68` `const subscribable = ctx.era === 'modern' && readCatalog !== undefined;`.
3. The SDK read callback may return a promise: `node_modules/@modelcontextprotocol/server/dist/mcp-BCJHyo7l.d.mts:3600` `type ReadResourceCallback = (uri: URL, ctx: ServerContext) =>`.
4. The SDK answers a handler's thrown error with its own numeric `code`, or `InternalError` (`-32603`) when it has none, carrying the error's message: `node_modules/@modelcontextprotocol/server/dist/src-DdvbAHrR.mjs:6563` `const thrownCode = Number.isSafeInteger(error["code"]) ? error["code"] : ProtocolErrorCode.InternalError;`.
5. Resource callbacks receive the request context whose signal aborts on client cancellation: `node_modules/@modelcontextprotocol/server/dist/mcp-BCJHyo7l.d.mts:2183` `signal: AbortSignal;`.

## Existing functionality

1. `registerCatalogResources` registers a fixed resource and is the registration precedent: `src/mcp/catalog-resource.ts:32` `export function registerCatalogResources(server: McpServer, readCatalog: CatalogReader): void {`.
2. `createHandler` is the one place both endpoints build their server and resources: `src/mcp/handler.ts:60` `export function createHandler(`.
3. The shared MCP test helper `rpc` drives a handler without a listener and asserts a result reply: `src/mcp/http.test.fixture.ts:13` `export async function rpc(`. Error replies need the envelope shape the neighboring catalog test already builds locally.
4. The local envelope helper in the catalog resource test reads the JSON-RPC error object `rpc` discards: `src/mcp/catalog-resource.test.ts:11` `async function rpcEnvelope(`. The new test file follows this local pattern rather than changing the shared fixture's contract.

## Implementation steps

1. In `src/mcp/roles-resource.ts`, add `registerRolesResources(server, roles)` registering only the static `roles` resource as the design decision describes, with the async read callback passing `ctx.mcpReq.signal` to the source. Build: `$janissary/scripts/run.mjs check-diff`.
2. In `src/mcp/handler.ts`, add the optional fifth `roles?: RolesSource` parameter to `createHandler`, import the type and registration function from `./roles-resource.js`, and call the registration after the catalog registration when defined. No other handler behavior changes. Build: `$janissary/scripts/run.mjs check-diff`.
3. Add the step-3 tests below to the new `src/mcp/roles-resource.test.ts` from `add-roles-as-mcp-resoource-2-roles-listing-core.md`, driving `createHandler` with a fake executor and a fake roles source through `rpc` and a local envelope helper copied in shape from `src/mcp/catalog-resource.test.ts`. Build: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **A harness's resource listing.** `resources/list` shows `Roles` at `roles://catalog` with its description, in a harness's own UI; Janissary renders nothing for it. At this subplan's checkpoint the per-role entries do not exist yet, so the listing shows the one static entry. Source: requirements 1 and 11.

## Tests

In `src/mcp/roles-resource.test.ts`, handler-level cases driving `createHandler(vi.fn<ToolExecutor>(), undefined, undefined, undefined, fakeSource)`:

- `lists the static roles resource with the Roles title and no-notification description`: `resources/list` contains exactly the static roles entry with name `roles`, title `Roles`, requirement 1's description and `application/json`, and no per-role entries at this checkpoint.
- `serves the source text for roles://catalog and calls the reader on every read`: the read returns one content item echoing `roles://catalog` with the fake text unchanged; the fake reader observed an `AbortSignal`; a second read after the fake text changes returns the new text, proving no handler-side caching.
- `fails the static read with the reader's message`: a source whose `read` rejects with `Error('Janissary is not connected.')` answers the read envelope with error code `-32603` and that message.
- `registers no roles resource and no new tool without a source`: a handler built with no fifth argument lists no `roles://` resource and the same `tools/list` names as a handler built with a source.

The existing case `serves the run resource with exactly the result action JSON for a settled run` in `src/mcp/manager-http.test.ts` must keep passing (Preserved behavior 1), and the pure-helper cases from `add-roles-as-mcp-resoource-2-roles-listing-core.md` in the same test file keep passing unchanged.

## Out of scope

- The per-role template, its list callback and the not-found error: `add-roles-as-mcp-resoource-4-per-role-resource-template.md`.
- Passing a real source on the local endpoint and the live bearer test: `add-roles-as-mcp-resoource-5-local-endpoint-roles-wiring.md`.
- The far-side relayed source: `add-roles-as-mcp-resoource-6-relayed-roles-far-side.md`, which also extends the `serve-mcp.test.ts` handler mock to capture this fifth argument.
- Roles change notifications and any roles tool: excluded by the source plan; requirement 14 keeps `tools/list` unchanged.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must report lint, typecheck and the related tests passing, including the run-resource case named under Preserved behavior.

Then confirm the checkpoint boundary directly: no production caller passes a roles source yet, so the live endpoint correctly lists no roles resource until `add-roles-as-mcp-resoource-5-local-endpoint-roles-wiring.md`, and the concrete checks at this checkpoint are the handler-level listing in the tests above plus reading `registerRolesResources` to confirm it registers the static resource only, under the name `roles`, with no tool registration and no caching between reads. A second roles entry, a roles tool, or a cached first text is a failure.
