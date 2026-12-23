# Say what the test-lint test file really covers

**Complexity: 1/10** — ~2 changed comment lines, 1 file, 3 requirements (p=3.09)

## Goal

Resolve the recorded review finding on pull request 2688: "The header comment of the test-lint module says its test file covers each rule with a rejected and an allowed case, which is not true." After the correction, someone who upgrades the Vitest plugin won't take a green test file as proof that every preset rule still reports.

## Requirements

1. The header comment of `eslint.test-lint.mjs` says the test file covers the repository's own rules and options and the removal of fixes ("the repository's own rules and options and the no-fix wrapper").
2. The comment says only some of the preset's rules are covered ("with only some of the preset's rules").
3. The comment names no individual covered or uncovered rule, so it stays true as cases are added ("A wording that lists individual rules goes stale").

## Design decisions

- Correct the comment and leave the coverage alone. The "Tests" section of `product/plans/complete/vitest-test-lint-layer.md` never asked for a case per preset rule.
- Keep the comment at its present number of lines, because the pull request description cites lines of this module.

## Preserved behavior

None found

## Assumptions

1. The preset is spread in whole, so its rules are enabled whether or not a case covers them: `eslint.test-lint.mjs:84` `...vitest.configs.recommended.rules,`.
2. Version 1.6.28 of the plugin has 17 rules in that preset, and the test file names 8 of them.
3. The opening comment of the test file makes no claim about coverage: `src/eslint-test-lint.test.ts:5` "are mostly selectors and patterns, which stop reporting silently if they stop matching".
4. The spec says which rules apply and not which are tested: `product/specs/testing.md:43` "Every rule in the Vitest plugin's recommended preset applies".

## Existing functionality

1. The no-fix wrapper the comment refers to: `eslint.test-lint.mjs:71` `const vitestWithoutFixes = {`, tested under `src/eslint-test-lint.test.ts:221` `describe('with fixes on', () => {`.

## Implementation steps

1. In the header comment of `eslint.test-lint.mjs`, replace the last sentence with one that meets the three requirements. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Remove the resolved entry from `product/backlog/pull-request.md`, restore the empty skeleton, and promote this plan. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

None. Only a comment changes, so there is no behavior to test. The requirements are verified by reading the comment against `src/eslint-test-lint.test.ts`.

## Out of scope

- Cases for the preset rules that have none.
- The spec, the test file's opening comment, and the pull request description, none of which repeats the claim.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the header comment of `eslint.test-lint.mjs` beside `src/eslint-test-lint.test.ts`. The change is incomplete if the comment still says or implies that every rule has a case, or if it lists rules by name.
