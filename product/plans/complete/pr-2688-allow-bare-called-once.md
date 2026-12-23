# Stop reporting a bare toHaveBeenCalledOnce in test files

**Complexity: 2/10** — 3 requirements, 2 production files, ~9 added lines (p=3.95)

## Goal

Resolve a review finding on pull request 2688: "The new call-check rule reports a bare "called once" assertion, which the plan put out of scope, and that form makes up most of the rule's recorded baseline." The plan for that pull request, `product/plans/complete/vitest-test-lint-layer.md`, asked only for `toHaveBeenCalled()` and `toBeCalled()` to be reported. Contributors should not be stopped by a check the user chose not to have, and the baseline should hold only violations the plan intended.

## Requirements

1. A bare `toHaveBeenCalledOnce()` in a test file is not reported by `vitest/prefer-called-with` ("Flagging `toBeDefined`, `toBeTruthy`, or bare `toHaveBeenCalledOnce()`", listed under "Out of scope" as a user answer).
2. `eslint-suppressions.json` loses exactly the `vitest/prefer-called-with` counts that came from `toHaveBeenCalledOnce()`, and no other rule's count changes.
3. `product/specs/testing.md` and the pull request description state that `toHaveBeenCalledOnce()` is allowed.

## Design decisions

- Filter the report in the `withoutFix` wrapper in `eslint.test-lint.mjs`, which already sees every plugin report before ESLint does. The rule has no option for this (see Assumption 1), and replacing it with a selector would need a second `no-restricted-syntax` use that shares a baseline count with the sleep check.
- Give `withoutFix` an optional second argument, a predicate that decides whether a problem is reported, and pass one for `prefer-called-with` only. Every other rule keeps its reports.
- Recognize the form by the preferred matcher name in the report's data (see Assumption 2), which holds however the matcher is written in the source.
- Leave `vitest/prefer-called-exactly-once-with` alone. It is a separate rule of the recommended preset, which requirement 1 of the original plan keeps whole.

## Preserved behavior

1. A positive `toHaveBeenCalled()` or `toBeCalled()` is still reported, and the negated form is not. Regression to prevent: the filter drops every report of the rule. Pinned by `src/eslint-test-lint.test.ts` "rejects a positive bare call check and allows a negated one".
2. A `toHaveBeenCalledOnce()` paired with a `toHaveBeenCalledWith()` on the same mock is still reported by `vitest/prefer-called-exactly-once-with`. Regression to prevent: the filter reaches that rule. Pinned by the case "a count and arguments checked apart" of `src/eslint-test-lint.test.ts` "reports %s without rewriting it".
3. `--fix` never edits a test for a Vitest rule. Regression to prevent: the changed wrapper lets a fix through. Pinned by `src/eslint-test-lint.test.ts` "reports %s without rewriting it".

## Assumptions

1. The rule takes no options: `node_modules/@vitest/eslint-plugin/dist/index.mjs:4188` `schema: []`.
2. The rule passes the preferred matcher as report data, and only `toHaveBeenCalledOnce` maps to `toHaveBeenCalledExactlyOnceWith`: `node_modules/@vitest/eslint-plugin/dist/index.mjs:4176` `toHaveBeenCalledOnce: "toHaveBeenCalledExactlyOnceWith"` and `:4200` `data: { matcherName: preferredMatcher }`.

## Existing functionality

1. The wrapper that strips fixes from every plugin rule: `eslint.test-lint.mjs` `const withoutFix = (rule) => ({`.
2. Baseline pruning, which only lowers counts: `npx eslint . --prune-suppressions`.

## Implementation steps

1. In `eslint.test-lint.mjs`, add the predicate argument to `withoutFix` and register `prefer-called-with` with a predicate that rejects the `toHaveBeenCalledOnce()` report. A short comment says why the form is allowed. Update the cases in `src/eslint-test-lint.test.ts`, then prune `eslint-suppressions.json` in the same step, because lint fails on leftover counts. For example, `expect(spy).toHaveBeenCalledOnce();` gives no report, and `expect(spy).toHaveBeenCalled();` still gives "Prefer toHaveBeenCalledWith(/* expected args */)". Run `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/testing.md`, change the call-check bullet to name the two reported matchers and say that `toHaveBeenCalledOnce()` is allowed. Run `$janissary/scripts/run.mjs check-diff`.
3. After the push, correct the pull request description: the bullet about this rule, and any baseline line number the prune moved.

## Tests

All in `src/eslint-test-lint.test.ts`:

- "allows a bare toHaveBeenCalledOnce call check" (requirement 1). It fails without the filter.
- The `toHaveBeenCalledOnce` row of "reports %s without rewriting it" is removed, because it expects the report that requirement 1 rules out.

Requirement 2 is checked by comparing the baseline's counts per file and rule before and after the prune. Requirement 3 is checked by reading.

## Out of scope

- `vitest/prefer-called-exactly-once-with` and its baseline entries.
- The other review findings recorded in `product/backlog/pull-request.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npx eslint . --cache --concurrency=auto` from the repository root. Expect exit 0 with "0 errors". An exit of 2 with "There are suppressions left that do not occur anymore" means the prune is incomplete, and an exit of 1 means a count was lowered too far.
