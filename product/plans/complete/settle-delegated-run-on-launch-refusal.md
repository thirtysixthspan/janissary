# Settle a delegated run failed when its launch is refused

**Complexity: 3/10** — ~22 added production lines across 4 files, 5 requirements, 3 test scenarios (p=4.75)

## Goal

A delegated launch that the harness refuses before it creates a tab returns the same bare `undefined` as a successful launch, so the run stays `provisioning` with no child until its deadline. Make the launch path report the refusal to the run so it settles `failed` at once with the refusal as its reason, and leave every existing launch outcome unchanged.

## Requirements

1. When the local launch-name check refuses a delegated launch, the run settles `failed` with the same refusal line the notifications feed shows, and no child tab is created.
2. The refusal reason reaches the run for every local refusal: a taken explicit label, a reserved system label, an invalid workspace name, a clash with an open tab, a sessions row or a running workspace, and a failed leftover-workspace removal.
3. When the caller tab is gone before the delegated launch starts, the run settles `failed` with a reason naming that caller tab, and no child tab is created.
4. An ordinary (non-delegated) `harness` launch keeps its current contract: a refusal still posts its notification and returns no error string, and no run is involved.
5. A successful delegated launch still reports `tab` then `started`, a provisioning failure still reports `tab` then `provisioning-failed`, and the close and exit settlements are unchanged.

## Design decisions

- Add a `refused` member to `HarnessLaunchOutcome` instead of changing `open`'s `string | undefined` return, because ordinary command callers read that return as "error string or success" while `spawnTab` already reports launch outcomes through `BackgroundLaunch.report` (see Assumption 3).
- Carry the exact refusal line out of `resolveLocalLaunchName` with an optional `onRefused` callback on its request, instead of changing its return type, which four existing callers read as `string | undefined` (see Assumption 2).
- Report the caller-tab-missing refusal from `open` before the name check, with its own message, because no launch-name line exists for it.
- Settle the refusal through the existing `RunLaunchOutcome` latch, so the deadline timer is cleared and a later close or exit changes nothing (see Assumption 4).

## Preserved behavior

1. A successful delegated launch opens the background tab in the caller group, leaves the active tab alone, and reports `tab` then `started`. Pinned by `HarnessTabSpawn background launch › reports the tab and PTY without focusing it, keeping every delegated flag on` in `src/harness/tab-spawn.test.ts`; the regression would be a refusal report or a focus change on the success path.
2. A workspace clone that rejects still settles the run failed with the clone's error. Pinned by `HarnessManager delegated launch › settles the run failed with the provisioning error` in `src/harness/manager.test.ts`.
3. A person closing the child tab still settles the run cancelled with `Child tab closed.`. Pinned by `HarnessManager delegated launch › settles cancelled with Child tab closed. when the child tab closes during provisioning`.
4. A child harness exit still settles the run failed with `Child harness exited.`, and a later close changes nothing. Pinned by `HarnessManager delegated launch › settles failed on an unexpected child exit, and a later close changes nothing`.
5. A launch that throws after creating a tab still settles failed with the thrown error and tears the tab down; one that throws earlier leaves every tab untouched. Pinned by `HarnessManager delegated launch › tears down the child tab, not one holding the base name, when the PTY spawn throws` and `› closes nothing when the launch throws before a tab is created`.

## Assumptions

1. `src/harness/manager.ts:145` `if (!creator) return undefined;` and `src/harness/manager.ts:159` `if (label === undefined) return undefined;` are the two refusals that return the same value as success; every later failure returns an error string or reports through `background`.
2. `src/launch-name/local.ts:66` `notify(managers, 'launch-refused', request.creator, result.message);` is where the refusal line is formed, so it is the only place that can hand the exact line to the run.
3. `src/harness/spawn-options.ts:64` `export type HarnessLaunchOutcome` is the delegated launch's report contract, and `src/harness/tab-spawn.ts:186` `background.report({ type: 'tab', label });` shows the report happens synchronously inside the launch.
4. `src/harness/delegation/local-launch.ts:86` `report(event: HarnessLaunchOutcome): void` is the single mapper from launch outcome to run settlement, and `src/harness/delegation/run-settlement.ts:36` `settleRun` latches the first terminal outcome and clears the deadline timer.

## Existing functionality

1. `BackgroundLaunch` at `src/harness/spawn-options.ts:71` already carries launch outcomes from the spawn path to the run, so a refusal is one more outcome rather than a new channel.
2. `settleRun` at `src/harness/delegation/run-settlement.ts:36` already latches the outcome and clears the deadline timer, so settling a refusal needs no new teardown.
3. `notify` at `src/launch-name/local.ts` already posts each refusal; the callback reuses that line instead of inventing a second wording.

## Implementation steps

1. Extend `HarnessLaunchOutcome` in `src/harness/spawn-options.ts` with `{ type: 'refused'; message: string }` and describe it in the union's doc comment: a launch the harness refuses before creating a tab reports `refused` alone. Check: `$janissary/scripts/run.mjs check-diff`.
2. Add the optional `onRefused` callback to `LocalLaunchName` in `src/launch-name/local.ts` and route every refusal, including the leftover-removal failure in `clearLeftover`, through one helper that posts the notification and calls the callback with the same line. Check: `$janissary/scripts/run.mjs check-diff`.
3. In `src/harness/manager.ts`, report `refused` with a caller-gone message when the creator tab is missing, and pass an `onRefused` that reports `refused` when resolving the launch name. Keep every return value unchanged. Check: `$janissary/scripts/run.mjs check-diff`.
4. Handle `refused` in `RunLaunchOutcome.report` in `src/harness/delegation/local-launch.ts` by settling failed with the message, and update the class comment to name a refusal among the mapped outcomes. Check: `$janissary/scripts/run.mjs check-diff`.
5. Add the two tests described below, then update `product/specs/harness.md` so the Delegated child launch section says a refused launch settles failed with the refusal and opens no tab. Check: `$janissary/scripts/run.mjs check-diff`.

## Tests

In `src/harness/manager.test.ts`, under `HarnessManager delegated launch`, extend the `delegatedLaunch` helper to pass optional launch options to `LocalLaunch.start`:

- A taken explicit label (`start({ label: 'janus' })`) settles the run failed with `Cannot launch "janus": a tab named "janus" is already open.` and leaves the tab list unchanged, covering Requirements 1, 2, and the tab-creation half of 1.
- Removing the caller tab before the queued start settles the run failed with the caller-gone reason and adds no tab, covering Requirement 3.
- Every existing delegated launch, cancellation, close, exit, and throw test keeps passing unchanged, covering Requirements 4 and 5.

## Out of scope

- Remote delegated launches: the delegated launch is local-only today.
- Changing `resolveLocalLaunchName`'s return type or its other callers.
- Retrying a refused launch under another name.
- User and developer documentation: it is owned by `update-documentation.md`, not by this plan.

## Verification

`$janissary/scripts/run.mjs check-diff` passes. Manually: read the two new tests and confirm each asserts both the run's `failed` reason and that no tab was added; read the `git diff product/specs/harness.md` and confirm the Delegated child launch section now states the refused-launch behavior without restating the launch-name refusal wording.
