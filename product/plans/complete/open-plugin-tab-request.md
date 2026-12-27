# Open a plugin tab from one named request

**Complexity: 6/10** — ~60 added production lines across 7 files for 8 requirements (p=5.88)

## Goal

Replace the positional parameters of `openPluginTab` and its tab-manager wrapper with a single named `PluginTabRequest`, so four plain strings and a flag-or-preset parameter can no longer be swapped or misread at a call site. This is an internal refactor: every tab opens, focuses, adopts its terminals, records them, and keeps its workspace exactly as it does today.

## Requirements

1. A request naming an already-open plugin tab (same plugin id and instance key) focuses that tab and does not run the factory, register a file, or start a terminal.
2. A request for a new tab creates it with the request's plugin id, instance key, schema version, label prefix, and source label, and runs the factory inside the same resource window as today.
3. A request with `agentNamed: true` names the tab from the agent-name pool, with the wrapper supplying the session rows only in that case.
4. A request with a `preset` names, places, and workspaces the tab from that preset, and a preset label wins over agent-pool naming exactly as the preset-object form does today.
5. A request with neither `agentNamed` nor `preset` names the tab from its label prefix.
6. Terminals a factory starts are adopted onto the minted tab's label before state is published, and recording starts after adoption, for every terminal the factory started.
7. A factory that throws starts no tab and leaves no terminal running or file reference registered.
8. Callers that today pass a preset through the `context.ts` launch branch keep the fixed launch label instead of an agent-pool name, and callers that pass `agentNamedTabs` keep pool naming only when no launch preset is present.

## Design decisions

- Define `PluginTabRequest` in `src/tab/openers.ts` beside `PluginTabPreset`, with `pluginId`, `labelPrefix`, `instanceKey`, `schemaVersion`, `sourceLabel`, and `factory` required, and `agentNamed` and `preset` optional. Callers name each value instead of relying on position.
- Make the wrapper in `src/tab/opening-state.ts` take only the request, and make the opener `openPluginTab(target, request, rows)`. The wrapper still supplies `managers.sessions.view()` as the rows only when `request.agentNamed` is true, and passes an empty row list otherwise. The opener passes `agentNamed ?? false` to `addPluginTab`, which is unchanged.
- Change `adoptMintedTab` to take the target, the request, its derived `own` workspace and `source` tab, and the `withResources` result, instead of nine positional parameters. The values it reads (plugin id, instance key, preset, terminal directory, confinement, and terminal ids) come from the request and that result; when the work happens does not change.
- Update the five production callers named in the backlog item — `src/plugins/context.ts`, `src/plugins/launch-tab.ts`, `src/plugins/launch-tab-remote.ts`, both calls in `src/plugins/launch-tab-remote-reuse.ts`, and `src/agent/monitor-tab.ts` — building one request object at each. In `context.ts` the present ternary becomes a preset when the origin is a launch and `agentNamed` from the declaration otherwise, preserving today's exclusivity.
- Update every test caller and stub that passes or reads the old positional arguments, including stubs typed as the manager's method and assertions that read a call's last or fifth argument. Add a small local request-builder helper in `src/tab/manager.test.ts` and `src/tab/opening-state.test.ts` so their many calls stay one line where they are today; other test files spell the request out at their single call site or stub.

## Preserved behavior

1. Opening a second tab with a different instance key creates a new tab rather than focusing the first; a swapped key would silently focus the wrong tab. Pinned by `openPluginTab creates a new tab when the instance key differs` in `src/tab/manager.test.ts`.
2. A terminal a factory spawned is adopted onto the minted tab's label; a terminal left on its spawn label would belong to no tab and never be released. Pinned by `adopts a terminal a plugin spawned onto the label its new tab was given` in `src/tab/manager.test.ts`.
3. Every terminal one factory started is adopted and recorded, not only the first. Pinned by `adopts every terminal one factory started, not only the first` and `records every terminal one factory started, not only the first` in `src/tab/manager.test.ts`.
4. A shell tab retains its source workspace for its lifetime, and a nested shell retains its parent shell's. Pinned by `retains the source workspace through shell and nested-shell lifetimes` in `src/tab/manager.test.ts`.
5. An agent-named tab takes the first pool name no session row still holds, and the session view is read only for that naming. Pinned by `names an agent-named tab past every pool name a sessions row still holds` in `src/tab/opening-state.test.ts`.
6. A launched tab with a preset label and group is placed in that named group. Pinned by `places a launched plugin tab into a named group and reuses its identity` in `src/tab/opening-state.test.ts`.
7. An adopted remote shell with a remote-workspace preset registers its recorded terminal on the remote channel without treating the workspace as a local clone. Pinned by `adopts a remote terminal without treating its workspace as a local clone` in `src/tab/opening-state.test.ts`.
8. A launched plugin tab is placed as a plugin tab of its own plugin with its resolved label and clone, and its ready handler runs once the clone lands. Pinned by `places the tab as a plugin tab of its own plugin, which is how a shell tab is recognised` and `runs the ready handler once the clone lands, which starts the terminal confined to the clone` in `src/plugins/launch-tab.test.ts`.

## Assumptions

1. The opener takes ten positional parameters after the target, ending in `preset?: PluginTabPreset`, at `src/tab/openers.ts:160` (`export function openPluginTab(`).
2. The wrapper takes seven parameters, the last being `naming: boolean | tabOpeners.PluginTabPreset = false`, at `src/tab/opening-state.ts:39` (`openPluginTab(`).
3. The wrapper supplies session rows only for the boolean-true naming form, at `src/tab/opening-state.ts:50` (`agentNamed ? this.managers.sessions.view() : []`).
4. `context.ts` passes a launch preset instead of the declaration's agent-naming flag, at `src/plugins/context.ts:160` (`origin.launch ? { label: origin.label } : declaration.agentNamedTabs === true`).
5. A fixed label outranks agent-pool naming inside `addPluginTab`, at `src/tab/creators.ts:30` (`const name = fixedLabel ?? (agentNamed ? unusedAgentName(tabs, rows) : undefined);`), so preserving the launch exclusivity in `context.ts` keeps naming unchanged.
6. `adoptMintedTab` takes nine positional parameters and reads `pluginId`, `instanceKey`, and `preset` among them, at `src/tab/openers.ts:61` (`function adoptMintedTab(`).
7. `withResources` already returns one result object carrying `terminalIds`, `terminalCwd`, and `confinedToSource`, at `src/tab/openers.ts:148` (`return { result, fileRefs, terminalIds: terminals, terminalCwd, confinedToSource };`), which is what `adoptMintedTab` needs besides the request.

## Existing functionality

1. `PluginTabPreset` in `src/tab/openers.ts:18` already names everything a host-owned launch fixes about a tab; the request's optional `preset` reuses it unchanged.
2. `withResources` in `src/tab/openers.ts:110` already groups the factory outcome into one result; `adoptMintedTab` takes that result instead of its unpacked parts.
3. `addPluginTab` in `src/tab/creators.ts:25` already receives agent naming, session rows, and the fixed label as separate values; the opener keeps feeding it the same values from the request and the wrapper's rows, and `addPluginTab` itself is left alone.
4. `src/plugins/launch-origin.test.ts:59` and `src/plugins/context.test.ts:449` pin which naming form a caller chose by reading a positional argument; those assertions move to reading the request's `preset` or `agentNamed` field.

## Implementation steps

1. In `src/tab/openers.ts`, add `PluginTabRequest` beside `PluginTabPreset`, repoint `adoptMintedTab` at the request and the `withResources` result, and make `openPluginTab(target, request, rows)` read every value from the request. Keep the order of operations inside the opener unchanged: de-dupe, resolve the source and group, run the factory, then publish state with adoption inside the activation callback. Run `npm --silent run check:diff -- --quiet` and fix what it reports before continuing; the remaining errors will be the callers still using the old signatures, which is the expected intermediate state only within this step's edits.
2. In `src/tab/opening-state.ts`, make the wrapper take the request and pass `request.agentNamed ? this.managers.sessions.view() : []` as the rows. Run `npm --silent run check:diff -- --quiet`.
3. Update the five production callers (`src/plugins/context.ts`, `src/plugins/launch-tab.ts`, `src/plugins/launch-tab-remote.ts`, both calls in `src/plugins/launch-tab-remote-reuse.ts`, and `src/agent/monitor-tab.ts`) to build a request object, preserving each call's preset, group, workspace, and naming choice. Run `npm --silent run check:diff -- --quiet`.
4. Update the direct opener call in `src/plugins/host-state.test.ts` and every test caller and stub across `src/tab/manager.test.ts`, `src/tab/opening-state.test.ts`, `src/plugins/launch-tab.test.ts`, `src/plugins/launch-origin.test.ts`, `src/plugins/context.test.ts`, `src/plugins/host.test.ts`, `src/plugins/shell-capabilities.test.ts`, `src/plugins/teardown.test.ts`, `src/plugins/agent-monitor/activate.test.ts`, `src/plugins/asciicast/activate.test.ts`, `src/plugins/fixture-v1/compatibility.test.ts`, `src/plugins/fixture-v2/compatibility.test.ts`, `src/plugins/launch-tab-remote.test.ts`, `src/open/file-manager.test.ts`, and `src/system-shell.test.ts`. Stubs that forwarded positional arguments now forward the one request. Add the local request-builder helper in the two tab suites. Run `npm --silent run check:diff -- --quiet` after this and each following step.

## Tests

- No new behavior is added, so no new test cases are written; the existing suites are the specification and their expectations do not change. The cases named under Preserved behavior must pass unedited in their assertions, with only the call syntax and the positional read-backs in `src/plugins/context.test.ts` and `src/plugins/launch-origin.test.ts` updated to the request shape.
- The stub updates in the fixture, asciicast, remote-launch, host, shell-capabilities, and file-manager suites must keep passing unedited in what they assert about opened tabs, payloads, and launch starts.

## Out of scope

- Any change to `addPluginTab` in `src/tab/creators.ts`, which keeps its own positional parameters for a later change.
- Any change to `updatePluginTab`, whose three parameters are not part of this item.
- Any change to tab creation, naming, grouping, workspace retention, terminal adoption, or recording behavior, and to the plugin-facing capability surface.
- Spec, help, and user-documentation changes: nothing a user can observe changes, and the one spec sentence naming `openPluginTab` in `product/specs/shell-tab.md` stays true.

## Verification

- Run `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`) after each implementation step and confirm it is clean at the end; a missed caller or a stub still reading by position fails the typecheck or its suite.
- Manual check: open a plugin tab (for example a shell) and a second tab of the same plugin, and confirm each appears once under its expected label and that switching back focuses the existing tab rather than opening a duplicate. A failure shows as a duplicate tab, a wrong label, or a terminal attached to no tab.
