<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request






* Make the far-side OpenCode effort test wait for session selection to finish before asserting the run kept going, instead of sleeping twenty real milliseconds.

Existing Issue: The serve-processes test that admits a far-side OpenCode launch with a model and effort checks that the run's status is not `failed` after a fixed 20 ms real-time `setTimeout`, so it passes whether or not session selection has run yet, and would still pass on a fast machine if the far host refused an effort the model lists no variant for. Severity: 2/10

Existing Risk: 3/10 - A regression that brings the variant refusal back on the far host alone can pass this test before selection settles, leaving the far-side half of the plan's requirement that a started OpenCode child keeps running unpinned.

Proposal Risk: 1/10 - The assertion waits on a positive signal that selection completed and checks a non-terminal status, so it fails deterministically on a refusal; the remaining risk is the signal itself changing with the OpenCode API fake.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "wait for far-side OpenCode selection before asserting the run kept running". In `src/remote/serve-processes.test.ts`, test "admits and spawns a delegated OpenCode child with a model and effort, naming the effort as its variant", record the calls the injected `OpenCodeApiRunner` fake receives and replace `await new Promise((resolve) => { setTimeout(resolve, 20); })` with a `vi.waitFor` on the `session.get` read-back having been called, then assert from the far host's `harness` `status` action that the run's `status` is a non-terminal one such as `running`, rather than only that the result does not contain `failed`. Keep the existing command assertions. Confirm the strengthened test fails when the removed `variants.includes(effort)` refusal is temporarily restored in `selectOpenCodeSession` in `src/harness/delegation/opencode-session.ts`, then restore it. Verify with `npm --silent run check:diff -- --quiet`.
