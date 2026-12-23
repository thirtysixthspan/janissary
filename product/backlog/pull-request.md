<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The new call-check rule reports a bare "called once" assertion, which the plan put out of scope, and that form makes up most of the rule's recorded baseline.

Severity: 4/10, Risk: 4/10

`eslint.test-lint.mjs` enables `vitest/prefer-called-with`, which in the installed plugin release reports a positive `toHaveBeenCalledOnce()` as well as `toHaveBeenCalled()` and `toBeCalled()`. The plan, `product/plans/complete/vitest-test-lint-layer.md`, lists "Flagging `toBeDefined`, `toBeTruthy`, or bare `toHaveBeenCalledOnce()`" under "Out of scope" as a user answer, and its requirement 11 names only the other two matchers. The description admits the difference and says "the rule has no option to turn it off", but it does not say how large it is. Matching the test sources against `eslint-suppressions.json` shows that 971 of the 1,244 recorded violations of this rule are `toHaveBeenCalledOnce()`, and that 210 of the 302 files recorded for it contain no other violation of it. The missing option is also no longer the only route, because `withoutFix` in `eslint.test-lint.mjs` already wraps every plugin rule and sees each report before ESLint does. `product/specs/testing.md` documents the wider behavior as intended. In `src/eslint-test-lint.test.ts`, "rejects a positive bare call check and allows a negated one" covers the two planned matchers, and the only case for `toHaveBeenCalledOnce()` is the one under "with fixes on", which pins that it is reported.

Contributors are stopped by a check the user chose not to have, on an assertion form the suite uses in hundreds of files. Adding one more such assertion to a recorded file fails lint and lists every old one with it, and the baseline stays several times larger than the plan intended, which makes it harder to shrink.


* The testing spec says a test body has no conditional and every title has at least three words, but the enabled rules miss nested conditionals and interpolated titles.

Severity: 3/10, Risk: 3/10

The "Test lint" section of `product/specs/testing.md` states "A test body has no `if` statement" and "An `it` or `test` title has at least three words and doesn't start with "should"", with no exception for either. `vitest/no-conditional-in-test` reports an `if` only when it sits directly in the test callback's own block, so one inside a loop, a `try`, or a nested callback passes. `scripts/check-diff.test.mjs` and `src/application-commands.parity.test.ts` both have an `if` inside a `for` loop in a test body, and neither has an entry for that rule in `eslint-suppressions.json`. `vitest/valid-title` returns without a report for a template literal that contains an interpolation, so a title such as the ones built from a name in `src/harness/busy-status.test.ts` is never measured. The same spec section does state the limits of the network check, and "Test lint baseline" states the limit of the shared count, so a reader has reason to think these two have none. In `src/eslint-test-lint.test.ts`, "rejects a conditional in a test body" covers only a top-level `if`, and the title cases use only plain strings.

A reader who trusts the spec assumes that lint has ruled out branching tests and vague titles, and stops looking for them in review. A later plugin release that closes either gap would then turn lint red across many files without anyone having known the gap existed.


* The snapshot ban does not report a snapshot matcher called on a soft assertion.

Severity: 2/10, Risk: 2/10

Requirement 12 of `product/plans/complete/vitest-test-lint-layer.md` says that snapshot matchers in a test file are reported, and `product/specs/testing.md` repeats it without an exception. `vitest/no-restricted-matchers` compares the whole chain after `expect` with each restricted name. `restrictedMatchers` in `eslint.test-lint.mjs` lists each snapshot matcher bare and with the `resolves.` and `rejects.` prefixes only. For `expect.soft(value).toMatchSnapshot()` the plugin's parser keeps `soft` in the chain, giving `soft.toMatchSnapshot`, which matches no entry. The same holds for the other four snapshot matchers and for a soft assertion combined with `resolves` or `rejects`. No test in the repository uses `expect.soft` today. The cases of "rejects %s as a snapshot" in `src/eslint-test-lint.test.ts` cover the bare, `resolves`, and `rejects` forms, and none covers `expect.soft`.

A snapshot can enter the suite through a supported Vitest form with lint green, and the zero-snapshot convention the plan set out to hold is then broken without notice.


* The header comment of the test-lint module says its test file covers each rule with a rejected and an allowed case, which is not true.

Severity: 1/10, Risk: 2/10

The comment at the top of `eslint.test-lint.mjs` says "`src/eslint-test-lint.test.ts` exercises each rule with a rejected and an allowed case." Several rules that the module enables through the recommended preset have no case at all in that file, including `vitest/no-identical-title`, `vitest/no-commented-out-tests`, `vitest/no-conditional-expect`, `vitest/no-standalone-expect`, and `vitest/valid-expect-in-promise`. Others have a rejected case and no allowed one, such as `vitest/no-conditional-in-test` and `vitest/no-restricted-matchers`. The plan's "Tests" section never asked for a case per preset rule, so the comment is what is wrong and not the coverage.

Someone who upgrades the plugin or changes the rule list may rely on the comment and take a green test file as proof that every rule still reports, when a preset rule could have stopped working unnoticed.
