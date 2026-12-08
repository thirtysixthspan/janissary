# Pin the panel question's unchanged run status in its delivery test

**Complexity: 1/10** — ~3 added test lines, 1 test file, 2 requirements (p=3.36)

## Goal

Preserved behavior 3 of `product/plans/complete/harness-spec-waiting-status-scope.md` says an ordinary panel question blocks delivery without a status transition. Its named pin, `writes nothing while an ordinary question is pending on the child tab, then delivers once cleared` in `src/harness/delegation/delivery.test.ts`, asserts only that delivery is blocked and later resumes, so a regression that transitioned the run to `waiting_for_input` for a panel question would still pass. This plan adds the missing status assertions to that test so the preserved guarantee is actually pinned. No production behavior changes.

## Requirements

1. While the ordinary panel question is pending on the child tab, the run's status remains `running`.
2. After the panel question clears and delivery resumes, the run's status remains `running`.

Both come from preserved behavior 3 of `product/plans/complete/harness-spec-waiting-status-scope.md` and from `product/specs/harness.md` § Delegated prompt delivery: "A question open on the child's own tab through the ordinary question panel blocks prompt delivery without changing the run's status."

## Design decisions

- Use the `record` already returned by the `drain` helper rather than a new fixture; the helper returns the `RunRecord` whose status the test observes.
- Assert the status at both moments the test already distinguishes: while `terminal.needsInput` is true, after ticks that would have delivered, and after it clears and the prompt is delivered. The first catches a transition on pending; the second catches a transition that only clears later.
- Touch no production file: `beginClarification` in `src/harness/delegation/caller-question.ts` is the only producer of `waiting_for_input`, so the assertion must hold without a code change.

## Preserved behavior

1. Delivery stays blocked while the panel question is pending and delivers once cleared. Pinned by the same test's existing `expect(input).not.toHaveBeenCalled()` and `expect(input).toHaveBeenCalledWith('pty-1', 'task')` assertions, which stay unchanged.
2. A caller-routed question still transitions the run to `waiting_for_input` and back. Pinned by `stays blocked on a pending caller question even when the screen looks idle, then delivers once answered` (`src/harness/delegation/delivery.test.ts:270`).
3. A usage-limit pause still transitions to `waiting_for_usage_limit` and resumes. Pinned by `stays blocked on a usage-limit pause whose screen looks idle until the resume clears` (`src/harness/delegation/delivery.test.ts:292`).

## Assumptions

1. `src/harness/delegation/delivery.test.ts:47` `type Drain = { record: RunRecord; ... }` and `drain` at line 59 return the `record` they built, so the test can destructure it without a new helper.
2. `src/harness/delegation/delivery.ts:37` `deliveryBlocked` returns true for `terminal?.needsInput === true` regardless of the run's status, so the panel question alone explains the block.
3. `src/harness/delegation/caller-question.ts:65` `transitionRun(record, { status: 'waiting_for_input', now: now() });` is the only production producer of `waiting_for_input`.
4. `runningRecord` at `src/harness/delegation/delivery.test.ts:37` transitions the record to `running` before the test starts, so `running` is the expected status at both assertions.

## Existing functionality

1. `src/harness/delegation/delivery.test.ts:320` already has the test and its two delivery assertions; this plan only adds status assertions to it.
2. Neighboring delegation tests already assert `record.status` directly (`src/harness/delegation/delivery.test.ts:280`, `:287`, `:313`), so `.toBe('running')` matches the surrounding style.

## Implementation steps

1. In `src/harness/delegation/delivery.test.ts`, include `record` in the test's destructuring of `drain(['task'])`.
2. Add `expect(record.status).toBe('running');` after the `await tick(3)` block that proves no write while `needsInput` is true.
3. Add `expect(record.status).toBe('running');` after the final `await tick()` that proves the prompt is delivered once cleared.
4. Run `$janissary/scripts/run.mjs check-diff` (equivalently `npm --silent run check:diff -- --quiet`).

## Tests

Extend the existing test `writes nothing while an ordinary question is pending on the child tab, then delivers once cleared` in `src/harness/delegation/delivery.test.ts`. The assertion while the panel question is pending covers requirement 1, and the assertion after it clears covers requirement 2. The existing block-and-deliver assertions remain. No new test file is needed.

## Out of scope

- Any production change that would make a panel question transition the run; the design deliberately reserves `waiting_for_input` for caller-routed questions.
- `product/specs/harness.md`: § Delegated prompt delivery already states that a panel question blocks delivery without changing the run's status, so there is no spec behavior to add.
- User and developer documentation under `documentation/`, which is owned by `update-documentation.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm the delegation tests pass. Then read the amended test and confirm it asserts `record.status` is `running` both while `terminal.needsInput` is true and after it is cleared; a missing assertion, or one placed after `needsInput` is reset, would leave the regression unpinned. For a focused check, run `npx vitest run --project server src/harness/delegation/delivery.test.ts`.
