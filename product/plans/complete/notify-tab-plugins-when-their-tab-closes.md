# Notify tab plugins when one of their tabs closes

**Complexity: 5/10** — about 49 added production lines across 4 edited files and one new module carrying 9 requirements and 11 scenarios (p=5.70)

## Goal

`TabPluginActivation` in `src/plugins/api.ts` offers only the plugin-lifetime `dispose`, and `TabPluginHost.closeTab` in `src/plugins/host.ts` releases only the host's own remote resources, so the diff, SQL and conversations plugins each hand-roll a prune-against-open-tabs at unrelated open and notify moments, in divergent implementations. A closed tab's session state — in-flight git reads, remembered payloads, paths and drafts — lingers until the plugin's next invocation and can be refocused or rejoined as if still open. Adding one optional per-tab close hook to the activation contract, delivering it from the host's existing tab-close release, and migrating the diff plugin as the proving consumer removes that class of stale state for diff immediately and gives the remaining plugins a single host-owned route to follow.

## Requirements

1. `TabPluginActivation` gains an optional `tabClosed(instanceKey: string)` member beside `dispose`, returning `void` or a promise of it. The addition is additive, so `TAB_PLUGIN_API_VERSION` stays at 3 and no frozen fixture changes.
2. When the host releases a closing tab that belongs to a plugin, it invokes that plugin's `tabClosed` with the closing tab's own instance key, resolved from the tab record, exactly once per close.
3. Delivery happens only to a plugin that is already active and already supplies the hook. Closing a tab never activates a plugin, and an unknown label, a non-plugin tab, a plugin with no activated hook, and a disabled plugin are all no-ops.
4. A hook that throws, rejects or times out crosses the same guarded failure boundary as other activation calls: only that plugin is disabled, with no originating tab. The failure cannot abort the tab-close walk, cannot leak into another manager's release, and cannot make the host's synchronous `closeTab` throw.
5. `DiffSession` gains a `tabClosed(instanceKey)` that disposes the `DiffTab` for that key — cancelling its in-flight read — and forgets it, so a later open of the same key builds a fresh tab. An unknown key is a no-op.
6. The diff activation wires `tabClosed` to the session it already closes over, doing nothing before the session exists or after the activation is disposed.
7. The diff session's `prune` method and its three calls in `open`, `openWorkspace` and `openRemoteWorkspace` are deleted; no diff route reconstructs the open-tab set to learn that a tab closed.
8. A remote workspace diff whose tab closed is rejoined through `launchTab` on the next open, never refocused through `openOrFocusTab` as if it were still open.
9. `product/specs/tab-plugins.md` describes the new hook as the way a plugin learns that one of its tabs closed.
10. The SQL and conversations plugins keep their existing prunes unchanged in this change; they are explicit follow-ups to migrate onto the hook.

## Design decisions

- Declare the hook on `TabPluginActivation` beside `dispose` with a single instance-key argument and no capabilities object. There is no originating tab left to bind capabilities to when a tab closes, and the diff consumer needs only its own session state. The optional member keeps API version 3 current under `ai/guidelines/plugins-tabs.md`, which holds the integer still for additive optional hooks.
- Deliver from `TabPluginHost.closeTab(label)`, which the tab-close walk already calls for every closing tab inside its per-manager isolation in `src/tab/cleanup.ts`. The tab is still in the tab manager's list at that point, because `closeTabOp` in `src/tab/close.ts` starts the resource walk before removing it, so the label resolves to the plugin id and instance key on the tab record.
- Deliver exactly as the background channels do (`deliverBackground` in `src/plugins/background-delivery.ts`, whose port shape this delivery mirrors): a fire-and-forget guarded call under the background origin, disabling the plugin only when the call fails. That keeps `closeTab` synchronous as the manager-release type requires, contains a throwing hook behind the guard instead of the walk's `attempt`, and gives the hook the handler budget rather than a notification's tighter one. A synchronous hook body still runs before `closeTab` returns, because the guarded call starts synchronously.
- Put the resolution and delivery policy in a new `src/plugins/tab-closed.ts` module, mirroring `notifications.ts` and `host-state.ts`, and keep `host.ts` to supplying the port (records, guarded invoke, disable) and calling it from `closeTab`. `host.ts` is near the 200-line limit, and each channel's delivery policy belongs to its own module per `host-channels.ts`.
- Never activate to deliver. `ensureActive` stays reserved for user-initiated calls; a tab that exists implies its plugin already activated to open it, and a plugin that never activated has no per-tab state to be told about. This is the same rule the notification channel states in `src/plugins/notifications.ts`.
- Migrate diff first and leave SQL and conversations on their prunes, as the backlog proposal directs. Each of those plugins has its own keyspace and prune timing, and migrating all three in one change would widen the blast radius beyond the proving consumer.
- Make no activation-validation change. `validateActivation` in `src/plugins/activate.ts` requires handlers only where a declaration names the contribution; `tabClosed` has no declaration trigger, so an absent hook is simply a plugin that is not told.

## Preserved behavior

1. Closing a tab still releases the host's remote filesystem resources for its label and drops any recorded disabled reason for it. The regression to avoid is that release being skipped or the disabled answer surviving the label. Representative test: `returns the recorded disabled reason without calling behavior again` in `src/plugins/intent.test.ts`, which drives `host.closeTab` through the fake tab manager.
2. Disabling a plugin still closes every tab it owns, releases references and disposes its activation exactly once, and the close of one of those tabs does not redeliver to the now-disabled plugin. The regression to avoid is a second disablement report, a re-close loop, or a duplicate disposal. Representative test: `disposes an active plugin exactly once on shutdown` and `reports the first reason when a second failure follows a disablement` in `src/plugins/host.test.ts`.
3. The diff plugin still opens the project-root tab, workspace tabs and remote workspace tabs with the same titles, payloads and refocus-versus-rejoin routing when no tab has closed. The regression to avoid is a still-open diff being relaunched as a second tab. Representative tests: the activation suite in `src/plugins/diff/activate.test.ts`, including the remote join cases, passes apart from the one rejoin case Requirement 8 updates to the new mechanism.
4. A diff recompute that finishes after its tab disposed publishes nothing and starts no further read. The regression to avoid is a closed tab repainting itself or a cancelled read landing as a result. Representative test: `aborts a local read after thirty seconds and publishes the timeout` in `src/plugins/diff/tab-state.test.ts` pins the read-deadline path the dispose cancellation shares.
5. Frozen v1 and v2 fixture plugins still load nothing under API 3 and the shared round trip still verifies under v3. The regression to avoid is the additive hook breaking a released contract. Representative tests: `refuses explicit API v2 before loading behavior under v3` in `src/plugins/host.test.ts` and the fixture compatibility suites in `src/plugins/fixture-v1/` and `src/plugins/fixture-v2/`.

## Assumptions

1. `TabPluginActivation` ends with the optional `dispose` member at `src/plugins/api.ts:421`, beside which the additive hook belongs, and `TAB_PLUGIN_API_VERSION` is 3 at `src/plugins/api-capabilities.ts:6`.
2. `TabPluginHost.closeTab(label)` at `src/plugins/host.ts:131` currently releases remote filesystem resources and deletes the label's disabled reason, and nothing else; the manager registry types it as a synchronous `closeTab(label: string): void` release.
3. The tab-close walk isolates each manager's release: `attempt` in `src/tab/cleanup.ts:21` catches a synchronous throw per manager, and `closeTabResources` runs before the tab is removed from `tabs` in `src/tab/close.ts:36`, so the closing tab still resolves by label during the walk.
4. The tab record carries the routing identity: `instanceKey` on the plugin record at `src/tab/types.ts:125`, resolved through `byLabel` at `src/tab/manager.ts:118`.
5. `deliverBackground` at `src/plugins/background-delivery.ts:34` is the shared guarded delivery for background channels: it invokes under `BACKGROUND_ORIGIN`, ignores a rejection, and disables only on failure. The notification channel's never-activate rule is stated at `src/plugins/notifications.ts:29`.
6. `validateActivation` at `src/plugins/activate.ts:64` enumerates only declaration-required handlers (notify, selection action, default menu, edit, host state); no exhaustive activation-member list exists for an unconditional optional hook to join.
7. `DiffSession.prune` at `src/plugins/diff/session.ts:152` drops tabs absent from `ownTabKeys()`, called from `open` (line 70), `openWorkspace` (line 78) and `openRemoteWorkspace` (line 93); `DiffTab.dispose` at `src/plugins/diff/tab-state.ts:195` cancels the in-flight read with `Diff tab closed`.
8. The diff activation at `src/plugins/diff/activate.ts:209` wires `dispose` to the lazily built session and nulls it, which is the same closure the `tabClosed` wiring uses.

## Existing functionality

1. `deliverBackground` and `BACKGROUND_ORIGIN` in `src/plugins/background-delivery.ts:9` carry the guarded, deadline-bounded background call and its disable-on-failure rule; the tab-close delivery reuses them with the handler timeout instead of building a second guard path.
2. `subscribeHostChannels` in `src/plugins/host-channels.ts:19` shows the port shape a delivery module receives from the host — records, guarded invoke, disable — which `tab-closed.ts` follows.
3. `disablePluginRecord` in `src/plugins/teardown.ts:32` owns the disable sequence (record reason, close owned tabs, dispose once); a failing `tabClosed` reaches it through the same `disable` port function every other guarded call uses.
4. `DiffTab.dispose` in `src/plugins/diff/tab-state.ts:195` already cancels the in-flight read and blocks further publishes; `DiffSession.tabClosed` is the session-level disposal plus map removal, reusing it unchanged.
5. The rejoin route in `DiffSession.openRemoteWorkspace` at `src/plugins/diff/session.ts:95` already chooses `launchTab` when no session tab exists for the key; deleting the map entry on close is what makes that route serve a closed remote diff.

## Implementation steps

1. Add the optional `tabClosed` member to `TabPluginActivation` in `src/plugins/api.ts` beside `dispose`, with a comment in the surrounding style stating that the host calls it when one of the plugin's tabs closes, that the argument is the closing tab's instance key, and that a failure disables the plugin. Leave `TAB_PLUGIN_API_VERSION` and every fixture untouched. Build with `$janissary/scripts/run.mjs check-diff`.
2. Add `src/plugins/tab-closed.ts` exporting the delivery function and its port type: resolve the closing tab by label through the managers, read its plugin id and instance key, find the record, and deliver through `deliverBackground` only when the record is active and its activation supplies the hook. Then extend `TabPluginHost.closeTab` in `src/plugins/host.ts` to call it with a port built from the records map, the guarded invoke at the handler timeout, and the host's disable, keeping the existing remote-resource release and disabled-reason delete. Build with `$janissary/scripts/run.mjs check-diff`.
3. Add `DiffSession.tabClosed(instanceKey)` in `src/plugins/diff/session.ts`, delete `prune` and its three calls, and remove the prune comment that explained the missing notification. Wire `tabClosed` in `src/plugins/diff/activate.ts` beside `dispose`, acting on the closed-over session only when it exists. Build with `$janissary/scripts/run.mjs check-diff`.
4. Add the host routing and containment cases and the diff close cases named in Tests, updating the one remote-rejoin case in `src/plugins/diff/activate.test.ts` to close through `activation.tabClosed` instead of the fake's closed-key set. Build with `$janissary/scripts/run.mjs check-diff`.
5. Update the own-tab-keys paragraph of `product/specs/tab-plugins.md` (Requirement 9) so the spec states that a plugin with per-tab state is told through `tabClosed` when one of its tabs closes and drops that state then. No `help/` page or user-documentation page describes the plugin activation contract, so Step 6 of the resolving task needs nothing. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/plugins/host.test.ts` (new cases): an active fixture plugin whose tab closes receives `tabClosed` once with that tab's instance key and stays enabled when the hook resolves; a hook that throws synchronously and one that rejects asynchronously each disable only that plugin while `closeTab` itself does not throw; closing an unknown label, a non-plugin tab, and a tab of a never-activated plugin are no-ops that never call the hook and never load the plugin; a plugin without the hook closes without error. Requirements 2, 3 and 4. Against the current host these fail because no hook exists and nothing is delivered or disabled.
- `src/plugins/diff/activate.test.ts` (updated case): `rejoins the channel for a remote workspace diff that was closed, rather than refocusing it` now closes the remote diff through `activation.tabClosed` with the workspace key, then asserts the next `on remote` command launches again and does not refocus. Requirement 8. Against the current code the activation has no `tabClosed` to call.
- `src/plugins/diff/tab-state.test.ts` (new case): disposing a `DiffTab` with a read in flight aborts that read's signal, pinning the cancellation `DiffSession.tabClosed` relies on. Requirement 5.
- `src/plugins/diff/activate.test.ts` and `src/plugins/diff/tab-state.test.ts` otherwise pass unchanged, pinning titles, payloads, refocus routing, layout and intent behavior. Requirements 5, 6 and 7.
- `src/plugins/host.test.ts` otherwise, `src/plugins/intent.test.ts`, `src/plugins/teardown.test.ts` and the fixture compatibility suites pass unchanged, pinning close-time remote release, disable-once semantics, intent routing to closed tabs and the frozen contracts. Requirements 1, 3 and 4.
- `src/plugins/sql/` and `src/plugins/conversations/` suites pass unchanged, since this change does not touch their prunes. Requirement 10.

## Out of scope

- Migrating the SQL plugin (`activate.ts`, `open-tab.ts`, `tabs.ts`) or the conversations plugin (`tabs.ts`) onto the hook; each keeps its prune until its own change proves its keyspace against the notification.
- Any `declare`-side trigger for the hook: no manifest field, capability or topic names it, and a plugin opts in by supplying the handler.
- A capabilities argument for the hook, an awaited delivery during the close walk, or a return value the host acts on; cleanup that needs host services must already hold what it needs, as diff's session does.
- Changing `ownTabKeys`, the close walk in `src/tab/cleanup.ts`, the manager-release type, or `disablePluginRecord`.
- Developer-reference or changelog edits under `documentation/developer-documentation/`; the resolving task's scope for this change is source, tests and the functional spec, and the spec records the new observable contract.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it is clean. Then run the pinned suites directly with `npx vitest run src/plugins/host.test.ts src/plugins/intent.test.ts src/plugins/teardown.test.ts src/plugins/diff/activate.test.ts src/plugins/diff/tab-state.test.ts` and confirm every suite passes. The visible failures this guards against are a `tabClosed` that never fires or fires for the wrong plugin, a throwing hook escaping `closeTab` or leaving the plugin enabled, a dormant plugin being activated by a close, and a closed remote diff being refocused instead of rejoined.
