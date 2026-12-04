<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Close the cross-plugin identity leak in the origin tab's new instance key

Existing Issue: The new `instanceKey` field on the origin-tab record is populated from any tab's plugin record, so a plugin asking about another plugin's tab receives that tab's instance key, including the session, process and store id embedded in a remote SQL tab's key. Severity: 3/10

Existing Risk: 3/10 - A plugin can read another plugin's tab identity through a capability the contract describes as naming a tab to its own plugin, exposing the remote store id that the harness spec says stays on the server and never reaches a client.

Proposal Risk: 1/10 - The field is returned only for tabs the calling plugin owns, so the answering tab's key still reaches the SQL plugin's intent routing while no other plugin's tab identity is disclosed.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "scope the origin tab's new instance key to the calling plugin's own tabs". In `src/plugins/line-capabilities.ts`, change the new spread in `originTab()` so `instanceKey` is added only when `tab.plugin?.id === declaration.id`, leaving `plugin: tab.plugin.id` and every other field unchanged. In `src/plugins/context.test.ts`, extend the `originTab with a label` block with a case where one tab is owned by the fixture plugin and another by a different plugin id, asserting the foreign tab's record carries no `instanceKey` while the own tab's does. Keep `applyFor` in `src/plugins/sql/intents.ts` reading `capabilities.originTab()?.instanceKey` unchanged and confirm the intent-routing test in `src/plugins/sql/request.test.ts` still passes, since the answering tab is owned by the SQL plugin.

* Remove the dead remote-tab key set left by the collision repair

Existing Issue: `SqlTabs` still maintains a `remoteKeys` collection in `rememberRemote`, `prune` and `dispose`, but nothing reads it now that `keyFor` is gone, so full remote keys are recorded in two places with only one of them authoritative. Severity: 2/10

Existing Risk: 3/10 - A later reader treating the unqueried set as the tab index can reintroduce the store-name routing this range removes, and every future change to remote-tab identity has to keep two collections in step.

Proposal Risk: 1/10 - `remotes`, already keyed by the full session-and-process-and-store key, becomes the single source of remote-tab identity and no tab behavior changes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "remove the unread remote-tab key set from SqlTabs". In `src/plugins/sql/tabs.ts`, delete the `remoteKeys` field and its `add`, `delete` and `clear` calls in `rememberRemote`, `prune` and `dispose`, leaving `remotes` as the only per-key store and keeping `prune` scoped to the closing key. Confirm `remoteFor` still answers the target for a surviving tab and that the interleaved-read and prune tests in `src/plugins/sql/open-tab.test.ts` and `src/plugins/sql/request.test.ts` keep passing unchanged; no caller of the removed set exists, so no other module needs editing.
