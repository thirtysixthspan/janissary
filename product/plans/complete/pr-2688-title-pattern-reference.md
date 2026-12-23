# Name the title pattern in the #2688 description instead of its line

**Complexity: 1/10** — 0 added production lines, 0 production files, 3 requirements (p=2.56)

## Goal

Resolve the recorded review finding on pull request 2688: "The pull request description cites the wrong line of the test-lint module as the source of the title pattern." After the correction, a reviewer who follows the reference finds the pattern that the title report prints, and later edits to the module don't break the reference.

## Requirements

1. The title proof under "Behavior examples" names `AT_LEAST_THREE_WORDS` in `eslint.test-lint.mjs` as the source of the message text, with no line number ("this line is the only proof given for the message text").
2. Every other file, line, and test title the description cites matches the branch ("makes the other references less trusted as well").
3. Every other paragraph of the description stays as it is.

## Design decisions

- Change the description only. The lint module already behaves as described.
- Name the constant. Its line has moved twice since the reference was written, and a name survives edits above it.
- Leave the references that still match alone, including their line numbers.

## Preserved behavior

1. A title under three words is reported. Regression to prevent: the pattern is changed to suit the description. Pinned by `src/eslint-test-lint.test.ts` "rejects a title with %s".

## Assumptions

1. The constant holds the pattern shown in the example: `eslint.test-lint.mjs:56` `const AT_LEAST_THREE_WORDS`.
2. The title rule uses it for both `it` and `test`: `eslint.test-lint.mjs:97` `mustMatch: { it: AT_LEAST_THREE_WORDS, test: AT_LEAST_THREE_WORDS }`.
3. The title case counts reports and doesn't check the text: `src/eslint-test-lint.test.ts:203` `toHaveLength(1)`.

## Existing functionality

1. The description is applied from a file after the push: `ai/tasks/feature/work-pull-request-issue.md` `gh pr edit <reference> --body-file ./temp/pr-body.md`.

## Implementation steps

1. Lint a probe file holding the documented example to confirm that the report prints the constant's pattern, then remove the probe. Open every other citation in the description. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Remove the resolved entry from `product/backlog/pull-request.md`, promote this plan, then commit and push. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Replace the line reference in the description and apply it with `gh pr edit --body-file`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

None. Only the description changes, so there is no behavior to test. The existing cases in `src/eslint-test-lint.test.ts` must pass as they are.

## Out of scope

- The other entry in `product/backlog/pull-request.md`.
- The lint module, its tests, and `product/specs/testing.md`.
- A test that pins the title message's text.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then compare the live description with the previous one. The correction is incomplete if anything besides the title proof differs, or if a cited line or test title doesn't exist on the branch.
