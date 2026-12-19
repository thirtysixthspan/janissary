# Route every unnamed plugin launch's label candidates through launchLabelCandidates

**Complexity: 2/10** — ~2 added lines, 2 files edited, 3 requirements (p=3.67)

## Goal

A tab plugin that declares `agentNamedTabs: false` promises that an unnamed launch takes its label from the plugin's prefix alone and never from the agent-name pool. `launchLabelCandidates` keeps that promise for local launches and for launches that join a remote workspace, but a launch `on <address>` still draws labels from a second, exported copy of the pool-then-prefix generator that ignores the flag. Route the addressed remote launch through the same function so the rule holds on every launch path, and delete the duplicate generator so there is one place that decides plugin launch labels.

## Requirements

1. An unnamed addressed remote launch (`remote: { address }`) of a declaration with `agentNamedTabs: false` is labelled from its prefix: the first such tab takes the bare prefix (for example `serve`). Source: "Make the `agentNamedTabs: false` label rule hold for every plugin launch path, including an addressed remote launch".
2. An unnamed joined remote launch (`remote: { join: true }`) of a declaration with `agentNamedTabs: false` is labelled from its prefix. Source: "hold for every plugin launch path"; the join path already behaves this way but no test pins it.
3. Label candidates for every unnamed plugin launch come from one shared function, `launchLabelCandidates`, and the exported `poolThenPrefix` copy is removed. Source: "from one shared candidate function".

## Design decisions

- Replace the addressed path's `poolThenPrefix(input.declaration.tabLabelPrefix)` with `launchLabelCandidates(input.declaration)`, as the Proposal names; the function already takes the declaration, so no signature changes (Assumption 1).
- Delete the exported `poolThenPrefix` from `launch-tab-remote-reuse.ts` and its now-unused `poolCandidates`/`suffixCandidates` import; the private copy in `launch-tab-label.ts` becomes the only generator (Assumption 2).
- Put both new tests in `src/plugins/launch-tab-remote.test.ts`, which already drives `launchRemotePluginTab` for the addressed and joined paths through a fake `Managers`, rather than in `launch-tab.test.ts`, whose harness exercises local launches.
- Extend the tab-plugins spec's agent-named paragraph with one sentence stating the not-agent-named rule covers local, joined, and addressed remote launches alike.

## Preserved behavior

1. An agent-named or unflagged plugin's unnamed local launch keeps drawing from the pool first, then `shell`, `shell-2`; the regression to avoid is the pool being skipped for those plugins. Pinned by `names the tab from the prefix once every pool name is held` in `src/plugins/launch-tab.test.ts`.
2. An unnamed addressed remote launch of an unflagged declaration keeps retrying under a fresh label after the remote reports the name in use; the regression to avoid is a retry reusing the refused label. Pinned by `retries an unnamed pool label after the remote host reports it in use` in `src/plugins/launch-tab-remote.test.ts`.
3. A local `agentNamedTabs: false` launch keeps taking `serve`, `serve-2`. Pinned by `names the tab from the prefix alone, skipping the agent-name pool, for agentNamedTabs: false` in `src/plugins/launch-tab.test.ts`.

## Assumptions

1. `launchLabelCandidates(declaration: TabPluginDeclaration)` returns `suffixCandidates(prefix)` when `declaration.agentNamedTabs === false` and the pool-then-prefix generator otherwise — `src/plugins/launch-tab-label.ts:15`.
2. The only caller of the exported `poolThenPrefix` is the addressed remote launch — `src/plugins/launch-tab-remote.ts:61` `candidates: poolThenPrefix(input.declaration.tabLabelPrefix)`; the joined path at `src/plugins/launch-tab-remote-reuse.ts:68` already uses `launchLabelCandidates(declaration)`.
3. The remote test harness passes the request's label to `managers.remote.create` as its first argument and records it on `channels[n].label` — `src/plugins/launch-tab-remote.test.ts` `channels.push({ label, handlers })`.

## Existing functionality

1. `launchLabelCandidates` — `src/plugins/launch-tab-label.ts:15` — the shared candidate function reused by the addressed path.
2. `resolveLocalLaunchName` with `candidates` and `skip: tried` — `src/plugins/launch-tab-remote.ts:59` — unchanged; it already skips labels tried by a name-refusal retry whatever generator supplies them.
3. `harness()` in `src/plugins/launch-tab-remote.test.ts` — reused for both new tests with a declaration override on `h.input`.

## Implementation steps

1. In `src/plugins/launch-tab-remote.ts`, import `launchLabelCandidates` from `./launch-tab-label.js`, drop `poolThenPrefix` from the `./launch-tab-remote-reuse.js` import, and pass `launchLabelCandidates(input.declaration)` as the addressed launch's `candidates`. In `src/plugins/launch-tab-remote-reuse.ts`, delete the exported `poolThenPrefix` and the `../launch-name/check.js` import it alone used. Build with `$janissary/scripts/run.mjs check-diff`.
2. Add the two tests below, then run `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/tab-plugins.md` as described in Design decisions.

Observable example: `serve web on devbox` with no name opens a tab labelled `serve` rather than a pool name such as `atlas`.

## Tests

In `src/plugins/launch-tab-remote.test.ts`:

- `labels an unnamed addressed launch from its prefix alone for agentNamedTabs: false` — Requirement 1: with `h.input.declaration` set to a `serve` prefix and `agentNamedTabs: false`, `launchRemotePluginTab(h.input, 'serve-1', { remote: { address: 'devbox' } }, …)` returns `{ label: 'serve' }` and the channel opens under `serve`. Fails before the fix, when the label is drawn from the pool.
- `labels an unnamed joined launch from its prefix alone for agentNamedTabs: false` — Requirement 2: same declaration, `{ remote: { join: true } }` from a remote source tab with a ready workspace, returns `{ label: 'serve' }`.

Requirement 3 is structural; typecheck and lint confirm no remaining reference to the removed export.

## Out of scope

- The adopt path, which takes its recorded label and draws no candidates.
- The opt-in versus opt-out reading of `agentNamedTabs` for titles in `src/plugins/context.ts`.
- Pull request description changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manual check: in a scratch instance with a reachable SSH host, run `serve web on <host>` with no name; the new tab is labelled `serve`, and a second one `serve-2`. If it takes an agent-pool name, the fix is incomplete.
