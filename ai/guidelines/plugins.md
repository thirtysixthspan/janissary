# Plugin architecture guidance

A plugin contributes through a published host contract and loads and disposes at runtime. Keep core independent of concrete plugin behavior at build time. Each extension point defines its own API shape, manifest schema, and loader under these rules. See the concrete references for [tab plugins](plugins-tabs.md) and [editor plugins](../../documentation/developer-documentation/editor-plugins.md).

## 1. The host owns the contract; plugins never reach past it

The host constructs a capability object that exposes only what the extension point promises. Core depends on the interface and plugins use that object for host access. Forbid passing `Managers`, the controller, a tab session, the WebSocket, or equivalents. Treat a new capability as an API change under §4. For example, `OpenContext` in `src/openers/types.ts` exposes specific tab-opening and file-registration actions without exposing the tab manager.

## 2. Registry in, conditionals out

Use a registry for each extension point. Adding a plugin adds a registry entry and requires no dispatcher edit. State the resolution strategy in the extension point's own module. Choose first match, all in order, or arbitration. For examples, the openers registry picks one opener by declared claim and the command registry walks ordered `match(command)` predicates. Declare the ordering rule under §5. Use one resolution and execution path for each contribution and remove dead paths and migration scaffolding in the same change.

## 3. Declare statically, activate lazily

Put every input to the host's load decision in static data, including identity, API version, contributions, triggers, and requested capabilities. Discovery reads declarations only. Menus, completion, routing, and diagnostics can use those declarations without executing plugin code. Keep broken plugins discoverable with their failure reason. Put work requiring host state behind activation.

## 4. Version the contract, not just the package

Version the host's public plugin API separately from plugin packages and the host release. The plugin package follows SemVer. The API version determines whether a plugin can load. Evolve the contract additively by default. For a SemVer contract, bump the minor version for optional fields, hooks, and capabilities. Removal, rename, type tightening, changed payload meaning, observable ordering changes, and broken frozen fixtures require a major bump. Give any payload crossing the boundary its own schema version if it can outlive a call, including payloads persisted in the state directory or replayed later. For an integer contract, follow its specific version rule.

Ship a replacement first. Keep the old path working in a named compatibility shim. Warn once per process at the point of use, with the replacement and removal version. Announce those details at deprecation, keep the old path for at least two minor releases, and publish a migration note on removal.

## 5. Choose the extension mechanism deliberately

| Mechanism | Behavior |
| --- | --- |
| Provider | Host picks one answer |
| Pipeline hook | Each handler transforms the previous output |
| Notification | Fan out without ordering or control over the outcome |
| Command or contribution | Add a user-facing entry point without changing an existing flow |

Document resolution, ordering, and what a handler returning nothing means in the extension point's own module. State per hook whether handlers are awaited sequentially or run concurrently. Await sequentially for shared transformations and use concurrency for independent notifications. Prefer `pre`, `normal`, and `post` bands with registration order breaking ties. Reject numeric plugin priorities. When one plugin needs another, declare the dependency by name, topologically sort at load, and fail clearly on cycles.

## 6. Load on demand, and pay nothing until then

Dynamically import server code on a declared trigger. Keep the cost of an unused plugin close to zero and rely on Node’s module cache without adding a second cache. Run activation exactly once and time it at the host. Forbid every module-level side effect, including connections, file reads, and timers. Perform those effects during activation so the host can guard and undo them. Choose the narrowest trigger that works. Justify startup or every-session triggers and explain an always-on trigger in a comment.

Put client code in its own dynamic `React.lazy` chunk. Use `Suspense` for loading and a view-level error boundary that reports import or render failures in that view. Forbid a static import path from the entry bundle into a concrete plugin, including through shared modules.

## 7. Contain failure to the plugin that caused it

Guard load, activation, and every call across the boundary individually in either direction. A throw, rejected promise, version mismatch, or exceeded deadline is a failure. Record why and disable only the responsible plugin so the host can start even when every plugin is broken. Surface the plugin name, reason, and available next action in the transcript, notifications, connections panel, or another visible host surface.

## 8. Plugin code runs at host trust unless you isolate the process

Document the trust model. In-process plugins, including bundled and deliberately installed ones, run with the host process's full authority. Guarded calls and narrow capabilities contain mistakes. They provide no sandbox, and neither does Node's `vm`. For untrusted third-party code, use an isolated process over RPC or an isolate without host bindings.

Apply the [local-first boundary](architecture-principles.md) §9, including ingress tests and the file allowlist. Register served files through the host opener facility. Plugins may add no ports, unauthenticated routes, unregistered served paths, or connections that bypass the guard.

## 9. Budget performance, and measure it

Set numeric activation and per-call budgets in the extension point's documentation before implementation. Record and expose per-plugin activation timings, and time guarded calls. Justify per-keystroke or per-chunk calls and set tighter budgets for them than for user-initiated calls. Pass the smallest state slice the plugin needs. Keep plugin contracts independent of whole-view broadcasts so the host can move toward [targeted synchronization](architecture-principles.md) §8.

## 10. Integration points, server and client

Use the core command and opener registries, session resource ownership, lifecycle, and wire rules in [Architecture principles](architecture-principles.md) §§2, 5–7. Put long-lived host subsystems in `Managers` and give them a `dispose`.

Mount React surfaces through existing view layers. Render server-provided state and emit intents. Follow [server-owned application state](architecture-principles.md) §1, including transcript and tab state. Expose cross-boundary shapes through `src/protocol.ts`. Use the existing wire protocol for all communication. Forbid plugin-specific sockets, transports, and side channels.

## 11. Make compatibility testable, not aspirational

Follow [Testing practices](testing-practices.md#extension-points-and-tab-plugins) for compatibility fixtures and failure coverage.

## 12. Document the contract as carefully as you design it

| Audience | Required content |
| --- | --- |
| Plugin authors | Purpose, exact contract and capabilities, dispatch semantics (§5), activation triggers, failures, budgets, minimum API version. Lead with the smallest runnable example, then a more advanced one. Generate reference details from types where possible. |
| Users | Behavior, requested capabilities, configuration, and compatible host versions. |
| Maintainers | Changelog with SemVer impact, deprecation and migration notes, and removal schedule. |

Finish each extension point with its own reference and a `product/specs/` entry describing its behavior. Verify that the smallest example runs. Document deprecations when announced and follow the [same-change documentation rule](architecture-principles.md) §10.

## Checklists

- **New extension point:** Verify the capability object (§1), dispatch rules (§§2 and 5), activation and budgets (§§3, 6 and 9), tests (§11), reference, and spec (§12).
- **New plugin:** Verify complete and accurate static declarations, no module-level effects, lazy activation within budget, owner-managed disposal, shared wire types, visible failures, and the [file-size rule](code-guidelines.md#file-size). Run `$janissary/scripts/run.mjs check-diff`.
- **API change:** Classify it under §4, run frozen fixtures, and update the changelog and migration notes (§12).
