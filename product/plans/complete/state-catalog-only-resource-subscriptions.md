# State and pin that resource subscriptions cover only the catalog URIs, not the run resource

**Complexity: 2/10** — one description string in one production file, 4 requirements, 2 test scenarios (p=3.57)

## Goal

A modern MCP instance that serves the catalog resources advertises `resources.subscribe: true` for the whole server, but only the `models://catalog` URIs ever publish `notifications/resources/updated`. The run resource `harness://runs/{runId}` on the same server changes as its run settles yet never sends an update, and nothing says so. A delegating client that subscribes to a run link to wait for its child would wait forever. This fix keeps the current behavior and makes it explicit: the specs and the run resource's own description say that subscriptions cover the catalog only and that a caller waits for a run with the `harness` tool, and tests pin both the description and the absence of run updates. It does not add run notifications.

## Requirements

1. The run resource template's metadata, as `resources/templates/list` returns it, carries the description "The snapshot of one delegated harness run: the same JSON the harness result action returns. It sends no change notifications, so wait for a run with the harness status or result action." From the entry: "Append one sentence to the run resource's `description` in `registerRunResource` saying it sends no change notifications".
2. On the running local listener, a modern `subscriptions/listen` stream that subscribes to a run's `harness://runs/<runId>` link and to `models://catalog` is acknowledged, receives no frame when that run is cancelled to a terminal state, and its next frame after the acknowledgment is the `models://catalog` update caused by a later catalog reload. From the entry: "assert that the next frame after the acknowledgment is the `models://catalog` update, which proves no run update was published in between".
3. `product/specs/mcp-server.md` states that change notifications are published only for `models://catalog` and the `models://catalog/<harness>` URIs, that a subscription to a `harness://runs/<runId>` link is accepted but receives no update when the run changes or settles, and that a caller waits for a run with the `harness` tool's `status` or `result` actions.
4. `product/specs/remote-server.md` says the same about the far endpoint: it publishes no resource change notifications, including for run links, and a caller there waits for a run with `status` or `result`.

## Design decisions

- Change only the run resource's `description` string in `registerRunResource`; keep the `title`, MIME type, template, and read callback unchanged, so reads stay byte-identical to the `result` action. Grounded in the entry: "Keep that behavior and make it explicit."
- Pin the description in `src/mcp/catalog-resource.test.ts` beside `advertises resource subscriptions only to modern-era instances`, through an in-process `createHandler` with both a run reader and a catalog reader, because no existing test pins the run resource's metadata (see Assumptions 3).
- Prove the absence of run updates on the real listener in `src/mcp/manager-http.test.ts`, reusing `readFrames`, `cancelReader`, `MODERN_PROTOCOL_VERSION`, and `modernMeta`, and settling the run with the `cancel` action as `serves the run resource with exactly the result action JSON for a settled run` does. Frames on one stream are ordered, so a catalog update arriving as the first frame after the acknowledgment shows no run update was published at settlement.
- Do not opt the new stream into list-change notifications, so the only frame a catalog edit to an existing harness can produce for it is the `models://catalog` update.

## Preserved behavior

1. A settled run's resource read returns exactly the `result` action's JSON; the description change must not alter the read. Pinned by `serves the run resource with exactly the result action JSON for a settled run` in `src/mcp/manager-http.test.ts`.
2. The run resource keeps the existing bearer and origin rules; a missing bearer still gets `401` and a disallowed origin `403`. Pinned by `applies the existing bearer and origin rules to the run resource` in `src/mcp/manager-http.test.ts`.
3. Only modern instances with a catalog reader advertise `resources.subscribe`; legacy and reader-less instances never do. Pinned by `advertises resource subscriptions only to modern-era instances` in `src/mcp/catalog-resource.test.ts`.
4. A catalog change still publishes the full URI first, then only changed harness URIs, then a list change on membership change. Pinned by `streams catalog resource updates from the running local listener` in `src/mcp/manager-http.test.ts` and the suites in `src/mcp/catalog-updates.test.ts`.

## Assumptions

1. Subscription capability is switched on per instance at `src/mcp/handler.ts:67`: "`const subscribable = ctx.era === 'modern' && readCatalog !== undefined;`".
2. The only publisher of resource updates is `forwardCatalogChanges` at `src/mcp/catalog-updates.ts:15`, which calls "`notify.resourceUpdated(CATALOG_RESOURCE_URI)`" and per-harness URIs; the run resource has no notification path.
3. The run resource description lives at `src/mcp/handler.ts:42`: "`description: 'The snapshot of one delegated harness run: the same JSON the harness result action returns.'`", and a search of `src/` finds no test that pins it.
4. The far endpoint sends no catalog change notifications, per `product/specs/remote-server.md:1111`: "The far endpoint sends no catalog change notifications."

## Existing functionality

1. `readFrames` and `cancelReader` at `src/mcp/manager-http.test.ts:193` and `:202` read SSE frames from a subscription stream and close it; reuse them for the new stream test.
2. `MODERN_PROTOCOL_VERSION` and `modernMeta` at `src/mcp/http.test.fixture.ts:6` and `:36` build the modern `subscriptions/listen` envelope; reuse them.
3. `runLink` at `src/harness/delegation/run-status.ts:23` builds "`harness://runs/${runId}`"; reuse it for the subscription URI.
4. `rpc` at `src/mcp/http.test.fixture.ts:13` reads a JSON-RPC result through `handler.fetch`; reuse it for `resources/templates/list`.
5. `seedCatalog` and `managers.models.reload()` in `src/mcp/manager-http.test.ts:89` drive a catalog change through the running listener.

## Implementation steps

1. In `registerRunResource` in `src/mcp/handler.ts`, append the sentence "It sends no change notifications, so wait for a run with the harness status or result action." to the run resource's `description`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add the two tests named under Tests. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Extend the subscription paragraph in `product/specs/mcp-server.md` and the far-endpoint sentence in `product/specs/remote-server.md` as Requirements 3 and 4 describe. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/mcp/catalog-resource.test.ts`, new case `describes the run resource as sending no change notifications`: a handler with a run reader and a catalog reader lists the run template with name `run`, `uriTemplate` `harness://runs/{runId}`, the title, the extended description, and `application/json` (Requirement 1).
- `src/mcp/manager-http.test.ts`, new case `publishes no update to a subscribed run link when the run settles`: launch a run with a scoped bearer, open an authenticated modern `subscriptions/listen` stream on that run's link and `models://catalog`, assert the acknowledgment names both, cancel the run, reload a changed catalog, and assert the next frame is `notifications/resources/updated` for `models://catalog` (Requirement 2).
- Requirements 3 and 4 are spec text, verified by reading.

## Out of scope

- Publishing run progress or settlement as `notifications/resources/updated`; that is a separate design decision for its own plan.
- Refusing or filtering run-link subscriptions in the acknowledgment.
- Any change under `documentation/user-documentation/` or `documentation/developer-documentation/`, and `help/mcp.md`, which does not describe subscriptions.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `npx vitest run --project server src/mcp/manager-http.test.ts src/mcp/catalog-resource.test.ts` and confirm both new cases pass and the preserved tests above still pass. Read the subscription paragraph in `product/specs/mcp-server.md` and the far-endpoint paragraph in `product/specs/remote-server.md` and confirm both name the catalog-only scope and the `status`/`result` way to wait; a paragraph that still implies run links receive updates shows the edit is incomplete.
