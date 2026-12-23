# State what the conditional and title lint rules really check

**Complexity: 2/10** — 0 added production lines, 0 production files, 5 requirements, 8 scenarios (p=3.65)

## Goal

Resolve the recorded review finding on pull request 2688: "The testing spec says a test body has no conditional and every title has at least three words, but the enabled rules miss nested conditionals and interpolated titles." After the correction, a reader of the spec knows which branching tests and vague titles lint leaves for review, and a plugin release that closes a gap fails a test that names it.

## Requirements

1. The spec says the conditional check reports an `if` only directly in the test callback, and not one nested in a loop, a `try`, or another callback ("reports an `if` only when it sits directly in the test callback's own block").
2. The spec says a ternary and a `switch` are not reported either ("Check whether ternaries and `switch` are also unreported, so the wording is exact").
3. The spec says a title built by interpolation or concatenation is not checked for length or a leading "should" ("returns without a report for a template literal that contains an interpolation").
4. Tests pin each unreported conditional form in requirements 1 and 2 ("Pin the two limits with small cases").
5. Tests pin both unreported title forms in requirement 3, using a title that would be rejected as plain text.

## Design decisions

- Correct the spec and leave the rules and the baseline alone. Requirements 13 and 14 of `product/plans/complete/vitest-test-lint-layer.md` ask only for the two rules to be enabled, and they are.
- Document concatenated titles along with interpolated ones, because the rule skips both and naming one would leave the wording inexact.
- Name each new case as a limit, so a failure after a plugin upgrade points to the spec sentence to revise rather than looking like a broken rule.

## Preserved behavior

1. An `if` directly in a test body is still reported. Regression to prevent: the rule is switched off or loosened to match the corrected text. Pinned by `src/eslint-test-lint.test.ts` "rejects a conditional in a test body".
2. A plain title that is too short or starts with "should" is still reported. Regression to prevent: the title patterns stop matching. Pinned by `src/eslint-test-lint.test.ts` "rejects a title with %s".

## Assumptions

1. The conditional rule visits only `if` statements and requires the test call three parents up: `node_modules/@vitest/eslint-plugin/dist/index.mjs:2682` `return { IfStatement(node) {`, version 1.6.28.
2. The title rule returns without a report for a concatenation that contains a string, and for a template literal with an interpolation: `node_modules/@vitest/eslint-plugin/dist/index.mjs:6962` `doesBinaryExpressionContainStringNode(argument)` and `:6963` `argument.type !== AST_NODE_TYPES.TemplateLiteral`.
3. A template literal without an interpolation is judged like a plain string: `node_modules/@vitest/eslint-plugin/dist/index.mjs:43` `node.quasis.length === 1`.

## Existing functionality

1. The helper that lints source text and filters by rule: `src/eslint-test-lint.test.ts:32` `async function reported(`.
2. The spec already states a limit beside its rule: `product/specs/testing.md:52` "A URL that isn't a literal is not checked."

## Implementation steps

1. In `src/eslint-test-lint.test.ts`, add a table of unreported conditional forms after "rejects a conditional in a test body", and a table of unreported title forms after the allowed titles. Each asserts that its rule reports nothing. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In the "Test lint" section of `product/specs/testing.md`, correct the title and conditional bullets. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Remove the resolved entry from `product/backlog/pull-request.md` and promote this plan. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

In `src/eslint-test-lint.test.ts`:

- Requirement 4: an `if` in a loop, in a `try`, and in a nested callback, a ternary, and a `switch` each report no `vitest/no-conditional-in-test`.
- Requirement 5: `` `should ${verb}` `` and `'should ' + verb` each report no `vitest/valid-title`.

The behavior doesn't change, so these cases pass before and after the spec edit. They fail if the plugin starts reporting a listed form. Requirements 1 to 3 are verified by reading the spec against the cases.

## Out of scope

- Widening either rule, or adding baseline entries for the forms they miss.
- The two other entries in `product/backlog/pull-request.md`.
- The pull request description, which says only that title and conditional rules are added.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the two corrected bullets beside the new cases. The change is incomplete if the bullets name a form that no case covers, or if they still say without qualification that a test body has no `if` or that every title has three words.
