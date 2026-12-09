# Notify modern MCP listeners of local catalog changes

**Complexity: 5/10** — seven notification requirements, 14 test scenarios, and about 49 added production lines (p=5.39)

## Goal

Forward effective changes in the local catalog over the modern MCP notification stream. This is work unit 5 of `product/plans/complete/expose-janissarys-effective-model-catalog-as-a-read-only-mcp-resource.md`. It depends on `expose-janissarys-effective-model-catalog-as-a-read-only-mcp-resource-3-harness-resource.md` for concrete URIs and `expose-janissarys-effective-model-catalog-as-a-read-only-mcp-resource-4-host-wiring.md` for the local and remote endpoint readers.

## Requirements

1. A local modern client subscribed to `models://catalog` receives `notifications/resources/updated` when the effective catalog snapshot changes. Source plan requirement 14 calls for forwarding the manager's models change to the resource.
2. An event with an equal snapshot emits nothing, including a refreshing-state toggle with unchanged records. Source plan requirement 14 says “receives none when the catalog did not change.”
3. A per-harness subscriber receives the update only when that harness's records change or its key appears or disappears. An absent key and a present empty list are distinct. Source plan requirement 15 and its decision for differing records.
4. A listener opted into `notifications/resources/list_changed` receives it only when a harness key is added or removed. Reordering the same harness keys emits a full catalog update without a per-harness update or list-change event. Source plan requirement 16 and its decision to compare key sets.
5. Advertise `resources.subscribe: true` on modern instances with a catalog reader. Legacy initialization and a modern handler without a catalog reader omit that capability. Source plan notification design decision, “only on modern-era server instances.”
6. End the local forwarder's bus subscription when the manager is disposed. Source plan lifecycle decision and architecture principle §6.
7. Keep a far-side catalog session-fixed with no forwarder. Source plan far-side notification decision.

## Design decisions

- Capture one initial snapshot and compare each new snapshot using `modelCatalogsEqual`. It compares records and key order. A raw flag changing between omitted and explicit false is a snapshot change, even though the file encoder omits false flags from the resource representation. See [Assumptions 1, 2, and 3](#assumptions).
- Compare one-key views for the union of previous and current keys. Use an empty object for a missing key and a single-key object for a present empty list. Compare membership separately to decide whether to emit a list change. Publish the full URI first through `resourceUpdated`, then only the changed harness URIs, then `resourcesChanged` when membership differs. Remember the new snapshot after publishing. Reuse `CATALOG_RESOURCE_URI` and `harnessCatalogUri` from `src/mcp/catalog-resource.ts`.
- Add `resources.subscribe: true` to the server options passed to `new McpServer` when the factory context is modern and `createHandler` received a catalog reader. The SDK resource registration supplies the existing list-change capability. See [Assumptions 4 and 5](#assumptions).
- Start the forwarder at the point `McpManager.start` stores the handler, after the listener is ready and the disposal and state-save checks pass. Keep its subscription on the manager. Unsubscribe and clear the field in `dispose` beside clearing the handler. See [Assumptions 6, 7, and 8](#assumptions).

## Preserved behavior

1. A local MCP server still stays down and records one failure when the port is taken. Notification startup must not mask or bypass the bind failure. Pinned by `records one failure notification and stays down when the port is taken` in `src/mcp/manager.test.ts`.

## Assumptions

1. `src/models/manager.ts:194` `setRefreshing` emits a models event when the refreshing flag changes, independently of catalog records.
2. `src/models/manager-catalog.ts:10` `modelCatalogsEqual` compares ordered key lists and ordered records, including strict equality of optional flags.
3. `src/models/catalog-file.ts:63` `encodeModelCatalog` emits flags only when true.
4. `node_modules/@modelcontextprotocol/server/dist/createMcpHandler-DzlXH0KL.d.mts:216` `era: 'legacy' | 'modern'` distinguishes the SDK factory modes.
5. `node_modules/@modelcontextprotocol/server/dist/mcp-oHn3ureC.mjs:1707` `registerCapabilities({ resources: { listChanged` adds the list-change capability when resources are registered.
6. `src/mcp/manager.ts:187` `const listener = await listen` resumes before disposal and persistence checks.
7. `src/controller/create-managers.ts:69` `managers.mcp = new McpManager` starts MCP before the model manager assignment at line 71.
8. `src/bus.ts:53` `on<K extends keyof C>` returns a `Subscription` with an `unsubscribe` operation.

## Existing functionality

1. `node_modules/@modelcontextprotocol/server/dist/createMcpHandler-DzlXH0KL.d.mts:186` `resourcesChanged()` and `resourceUpdated(uri: string)` are the SDK notifier facade.
2. `src/models/manager.ts:200` `emitModelsChanged` publishes each models change event.
3. `src/mcp/manager.ts:160` `dispose()` owns the listener and handler teardown.
4. `src/mcp/manager-http.test.ts:207` `describe.skipIf(!canReachLoopback)` drives the real HTTP listener with scratch state and registered credentials.

## Implementation steps

1. Add `src/mcp/catalog-updates.ts` for `forwardCatalogChanges(notify, readCatalog)`, which accepts the SDK's `ServerNotifier` and the shared `CatalogReader`, subscribes to `models` events of type `changed`, and returns the bus subscription. Update `src/mcp/handler.ts` to advertise modern subscriptions for a catalog reader. Update `src/mcp/manager.ts` to own the local subscription from successful startup to disposal. Keep the comparison and publishing logic in the new module to meet the 200 counted-line limit in `eslint.config.mjs:62`. Give the minimal `fixtureManagers` in `src/mcp/manager.test.ts:23` and `src/mcp/manager-port.test.ts:31` a models fake returning `{}` from `snapshot()`. Use the real `ModelCatalogManager` added by work unit 4 for the existing loopback fixture in `src/mcp/manager-http.test.ts`. Add the tests below and document the local modern notification rules and remote session lifetime beside the catalog resource in `product/specs/mcp-server.md` and the delegated launch model guidance in `product/specs/harness.md`. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The client opens a modern MCP SSE listen request with its selected resource URIs and list-change opt-in. The first frame acknowledges the requested filters the server honored. Later frames carry an updated resource URI or a resource list change. The client can re-read the URI or re-list resources on receipt. An unchanged snapshot leaves the stream waiting for later notifications.

## Tests

- `src/mcp/catalog-resource.test.ts`, `advertises resource subscriptions only to modern-era instances`. Check `result.capabilities.resources.subscribe` for modern `server/discover` with and without a catalog reader, and for legacy `initialize` with a reader. Keep the existing listing capability when resources are registered (requirement 5).
- `src/mcp/catalog-updates.test.ts`, `announces the catalog and only the changed harness after a content change`. Keep another harness unchanged. Include a raw false flag replacing an omitted flag as one changed-record case (requirements 1 and 3).
- `src/mcp/catalog-updates.test.ts`, `announces nothing for a models event with an unchanged catalog`. Emit with a new detached copy containing identical records (requirement 2).
- `src/mcp/catalog-updates.test.ts`, `announces a list change only when harness keys change`. Include adding an empty key, removing a key, and reordering the same string keys. Compare exact emissions in order, including the full-only update on reorder (requirements 1, 3, and 4).
- `src/mcp/catalog-updates.test.ts`, `announces a removed harness's URI`. Remove a harness with no records and assert the concrete URI is updated before the list change (requirements 3 and 4).
- `src/mcp/manager.test.ts`, `stops forwarding catalog changes after dispose`. Await readiness and confirm the fake model reader is consulted before disposal. Emit another models event after disposal and confirm the reader is untouched (requirement 6).
- `src/mcp/manager-http.test.ts`, `streams catalog resource updates from the running local listener`. Seed a controlled snapshot through the real model manager before opening the authenticated stream. Subscribe to the full URI, both a changing and an unchanged harness URI, and list changes. Await `notifications/subscriptions/acknowledged` and check its honored filters. Edit and reload the changing harness's records, then add a new harness key and reload again. Read exactly the expected sequence through the final list-change event. The first reload emits full and changed-harness updates. The second reload emits the full and list updates because the new harness URI is outside the request's filter. Use a bounded stream read with abort and reader cleanup in `finally` (requirements 1, 3, 4, and 5).
- For modern `server/discover` and `subscriptions/listen` requests, send `Mcp-Protocol-Version: 2026-07-28`, a matching `Mcp-Method` header, and `params._meta` fields `io.modelcontextprotocol/protocolVersion`, `io.modelcontextprotocol/clientInfo`, and `io.modelcontextprotocol/clientCapabilities`. The listen request uses `params.notifications.resourceSubscriptions` for the selected URIs and `params.notifications.resourcesListChanged` for the opt-in.

## Out of scope

Legacy change delivery, re-reading the far host's catalog, file watching, and any mutating MCP action. Startup instructions are the last work unit.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch app, open an authenticated modern `subscriptions/listen` SSE request with `models://catalog` and `models://catalog/claude` in `resourceSubscriptions` and `resourcesListChanged` set to true. Wait for the acknowledgment. Delete a Claude model in the Models tab and expect updates for the two subscribed URIs. Add a harness key in the scratch override and run `models` to reload. Expect a full update followed by `notifications/resources/list_changed`. A no-provider Refresh with unchanged contents leaves the stream quiet. Missing the catalog update after Delete, receiving a list change before the key addition, or seeing catalog events on the no-change Refresh fails this check. Close the stream after the last assertion.
