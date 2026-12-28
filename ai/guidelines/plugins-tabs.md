# Tab plugin rules

These binding rules apply to Janissary's bundled persistent tab views, the opener and command contributions that create them, and their published host integrations. Follow the [plugin architecture rules](plugins.md) for other extension-point designs. Use the [tab plugin reference](../../documentation/developer-documentation/tab-plugins.md) for examples and API details, and the [tab plugin spec](../../product/specs/tab-plugins.md) for observable behavior.

## Directory and module shape

| File | Contents |
| --- | --- |
| `src/plugins/<id>/manifest.ts` | Pure declaration data |
| `src/plugins/<id>/shared.ts` | Payload and intent types, schema constants, hand-written guards. Forbid every import, including type imports. |
| `src/plugins/<id>/activate.ts` | Server `activate()`, with helpers beside it |
| `web/src/plugins/<id>/index.tsx` | Default component export and named `isPayload` export. Keep client components and hooks in the same plugin directory. |

Add the manifest to `src/plugins/catalog.ts` and literal dynamic imports to `src/plugins/loaders.ts` and `web/src/plugins/registry.tsx`. Forbid filesystem discovery, `import.meta.glob`, generated paths, a second client manifest, and fixture entries in production catalogs or loader maps. Follow the [direct-import rule](imports-and-barrel-files.md).

The client runs the shared guards through `@shared/plugins/<id>/shared`. Keep that module import-free so server behavior and NodeNext resolution stay outside the browser graph.

## Declaration

Use `TabPluginDeclaration` in the [server API](../../src/plugins/api/index.ts) and its [field reference](../../documentation/developer-documentation/tab-plugins.md#declaration-reference). Keep `id` stable across catalog, loader, configuration, wire, and diagnostics. Use SemVer for the plugin's `version`, the integer host `apiVersion`, a positive integer `payloadSchemaVersion`, and a `tabLabelPrefix` for the unique labels the host allocates. Declare lowercase dot-prefixed extension claims with a MIME string or `undefined` for an externally handled format. Use `editGesture: 'open external'` for that file-navigator gesture. Declare case-insensitive first-token command claims and only the server capabilities used. Keep predicates and side effects out of declarations.

Core routes resolve first. A built-in reserves a command token if it answers to the bare name, and the [reserved non-command names](../../src/commands/reserved.ts) are also unavailable. Keep the first accepted owner and refuse duplicate extension and command claims during discovery. Record a refused claim without throwing. A refused plugin contributes nothing and starts disabled with its recorded reason. Use the existing opener registry for a core command to delegate a resolved file, as `play` does through `playable`, without claiming the command token. See [Discovery and activation](../../product/specs/tab-plugins.md#discovery-and-activation).

## Server contract

Return `TabPluginActivation` from `activate()` with `isPayload`, `opener.inline`, `opener.external`, `intent`, and any handlers the declaration requires. Supply `command` for a command claim. It receives everything after the first token. Optional `dispose` must be idempotent. Pass the narrow `TabPluginServerCapabilities` object to each opener, command, intent, and notification call. Each may use only declared capabilities. The [capability name registry](../../src/plugins/api/capabilities.ts) checks completeness against the union. See the [server capability reference](../../documentation/developer-documentation/tab-plugins.md#server-activation) for signatures, including the live-recording helper.

- `openOrFocusTab` checks the stable instance key synchronously. Focus a matching tab without running the factory or registering duplicate file references. Otherwise create the tab using the factory. Only the factory may call `resources.registerFile(path)`. Return a nonempty `title` and a JSON-compatible `payload` accepted by the activation guard. The host releases all owned references when the tab closes.
- `updateTab` replaces the payload and optionally the title of a tab the plugin owns. An absent tab is a no-op. Preserve label, position, group, focus, instance key, schema version, and served files. The update cannot register files or change identity. A payload that fails the plugin guard or the JSON check disables the plugin, as does a supplied empty title.
- `openClaimedFiles` uses the ordinary `open` pipeline pinned to the calling plugin's opener. Preserve path resolution, wildcard expansion, sorted sequential processing, the ten-file limit, and missing-file errors. Refuse targets owned by another opener. The host queues this work after the guarded call returns.

`note(text)` writes to the originating transcript if it is still open. `configuredViewer()` reads `externalViewers[pluginId]`. `openExternally(path, application?)` uses the detached OS opener.

Resolve by first matching extension or command token with core entries first. Await each user-initiated invocation. Separate user invocations may overlap. An opener or command that returns nothing can complete without opening a tab or failing. An intent sends its result to the waiting client. Return a JSON-compatible value and use `null` for no result. Returning `undefined` from an intent disables the plugin.

Use `rejectRequest(reason)` for bad caller input such as a malformed payload, unknown intent, or missing argument. Openers and commands report it in the originating transcript, intents return an ordinary RPC error, and the plugin stays active. Reserve `reportFailure(reason)` for a broken plugin contract. It throws across the guarded boundary and disables the plugin. See [Failure boundary](#failure-boundary).

## Client contract

The entry component accepts `{ payload, capabilities }`. Make `isPayload` a type predicate so the registry infers the type and passes a narrowed value without a cast. In the registry, create one `React.lazy` type per entry at module scope, outside renders. The host validates the schema and uses the entry guard before rendering. Use the [published client API](../../web/src/plugins/api.ts) and [client capability reference](../../documentation/developer-documentation/tab-plugins.md#client-entry-and-capabilities) for actions and shared helpers.

Hidden tabs stay mounted. Gate global listeners on `active`, which identifies a visible pane tab or selected sidebar entry. Never infer activity from host DOM. Keep `JanusClient` out of the object passed to plugins and forbid concrete client plugins from importing raw sockets or host UI internals. The client may keep playback, scroll, and overlay state locally. Follow [server ownership](architecture-principles.md) §1 for tab state.

Opt into the core queue with both `queueLine` and `nextQueuedLine`. Use the published `CommandQueue` or `useCommandQueue` instead of a plugin-owned FIFO. The plugin supplies routing, transport adapters, and busy/idle signals. Queue support requires neither a terminal nor a command bar. `hostsCommandBar` is independent, and the core popup requires both features to edit rows. See the [command queue spec](../../product/specs/command-queue.md).

## Wire and validation

Use the [shared wire contract](architecture-principles.md) §7. A plugin tab exposes `{ id, schemaVersion, payload }`. Keep instance keys, source labels, and owned file-reference IDs server-only.

| RPC | Generic ingress | Server dispatch |
| --- | --- | --- |
| `pluginIntent` with `{ tab, intent, payload }` | Validate tab, intent, and presence of payload. | Resolve identity and schema from the server tab. The plugin validates the incoming intent payload and authoritative tab payload. |
| `pluginFailed` with `{ tab, reason }` | Validate both strings. | Resolve the owning plugin from the server tab. |

Keep plugin ID and schema version out of the `pluginIntent` request. The server's tab record supplies both. Malformed envelopes return an RPC error and leave the plugin active. Shared guards must reject arrays and `null` where an object is required, and validate every required field.

## Docking

Use the built-in dock mechanism for either sidebar. The host owns the frame and dock-cycle control in the sidebar and centre. Render no plugin chrome. Keep a docked tab mounted only in its sidebar, even when that sidebar's selection changes. There `active` means the selected sidebar entry. A tab displaces an occupant only when both belong to the same plugin. Tabs from different plugins can share a sidebar.

## Host notifications

Name each topic in `notifications` and supply `notify` on activation. A declaration with topics but no handler disables the plugin at activation. A topic is a named, coalesced signal carrying a slice the host already computes. Forbid raw state broadcasts as topics. The [topic reference](../../documentation/developer-documentation/tab-plugins.md#being-told-when-host-state-changes) lists current topics, slices, and actions.

Deliver only to already active plugins that own an open tab. Supply the topic, data, and that plugin's own open instance keys. Fan out concurrently with no order guarantee. Ignore the return value so a notification cannot alter the host outcome. Use `updateTab` to change a view. There is no originating transcript, so `note` writes nowhere and a rejection has no notification caller. A throw or timeout disables that plugin alone. The host owns and releases the single subscription. Plugins hold no subscription handle to revoke.

Most topic actions return nothing. Some return an immediate domain result. When the answer arrives in a later notification, mint a collision-resistant request ID with `randomUUID()`, store it and its follow-up together in the tab payload, and act on the echoed ID. Reissue a request whose answer never arrives. Await the queued write in `models/delete` and the settings write in `commands/set` before forwarding either refusal to `rejectRequest`.

## Lazy lifecycle and budgets

Activate server code on demand, for example when the host dispatches a claimed opener, command, or action, or reattaches a plugin-owned session. Load the client chunk only when a matching tab exists. Startup discovery, `plugins`, completion, state broadcasts, and topic delivery activate nothing. Concurrent first calls share one activation promise. Record activation duration. Dispose any activation result that arrives after timeout and never enable it. Shutdown disposal is idempotent with no order guarantee between plugins.

| Work | Budget |
| --- | --- |
| Server activation | 1000 ms |
| Host notification | 1000 ms |
| Host state announcement | 1000 ms |
| Server opener, command, or intent | 5000 ms of plugin work |
| Client chunk import and first mount | 5000 ms combined |

A handler's budget covers its own work. The host runs `openClaimedFiles` after the handler returns, so even a ten-file wildcard open is outside that budget. Core ACP provider latency is also exempt. See the [spec](../../product/specs/tab-plugins.md#discovery-and-activation) for host-side waits.

## Failure boundary

| Event | Outcome |
| --- | --- |
| API mismatch, unknown capability, refused claim, missing or rejected loader, activation timeout or other activation error | Disable the plugin for the process. |
| Invalid produced payload or intent result, guarded handler error or timeout | Disable the plugin for the process. |
| Unknown client ID, schema mismatch, chunk failure or timeout, invalid client payload, render exception | Disable the plugin for the process. |
| Bad request or ordinary domain failure such as an undecodable video | Keep the plugin active. |

Format the line exactly as `Tab plugin "<id>" disabled: <reason>.` Flatten the reason to one line without a stack, trim terminal punctuation, and add exactly one period. Append it to the originating transcript if still open. Independently append it to the notifications feed if already open. Create neither tab for the report.

Close every tab the disabled plugin owns, release served files, and dispose activation once. Later attempts report the recorded reason. Forbid further imports or calls to the disabled plugin until restart. Other plugins and core continue.

Treat bundled plugins as trusted code. Follow [Plugin architecture guidance](plugins.md) §8 for the security boundary, including authenticated `/open/` file registration and the prohibition on new ports, routes, sockets, or authentication bypasses.

## Import boundaries and versioning

Use the published server and client APIs and only the exceptions in the ESLint boundaries for [server plugins](../../eslint.server-plugin-boundaries.mjs) and [client plugins](../../eslint.plugin-boundaries.mjs). Concrete plugins may import their own modules. Runtime shared imports in concrete clients are limited to the configured exceptions and import-free shared contracts. Core reaches concrete `activate.js` and client `index` entries only through their dynamic loader maps.

The client plugin host consists of the files directly under `web/src/plugins/`. Those files are reachable from the entry bundle, so import plugin shared contracts there only as types. Keep the registry's type check against the server catalog so a missing entry is a compile error. Use literal schema versions and test them against the shared constants to avoid eager runtime imports. After changing `web/src/plugins/registry.tsx`, rebuild and confirm each plugin's modules stay in a separate chunk.

`TAB_PLUGIN_API_VERSION` is one integer. Keep it for additive optional fields, capabilities, and hooks. Increment it for removal, rename, type tightening, changed payload meaning, or observable ordering changes. Follow [Plugin architecture guidance](plugins.md) §4 for migrations and the [API changelog](../../documentation/developer-documentation/tab-plugins.md#api-changelog) for removed members and replacements. In v3, use the plugin's own sibling intent, such as `intent('sibling', null)`, in place of the removed `launchShellHere()` shim. The `useAcpResponse` hook, `TabView.acpResponse` projection, and response panel with Reset ACP were also removed.

Keep frozen `fixture-v1` and `fixture-v2` implementations outside production catalogs and loader maps. Host tests refuse explicit v1 and v2 declarations and exercise the same representative round trip when declared at v3.

## Adding a plugin checklist

1. Check the pure manifest, unique claims, catalog and literal loaders, import-free shared contract, and schema guards.
2. Check the server activation supplies every declared handler and uses only declared capabilities. Verify that the client exposes its component and guard and uses only published client capabilities.
3. Update the product spec and, for an API change, the reference changelog.
4. Run the [server, client, and compatibility checks](testing-practices.md#extension-points-and-tab-plugins).

## Core ACP

ACP is a core tab service. Keep session, tool loop, record, and lifecycle handling in core. Opt in on the plugin's own tab with `startAcp`, `promptAcp` or `promptAcpResult`, and `resetAcp`. The host-owned connection tab shows live activity and final answers. The plugin receives completed replies through the prompt capabilities or `onBackgroundReply`. Use `openAcpTranscript()` for a point-in-time transcript. The host renders pending questions for a selected, active docked plugin tab without a plugin response surface or hook.
