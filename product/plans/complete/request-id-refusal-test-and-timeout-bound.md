# Cover the blank request-id refusal with a test and state the timeout's lower bound in the harness spec

**Complexity: 1/10** — no production lines or files changed; 4 requirements and 3 test scenarios (p=3.22).

## Goal

Launch admission already refuses a blank request ID and a timeout outside 0–24 hours, but only the timeout range is tested and the harness spec states just the timeout's upper bound. Pin the untested request-id branch and make the spec name both timeout bounds so a caller implementing from the spec cannot believe a negative timeout is accepted.

## Requirements

1. Launch admission refuses an empty request ID with `invalid_request`.
2. Launch admission refuses a whitespace-only request ID with `invalid_request`.
3. Launch admission accepts a normal request ID and keeps it verbatim on the normalized launch.
4. The "Delegated launch admission and retries" section of `product/specs/harness.md` states that a supplied timeout is a whole number of milliseconds from 0 to 24 hours.

## Design decisions

- Keep the new cases in the existing `describe('launch admission', …)` block in `src/harness/delegation/run.test.ts`, beside the blank-command, memory-id, and timeout tests they mirror.
- Assert refusal with `toMatchObject({ refusal: { error: 'invalid_request' } })`, matching the neighboring tests. The rest of each request is valid, so only the request-id check can produce the refusal.
- Assert the accepted case with `toEqual` on the whole launch so the request ID is pinned as preserved, not merely admitted.
- Change only the timeout clause of the spec sentence; leave the harness, command, memory-id, and context wording untouched.

## Preserved behavior

1. The memory-id rule must continue to accept a lowercase UUID and refuse malformed values; `src/harness/delegation/run.test.ts` "checks a supplied memory id with the memory store pattern" pins it. The regression to avoid is a request-id test that accidentally loosens or duplicates the memory-id check.
2. The timeout rule must continue to admit 0, 1, and 24 hours and refuse negative, fractional, over-maximum, `NaN`, and infinite values; `src/harness/delegation/run.test.ts` "admits a whole timeout up to 24 hours and refuses anything outside it" pins it. The spec rewording must not change the enforced range.
3. A blank command must still be refused; `src/harness/delegation/run.test.ts` "refuses a blank or missing command" pins the neighboring blank-string validation. The new test must not be written in a way that makes a command-blank regression pass.

## Assumptions

1. `src/harness/delegation/admission.ts:101` `checkRequestId` admits `undefined` or a string whose `trim()` is nonempty and otherwise returns `invalidLaunch('requestId must not be blank.')`.
2. `src/harness/delegation/admission.ts:91` `isLaunchTimeout` returns true only for `Number.isSafeInteger(value) && value >= 0 && value <= MAX_LAUNCH_TIMEOUT_MS`, so the lower bound is 0.
3. `src/harness/delegation/run.test.ts:325` is the timeout test and `src/harness/delegation/run.test.ts:315` is the memory-id test, both inside the launch admission describe.
4. `product/specs/harness.md:462` currently reads "a supplied timeout must be a whole number of milliseconds no greater than 24 hours", naming only the upper bound.

## Existing functionality

1. `admitLaunch` in `src/harness/delegation/admission.ts:123` already chains `checkTimeout` and `checkRequestId`, so the repair needs no production change.
2. The neighboring launch admission tests in `src/harness/delegation/run.test.ts` already establish the loop-over-values style for boundary and refusal cases.

## Implementation steps

1. In `src/harness/delegation/run.test.ts`, inside `describe('launch admission', …)`, add one `it` after the timeout test: assert that `admitLaunch({ harness: 'claude', command: 'go', requestId: 'req-1' })` equals the normalized launch carrying `requestId: 'req-1'`, then loop over `['', '   \n\t ']` and assert each is refused with `invalid_request`. Run `$janissary/scripts/run.mjs check-diff` and keep it green.
2. In `product/specs/harness.md`, in the "Delegated launch admission and retries" paragraph, replace "no greater than 24 hours" with "from 0 to 24 hours" so the sentence states both bounds. Run `$janissary/scripts/run.mjs check-diff` again and keep it green.

## Tests

- `src/harness/delegation/run.test.ts`, launch admission describe, one new test "refuses a blank request id and admits a normal one":
  - request ID `req-1` is admitted and preserved (Requirement 3);
  - request ID `''` is refused with `invalid_request` (Requirement 1);
  - request ID `'   \n\t '` is refused with `invalid_request` (Requirement 2).

## Out of scope

- Any production code change: admission already enforces both rules.
- The timeout and memory-id tests, which already cover the rest of their ranges.
- Help pages: no command, flag, or key binding changes.
- `documentation/user-documentation/` and `documentation/developer-documentation/`, which are owned by `update-documentation.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the server tests pass. Then read `product/specs/harness.md` §Delegated launch admission and retries and confirm the timeout sentence says "from 0 to 24 hours" while the rest of the paragraph is unchanged; run `npx vitest run src/harness/delegation/run.test.ts` and confirm the new request-id test and the existing timeout and memory-id tests all pass. Removing the `checkRequestId` call from `admitLaunch` would make the two refusal assertions fail, which is the regression the test guards.
