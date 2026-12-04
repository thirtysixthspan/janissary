# Scope the origin tab's instance key to tabs the calling plugin owns

**Complexity: 2/10** — 1 added line in 1 production file, 6 requirements and 3 test scenarios (p=3.91).

## Goal

`originTab()` reports an optional `instanceKey` for a tab named by label. The field is populated from every tab's plugin record, so a plugin asking about another plugin's tab receives that tab's key, including the session, process and store id embedded in a remote SQL tab's key. The contract describes the key as naming a tab to its own plugin, and the harness spec says a store id stays on the server. This change limits the key to tabs the calling plugin owns without changing any other field in the record.

## Requirements

1. "change the new spread in `originTab()` so `instanceKey` is added only when `tab.plugin?.id === declaration.id`" — a tab the caller owns still carries its key.
2. A tab held by a different plugin carries no `instanceKey` in the record.
3. "leaving `plugin: tab.plugin.id` and every other field unchanged" — a foreign tab still names its plugin.
4. "Keep `applyFor` in `src/plugins/sql/intents.ts` reading `capabilities.originTab()?.instanceKey` unchanged" — the answering tab's key still reaches SQL intent routing.
5. "confirm the intent-routing test in `src/plugins/sql/request.test.ts` still passes, since the answering tab is owned by the SQL plugin".
6. "extend the `originTab with a label` block with a case where one tab is owned by the fixture plugin and another by a different plugin id, asserting the foreign tab's record carries no `instanceKey` while the own tab's does".

## Design decisions

- The guard lives at the capability boundary where `declaration.id` is already in scope, so no new argument, module, or API surface is needed.
- Only the `instanceKey` spread is gated. `plugin: tab.plugin.id` and every other field stay exactly as they are, including for a foreign tab.
- `TabPluginOriginTab.instanceKey` remains an optional field. Tightening the type or bumping the plugin API is not part of a guard on what the host returns.
- A no-label `originTab()` call resolves the answering tab. The host invokes an intent with the addressed tab as `answeringLabel` after resolving the plugin that owns that tab, so the answering tab's id equals the declaration id and its key remains available.
- The spec describes the host behavior of the server-side capability. It does not put an instance key on the client wire view.
- No help page, user documentation, developer documentation, pull request description, or later backlog entry is in scope.

## Preserved behavior

1. The answering tab's instance key still reaches an SQL intent through a no-label `originTab()` call. It must not disappear for the plugin that owns the tab. The representative test is `routes an intent by the answering tab's key, not by the store name in its payload` in `src/plugins/sql/request.test.ts`.
2. A tab held by another plugin is still reported with its plugin id when named by label. It must not be hidden or answer null. The representative test is `names the tab's view and the plugin behind it, and omits both for one that has neither` in `src/plugins/context.test.ts`.
3. Labels, directories, roots, views, workspace details, remote and provisioning flags stay on the record exactly as before. They must not be reordered, renamed, or dropped by the guard. The representative test is `answers the record of the tab the label names` in `src/plugins/context.test.ts`.

## Assumptions

1. `src/plugins/line-capabilities.ts:63` — `...(tab.plugin?.instanceKey !== undefined && { instanceKey: tab.plugin.instanceKey })` adds the key to every tab record today.
2. `src/plugins/api-origin-tab.ts:28-30` — `instanceKey?: string` is documented as the address a tab's own plugin uses, "the label above names the tab to a person; this names it to its own plugin".
3. `src/plugins/sql/tabs.ts:67-69` — `remoteInstanceKey` returns `sqlite:remote:${session}:${process}:${store}`.
4. `src/plugins/requests.ts:59-72` — `runPluginIntent` resolves the plugin from the addressed tab and invokes with `tabLabel` as `answeringLabel`.
5. `src/plugins/sql/intents.ts:63` — `applyFor` reads `capabilities.originTab()?.instanceKey`, and `src/plugins/sql/request.test.ts:146` pins the routing.
6. `product/specs/tab-plugins.md:305` — "`originTab` answers the record of another open tab when it is called with a label".

## Existing functionality

1. `lineCapabilities` in `src/plugins/line-capabilities.ts:19-31` — already receives `declaration`, whose `id` is the caller's identity.
2. `originTab` in `src/plugins/line-capabilities.ts:36-69` — builds the record and its conditional spreads.
3. `TabPluginOriginTab.instanceKey` in `src/plugins/api-origin-tab.ts:30` — the optional field the capability populates.
4. `ownedPluginTabs` in `src/plugins/line-capabilities.ts:34` — the existing helper that scopes terminal ids to this plugin's own tabs.
5. `managersWith` in `src/plugins/context.test.ts:649-661` — the fixture that resolves tabs by label for an `originTab` test.

## Implementation steps

1. In `src/plugins/line-capabilities.ts`, add the ownership condition to the `instanceKey` spread in `originTab()` so the key is included only when the resolved tab's plugin id equals `declaration.id`. Leave the `plugin: tab.plugin.id` spread and every other spread, field, comment and ordering untouched. Add no comment. Build command: `npm --silent run check:diff -- --quiet`.
2. In `product/specs/tab-plugins.md`, add one concise sentence where the spec describes tab identity and `originTab`, stating that the origin-tab record reports an instance key only for a tab the calling plugin owns and that another plugin's tab names its plugin without a key. Leave the surrounding paragraphs and the wire-view statement about server-only instance keys untouched. Build command: `npm --silent run check:diff -- --quiet`.
3. Leave `src/plugins/sql/intents.ts` and `src/plugins/sql/request.test.ts` untouched so SQL intent routing keeps reading the answering tab's key. Build command: `npm --silent run check:diff -- --quiet`.

## UI design

None found. No user-visible surface changes: the guard changes what a server-side capability returns to its calling plugin, and the tab strip, metadata row, and SQL view render exactly as before.

## Tests

Add one case to the `originTab with a label` block in `src/plugins/context.test.ts`, tied to requirements 1, 2, 3 and 6. Use `managersWith` with two plugin tabs that both carry an `instanceKey`, one owned by the fixture declaration's `id` and one by a different plugin id. Assert the own tab's record contains its key, the foreign tab's record has no `instanceKey`, and both records still report their `plugin` field. Without the fix the foreign assertion fails because the unconditional spread returns its key. The existing `routes an intent by the answering tab's key` case in `src/plugins/sql/request.test.ts` covers requirement 5 and must keep passing unchanged. Run `npm --silent run check:diff -- --quiet` after writing the case.

## Out of scope

- No change to `applyFor` in `src/plugins/sql/intents.ts` or to the intent-routing test in `src/plugins/sql/request.test.ts`.
- No change to `TabPluginOriginTab`, the plugin API version, the wire contract, or the client.
- No change to any other entry in `product/backlog/pull-request.md`, including the dead `SqlTabs.remoteKeys` finding.
- No help page edit and no edit under `documentation/user-documentation/` or `documentation/developer-documentation/`.
- No pull request title or description correction.

## Verification

Run `npm --silent run check:diff -- --quiet` and confirm it is green. Read the diff in `src/plugins/line-capabilities.ts` and confirm the only behavior change is the `tab.plugin?.id === declaration.id` condition on the `instanceKey` spread, with `plugin` and the other fields byte-for-byte unchanged. Read the new case in `src/plugins/context.test.ts` and confirm it would fail before the fix on the foreign tab's key. Read the sentence added to `product/specs/tab-plugins.md` and confirm it says a key is returned only for a tab the caller owns, with no claim that a client ever receives it. As a manual check, ask a fixture plugin for `originTab('sql-tab')` where the SQL plugin owns that tab and confirm the returned record names the plugin but carries no key, then trigger a grid action in a real SQL tab and confirm the request still targets the answering tab rather than the store name in its payload.
