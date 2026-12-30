# Share connection row opening across harness, editor and plugin tabs
**Complexity: 3/10** — About 21 added lines across 4 existing files and 6 test scenarios (p=4.81)

## Goal

Keep one copy of the rule that decides which connection row opens a record tab. A change to the rule should reach all three callers together.

## Requirements

1. “Move `openConnectionRow` with its comment” to the shared status windows directory. The harness, editor and plugin host must each use that function with their own tab label.
2. “Type its client as `Pick<JanusClient, 'send'>`” so a caller with only a send method can open a row.
3. “Leave no export behind in `harness-tab-intents.ts`” and remove both local copies.
4. “Move the two row cases” to the shared test file, keeping the metadata tests with the harness.

## Design decisions

- Place the sender beside the panel because all three callers already use the shared status windows. Keep the existing comment with the sender.
- Keep each caller's callback signature so the harness supplies its own label, the editor uses its tab's label and the host binds the plugin's label.
- Keep the panel's button choice separate because the panel receives rows without the owning label.

## Preserved behavior

1. A record row sends its ID with the owning tab's label. The test “opens an ssh harness popup record row through the client with its own label” guards against routing a click to another tab.
2. A matching tab reference sends the full reference including its role. The test “openRow sends a durable record id and this tab's own tab-scoped ACP reference” guards against losing the editor's role or label.
3. Monitor and foreign references send nothing. The test “leaves monitor and other-tab references snapshot-only” guards against opening another tab's session through a plugin.
4. The transcript button opens only a snapshot. The test “keeps the snapshot button separate from row opening” guards against a second action on a single click.

## Assumptions

1. `web/src/shared/status-windows/StatusPanels.tsx:30` defines `rowCanOpen` using the row alone.
2. `src/protocol/tab.ts:23` declares `acpRef?` alongside the optional record ID, so a row can lack both.
3. `web/src/shared/ws/ws.ts:119` defines `send(call: RpcCall)` as the only client operation the sender uses.

## Existing functionality

1. `web/src/harness/harness-tab-intents.ts:29` defines `openConnectionRow` with the record ID check first. Move that body intact.
2. `web/src/editor/useEditorConnections.ts:24` supplies `openRow` to the editor panel. Delegate its callback to the shared sender.
3. `web/src/plugins/plugin-client-capabilities.ts:44` supplies `openConnection` to plugins. Delegate from the host to keep the client private.
4. `web/src/harness/HarnessTabLayer.tsx:81` passes `t.label` to the row opener. Keep this binding when changing the import.

## Implementation steps

1. Move the sender and its two test blocks together to `web/src/shared/status-windows/open-connection-row.ts` and `open-connection-row.test.ts`. Update the three imports and replace both duplicate bodies in the same step. Remove the unused harness type import. Run `$janissary/scripts/run.mjs check-diff` with the quiet npm command.
2. Clarify the existing row selection rule in `product/specs/connection.md` under Connection window. Run `$janissary/scripts/run.mjs check-diff` with the quiet npm command.

## Tests

- In `web/src/shared/status-windows/open-connection-row.test.ts`, use a client with just a send spy. Move the assertions for the exact record ID and same-tab ACP requests and the monitor and other-tab cases. Check that a row with neither target sends nothing and a record ID takes precedence when both are present.
- Run `web/src/harness/harness-tab-intents.test.ts` for the remaining metadata actions and `web/src/harness/HarnessTabLayer.test.tsx` for the SSH click.
- Run `web/src/editor/useEditorConnections.test.ts` and `web/src/plugins/plugin-client-capabilities.test.ts` for the two callback paths. Run `web/src/plugins/api.test.ts` for the public capability and `web/src/shared/status-windows/StatusPanels.test.tsx` for pointer, keyboard and snapshot actions.

## Out of scope

Panel button eligibility, transcript controls, plugin API changes and server record lookup.

## Verification

Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet`. Search with `rg -n 'openConnectionRow|openConnectionRecord' web/src -g '!*.test.*'`. Expect a single sender and three callers. A second sender or an import from the harness intent module indicates an incomplete move. Compare the two request payloads and the scope and label guard against the original harness function.
