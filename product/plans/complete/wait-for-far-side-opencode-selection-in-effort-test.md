# Make the far-side OpenCode effort test wait for session selection before asserting the run kept going

**Complexity: 1/10** — no production lines or files, 6 requirements on one test, 2 scenarios (p=3.36)

## Goal

Pull request #2464 lets a delegated OpenCode child run with a requested effort even when the model lists no matching variant, on the local host and on the far host alike. The far-side half of that promise is pinned by the `src/remote/serve-processes.test.ts` test "admits and spawns a delegated OpenCode child with a model and effort, naming the effort as its variant", but that test sleeps twenty real milliseconds and then only checks that the run's status text does not contain `failed`. It passes whether or not session selection has run by then, so a regression that brings the variant refusal back on the far host alone could pass it on a fast machine. This fix makes the test wait on a positive signal that selection reached its final step, let the rest of selection settle, and then require the run's status to be `running`. It changes no application code.

## Requirements

1. The test no longer sleeps a fixed real-time interval before reading the run's status. From the backlog entry: "replace `await new Promise((resolve) => { setTimeout(resolve, 20); })` with a `vi.waitFor` on the `session.get` read-back having been called".
2. The injected `OpenCodeApiRunner` fake records the API calls it receives, and the test waits until the `session.get` read-back is among them. From the backlog entry: "record the calls the injected `OpenCodeApiRunner` fake receives".
3. After the read-back, the test lets the remaining selection work settle before reading the status, so a refusal that lands after the read-back is also seen. From the entry's summary: "wait for session selection to finish before asserting the run kept going".
4. The test asserts from the far host's `harness` `status` action that the run's `status` is `running`, rather than only that the result does not contain `failed`. From the backlog entry: "assert from the far host's `harness` `status` action that the run's `status` is a non-terminal one such as `running`".
5. The existing command assertions stay. From the backlog entry: "Keep the existing command assertions."
6. The strengthened test fails when the removed `variants.includes(effort)` refusal is temporarily restored in `selectOpenCodeSession`, and passes again once it is removed. From the backlog entry: "Confirm the strengthened test fails when the removed `variants.includes(effort)` refusal is temporarily restored".

## Design decisions

- Record the first argument of each fake API call in a local array and wait on it with `vi.waitFor`, as the entry proposes. `session.get` is only issued by the read-back after the model has been applied (Assumption 2), so its presence proves selection got past the variant list and the model application.
- After the read-back is seen, yield to the event loop's next check phase with `setImmediate` before reading status. Everything selection does after the read-back is promise continuations with no I/O or timers (Assumption 3), so they have all run by then; this is an ordering guarantee, not a timed sleep. A two-line comment states why, since the reason is not visible from the test alone.
- Waiting for the first prompt to reach the child PTY was considered as a stronger signal that the run kept going, but far-side delivery has its own readiness and retry timing that this fixture does not drive, so it is out of scope.
- Assert on `structuredContent` with `toMatchObject({ runId: 'run-1', status: 'running' })`, the same shape the neighboring "fails the run when the delegated child cannot spawn" test uses for `failed`.

## Preserved behavior

1. The far-side OpenCode child is spawned with the inline model configuration carrying `<model>#<effort>`. The regression to prevent is losing the command assertions while reshaping the test. Pinned by the same `src/remote/serve-processes.test.ts` test's `buildHarnessCommand('opencode', model, 'high', …)` and `${model}#high` assertions, which stay unchanged.
2. A far-side run whose child cannot spawn settles `failed`. The regression to prevent is the status shape the new assertion relies on changing. Pinned by `src/remote/serve-processes.test.ts` "releases the lease and fails the run when the delegated child cannot spawn".

## Assumptions

1. Before this fix, the test sleeps and then checks text only. `src/remote/serve-processes.test.ts:1042` "await new Promise((resolve) => { setTimeout(resolve, 20); });" and `:1044` "expect(JSON.stringify(status)).not.toContain('failed');".
2. `session.get` is issued only by the read-back, after the variant enumeration and the model application. `src/harness/delegation/opencode-session.ts:36` "const variants = await session.variantsFor(model);", `:40` "if (!(await session.apply(model, effort))) {", `:43` "const measured = await session.measured();", and `measuredModel` "run(['session.get', '--param', `sessionID=${sessionId}`], cwd, signal)".
3. The far host's work after the read-back is promise continuations ending in a synchronous settle. `src/remote/serve-delegation-launch.ts:192` "const outcome = await selectOpenCodeSession(session, model, launch.effort);" and `:194` "if ('refusal' in outcome) this.failStartup(record, processId, outcome.refusal.reason ?? outcome.refusal.message);", where `failStartup` calls `settleRun` directly.
4. The fixture's model lists no variants while the launch asks for `high`. `src/remote/serve-processes.test.ts:1028` "variants: [] }" and `:1035` "effort: 'high'".

## Existing functionality

1. The `fixture(openCodeApi)` helper at `src/remote/serve-processes.test.ts:922` "function fixture(openCodeApi?: OpenCodeApiRunner)" already injects the API runner into `RemoteDelegation`, so recording calls needs only the fake itself.
2. The status assertion shape at `src/remote/serve-processes.test.ts:1068` "expect(status.structuredContent).toMatchObject({ runId: 'run-1', status: 'failed' });" is reused with `running`.

## Implementation steps

Build command for each step: `$janissary/scripts/run.mjs check-diff`.

1. In `src/remote/serve-processes.test.ts`, test "admits and spawns a delegated OpenCode child with a model and effort, naming the effort as its variant", add an `apiCalls` array the `openCodeApi` fake appends each call's first argument to. Replace the twenty-millisecond `setTimeout` with `vi.waitFor` on `apiCalls` containing `session.get`, followed by a commented `setImmediate` yield, and replace the `not.toContain('failed')` check with a `structuredContent` match on `status: 'running'`. Leave the command assertions as they are.
2. Temporarily restore `if (effort !== undefined && !variants.includes(effort))` returning an invalid-launch refusal in `selectOpenCodeSession`, run the test and confirm it fails because `session.get` is never called, then remove the restored lines again.

## Tests

The changed test is `src/remote/serve-processes.test.ts` "admits and spawns a delegated OpenCode child with a model and effort, naming the effort as its variant". It covers Requirements 1 through 5 directly. Requirement 6 is checked by the temporary source change in step 2, which must make the test fail with `session.get` missing from the recorded calls. A second throwaway check, making the fake's read-back report a different model, must make the status assertion fail with `failed`, showing Requirement 3's settle covers a refusal after the read-back. No other test changes and no application code changes.

## Out of scope

- Waiting for far-side prompt delivery to reach the child PTY.
- The local OpenCode selection tests in `src/harness/delegation/run.test.ts`.
- Spec, help, and documentation changes; `product/specs/harness.md` already says a far-side OpenCode child whose model lists no matching variant still runs.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes. Then restore the `variants.includes(effort)` refusal in `selectOpenCodeSession` in `src/harness/delegation/opencode-session.ts`, run `npx vitest run --project server src/remote/serve-processes.test.ts -t "naming the effort as its variant"`, and confirm it fails with `session.get` missing from the recorded calls; remove the restored lines and confirm it passes. A test that still passes with the refusal restored shows the change is incomplete.
