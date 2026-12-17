# Register serve and the dockable servers tab

**Complexity: 6/10** — ~128 added lines, 8 requirements and 17 test scenarios (p=5.90)

## Goal

Register the local `serve` executor and a stand-alone dockable servers list so a user can start a directory and inspect the current servers from the normal command bar.

Canonical source: `product/plans/complete/serve-command.md`.

Dependencies: `serve-command-6-expose-directory-server-capabilities.md`, `serve-command-7-execute-local-serve.md`.

## Requirements

1. The normal command registry dispatches `serve` to the local executor, which replies in the issuing tab with the returned URL. Source requirement 1, “The command should return a URL,” and 45, “Set A as proposed.”
2. Bare `servers` opens a centred list. Source requirement 46, “The `servers` command should open the servers tab.”
3. Repeating `servers` focuses the existing instance. Source requirement 46, “Mirror sessions exactly.”
4. Bare `servers` returns a docked instance to the centre. Source UI design 3, “a bare `servers` on a docked list returns it to the centre.”
5. `servers left` and `servers right` dock the same instance in the named sidebar. Source requirement 46, “Mirror sessions exactly.”
6. Any other argument replies `Usage: servers [left|right]` without opening or moving a tab. Source requirement 46, “Mirror sessions exactly.”
7. The list presents one snapshot row per current server. Source requirement 46, “move servers out of sessions tab and into a new servers tab.”
8. An empty list shows only `No servers running`. Source requirement 50, “With no servers the tab shows only `No servers running`.”

Source requirements: 1, 45, 46, 50. The source plan is authoritative for quoted acceptance wording.

## Design decisions

- Claim `servers` as the primary name and `serve` as its alias. The existing command adapter owns both accepted forms, including enablement and invocation attribution. Pass the alias's stripped argument and scoped capabilities to `runServeCommand` from the earlier subplan.
- Use `parseDockArgument` and the public tab capabilities directly. The shared `defineDockableList` derives its usage from a topic name, while this plugin owns two command forms and reads its initial snapshot with `listDirectoryServers`.
- Use `servers` as the instance key, title and label prefix. Read a fresh snapshot on each explicit `servers` invocation. The open factory seeds a new tab, and `updateTab` refreshes an existing instance before docking because the host skips that factory when focusing an existing instance.
- Register both sides together as required by [assumption 1](#assumptions). Keep `ServersPayload` owned by the server plugin's import-free shared contract. The browser gives the validated snapshot to the list and uses the host's placement and error surfaces.

## Preserved behavior

1. `sessions` keeps its original remote-session projection and its own singleton identity. A servers row or a second `sessions` list must never appear through this registration. `src/plugins/sessions/activate.test.ts` pins the existing projection in `opens the singleton list titled 'sessions' with the rows the topic carries`.

## Assumptions

1. `src/plugins/catalog.ts:30` derives `ProductionTabPluginId` from declarations. `src/plugins/loaders.ts:27` and `web/src/plugins/registry.tsx:56` and `:111` require every production ID in their loader and registration maps.
2. `src/plugins/context.ts:144` `openOrFocusTab` delegates instance ownership to the host and validates newly produced payloads. The public capability signature is `openOrFocusTab` at `src/plugins/api.ts:246`.

## Existing functionality

1. `src/plugins/dock-argument.ts:5` `parseDockArgument` implements centre, left, right and refusal. `src/plugins/own-tab-capabilities.ts:44` `dockTab` applies that result to the host-owned instance.
2. `src/plugins/command-adapter.ts:48` `claimPluginCommands` registers the declaration's forms. `src/plugins/sibling.ts:10` `runPluginCommand` passes the invoked token separately from its arguments.
3. `src/plugins/context.ts:120` `note` appends output to the issuing transcript and uses `appendForInvocation` when output is captured.
4. `src/plugins/sessions/activate.ts:77` `noFileOpener` supplies both required presentations for a tab that claims no files. `web/src/plugins/registry.tsx:59` `clientPlugin` lazily validates each rendered payload through the module's guard.

## Implementation steps

1. Add `src/plugins/servers/manifest.ts`, `src/plugins/servers/shared.ts` and `src/plugins/servers/activate.ts` together. Use API 3, no extensions, and `SERVERS_PAYLOAD_SCHEMA_VERSION` set to 1. Declare the executor's prior capabilities plus `listDirectoryServers`, `openOrFocusTab`, `updateTab`, `dockTab`, `rejectRequest` and `reportFailure` when used. Define `ServersPayload.rows` and `isServersPayload` in `shared.ts`. Each `ServerRow` contains string `id`, `directory`, `url`, `host` and `tab` fields from the host snapshot, finite numeric epoch milliseconds in `activity`, and boolean `connected` and `stopping` fields. `host` is the display host and `tab` is the owner label. The initial local projection sets `connected` true and supplies the actual stop state. Reject malformed objects, including missing or ill-typed row fields. Activation exposes the shared guard, `noFileOpener('servers')`, the command split, and an empty `defineIntents` table so unsupported requests use the standard rejection. Reject bad arguments before touching placement. Use the guard's invalid-result failure path for corrupt host data.

   Register the pure manifest in `src/plugins/catalog.ts`, the literal lazy server import in `src/plugins/loaders.ts`, and both the literal lazy client import and schema registration in `web/src/plugins/registry.tsx`. Add `web/src/plugins/servers/index.tsx` and `web/src/plugins/servers/ServerList.tsx`. Export the list as the entry component and the shared `isServersPayload` as `isPayload`, following the existing sessions entry. Use `@shared/plugins/servers/shared` for the runtime guard inside the lazy entry and the existing shared plugin stylesheet for basic layout. Keep relative NodeNext imports under `src/` on `.js` and client TypeScript imports extensionless.

   Add `product/specs/serve.md`, `product/specs/servers-tab.md`, `help/serve.md` and `help/servers.md` for delivered behavior. Update the shared docking and empty-intent descriptions in `product/specs/tab-plugins.md`. Add both corresponding rows to `help/commands.md` in the same checkpoint to satisfy `src/commands.test.ts:321`, `has a help page for each command row and no orphan command pages`. Include the tests below in this atomic registration checkpoint and run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. `serve` replies in the issuing command bar transcript. Use the previous executor's exact wording for both ordinary and captured invocations. `servers unknown` uses the same transcript with `Usage: servers [left|right]`.
2. The browser shows one host-managed **servers** tab with a read-only snapshot using the established plugin list layout. Render a row per server, show its full directory and URL in the tooltip when their visible text is abbreviated, and keep the empty body to `No servers running` without headings. The native dock control owns placement. Lazy loading and mount failures use the existing plugin host UI.

## Tests

- `src/plugins/servers/activate.test.ts` covers alias forwarding and transcript attribution, first open and repeated focus with refreshed data, left and right docking plus bare undock, invalid placement, unopened empty state, unsupported intent and isolated activation failure. Closing the servers view leaves a listener owned by the issuing shell alive.
- `src/plugins/servers/shared.test.ts` checks valid empty and nonempty payloads, malformed rows and nonobject payloads. `web/src/plugins/servers/ServerList.test.tsx` checks a row per snapshot record and an empty body without column headings.
- Extend `src/plugins/loaders.test.ts`, `src/application-commands.test.ts` and `web/src/plugins/registry.test.tsx` for the production declaration, associated command forms, resolved client guard and literal schema match. Run the unchanged help parity and frozen fixture suites. The v1 and v2 declarations still receive their existing mismatch refusals, and the representative v3 round trips still pass.

## Out of scope

Live notification subscriptions, open and stop intents, keyboard controls, and the full sessions-inspired presentation land in later ordered subplans. This checkpoint gives those changes the registered singleton and schema. Remote serving and served-page routing also land separately.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch shell, run `serve site` on a fixture with `index.html` and check the issuing transcript has a loopback URL. Run `servers left`, `servers right`, then `servers`, and confirm the same instance moves twice and returns to the centre. Run `servers unknown` and confirm the usage line and unchanged placement. Open `sessions` and check its rows are session rows. Stop the site, invoke `servers` again, and confirm that instance shows the empty message. Run `npm run build:web` and inspect the build output or module graph for the separate servers entry chunk.
