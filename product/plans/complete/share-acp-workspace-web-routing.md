# Route granted subagent web commands through the workspace runner

**Complexity: 4/10** — ~39 added lines across 3 production files, with 9 verification scenarios (p=5.11).

## Goal

Let local subagents execute the web commands already exposed by their roles. Share the search and fetch dispatcher with remote-hosted ACP so both paths use the native web parsers and provider behavior.

## Requirements

1. A local subagent can execute a valid `web search` as a workspace step when the role and command settings permit it. The backlog says local subagents should “execute their granted web tools alongside remote sessions.”
2. A local subagent can execute a valid `web fetch` as a workspace step under the same conditions and receive the native fetch result. This satisfies the same granted-tool requirement for fetch.
3. A malformed search or fetch returns its own usage and makes no provider call. The backlog asks to use `parseWebFetch` and `parseWebSearch` and “falling back to `WEB_USAGE`” for a bare or unknown web subcommand.
4. A local subagent passes its run signal into either provider call. The backlog requires tests that verify both commands reach their runners “with the abort signal.”
5. A provider disable during a local subagent step is attributed to the caller tab. The proposal specifies `reportProviderDisabled(managers, run.caller.label)`.

## Design decisions

- Move web dispatch into `runWorkspaceCommandIn` while keeping the synchronous usage and asynchronous provider result contract. Use the existing general web command predicate and per-subcommand parsers.
- Add one optional dependency object for the web branch. Read the local token cache and use the host fetch by default. Let remote ACP supply the merged token object it already owns and omit the optional provider disable callback.
- Pass the local subagent callback at its existing workspace execution boundary. Leave tool grants, disabled command handling, provider policy, and caller-side command classification with their current owners.
- Keep the tab-aware core prompt route so local ACP fallback on a remote tab continues to look up the tab's remote connection.

## Preserved behavior

1. A file command still reads under the workspace root, guarding against accidentally evaluating it on the caller side. `src/acp/workspace-runner.test.ts` covers this in “reads from the target root.”
2. Remote web calls retain their workspace tokens and cancellation signal and do not post a local provider notification. `src/remote/serve-acp-loop.test.ts` covers this in “runs a web line with the workspace tokens and the run signal.”
3. A granted core prompt still uses the tab-aware runner, guarding against running a fallback session's web call on the wrong host. `src/acp/run-prompt.test.ts` covers this in “runs a granted web fetch through the tab runner with the prompt signal.”
4. A disabled core tool is refused before invoking its route, guarding against bypassing the agent-access setting. `src/acp/run-prompt.test.ts` covers this in “refuses a disabled web fetch synchronously without calling the tab runner.”

## Assumptions

1. `src/acp/tool-table.ts:88` declares `runsOn: 'workspace'` for the existing web tool. Local subagents already receive its gate and primer through the core loop.
2. `src/remote/serve-acp.ts:104` passes `this.tokens` to the remote loop. An explicitly empty object is still the remote workspace's token set.
3. `src/subagent/attempt-host.ts:36` uses `run.abortController.signal` for workspace commands. Cancelling the launching prompt is independent of this signal.

## Existing functionality

1. `src/remote/serve-acp-loop.ts:17` has `webWorkspaceCommand`, the existing native parser and provider sequence to move into the common runner.
2. `src/acp/workspace-runner.ts:18` already owns local workspace command dispatch for both hosts.
3. `src/web/disabled-notice.ts:4` exposes `reportProviderDisabled` for the existing caller-attributed provider disable notification.
4. `src/acp/run-prompt.ts:131` uses `runWebInTab`, the existing typed and tab-aware web path.

## Implementation steps

1. Move search and fetch dispatch to `src/acp/workspace-runner.ts` and accept optional tokens, fetch, and provider-disable reporting. Run `$janissary/scripts/run.mjs check-diff`.
2. Delegate the remote loop to the shared web and file dispatcher and supply its existing token set. Wire the local subagent host's caller-attributed reporter and update existing spy expectations for the fourth argument. Run `$janissary/scripts/run.mjs check-diff`.
3. Record the corrected tool availability in `product/specs/subagent.md`, `product/specs/acp.md`, `product/specs/web-search.md`, and `product/specs/web-fetch.md`. Adjust the sections that describe web tool availability in `help/web.md` and `documentation/user-documentation/advanced-agents/acp-agent.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- In `src/acp/workspace-runner.test.ts`, pass a normalized search with injected dependencies and check the parsed request and exact signal. Pass a valid fetch with defaults and check the local token cache and fetch dependency. Check that a bare or unknown web command returns both usage lines, and malformed search or fetch returns its own usage without calling a provider.
- In `src/subagent/attempt-host.test.ts`, send a search and fetch through the real workspace dispatcher with fake web providers. Check that each returns the provider result and uses the run's signal. Invoke the callback from a provider and check the notification is attributed to the caller. Before this fix the dispatcher would return file read usage and neither provider would run.
- Keep the existing remote, prompt, and driver suites green for token identity, remote workspace step frames, cancellation, gate refusals, and tab-aware routing.

## Out of scope

Changes to role grants, the autonomous agent command policy, typed web commands, tab-aware fallback routing, provider selection, destination policy, or cancellation semantics.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and the focused workspace runner, subagent attempt host and attempt, remote ACP loop, and core ACP driver and prompt suites. In the network-free subagent host fixture, send `web search test query` and `web fetch https://example.com/page` with stubbed providers. Each must return the matching provider's fixture result through the workspace route. A file usage line, mismatched signal, or unexpected caller-side dispatch fails the check.
