# Pin the keep-alive safe-integer boundary at the largest safe integer

**Complexity: 2/10** — 0 production lines added, 0 production files edited, 7 requirements, 11 scenarios (p=3.96)

## Goal

Close the test gap named in the pull-request backlog entry: the keep-alive setting's safe-integer upper boundary is exercised only on the refusing side (`Number.MAX_SAFE_INTEGER + 1`), never at `Number.MAX_SAFE_INTEGER` itself, and the stored/wire guard is not tested against unsafe or fractional limit values. This is a test-only repair; no production behavior changes.

## Requirements

1. `checkKeepAliveSetting` accepts `Number.MAX_SAFE_INTEGER` as a bare interval.
2. `checkKeepAliveSetting` accepts a limit equal to the interval at `Number.MAX_SAFE_INTEGER`, and a `Number.MAX_SAFE_INTEGER` limit beside a small interval.
3. `checkKeepAliveSetting` refuses `Number.MAX_SAFE_INTEGER + 1` as a limit with `bad-limit`.
4. `readKeepAliveMinutes` reads the digit string for `Number.MAX_SAFE_INTEGER` as that number.
5. `isKeepAliveSetting` accepts a setting whose `minutes` is `Number.MAX_SAFE_INTEGER`, with and without an equal `limitMinutes`, and a `Number.MAX_SAFE_INTEGER` limit beside a small interval.
6. `isKeepAliveSetting` refuses a setting whose `minutes` is `Number.MAX_SAFE_INTEGER + 1`.
7. `isKeepAliveSetting` refuses a fractional `limitMinutes` and a `limitMinutes` of `Number.MAX_SAFE_INTEGER + 1`, even though both are at least a small interval.

## Design decisions

- Add the missing cases to the existing accepting and refusing tests in `src/harness/keep-alive-setting.test.ts`, plus one explicit boundary test for the check function, rather than a new test file, so each wrong implementation named in the backlog entry fails a case in the file it already lives in.
- Use the literal `Number.MAX_SAFE_INTEGER` and `Number.MAX_SAFE_INTEGER + 1` in the tests, following the file's existing refusing-side style, so the boundary is stated once and cannot drift with the production code.
- Cover both sides for each of the three exported functions: interval and limit for `checkKeepAliveSetting`, the digit reader for `readKeepAliveMinutes`, and `minutes` and `limitMinutes` for `isKeepAliveSetting`.

## Preserved behavior

1. An interval past the largest safe integer is still refused as `bad-interval`. Pinned by the existing test "refuses %s as a bad interval" in `src/harness/keep-alive-setting.test.ts`, which must keep passing.
2. A digit string past the largest safe integer is still refused by the reader. Pinned by the existing test "refuses a digit string past the largest safe integer" in `src/harness/keep-alive-setting.test.ts`, which must keep passing.
3. A limit shorter than the interval is still refused as `limit-too-short`, and a bad interval still reports before a bad limit. Pinned by the existing test "refuses a limit shorter than the interval, and a bad interval before a bad limit" in `src/harness/keep-alive-setting.test.ts`, which must keep passing.
4. Small accepting values (1, 5, 7, 12 and an equal limit) still read and validate as before. Pinned by the existing accepting tests in `src/harness/keep-alive-setting.test.ts`, which must keep passing.

## Assumptions

1. The whole-minutes rule is `Number.isSafeInteger(value) && value >= 1`: `src/harness/keep-alive-setting.ts:22` `Number.isSafeInteger(value) && value >= 1`.
2. The digit reader delegates to the shared digits-only positive-integer parser, which applies the same safe-integer rule: `src/harness/keep-alive-setting.ts:44` `positiveInteger(text.trim())` and `src/positive-integer.ts:4` `Number.isSafeInteger(parsed) && parsed >= 1`.
3. The guard applies the same whole-minutes rule to `minutes` and to a present `limitMinutes`, and requires the limit to be at least the interval: `src/harness/keep-alive-setting.ts:52` `isWholeMinutes(value.minutes)` and `src/harness/keep-alive-setting.ts:54` `isWholeMinutes(value.limitMinutes) && value.limitMinutes >= value.minutes`.

## Existing functionality

1. The refusing-side boundary cases to mirror: `src/harness/keep-alive-setting.test.ts:16` `Number.MAX_SAFE_INTEGER + 1` in the bad-interval list and `src/harness/keep-alive-setting.test.ts:51` `String(Number.MAX_SAFE_INTEGER + 1)` in the digit-reader refusal.
2. The parameterized malformed-setting list in `isKeepAliveSetting` tests, which gains the unsafe-`minutes`, fractional-`limitMinutes`, and unsafe-`limitMinutes` entries: `src/harness/keep-alive-setting.test.ts:65` `it.each([`.

## Implementation steps

1. In `src/harness/keep-alive-setting.test.ts`, extend the `checkKeepAliveSetting` accepting test with `Number.MAX_SAFE_INTEGER` as a bare interval, as an equal interval/limit pair, and as a limit beside a small interval; add `Number.MAX_SAFE_INTEGER + 1` as a refused limit beside a valid interval. Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`).
2. Extend the `readKeepAliveMinutes` accepting test with the digit string for `Number.MAX_SAFE_INTEGER`. Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`).
3. Extend the `isKeepAliveSetting` accepting test with `Number.MAX_SAFE_INTEGER` settings, and add unsafe-`minutes`, fractional-`limitMinutes`, and unsafe-`limitMinutes` entries to its malformed-setting list. Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`).
4. Confirm no production file, spec, or help page changes: the spec at `product/specs/harness.md` already states whole minutes of 1 or more read digits-only with the same refusal sentences, and this repair changes no behavior those pages describe.

## Tests

- `src/harness/keep-alive-setting.test.ts`: "accepts no setting, a bare interval, a limit, and a limit equal to the interval" gains the largest-safe-integer interval and limit cases (requirements 1 and 2); "refuses a bad limit beside a valid interval as a bad limit" gains the unsafe limit (requirement 3); "reads plain digits, leading zeros, and surrounding whitespace" gains the largest-safe-integer digit string (requirement 4); "accepts a setting with and without a limit, and one carrying an extra key" gains the largest-safe-integer settings (requirement 5); "refuses the malformed setting %j" gains unsafe `minutes`, fractional `limitMinutes`, and unsafe `limitMinutes` (requirements 6 and 7).
- Each new case rejects a wrong implementation the current file passes: a whole-minutes check using `< Number.MAX_SAFE_INTEGER` fails requirements 1, 2, 4, and 5; a guard using `Number.isInteger` for `minutes` fails requirement 6; a guard checking `limitMinutes` only with `>=` fails requirement 7.

## Out of scope

- Any production change to `src/harness/keep-alive-setting.ts` or `src/positive-integer.ts`; the current implementation already applies the safe-integer rule on both sides.
- Spec or help text changes; no command, flag, binding, or user-visible behavior changes.
- Backlog entries other than the resolved safe-integer entry, which is removed when this plan completes.

## Verification

1. Run `npm --silent run check:diff -- --quiet`; the changed test file's lint, typecheck, and tests must pass.
2. Read the changed sections of `src/harness/keep-alive-setting.test.ts` and confirm every requirement above names a case present in the file, with `Number.MAX_SAFE_INTEGER` accepted and `Number.MAX_SAFE_INTEGER + 1` refused for interval, limit, reader, and guard.
