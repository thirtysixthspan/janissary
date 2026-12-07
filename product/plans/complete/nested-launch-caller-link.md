# Record a nested launch's direct caller run

**Complexity: 3/10** — ~12 added lines across 2 production files, 6 requirements, 4 test scenarios (p=4.59).

## Goal

A delegated child can itself launch runs through the `harness` tool, but nothing records which run owns the tab doing the launching: `RunLaunchOptions.callerRunId` exists and `RunRegistry.directChildren` follows it, yet only tests ever pass a value. Cancellation therefore reaches a grandchild only by accident, when settling the parent closes the child's tab and the tab close cancels the runs that tab owns. This change resolves the launching incarnation's run at the one shared launch boundary and passes its ID as `callerRunId`, so a parent's cancellation cascades through recorded caller links at every depth instead of depending on tab teardown.

## Requirements

1. A `harness` launch from a caller incarnation recorded as a run's child tab records that run's ID as the new run's direct caller. (Entry: "Record the launching run's own ID as its child's caller link".)
2. A launch from an ordinary caller tab that is no run's child records no direct caller. (Entry: "an ordinary caller tab with no run passes none".)
3. The direct caller is resolved from the caller's live incarnation, never its label, so a tab that reuses a child's label adopts no old run. (Entry's Proposal Risk: "the link must be resolved from the caller's live incarnation so a reused label cannot adopt an old run".)
4. Cancelling a parent run cancels a child launched through the recorded link without any tab being closed, and cancelling only descendants leaves the parent live. (Entry: "`cancelDescendants(parentRunId)` cancels the child through the recorded link without any tab close".)
5. The link is kept per run, so the existing recursive cascade reaches a grandchild through its own parent. (Spec `product/specs/harness.md` §Delegated run cancellation: "Closing a parent run cascades to its descendants through each child's direct caller link".)
6. The far-side launch records the same link from its remote caller's process-id incarnation; no second launch path is added. (Entry: "and the far-side launch in `src/remote/serve-delegation.ts`".)

## Design decisions

- **Resolve at the shared executor, not in `RunService.launch`.** `createHarnessExecutor` is the only production site that calls `RunService.launch`, and both hosts compose it, so one resolution covers the local and far-side launch. `RunService.launch` keeps its explicit `RunLaunchOptions` contract, which tests and future callers can still drive directly.
- **Reuse the incarnation lookup already used for caller-routed questions.** `RunService.clarificationTarget` resolves a caller to the run whose child tab it is through `RunRegistry.childRun(incarnation)`. Add a general `RunService.callerRun(caller)` for that lookup and have `clarificationTarget` delegate to it, so question routing and parent linking can never disagree about which run a child tab belongs to.
- **Store the link on the record at publication through the existing channel.** `RunLaunchOptions.callerRunId` already flows into `RunRecordInit.callerRunId`; no new field, registry index, or projection is needed.
- **Leave the cascade alone.** `RunLifecycle.cascade` already follows `directChildren` recursively and is already called by `cancelRun`, `cancelCaller`, and `cancelDescendants`. Recording the link is the whole fix.
- **Link even a settled parent.** A completed parent can leave its child tab open today, and linking to it still lets a later caller-tab close cascade from the parent record to the new child. The lookup's incarnation is never reused, so this cannot adopt an unrelated run.

## Preserved behavior

1. An explicitly supplied `callerRunId` still links and cascades. Keep `keeps the direct caller link on nested launches and cancels the whole branch` in `src/harness/delegation/run.test.ts` passing; the regression would be resolving a caller run that overrides or drops the explicit option.
2. Unrelated runs stay live when one branch is cancelled. Keep `cancels only the descendants and leaves the parent live` in `src/harness/delegation/run.test.ts` passing; the regression would be linking an ordinary caller to some run and cancelling it as a descendant.
3. Closing a caller tab still cancels its outstanding children, including a provisioning one. Keep `closing the caller tab cancels its outstanding children, including a provisioning one` in `src/harness/delegation/run.test.ts` passing; the regression would be changing `cancelCaller`'s ownership walk.
4. A matching retry still returns the original receipt and publishes no second record. Keep `returns the original receipt for a matching retry and publishes no second record` in `src/harness/delegation/run.test.ts` passing; the regression would be resolving the caller run before the retry lookup and creating a second record with a different link.

## Assumptions

1. `RunLaunchOptions` is `Readonly<{ callerRunId?: string }>` at `src/harness/delegation/run-service.ts:50`, and publication copies it: `...(options.callerRunId !== undefined && { callerRunId: options.callerRunId })`.
2. `RunRegistry.childRun` resolves by the never-reused incarnation: `record.childIncarnation === incarnation` at `src/harness/delegation/run-registry.ts:41`.
3. A local child's scoped bearer resolves to the same tab incarnation recorded on the run, per the comment at `src/harness/delegation/local-launch.ts:164`: "The child's scoped bearer resolves to this same tab incarnation at ingress".
4. A far-side caller incarnation is its process id, per `src/remote/serve-delegation.ts:34` (`remoteCaller`) and `src/remote/serve-delegation-launch.ts:106`: `attachRunChild(record, { label, processId, incarnation: processId }, this.now())`.
5. `createHarnessExecutor` is the only production launch site, at `src/harness/delegation/tool.ts:164`, composed by `src/mcp/executor.ts:78` and `src/remote/serve-delegation.ts:106`.
6. `RunLifecycle.cascade` follows direct caller links recursively at `src/harness/delegation/run-lifecycle.ts:156`, so no cascade change is required.

## Existing functionality

1. `RunRegistry.childRun` at `src/harness/delegation/run-registry.ts:41` is the incarnation-to-run lookup; reuse it rather than scanning records in the tool.
2. `RunService.clarificationTarget` at `src/harness/delegation/run-service.ts:194` already calls that lookup for the child half of question routing; generalize it instead of adding a second lookup.
3. `RunLaunchOptions.callerRunId` at `src/harness/delegation/run-service.ts:50` is the existing link channel into the record.
4. `RunLifecycle.cascade` at `src/harness/delegation/run-lifecycle.ts:156` already terminates the whole branch from a parent ID.
5. `createHarnessExecutor` at `src/harness/delegation/tool.ts:157` is the shared launch boundary for the local and far-side services.

## Implementation steps

1. In `src/harness/delegation/run-service.ts`, add `callerRun(caller: RunCaller): RunRecord | undefined` returning `this.runs.childRun(caller.incarnation)`, documented as the run whose child tab is this caller incarnation. Make `clarificationTarget(asker)` delegate to it, keeping its comment about never-reused incarnations. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/tool.ts`, in `createHarnessExecutor`'s `launch` case, resolve `service.callerRun(caller)` and call `service.launch(caller, request.launch, parent === undefined ? {} : { callerRunId: parent.runId })`. Leave `list` and the run-addressed actions unchanged. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
3. Add the tests below to `src/harness/delegation/run.test.ts`, importing `createHarnessExecutor` from `./tool.js` and using the existing `launchService()` fixture. In `src/remote/serve-mcp.test.ts`, tighten the far-side caller-close case: its shared session mock is now killed once for the direct child and once for the grandchild, so assert that total instead of the old single kill. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
4. Update `product/specs/harness.md`: in §Delegated run records or §Delegated run cancellation, state that a run launched from a delegated child's tab records that child's run as its direct caller, resolved by the caller's live incarnation, so the parent's cancellation reaches it without a tab close. No `help/` page describes the MCP `harness` tool's internal run links, so no help update applies.

## Tests

`src/harness/delegation/run.test.ts`, in the `run cancellation lifecycle` describe:

- A parent run whose child incarnation is attached launches a child through `createHarnessExecutor`; the child record's `callerRunId` is the parent's run ID, `cancelDescendants(parentRunId)` returns `['cancelled']`, the child settles `cancelled` and its stop handle runs once, and the parent stays `provisioning`. (Requirements 1 and 4.)
- A launch from an incarnation that is no run's child records no `callerRunId`. (Requirement 2.)
- A launch from a new incarnation that reuses a recorded child tab's label records no `callerRunId`. (Requirement 3.)

The existing `keeps the direct caller link on nested launches and cancels the whole branch` test continues to pin the depth behavior (Requirement 5), and the far-side path shares the executor under test (Requirement 6).

`src/remote/serve-mcp.test.ts`, in the far-side delegation describe:

- In `cancels a caller's run and its grandchild when the caller process closes`, the shared session mock is killed once for the direct child and once for the grandchild reached through the recorded link; assert two total kills instead of one. (Requirements 4 and 6.)

## Out of scope

- Closing a completed child's tab and releasing its workspace (a separate entry in `product/backlog/pull-request.md`).
- Settling a person-closed projected child as cancelled (a separate entry in `product/backlog/pull-request.md`).
- Carrying caller links across hosts or projecting them to the caller's client.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then run `npx vitest run src/harness/delegation/run.test.ts` and confirm the three new cases pass. To see them guard the fix, temporarily drop the `callerRunId` option from the launch case in `src/harness/delegation/tool.ts`: the first new case must fail because the child has no recorded caller and `cancelDescendants` returns `[]`; restore the line and it passes.
