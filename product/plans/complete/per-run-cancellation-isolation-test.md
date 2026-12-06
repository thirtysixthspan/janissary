# Replace the vacuous ACP-prompt abort test with a per-run cancellation isolation test

**Complexity: 1/10** — no production lines or files changed; 5 requirements and 2 new test scenarios (p=3.25).

## Goal

The test `leaves a run live when its caller aborts an unrelated ACP prompt` in `src/harness/delegation/run.test.ts` creates a fresh `AbortController`, aborts it, and then asserts that a launched run record is untouched. That controller is never connected to the service or the record, so the test passes no matter how prompt aborts are wired and cannot catch the regression its name and the spec sentence in `product/specs/harness.md` §Delegated run cancellation claim to pin. Replace it with a test that pins the per-run isolation the cancellation lifecycle actually owns: two records in one registry, cancel only the first through `RunLifecycle`, and assert the first record's token is aborted and its status terminal while the second stays provisioning with an un-aborted token and untouched status. The caller-prompt direction cannot be tested until the launch path threads the caller's prompt controller into the run, so name that missing seam in a short comment instead of asserting it against a local controller.

## Requirements

1. Two records are published in the same `RunRegistry` before anything is cancelled.
2. Cancelling the first record through `RunLifecycle.cancelRun` returns `cancelled`, and the first record ends with `status` and `terminalStatus` both `cancelled` and its `abortController.signal.aborted` true.
3. The second record is untouched by that cancel: `status` stays `provisioning`, `terminalStatus` stays undefined, and `abortController.signal.aborted` stays false.
4. A short comment in the suite names the caller-prompt seam that is not wired yet, instead of asserting anything about a local `AbortController`.
5. The existing repeated-cancel and paused-run cases are unchanged and keep passing.

## Design decisions

- **Use `lifecycleFixture()` rather than `launchService()`.** The behavior under test is `RunLifecycle`'s per-record cancellation, and the fixture already supplies a `RunRegistry` plus a deterministic clock. Launching through the service would add admission and retry layers the test is not about.
- **Give both records the same caller.** Sharing a caller proves the isolation is per record, not per caller: the second record must survive even though it is owned by the same caller incarnation as the first.
- **Leave the records unlinked.** Neither record has a `callerRunId`, so the cascade after cancelling the first has nothing to reach. This isolates the assertion to the named run's own settlement.
- **Assert `terminalStatus` explicitly, not only `status`.** The terminal latch is what makes the first record settled rather than merely cancelled-looking, and the second record's undefined `terminalStatus` is the untouched half of the same assertion.
- **A comment, not a test, for the caller-prompt direction.** The launch path does not thread the caller's prompt controller into the run, so any assertion about it would have to invent a local controller, which is exactly the vacuity being removed. The comment records the seam for the change that wires it.

## Preserved behavior

1. A repeated cancel of an already settled run returns its existing terminal status and leaves its result unchanged. Keep `returns the existing terminal status on a repeated cancel and leaves the result unchanged` in `src/harness/delegation/run.test.ts` passing; the regression to avoid is a replacement test that cancels twice or aborts an already settled record.
2. Cancelling a paused run clears its pending `resumeAt`. Keep `cancels a paused run and clears its pending resume` passing; the replacement must not restructure the suite in a way that drops it.
3. A cancel still stops a registered child handle and cancels an in-flight workspace exactly once. Keep `installs the token before the workspace request and cancels it without spawning the child` and `spawns the child once the workspace is ready and stops it on a later cancel` passing.

## Assumptions

1. `src/harness/delegation/run.test.ts:459` `function lifecycleFixture(): { registry: RunRegistry; lifecycle: RunLifecycle }` already builds the registry and lifecycle used by the surrounding cases.
2. `src/harness/delegation/run-record.ts:47` each `RunRecord` carries its own `readonly abortController: AbortController`, created per record in `createRunRecord` (`src/harness/delegation/run-record.ts:67`), so two published records never share a token.
3. `src/harness/delegation/run-lifecycle.ts:55` `cancelRun(runId: string, reason: string = RUN_CANCELLED_REASON): RunStatus | undefined` settles only the record it names and then cascades through that record's direct children.
4. `src/harness/delegation/run-lifecycle.ts:118` `settleCancelled` aborts `record.abortController` before settling the run `cancelled`.
5. `src/harness/delegation/run.test.ts:710` is the vacuous case being replaced, inside the `run cancellation lifecycle` describe.
6. `product/specs/harness.md:466` §Delegated run cancellation ends with "It is driven by the run's own cancellation, so aborting an unrelated prompt in the caller's harness leaves a delegated run live."

## Existing functionality

1. `lifecycleFixture()` in `src/harness/delegation/run.test.ts:459` already returns the registry and lifecycle pair used by `closing a parent cancels its child and grandchild through direct caller links`, which publishes several records in one registry and asserts per-record outcomes. Reuse its shape.
2. `RunRegistry.publish` in `src/harness/delegation/run-registry.ts` creates one record per `runId` with a fresh `AbortController`, so no new fixture or fake is needed.
3. The `run cancellation lifecycle` suite already distinguishes terminal from non-terminal records with direct `status` and `abortController.signal.aborted` assertions, as in `installs the token before the workspace request and cancels it without spawning the child`.

## Implementation steps

1. In `src/harness/delegation/run.test.ts`, inside `describe('run cancellation lifecycle', …)`, replace the `it('leaves a run live when its caller aborts an unrelated ACP prompt', …)` case with a case named for what it pins, such as `cancels only the run it names and leaves a sibling run live in the same registry`. Publish `run-1` and `run-2` from the same caller in one `lifecycleFixture()` registry, call `lifecycle.cancelRun('run-1')`, and assert the first record is `cancelled` in both `status` and `terminalStatus` with an aborted signal, while the second is still `provisioning` with an undefined `terminalStatus` and an un-aborted signal. Add a two-line comment beside the case naming the caller-prompt seam that is not wired into the run yet. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/harness.md` §Delegated run cancellation, add one sentence to the idempotence paragraph: cancellation is scoped to the named run and its descendants, and every other run keeps its status and stays live even when it shares a caller with the cancelled one. Leave the rest of the section untouched. Checkpoint: `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/harness/delegation/run.test.ts`, `run cancellation lifecycle` suite:

- The replacement case: two records in one registry, `cancelRun('run-1')` returns `cancelled`; `run-1` has `status` and `terminalStatus` `cancelled` and an aborted signal; `run-2` stays `provisioning` with no terminal status and an un-aborted signal (Requirements 1–3).
- The existing repeated-cancel, paused-run, workspace-cancel, and child-stop cases keep passing unchanged (Requirements 5, Preserved behavior 1–3).
- The suite comment names the caller-prompt seam (Requirement 4); it is not an assertion.

## Out of scope

- Threading the caller's ACP prompt controller into the run so the abort direction can be asserted; that is the missing seam the comment records.
- Any production code change: the lifecycle already isolates records, and this repair only replaces fictional coverage with real coverage.
- Help pages: no command, flag, or key binding changes.
- `documentation/user-documentation/` and `documentation/developer-documentation/`, which are owned by `update-documentation.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the server tests pass. Then run `npx vitest run src/harness/delegation/run.test.ts` and confirm the replacement case passes alongside the repeated-cancel and paused-run cases. To show the replacement is not vacuous, the old case would still pass if `cancelRun` aborted every record in the registry, because its `acpPrompt` controller is unrelated to the service; the new case fails on either half of that regression because it asserts the sibling's signal and status directly. Read `product/specs/harness.md` §Delegated run cancellation and confirm the new sentence is present and the rest of the section is unchanged.
