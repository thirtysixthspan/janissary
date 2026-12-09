# Expose Janissary's effective model catalog as a read-only MCP resource

**Complexity: 7/10** — 21 requirements and 20 test scenarios carry the score; production code is ~142 added lines across 7 files (p=6.91)

## Goal

A delegating caller can name a `model` on the `harness` tool's `launch` action, and the host that runs the child checks that model against its own effective catalog (the bundled `known-models.json` or the project's `.janissary/known-models.json` override) before provisioning. An unknown or disabled model is refused with `Invalid harness request. Unknown model for harness "<harness>".` The caller has no way to read that catalog, so naming a model is guesswork. This plan adds a read-only `models://catalog` MCP resource that serves the host's effective catalog in the same `{ harness: [{ id, name?, disabled?, hidden? }] }` shape the catalog file uses, flags included, plus a per-harness view, so a caller can pick a model the host will accept. Both read the same in-memory catalog that launch admission checks, so they never disagree with it. Refresh, delete, and role edits stay in the CLI and the Models tab, and no effort or variant data is added here.

## Requirements

1. The Janissary MCP endpoint registers a read-only resource at `models://catalog`. Source: feature text, "Add a listable models://catalog resource".
2. `models://catalog` appears in the endpoint's `resources/list`. Source: feature text, "listable".
3. Reading `models://catalog` returns the host's effective catalog as `application/json` in the shape `{ harness: [{ id, name?, disabled?, hidden? }] }`, the shape `src/models/catalog-file.ts` reads and writes, with a `false` flag omitted as the file omits it. Source: feature text, "returning the same { harness: [{ id, name?, disabled?, hidden? }] } shape src/models/catalog-file.ts reads and writes".
4. The returned catalog includes disabled and hidden records, each carrying its `disabled: true` or `hidden: true` flag. Source: feature text, "including the flags so a caller can see why a record is not selectable".
5. An effective catalog with no harness keys, such as a project override of `{}`, reads as `{}`. Source: requirement 3 applied to the empty catalog.
6. On the local host, a read after a reload, a Delete, or a Refresh that changed the catalog returns the changed catalog without a restart. Source: feature text, "so it reflects reloads and refreshes".
7. On every host, local or remote, a model id the resource lists for a harness without `disabled: true` is admitted by that host's delegated launch, and a model it lists with `disabled: true`, or does not list, is refused with `Invalid harness request. Unknown model for harness "<harness>".` Source: feature text, "agrees with isKnownModel at admission time", and `product/specs/harness.md`, "a delegation on a remote host validates against that host's catalog, never the caller's".
8. The endpoint registers a read-only per-harness view at `models://catalog/{harness}`, whose read returns that one harness's records from the same snapshot as a single-key object, for example `{"claude":[{"id":"…"}]}`. Source: feature text, "Optionally add models://catalog/{harness} with a list callback as a per-harness view", and user answers, scope extras: "Per-harness view models://catalog/{harness}", and primary flow: "Single-key object".
9. Each harness key in the current catalog appears in `resources/list` as its own `models://catalog/<harness>` entry, named by its harness key, for example `claude`. Source: feature text, "with a list callback", and user answer, wording: "Mirrors the run resource's style".
10. Reading `models://catalog/<harness>` for a harness key the catalog has but whose list is empty returns `{"<harness>":[]}`. Source: user answer, primary flow: "Single-key object".
11. Reading `models://catalog/<harness>` for a harness key the catalog does not have, such as `models://catalog/gemini`, fails with the MCP resource-not-found error, a JSON-RPC `-32602` error carrying the requested URI in `data.uri`, and returns no contents. Source: user answer, edge case: "MCP resource-not-found error".
12. Any bearer the endpoint accepts can read `models://catalog` and the per-harness views, a tab's scoped bearer and the shared server token alike; no caller identity is required. Source: user answer, access: "Any bearer the endpoint accepts".
13. A read with a missing or invalid bearer, or a disallowed origin, is refused before the read under the endpoint's existing rules (`401` and `403`). Source: `ai/guidelines/architecture-principles.md` §9 and user answer, access, "Bearer and origin checks apply either way".
14. On the local host, a modern-era (2026-07-28) client with an open `subscriptions/listen` stream subscribed to `models://catalog` receives `notifications/resources/updated` for it after a change to the catalog's content, and receives none when the catalog did not change, such as a Refresh that reached no provider. Source: feature text, "forward the manager's models/changed bus message to resources/updated when the installed MCP SDK supports it".
15. With the same kind of subscription, `notifications/resources/updated` is sent for a `models://catalog/<harness>` URI only when that harness's records changed or its key was removed, and never for a harness whose records are unchanged. Source: user answer, change notifications: "Only changed harnesses, plus list_changed when keys change".
16. A modern-era client whose listen stream opted in to `resources/list_changed` receives it when a catalog change adds or removes a harness key, and not when only records within existing keys change. Source: the same user answer.
17. `MCP_INSTRUCTIONS` carries exactly this sentence, placed after the existing `harness` delegation sentences and before the web sentence: ``Read `models://catalog`, or `models://catalog/<harness>` for one harness, to choose a `model` for `harness` `launch`; a record marked `disabled` is refused.`` Source: feature text, "add a discovery line to MCP_INSTRUCTIONS", and user answer, wording: "Names both URIs and the disabled rule".
18. `models://catalog` is advertised with the title `Model catalog` and the description `The models each harness on this host accepts for a delegated launch, with disabled and hidden flags.` Source: user answer, wording: "Mirrors the run resource's style".
19. The per-harness template is advertised with the title `Harness model catalog` and the description `One harness's records from the model catalog.` Source: the same user answer.
20. Neither resource offers a way to change the catalog, and the endpoint's tool list is unchanged. Source: feature text, "Keep the catalog strictly read-only and leave refresh, delete, and role edits in the CLI and Models tab", and user answer, scope extras, which left out the `models` tool.
21. `product/specs/mcp-server.md` and `product/specs/harness.md` describe both resources, their access rule, the unknown-harness error, the far side's fixed catalog, and change notifications. Source: `ai/guidelines/architecture-principles.md` §10.

## Design decisions

- Add a `snapshot()` accessor to `ModelCatalogManager` that returns `copyModelCatalog(this.catalog)`. The local resources read that accessor, never the file, so they agree with `isKnownModel`, which local launch admission calls. A copy keeps a resource read from ever mutating the manager's catalog. Source: feature text. See [Assumption 3](#assumptions) and [Assumption 4](#assumptions).
- Put the resource code in a new module, `src/mcp/catalog-resource.ts`, and register it from `createHandler` in `src/mcp/handler.ts` beside the run resource, through an optional fourth `readCatalog` parameter, the same way `readRun` is passed today. The catalog resources are registered whatever the caller identity, unlike the run resource, whose reader takes the identity. Source: feature text, "Register it beside the run resource in src/mcp/handler.ts", and user answer for requirement 12. See [Assumption 1](#assumptions).
- The remote host has no `ModelCatalogManager`. `RemoteDelegation` reads the catalog file once when it is built and admits launches against that value, so the far side's resources serve a copy of that same value. That keeps the far side's resources in agreement with its own admission. See [Assumption 6](#assumptions) and [Assumption 15](#assumptions).
- No effort or variant data is added to the resource. Source: feature text, "Do not invent effort or variant data here; that needs its own contract".
- Register `models://catalog` as a fixed-URI static resource (`registerResource` with a string URI), not a template, so it appears in `resources/list` for every client. Claude Code sends no `resources/templates/list`, so a template with no `list` callback would be invisible to it. Register the per-harness view as a `ResourceTemplate` whose `list` callback returns one `{ uri, name }` entry per harness key; the SDK merges those entries into `resources/list`. Sources: https://ts.sdk.modelcontextprotocol.io/v2/servers/resources.md, https://modelcontextprotocol.io/specification/2026-07-28/server/resources.md, https://github.com/anthropics/claude-code/issues/4110, https://code.claude.com/docs/en/mcp. See [Assumption 10](#assumptions).
- Each listed per-harness URI is built from the harness key with `encodeURIComponent`, and the read decodes the matched `harness` variable with `decodeURIComponent` before the lookup, because the SDK's template match does not decode. A variable that fails to decode is treated as an unknown harness. The bundled keys `claude`, `codex`, and `opencode` need no encoding, so their URIs read plainly. See [Assumption 11](#assumptions).
- Both reads serialize with `encodeModelCatalog`, the catalog file's own encoder, so the resource and the file can never differ in shape or flag handling. The per-harness read encodes the single-key object for that harness. See [Existing functionality 4](#existing-functionality).
- The per-harness view throws the SDK's exported `ResourceNotFoundError` with the requested URI for a harness key the snapshot lacks, rather than the run resource's `text/plain` refusal. The run resource's refusal exists to hide run ownership. The catalog has nothing to hide, and SEP-2164 requires a `-32602` error with `data.uri` and forbids empty contents for a missing resource. Sources: https://modelcontextprotocol.io/seps/2164-resource-not-found-error.md, https://modelcontextprotocol.io/specification/2026-07-28/server/resources.md. User answer: "MCP resource-not-found error". See [Assumption 12](#assumptions).
- Forward catalog changes through the handler's `notify` facade, only when the catalog content actually changed, so a refreshing-flag toggle sends no spurious update. Compare a fresh snapshot with the last published one using `modelCatalogsEqual`. Announce `models://catalog`, then each per-harness URI whose records differ or whose key was removed, then call `notify.resourcesChanged()` only when the set of harness keys differs. User answer: "Only changed harnesses, plus list_changed when keys change". Sources: https://ts.sdk.modelcontextprotocol.io/v2/servers/notifications.md, https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/subscriptions.md, https://docs.mcp-use.com/v2/typescript/server/subscriptions.md. See [Assumption 7](#assumptions) and [Assumption 8](#assumptions).
- Advertise `resources: { subscribe: true }` only on modern-era server instances (`ctx.era === 'modern'` in the `createMcpHandler` factory), by passing it as the `capabilities` option of `new McpServer`. The SDK delivers per-resource updates only on 2026-07-28 `subscriptions/listen` streams, and only when that capability is advertised. The legacy stateless fallback has no `resources/subscribe` handler, so advertising it there would invite calls that fail. Sources: https://ts.sdk.modelcontextprotocol.io/v2/api/%40modelcontextprotocol/server/server/createMcpHandler.html, https://ts.sdk.modelcontextprotocol.io/v2/servers/resources.md. See [Assumption 9](#assumptions) and [Assumption 13](#assumptions).
- Start the local forwarder in `McpManager.start` after `listen` resolves, not inside `listen`. `McpManager` is constructed before `ModelCatalogManager`, and `listen` builds the handler synchronously during that construction, so `managers.models` does not exist yet there. By the time `listen` resolves, construction of all managers has finished. See [Assumption 14](#assumptions).
- The far side starts no forwarder, because its catalog never changes during a `RemoteDelegation`'s lifetime.

## Preserved behavior

1. The run resource's content. `harness://runs/{runId}` still returns exactly the `result` action's JSON for a settled run. The regression to guard against is the catalog registration displacing or reshaping the run resource on the same server instance. Pinned by `serves the run resource with exactly the result action JSON for a settled run` in `src/mcp/manager-http.test.ts`.
2. The run resource's ingress rules. A missing or wrong bearer is still refused with `401` and a disallowed origin with `403`. The regression to guard against is a change to `createHandler` that loosens the endpoint's bearer or origin checks for resources. Pinned by `applies the existing bearer and origin rules to the run resource` in `src/mcp/manager-http.test.ts`.
3. The far-side run resource. A remote run's resource is still served from the far host's own record. The regression to guard against is the far-side handler losing its run reader when it gains a catalog reader. Pinned by `serves a remote run resource from the far-side record while the near side holds none` in `src/remote/serve-mcp.test.ts`.
4. Remote model admission. The far host still refuses `unknown-model` and `disabled-model` with `Invalid harness request. Unknown model for harness "claude".` before provisioning. The regression to guard against is the catalog the far side serves and the catalog it admits against becoming two values. Pinned by `checks a delegated model against this host's catalog` in `src/remote/serve-mcp.test.ts`.
5. Hidden but enabled models stay launchable. Only `disabled` records are refused. The regression to guard against is the snapshot accessor or the resource changing what `isKnownModel` admits. Pinned by `excludes disabled models from lookups while hidden enabled models stay launchable` in `src/models/manager.test.ts`.
6. The web sentence stays last. `WEB_STARTUP_SENTENCE` remains the final sentence of `MCP_INSTRUCTIONS`. The regression to guard against is the new discovery line being appended after it. Pinned by `introduces the web tool as the last startup sentence` in `src/mcp/handler-schema.test.ts`.

## Assumptions

1. `createHandler` takes optional readers and registers the run resource only when one is supplied: `src/mcp/handler.ts:58` `export function createHandler(` and `:78` `if (readRun !== undefined) registerRunResource(server, readRun, identity);`.
2. The run resource is registered as a template with no list callback: `src/mcp/handler.ts:38` `new ResourceTemplate(RUN_RESOURCE_TEMPLATE, { list: undefined }),`.
3. Local launch admission checks the manager's in-memory catalog: `src/harness/delegation/local-service.ts:17` `isKnownModel: (harness, model) => managers.models.isKnownModel(harness, model),`.
4. `copyModelCatalog` deep-copies a catalog: `src/models/manager-catalog.ts:3` `export function copyModelCatalog(catalog: ModelCatalog): ModelCatalog {`.
5. A known model is present and not disabled, so a hidden but enabled record is admitted: `src/models/catalog-file.ts:55` `return (catalog[harness] ?? []).some((record) => record.disabled !== true && record.id === id);`.
6. The far side reads its catalog once and admits against it: `src/remote/serve-delegation.ts:91` `const catalog = readCatalog(options.projectDir ?? process.cwd()).catalog;` and `:101` `isKnownModel: (harness, model) => knownModel(catalog, harness, model),`.
7. The manager emits `models` `changed` on a catalog change and also on a refreshing-flag toggle with no catalog change: `src/models/manager.ts:194` `private setRefreshing(value: boolean): void {` and `:201` `messageBus.emit('models', { type: 'changed' });`.
8. The handler `createMcpHandler` returns carries a `notify` facade whose `resourceUpdated(uri)` and `resourcesChanged()` publish to open modern listen streams and are no-ops when none is open: `node_modules/@modelcontextprotocol/server/dist/createMcpHandler-DzlXH0KL.d.mts:188` `resourceUpdated(uri: string): void;` and `:186` `resourcesChanged(): void;`.
9. The factory context names the era the instance serves: `node_modules/@modelcontextprotocol/server/dist/createMcpHandler-DzlXH0KL.d.mts:216` `era: 'legacy' | 'modern';`.
10. `resources/list` merges static resources with every template's `list` results: `node_modules/@modelcontextprotocol/server/dist/mcp-oHn3ureC.mjs:1716` `if (!template.resourceTemplate.listCallback) continue;`.
11. The URI template match returns the raw matched text without percent-decoding: `node_modules/@modelcontextprotocol/server/dist/src-DdvbAHrR.mjs:7488` `match(uri) {`, which assigns `result[cleanName] = … value`.
12. `ResourceNotFoundError` takes the requested URI: `node_modules/@modelcontextprotocol/server/dist/mcp-BCJHyo7l.d.mts:1626` `declare class ResourceNotFoundError extends ProtocolError {` with `constructor(uri: string, message?: string);`.
13. `McpServer` merges a `capabilities` option with the `listChanged` bit that `registerResource` adds: `node_modules/@modelcontextprotocol/server/dist/mcp-oHn3ureC.mjs:1707` `this.server.registerCapabilities({ resources: { listChanged: this.server.getCapabilities().resources?.listChanged ?? true } });` and `:950` `registerCapabilities(capabilities) {`, which merges into the existing set.
14. `McpManager` is constructed before `ModelCatalogManager`: `src/controller/create-managers.ts:69` `managers.mcp = new McpManager(managers, projectDir);` and `:71` `managers.models = new ModelCatalogManager(managers, { projectDir });`.
15. The far-side endpoint receives its run reader from the process table's delegation, which is always attached before a harness spawns: `src/remote/serve-provision.ts:104` `processes.attachDelegation(new RemoteDelegation({` and `src/remote/serve-processes.ts:72` `new FarSideMcp(this.send, frame.id, this.disconnectedAt, this.tokens, this.delegation);`.
16. `src/mcp/manager.ts` has 188 counted lines against the 200-line `max-lines` limit, which skips blank lines and comments: `eslint.config.mjs:62` `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],`.
17. The MCP manager tests build `Managers` fixtures with no `models` entry: `src/mcp/manager.test.ts:22` `function fixtureManagers(): Managers {`.

## Existing functionality

1. The run resource is the precedent for a read-only resource on the same endpoint, with JSON content and the same bearer and origin rules: `src/mcp/handler.ts:35` `function registerRunResource(`.
2. The local MCP manager builds the handler with its readers: `src/mcp/manager.ts:93` `const handler = createHandler(`.
3. The far-side endpoint builds its handler from the far host's delegation: `src/remote/serve-mcp.ts:67` `this.handler = createHandler(`.
4. `encodeModelCatalog` serializes a catalog to the file's JSON shape, writing `disabled` and `hidden` only when true: `src/models/catalog-file.ts:63` `export function encodeModelCatalog(value: ModelCatalog): string {`.
5. `modelCatalogsEqual` compares two catalogs key by key and record by record, and can compare one harness by passing single-key catalogs: `src/models/manager-catalog.ts:10` `export function modelCatalogsEqual(left: ModelCatalog, right: ModelCatalog): boolean {`.
6. `messageBus.on` returns a `Subscription` with `unsubscribe`, as other long-lived listeners use it: `src/plugins/connections-topic.ts:36` `const connections = messageBus.on('connections', 'changed', schedule);`.
7. The run resource's HTTP tests show how to read a resource over the live endpoint: `src/mcp/manager-http.test.ts:639` `it('serves the run resource with exactly the result action JSON for a settled run'`.

## Implementation steps

Land the steps in order. Each leaves the tree green.

1. **Snapshot accessor.** In `src/models/manager.ts`, add a public `snapshot()` method to `ModelCatalogManager` that returns `copyModelCatalog(this.catalog)`. It reads nothing from disk and changes no state. Add the step-1 tests named below. Build: `$janissary/scripts/run.mjs check-diff`.

2. **Catalog resources on both hosts.** Add `src/mcp/catalog-resource.ts`. It owns the URI constant `models://catalog`, the template string `models://catalog/{harness}`, a `CatalogReader` type (a function taking nothing and returning a `ModelCatalog`), and `registerCatalogResources(server, readCatalog)`. That function registers:
   - the static `models://catalog` resource, with requirement 18's title and description and `mimeType: 'application/json'`;
   - a `ResourceTemplate` for `models://catalog/{harness}`, with requirement 19's title and description and the same mime type. Its `list` callback takes a fresh snapshot and returns one entry per key, whose `uri` is the encoded per-harness URI and whose `name` is the raw key.

   Both read callbacks take a fresh snapshot on every read and return one `contents` entry whose text is `encodeModelCatalog` of the snapshot, or of the single-key object for that harness. The per-harness read throws `new ResourceNotFoundError(uri.href)` for a key the snapshot lacks or a variable that fails to decode.

   In `src/mcp/handler.ts`, `createHandler` gains an optional fourth parameter `readCatalog?: CatalogReader`. When it is supplied, the factory constructs the `McpServer` with `capabilities: { resources: { subscribe: true } }` added to its options only when `ctx.era === 'modern'`. It then calls `registerCatalogResources(server, readCatalog)` beside `registerRunResource`. Without a reader, the factory behaves exactly as today. Wire the readers on both hosts:
   - In `src/mcp/manager.ts`, `listen` passes `() => managers.models.snapshot()` as the fourth argument. It is a lazy closure, so nothing is read while managers are still being constructed.
   - In `src/remote/serve-processes-types.ts`, `FarSideDelegation` gains `readCatalog: CatalogReader`.
   - In `src/remote/serve-delegation.ts`, `RemoteDelegation` keeps the catalog it reads at construction in a private field and passes that field both to its `isKnownModel` capability and, through `copyModelCatalog`, to a public `readCatalog` property. The property name doesn't shadow the module's imported `readCatalog` function inside the constructor, because it is only reached through `this`.
   - In `src/remote/serve-mcp.ts`, `FarSideMcp` passes `delegation?.readCatalog` as the fourth argument to `createHandler`.

   Add the step-2 tests named below. Build: `$janissary/scripts/run.mjs check-diff`.

   Example: suppose the override is `{"claude":[{"id":"a"},{"id":"b","disabled":true,"hidden":true}],"codex":[]}`. Then `resources/list` shows `models://catalog`, `models://catalog/claude`, and `models://catalog/codex`. Reading `models://catalog/claude` returns `{"claude":[{"id":"a"},{"id":"b","disabled":true,"hidden":true}]}` (pretty-printed as the file is). Reading `models://catalog/codex` returns `{"codex":[]}`. Reading `models://catalog/gemini` fails with JSON-RPC error `-32602` whose `data.uri` is `models://catalog/gemini`.

3. **Change forwarding on the local host.** Add `src/mcp/catalog-updates.ts` with `forwardCatalogChanges(notify, readCatalog)`. It takes the handler's `ServerNotifier` (exported by `@modelcontextprotocol/server`) and a `CatalogReader`, records the current snapshot as the last published one, and subscribes to `messageBus` channel `models` type `changed`. On each event it takes a fresh snapshot:
   - When `modelCatalogsEqual` reports it equal to the recorded one, it publishes nothing.
   - Otherwise it calls `notify.resourceUpdated('models://catalog')`, then `notify.resourceUpdated` for each encoded per-harness URI whose records differ or whose key was removed, and `notify.resourcesChanged()` when the key sets differ. It then records the new snapshot.

   It returns the bus `Subscription`. In `src/mcp/manager.ts`, `McpManager.start` calls it with `listener.handler.notify` and `() => managers.models.snapshot()` at the point where it stores `listener.handler` on the manager. That is after `listen` resolved and after the disposed and state-save checks, so no early-close path has a forwarder to undo. Keep the returned subscription on a private field. `dispose` unsubscribes it and clears the field beside closing the handler, so the forwarder's lifetime matches the handler's (`ai/guidelines/architecture-principles.md` §6). This adds about five counted lines to the file's current 188, so it stays under the limit with no extraction. Because `start` now reads `managers.models`, update every `McpManager` test fixture in the same step. The `fixtureManagers` helpers in `src/mcp/manager.test.ts` and `src/mcp/manager-port.test.ts` gain a `models` fake whose `snapshot` returns `{}`. The `fixtureManagers(questions, root)` helper in `src/mcp/manager-http.test.ts` already gained a real `ModelCatalogManager` in step 2. The far side starts no forwarder. Add the step-3 tests named below. Build: `$janissary/scripts/run.mjs check-diff`.

4. **Discovery sentence and specs.** In `src/mcp/instructions.ts`, add requirement 17's sentence to `MCP_INSTRUCTIONS` directly after the `A delegated child asks its caller…` sentence and before `WEB_STARTUP_SENTENCE`. In `product/specs/mcp-server.md`, describe both resources after the run resource paragraph. In `product/specs/harness.md`, describe them in the delegated launch model and effort paragraph, which already says each host validates against its own catalog. Cover the shape, the access rule, the unknown-harness error, the far side's catalog being fixed for its remote session, and change notifications. Add the step-4 test named below. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

Step 1, `src/models/manager.test.ts`:
- `returns a catalog snapshot that later mutation cannot change`: mutating the returned value leaves `isKnownModel` and a second `snapshot()` unchanged. Requirement 3 and Preserved behavior 5.
- `reflects a reload and a Delete in the next snapshot`: after a hand edit plus `reload()`, and after `delete`, `snapshot()` carries the new record and `disabled: true, hidden: true`. Requirements 4 and 6.

Step 2, `src/mcp/catalog-resource.test.ts` (new). It drives `createHandler` with a fake executor and a fake reader through its `fetch`, the way `src/mcp/handler-schema.test.ts` drives `createHandler(executor).fetch`:
- `lists the catalog and one entry per harness key`: `resources/list` holds `models://catalog` and `models://catalog/<harness>` named by key, with the advertised titles and descriptions. Requirements 1, 2, 9, 18, and 19.
- `serves the snapshot in the catalog file shape with flags`: the text equals `encodeModelCatalog` of the snapshot, as `application/json`, with disabled and hidden records present. Requirements 3 and 4.
- `serves an empty catalog as an empty object`: a `{}` snapshot reads as `{}` and lists no per-harness entry. Requirement 5.
- `serves one harness as a single-key object and an empty harness as an empty list`: Requirements 8 and 10.
- `refuses an unknown harness with the resource-not-found error`: JSON-RPC `-32602` with `data.uri` and no contents. Requirement 11.
- `lists and reads a harness key that needs percent-encoding`: a key such as `my harness` is listed as `models://catalog/my%20harness` and that URI reads its records.
- `serves the catalog to a shared bearer with no caller identity`: Requirement 12.
- `advertises resource subscriptions only to modern-era instances`: Requirement 14.
- `registers no catalog resource and no new tool without a reader`: the tool list is unchanged and no catalog URI is listed. Requirement 20.

Step 2, `src/mcp/manager-http.test.ts`:
- `applies the existing bearer and origin rules to the catalog resource`: `401` for missing and wrong bearers, `403` for a bad origin, `200` with the scoped bearer. Requirement 13.
- `serves a Delete through the catalog resource and refuses the deleted model at launch`: the fixture writes an override with two `claude` records into `root/.janissary/known-models.json`. After `managers.models.delete('claude', <id>)`, the resource shows that record with `disabled: true` and `hidden: true`, a `harness` launch naming it is refused with `Invalid harness request. Unknown model for harness "claude".`, and a launch naming the other record is admitted. Requirements 6 and 7. This is the test that proves each read takes a fresh snapshot, so the unit tests carry no separate case for it.

For these tests, the `fixtureManagers(questions, root)` helper in `src/mcp/manager-http.test.ts` gains `managers.models = new ModelCatalogManager(managers, { projectDir: root })`, built after the object the same way the helper already builds `managers.openFile`. The local `harness` launch path reads `managers.models.isKnownModel`, and the local resource reads `managers.models.snapshot()`.

Step 2, `src/remote/serve-mcp.test.ts`:
- `serves this host's catalog and admits exactly its enabled ids`: with the fixture catalog, the far-side resource lists `known-model`, and `disabled-model` with its flag. Launching the enabled id is admitted and the disabled one refused. Requirement 7 and Preserved behaviors 3 and 4.

Step 3, `src/mcp/catalog-updates.test.ts` (new), with a fake `ServerNotifier` and `messageBus.emit('models', { type: 'changed' })`:
- `announces the catalog and only the changed harness after a content change`: Requirements 14 and 15.
- `announces nothing for a models event with an unchanged catalog`: a refreshing-flag toggle publishes nothing. Requirement 14.
- `announces a list change only when harness keys change`: Requirement 16.
- `announces a removed harness's URI`: Requirement 15.

Step 3, `src/mcp/manager.test.ts`:
- `stops forwarding catalog changes after dispose`: a `models` event after `dispose()` reaches no notifier. Architecture principle §6. This covers the returned subscription's `unsubscribe` end to end, so `src/mcp/catalog-updates.test.ts` carries no separate unsubscribe case.

Step 4, `src/mcp/handler-schema.test.ts`:
- `names the catalog resource before the web sentence`: `MCP_INSTRUCTIONS` contains requirement 17's sentence and still ends with `WEB_STARTUP_SENTENCE`. Requirement 17 and Preserved behavior 6.

## Out of scope

- Changing the catalog through MCP: refresh, delete, and role edits stay in the CLI and the Models tab. Source: feature text.
- Effort and variant data for any harness. Source: feature text.
- A `models` MCP tool. Claude Code, Codex CLI, and OpenCode all expose built-in tools that list and read MCP resources, so the feature text's condition for a tool, "only add a models tool if a caller genuinely cannot read resources", is not met. Source: user answer, scope extras, and https://code.claude.com/docs/en/mcp, https://github.com/openai/codex/pull/5239, https://opencode.ai/docs/mcp-servers.md.
- Re-reading the far host's catalog during a remote session. The far side's resources serve the value its admission already uses, which is read once per remote session; changing that read would change admission too.
- Change notifications for 2025-era (legacy) clients. The SDK serves them statelessly and cannot deliver a per-resource update; they re-read the resource.
- Watching `.janissary/known-models.json` for hand edits. The catalog is still re-read only at the points `product/specs/models-tab.md` lists, and the resource reflects the in-memory value admission uses.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must report lint, typecheck, and the related tests as passing.

Then, in a scratch instance, open a Claude harness tab with MCP enabled and ask it to list MCP resources and read `models://catalog` from the `janissary` server. Expected: the listing shows `models://catalog` and one `models://catalog/<harness>` entry per harness, and the read returns the catalog JSON matching `.janissary/known-models.json` (or the bundled catalog). Delete one model in the Models tab, read `models://catalog/claude` again, and confirm that record now carries `"disabled": true` and `"hidden": true`. Then ask the harness to launch a delegated `claude` child with that model and confirm it is refused with `Invalid harness request. Unknown model for harness "claude".` Read `models://catalog/gemini` and confirm a resource-not-found error. A catalog that does not change after the Delete, or a launch that is admitted, is a failure.
