# Route the local caller-targeted question before the panel-tab lookup

**Complexity: 2/10** — ~12 added lines in 1 file, 5 requirements, 2 scenarios (p=4.12)

## Goal

`createLocalExecutor` reaches its `audience: 'caller'` branch only after `resolveQuestionTab` and the `mcpUsed` flip on the tab the call names, so a caller-routed question naming an unknown `tab` is refused `No tab named …` on the local host but routed to the caller on the far side, whose executor branches on `audience` before anything reads `tab`. No test drives a successful caller-routed question, or its error outcome, through the local executor with a resolved identity, so the local formatting and error mapping could regress with every test green. This change routes the caller-targeted question first, so both hosts route the same way, and pins the local success and error paths through the executor.

## Requirements

1. A local `question` call with `audience` `caller` and a resolved child identity is routed to the child's immediate caller even when its `tab` names no open tab. From the backlog entry: "move the `request.audience === 'caller'` branch ahead of `resolveQuestionTab` so it matches the far side".
2. Through the local executor, a caller-routed question answered with the `harness` tool's `answer` action returns the formatted answer text as a non-error result. From the backlog entry: "answer it through the `answer` action, and expect the formatted answer text".
3. Through the local executor, a caller-routed question whose run has already settled returns `The delegated run has ended.` as an error result. From the backlog entry: "one where the run settles first, expecting the error result".
4. A caller-routed question still turns the asking harness's MCP flag to in use and marks state dirty, marking the asking child's own tab rather than the tab the call names. From `product/specs/tabs.md`: "Once the harness first asks a question, the icon turns green".
5. A caller-routed question opens no panel on any tab. From `product/specs/agent-questions.md`: "a delegated child's question is not shown in the panel".

## Design decisions

- Branch on `request.audience === 'caller'` first in the local question executor, before `resolveQuestionTab`, mirroring `createFarSideExecutor`, which never reads `tab` for a caller-targeted question (Assumption 2).
- Mark the asking tab, found by the identity's label and checked against its incarnation, as using MCP; a caller-targeted question is still the harness asking a question, and the identity is the only reliable name for the asker once `tab` is no longer consulted (Assumptions 3 and 4).
- Leave the panel path unchanged: it still resolves `tab`, flips the flag on that tab, and returns `No tab named …` for an unknown one.
- Drive the new tests through `createLocalExecutor` against the per-Managers service from `localDelegationService`, since that is the service the executor reads, with a stubbed `openDelegated` so the queued child start opens nothing.

## Preserved behavior

1. A panel question cancelled by the user still returns `Question cancelled.`; regression: the reordered branch swallowing the panel path. Pinned by `src/mcp/executor.test.ts` "returns Question cancelled. when the user cancels in the panel".
2. A panel question naming an unknown tab is still refused with the exact no-tab error and registers nothing; regression: the reorder dropping the tab check for the panel path. Pinned by `src/mcp/executor.test.ts` "returns an exact no-tab error without registering or notifying".
3. A panel question still flips the named tab's MCP flag and emits a dirty state; regression: the flag moving off the panel path. Pinned by `src/mcp/executor.test.ts` "marks the harness view as using MCP and emits a dirty state before registering".
4. A caller-routed question with no resolved identity is still refused with `audience caller needs a delegated child session.`; regression: the early branch skipping the identity check. Pinned by `src/mcp/executor.test.ts` "refuses a caller-routed question without a delegated identity".
5. A delegated child that omits `audience` still reaches the human panel; regression: the early branch catching every question from a delegated identity. Pinned by `src/mcp/executor.test.ts` "keeps a delegated child on the human panel when audience is omitted".

## Assumptions

1. `src/mcp/executor.ts:57` — `const tab = resolveQuestionTab(managers.tab.tabs, request.tab, restoredTab);` and `if (!tab) return { text: QUESTION_ERROR.noTab(request.tab), isError: true };` run before `if (request.audience === 'caller')` at line 62.
2. `src/remote/serve-mcp-executor.ts:25` — `callerQuestion !== undefined && args.audience === 'caller' ? await callerQuestion(...) : await relay(...)` routes on `audience` without reading `tab`.
3. `src/mcp/executor.ts:27` — `callerFor` returns `{ label: identity.sourceId, incarnation: identity.incarnation }`, and `src/mcp/manager.ts:144` registers each scoped bearer with `sourceId: label`, so the identity's label is the asking tab's label.
4. `src/harness/delegation/caller-question.ts:164` — `tabIncarnation(tab) !== caller.incarnation` is the existing check that a label still belongs to the recorded incarnation.
5. `src/harness/delegation/run-service.ts:122` — the child start is queued in a microtask through `startRun`, and `local-launch.ts` calls `managers.harness.openDelegated`, so a stub that returns nothing leaves the run provisioning with no tab opened.

## Existing functionality

1. `src/harness/delegation/caller-question.ts:221` — `askCaller` is the routing and wait the local branch keeps calling unchanged.
2. `src/harness/delegation/local-service.ts:10` — `localDelegationService(managers)` returns the per-Managers `RunService` the executor and the `harness` tool share; tests launch runs on it.
3. `src/harness/delegation/run-settlement.ts` — `attachRunChild` and `settleRun` set up the child identity and the settled run, as the existing `caller-routed questions` block in `src/mcp/executor.test.ts:370` does.
4. `src/tab/runtime.ts:9` — `tabIncarnation` reads a tab's incarnation for the asking-tab check.

## Implementation steps

1. In `src/mcp/executor.ts`, move the `audience === 'caller'` branch to the top of the question executor. In it, resolve the asker from the identity, refuse `noCaller` when there is none, mark the asking tab (by label, only when its `tabIncarnation` matches) as using MCP and emit the dirty state, then call `askCaller` and map the outcome as today. The panel path below keeps `resolveQuestionTab`, its no-tab error, its flag flip, and the registration unchanged. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the tests below to `src/mcp/executor.test.ts`. Build: `$janissary/scripts/run.mjs check-diff`.
3. In the caller-audience paragraph of `product/specs/agent-questions.md`, say that a caller-targeted question does not use `tab` to route, so an unknown tab is not refused, on either host. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

1. `src/mcp/executor.test.ts`: execute `question` with `audience` `caller`, `tab` naming no open tab, and identity `{ sourceId: 'child-a', incarnation: 'a-inc' }` against a run launched on `localDelegationService(managers)` for the root caller and attached to that child; expect the prompt typed into the root's terminal, no panel question on any tab, the child tab's MCP flag set; then execute `harness` `answer` as the root with the pending question ID and expect `{ text: '3000', isError: false }` (Requirements 1, 2, 4, 5).
2. `src/mcp/executor.test.ts`: the same setup with the run settled before the call; expect `{ text: 'The delegated run has ended.', isError: true }` and no prompt typed (Requirement 3).

## Out of scope

- Changing the far-side executor or the caller-question wait itself.
- Validating `tab` for a caller-targeted question; neither host uses it to route.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manual check: temporarily move the `audience === 'caller'` branch back below `resolveQuestionTab` and confirm test 1 fails with `No tab named "…"`; restore the order and confirm both tests pass.
