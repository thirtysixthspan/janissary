# Correct which `expect` messages the #2688 description calls reported

**Complexity: 1/10** — 0 added production lines, 0 production files, 4 requirements (p=2.71)

## Goal

Resolve the recorded review finding on pull request 2688: "The pull request description says the lint rejects a new `expect` call that carries a literal message, but the rule allows it." After the correction, a reviewer knows which failure messages lint accepts, and a contributor doesn't remove a useful message that would have passed.

## Requirements

1. The `vitest/valid-expect` bullet says that a message written as a string or template literal is allowed ("returns without a report when `expect` has exactly two arguments and the second is a string literal or a template literal").
2. The same bullet says that a message held in a variable or property is reported ("It reports only a message in another form, such as a variable or a property").
3. Every other claim under "A few behaviors to know when reviewing" matches the branch, and any that doesn't is corrected.
4. Every other paragraph of the description stays as it is.

## Design decisions

- Change the description only. The rule keeps its preset options, and `product/specs/testing.md` doesn't make the wrong claim.
- Say in the bullet that no repository test covers these forms, because the finding notes that the bullet names no proof.

## Preserved behavior

1. An assertion on a promise that isn't awaited at once is still reported. Regression to prevent: `vitest/valid-expect` is turned off or loosened to suit the description. Pinned by `src/eslint-test-lint.test.ts` "reports %s without rewriting it", in the "an assertion awaited later" case.

## Assumptions

1. The rule comes from the preset with its default options: `eslint.test-lint.mjs:91` `...vitest.configs.recommended.rules`.
2. A string or template literal as the second of two arguments returns before the report: `node_modules/@vitest/eslint-plugin/dist/index.mjs:6681` `if (isSecondArgString || isSecondArgTemplateLiteral || takesOptionsArg) return;`.

## Existing functionality

1. The description is applied from a file after the push: `ai/tasks/feature/work-pull-request-issue.md` `gh pr edit <reference> --body-file ./temp/pr-body.md`.

## Implementation steps

1. Lint each message form as a `src/` test file with the repository's configuration to confirm which are reported. Check the other bullets in the list against the lint module, its tests, the original plan, the spec, and the lockfile. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Remove the resolved entry from `product/backlog/pull-request.md`, which restores the empty skeleton, promote this plan, then commit and push. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Replace the bullet in the description and apply it with `gh pr edit --body-file`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

None. Only the description changes, so there is no behavior to test. The existing cases in `src/eslint-test-lint.test.ts` must pass as they are.

## Out of scope

- The lint module, its tests, the baseline, and `product/specs/testing.md`.
- A test that pins which message forms the plugin accepts.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then compare the live description with the previous one. The correction is incomplete if anything besides the `vitest/valid-expect` bullet differs, or if the bullet still says a literal message is reported.
