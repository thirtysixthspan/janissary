# Serve and admit against the local catalog copy on the far host

**Complexity: 4/10** — ~40 added lines across 4 files, 4 requirements, 6 scenarios (p=4.94)

Source plan: `./product/plans/complete/add-roles-as-mcp-resoource.md`. Depends on: `add-roles-as-mcp-resoource-6-relayed-roles-far-side.md`, `add-roles-as-mcp-resoource-7-catalog-wire-and-opening-frame.md`.

## Goal

Stop the far host reading any model catalog of its own. `RemoteDelegation` is built over a required copy of the local Janissary's catalog instead of its project directory, `provisionRemoteWorkspace` receives the provision frame's catalog and exposes its delegation on the provisioned workspace, a `models-catalog` frame applies through `updateCatalog`, and the far endpoint publishes the same catalog change notifications the local endpoint publishes when that copy changes. The local side already sends the catalog on every provision (`add-roles-as-mcp-resoource-7-catalog-wire-and-opening-frame.md`); sending it again on change and on ready is `add-roles-as-mcp-resoource-9-local-catalog-push-and-notice.md`.

## Requirements

1. The far host reads no model catalog of its own: neither the bundled `known-models.json` nor the far project's `.janissary/known-models.json` decides anything, because `RemoteDelegation` starts from a required `catalog` option copied from the received catalog, and far-side `models://catalog`, `models://catalog/{harness}` and delegated-launch admission all check that copy (source requirement 18).
2. `provisionRemoteWorkspace` takes the provision frame's catalog as a new optional last parameter defaulting to `{}` (a provision without a catalog therefore refuses every named model, while the local side always sends one), builds the delegation over it, and `ProvisionedWorkspace` exposes that delegation; `RemoteServer` passes `frame.catalog` on its existing provision call (source requirements 18 and 19, far half).
3. A `models-catalog` frame applies to the provisioned run host through `delegation.updateCatalog(frame.catalog)` when a workspace is provisioned, and is dropped without refusing when it arrives before provisioning has finished; a frame relayed after an accepted attach reaches the parked peer's run host the same way, because `relayPeer` pipes frames through unchanged (source requirements 19a and 20, receiving half).
4. When the far copy changes through `updateCatalog`, the far endpoint publishes the same change notifications the local endpoint publishes for a local change, by reusing `forwardCatalogChanges` unchanged over the handler's notifier and the delegation's catalog reader: `notifications/resources/updated` for `models://catalog`, then for each harness URI whose records changed or whose key appeared or disappeared, and `notifications/resources/list_changed` when the harness key set changed; an equal copy publishes nothing, and only modern-era clients with an open subscription stream receive them, as on the local endpoint (source requirement 21).

## Design decisions

- In `src/remote/serve-delegation.ts`, replace the `projectDir` option (and its comment) in `RemoteDelegationOptions` with a required `catalog: ModelCatalog`, start the private `catalog` field as `copyModelCatalog(options.catalog)` instead of reading `readCatalog(projectDir)`, and drop the field's `readonly` modifier at line 88 so `updateCatalog` can store a fresh copy. The `readCatalog` reader at line 85 already returns `copyModelCatalog(this.catalog)`, and `isKnownModel` at line 105 already reads the same field, so resources and admission move together with no other change in the class. Remove the now-unused `readCatalog` import from `../models/catalog-file.js`, keeping `knownModel` and the `ModelCatalog` type.
- Add `updateCatalog(next: ModelCatalog)` to `RemoteDelegation`: it stores `copyModelCatalog(next)` and emits `messageBus.emit('models', { type: 'changed' })` in the far process, the same event shape `ModelCatalogManager` emits locally. The emit is unconditional; the forwarder below is the guard that publishes nothing for an equal snapshot, so a duplicate ready-send at the ninth subplan stays notification-silent.
- In `src/remote/serve-provision.ts`, add the optional last `catalog` parameter (default `{}`) to `provisionRemoteWorkspace`, build the delegation into a local constant over that catalog, pass the constant to `processes.attachDelegation(...)` at line 104, and add it to the `context.provisioned({...})` workspace object as `delegation`. `ProvisionedWorkspace` gains `delegation: RemoteDelegation`. Existing test callers passing four to six arguments keep compiling because the parameter is optional and last.
- In `src/remote/serve.ts` (197 counted lines), pass `frame.catalog` as the seventh argument on the existing provision call line inside `provision(...)`, and replace the interim drop case from `add-roles-as-mcp-resoource-7-catalog-wire-and-opening-frame.md` with `case 'models-catalog': { this.provisioned?.delegation.updateCatalog(frame.catalog); return; }`, edited in place so the file stays at 198 counted lines. A frame arriving before provisioning finishes finds `this.provisioned` undefined and is dropped by the optional chain, never queued: the local push holds its change sends until the session is ready and the ninth subplan's ready-send always follows, so a dropped frame never leaves the far copy behind once the session is ready [Assumption 5]. `relayPeer` in `src/remote/serve-detach.ts` and `RemoteServer.attach` stay unchanged.
- In `FarSideMcp` (`src/remote/serve-mcp.ts`), start `forwardCatalogChanges(this.handler.notify, delegation.readCatalog)` in the constructor when a delegation was given, keep the returned `Subscription` in a private field, and unsubscribe it in `dispose()` before the handler closes, clearing the field so a repeated `dispose()` is harmless. Lifetime matches the handler's, which `RemoteProcesses.killAll` already disposes through `this.mcp?.dispose()` at `src/remote/serve-processes.ts:161` (architecture principle 6: every acquire paired with its release in the same change). The count grows by roughly 10 lines over the sixth subplan's total, staying under the limit. The handler mock in `serve-mcp.test.ts` must return a `notify` object with `resourceUpdated` and `resourcesChanged` spies from this subplan on, because the real constructor now reads `this.handler.notify` whenever a delegation is present.
- Constructor consumers are migrated in this same subplan, because the option is required: the only production construction is `serve-provision.ts` above, and the only test constructions are the fixtures in `serve-mcp.test.ts` and `serve-processes.test.ts` named under Tests. No production caller remains on `projectDir` after this step, so no additive transition is needed.

## Preserved behavior

1. None found. The far-side run resource and the relay grace window are preserved in `add-roles-as-mcp-resoource-6-relayed-roles-far-side.md`, where `FarSideMcp` gains its fifth argument; this subplan changes what catalog the delegation serves and admits against (itself source requirement 18), and the relayed-attach ordering interaction with a local `models-catalog` send is preserved in `add-roles-as-mcp-resoource-9-local-catalog-push-and-notice.md`.

## Assumptions

1. The far side reads its own catalog file once when `RemoteDelegation` is built: `src/remote/serve-delegation.ts:95` `this.catalog = copyModelCatalog(readCatalog(options.projectDir ?? process.cwd()).catalog);`, and admits against it at `src/remote/serve-delegation.ts:105` `isKnownModel: (harness, model) => knownModel(this.catalog, harness, model),`.
2. The delegation's catalog field is read-only today and its reader already copies it: `src/remote/serve-delegation.ts:88` `private readonly catalog: ModelCatalog;` and `src/remote/serve-delegation.ts:85` `readonly readCatalog: CatalogReader = () => copyModelCatalog(this.catalog);`.
3. `FarSideMcp` is built lazily on the first MCP spawn with the attached delegation and disposed only by `killAll`: `src/remote/serve-processes.ts:71` `const endpoint = this.mcp ??= new FarSideMcp(this.send, frame.id, this.disconnectedAt, this.tokens, this.delegation);` and `src/remote/serve-processes.ts:161` `this.mcp?.dispose();`.
4. `forwardCatalogChanges` listens for `models` `changed`, compares snapshots and publishes nothing for an equal one: `src/mcp/catalog-updates.ts:15` `export function forwardCatalogChanges(notify: ServerNotifier, readCatalog: CatalogReader): Subscription {` and `src/mcp/catalog-updates.ts:19` `if (modelCatalogsEqual(previous, current)) return;`.
5. A server that has provisioned never relays or applies an `attach`, and `this.provisioned` is set only through the provisioned callback after cloning: `src/remote/serve.ts:159` `const root = this.provisioned ? undefined : this.lookupRoot(frame.origin);`, with the callback assigning `this.provisioned = workspace` in `provision(...)`.
6. The `serve.test.ts` provision wrapper forwards only six parameters today: `src/remote/serve.test.ts:108` `provisionRemoteWorkspace: (` with `cloned?: ProvisionArgs[4], depth?: ProvisionArgs[5],` on the following lines, so without an edit it would silently drop the new seventh catalog argument in every `RemoteServer`-driven test.

## Existing functionality

1. `forwardCatalogChanges`, reused unchanged on the far side exactly as the local manager starts it after bind at `src/mcp/manager.ts:214` `this.catalogSubscription = forwardCatalogChanges(listener.handler.notify, listener.readCatalog);`.
2. `copyModelCatalog` and `modelCatalogsEqual`: `src/models/manager-catalog.ts:3` `export function copyModelCatalog(` and `src/models/manager-catalog.ts:10` `export function modelCatalogsEqual(`. The forwarder already guards equal snapshots.
3. `BUNDLED_MODEL_CATALOG`, the decoded bundled catalog test fixtures pass where today's admissions must be preserved: `src/models/catalog-file.ts:61` `export const BUNDLED_MODEL_CATALOG: ModelCatalog = bundledCatalog;`.
4. `messageBus.on` returning a `Subscription` with `unsubscribe`, the lifecycle shape the forwarder field follows: `src/bus.ts:10` `export type Subscription = { unsubscribe: () => void };`, with `emit` the same module's method `updateCatalog` calls.

## Implementation steps

1. Constructor migration, landed together so every checkpoint compiles and passes: make the `catalog` option required and drop `projectDir` in `serve-delegation.ts` (store the copy, remove `readonly`, add `updateCatalog` with its bus emit, remove the unused `readCatalog` import); add the optional catalog parameter and `ProvisionedWorkspace.delegation` in `serve-provision.ts`; pass `frame.catalog` and apply `models-catalog` in `serve.ts` as designed; and migrate every `RemoteDelegation` construction in tests in the same step, because the required option breaks them otherwise: the `serve-mcp.test.ts` fixture passes `catalog ?? BUNDLED_MODEL_CATALOG` instead of writing a far override file from its parameter and passing `projectDir`, the `serve-processes.test.ts` fixture passes `catalog: BUNDLED_MODEL_CATALOG`, and the `serve.test.ts` provision mock wrapper gains and forwards the seventh catalog parameter (`catalog?: ProvisionArgs[6]`). Existing cases keep their expectations at this checkpoint because the passed catalog carries the same ids their override files wrote. Build: `$janissary/scripts/run.mjs check-diff`.
2. Far endpoint notifications: start and dispose the forwarder in `FarSideMcp` as designed, and in the same step make the `serve-mcp.test.ts` handler mock return `notify` spies, because the constructor now reads `handler.notify` whenever a delegation is present. Build: `$janissary/scripts/run.mjs check-diff`.
3. Update and add the test cases below: rename and rewrite the two own-catalog cases in `serve-mcp.test.ts`, and add the publish, apply, relayed-apply and provision-catalog cases in `serve-mcp.test.ts`, `serve.test.ts` and `serve-provision.test.ts`. Build: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **Far-side catalog subscription notifications.** When the far copy changes, a modern far-side client with an open `subscriptions/listen` stream receives `notifications/resources/updated` for `models://catalog` first, then for each harness URI whose records changed or whose key appeared or disappeared, plus `notifications/resources/list_changed` when the harness key set changed; an equal copy sends nothing, and legacy clients receive nothing, exactly as on the local endpoint. Janissary renders nothing for these. Source: requirement 4.

## Tests

In `src/remote/serve-mcp.test.ts`, with the fixture passing its catalog into the delegation and the handler mock returning `notify` spies:

- `checks a delegated model against the provisioned local catalog` (updated from `checks a delegated model against this host's catalog` at line 1336): the fixture's catalog is passed to the delegation, a far override file with other ids is written under the fixture root and ignored, and only the passed copy decides admission.
- `serves the provisioned catalog and follows updateCatalog` (updated from `serves this host's catalog and admits exactly its enabled ids` at line 1363): writing a far override changes nothing, while `delegation.updateCatalog(...)` changes both the `models://catalog` resources and admission together.
- `publishes far catalog changes and nothing for an equal copy`: after `updateCatalog` with changed records, the mock's `notify.resourceUpdated` receives `models://catalog` and the changed harness URIs and `resourcesChanged` fires when keys change; an equal copy calls neither spy; after `killAll` disposes the endpoint, a further `updateCatalog` calls neither spy.

In `src/remote/serve.test.ts`, through the forwarded seventh mock parameter:

- `applies a models-catalog frame to the provisioned run host and ignores one before provisioning`: a frame sent before provisioning finishes leaves the run host on its provision catalog, and the same frame after provisioning changes what admission accepts.
- `applies a models-catalog relayed after an accepted attach to the parked peer's run host`: through the existing relay fixture, a frame written after the peer's `attach-result` reaches the parked server's run host and changes its catalog.

In `src/remote/serve-provision.test.ts`:

- `builds the run host over the provision frame's catalog`: passing a catalog argument provisions a workspace whose captured `delegation.readCatalog()` equals it, and a far override file that differs is ignored; calls without the argument keep their current behavior on the empty default.

Existing calls in `serve-provision.test.ts` that pass four to six arguments keep compiling unchanged because the new parameter is optional and last.

## Out of scope

- Sending `models-catalog` on local catalog changes and on every ready session, and the `Model catalog sent to <host>.` feed line: `add-roles-as-mcp-resoource-9-local-catalog-push-and-notice.md`. Until it lands, the far copy changes only at provision and through test-sent frames.
- Holding a `models-catalog` frame that arrives before provisioning finishes: it is dropped by design, and the ninth subplan's unconditional ready-send replaces it.
- Any change to `relayPeer`, the parked peer's pre-attach limit, or the `attach` frame: excluded by the source plan and unchanged here.
- Spec and help wording for the far host's copy and its notifications: `add-roles-as-mcp-resoource-10-discovery-specs-and-help.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must report lint, typecheck and the related tests passing, including the migrated fixtures.

Then, in a scratch remote session, put a `.janissary/known-models.json` on the far host that differs from the local catalog and ask the remote harness to read `models://catalog`: the read matches the local catalog sent on provision, not the far file, and a delegated launch naming a model the local catalog disables is refused while one it enables is admitted. Edit the far override mid-session and read again: nothing changes. A far read or admission decided by the far host's own file at any point is a failure.
