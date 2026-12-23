<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The snapshot ban does not report a snapshot matcher called on a soft assertion.

Severity: 2/10, Risk: 2/10

Requirement 12 of `product/plans/complete/vitest-test-lint-layer.md` says that snapshot matchers in a test file are reported, and `product/specs/testing.md` repeats it without an exception. `vitest/no-restricted-matchers` compares the whole chain after `expect` with each restricted name. `restrictedMatchers` in `eslint.test-lint.mjs` lists each snapshot matcher bare and with the `resolves.` and `rejects.` prefixes only. For `expect.soft(value).toMatchSnapshot()` the plugin's parser keeps `soft` in the chain, giving `soft.toMatchSnapshot`, which matches no entry. The same holds for the other four snapshot matchers and for a soft assertion combined with `resolves` or `rejects`. No test in the repository uses `expect.soft` today. The cases of "rejects %s as a snapshot" in `src/eslint-test-lint.test.ts` cover the bare, `resolves`, and `rejects` forms, and none covers `expect.soft`.

A snapshot can enter the suite through a supported Vitest form with lint green, and the zero-snapshot convention the plan set out to hold is then broken without notice.


* The header comment of the test-lint module says its test file covers each rule with a rejected and an allowed case, which is not true.

Severity: 1/10, Risk: 2/10

The comment at the top of `eslint.test-lint.mjs` says "`src/eslint-test-lint.test.ts` exercises each rule with a rejected and an allowed case." Several rules that the module enables through the recommended preset have no case at all in that file, including `vitest/no-identical-title`, `vitest/no-commented-out-tests`, `vitest/no-conditional-expect`, `vitest/no-standalone-expect`, and `vitest/valid-expect-in-promise`. Others have a rejected case and no allowed one, such as `vitest/no-conditional-in-test` and `vitest/no-restricted-matchers`. The plan's "Tests" section never asked for a case per preset rule, so the comment is what is wrong and not the coverage.

Someone who upgrades the plugin or changes the rule list may rely on the comment and take a green test file as proof that every rule still reports, when a preset rule could have stopped working unnoticed.
