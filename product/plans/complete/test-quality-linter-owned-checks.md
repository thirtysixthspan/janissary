# Leave every check the test lint makes out of the test-quality review

**Complexity: 2/10** — 6 requirements, ~2 changed lines in 1 agent file, no test scenarios (p=3.49)

## Goal

Resolve the pull request #2690 finding "The test-quality review says it never records a check the linter owns, but its list of those checks leaves out promise assertions that are never awaited, which the test lint already reports." The list names nine checks, while the test lint also turns on a whole preset. A review can therefore record what lint already reports, at a severity of 8 or higher when the test can't fail, and each duplicate costs a repair run. The fix covers every rule the test lint applies, not only the one the finding names.

## Requirements

1. A promise assertion that is never awaited is never a finding ("its list of those checks leaves out promise assertions that are never awaited").
2. Nothing else the Vitest plugin's recommended preset reports is a finding ("`eslint.test-lint.mjs` applies the Vitest plugin's whole recommended preset, which goes further than the list").
3. The nine checks already listed, and the preset's checks, are never findings whether or not the project has a lint rule for them (requirement 7 of `product/plans/complete/test-standards-and-quality-review.md`).
4. Nothing else that the project's own lint configuration checks in test files is a finding, so a rule added later needs no edit to the task ("the review never records one of those").
5. In a project with no lint configuration, the review still runs and applies requirement 3 alone.
6. The review spec states the same rule as the task.

## Design decisions

- Item 8 under "Forbidden" names the preset instead of copying its rules. The preset has 17 rules, and a copy would fall behind the plugin the way the list of nine did. Two examples show the kind of check it holds: a promise assertion that is never awaited, and a matcher that is never called.
- The nine listed checks stay word for word. The preset covers only some of them, and the others are this project's additions (Assumption 1).
- The preset's checks apply in every project, as the listed ones do. `test-standards.md` leaves "anything a lint rule can decide" to the linter, without asking whether the project runs that rule.
- The clause about the project's own configuration says a rule that is turned on, not a rule that could exist. A linter could flag every `toBeDefined`, but the standards own that judgment unless a project turns such a rule on.
- A violation stays the linter's when a baseline or a disable comment silences it, because the rule has still decided it.
- The review reads the lint configuration from `master`, like everything else that sets its rules, so a pull request can't add a rule to hide a weak test. It never falls back to the installation's copy, which describes a different project.
- The task runs no lint and installs nothing, so it reads the configuration instead of running it.

## Preserved behavior

None found

## Assumptions

1. The test lint is the preset plus rules for checks the list already names: `eslint.test-lint.mjs:91` "...vitest.configs.recommended.rules", followed by rules for disabled tests, assertions, bare call checks, snapshots, titles, conditionals, `Math.random`, sleeps, and remote requests.
2. The preset reports a promise assertion that isn't awaited where it is made: `src/eslint-test-lint.test.ts:240` "an assertion awaited later".
3. Step 6 drops a candidate by pointing at item 8, so it needs no edit: "It is one of the linter's checks in Forbidden 8." in `ai/tasks/analysis/test-quality.md`.

## Existing functionality

1. The list to extend: `ai/tasks/analysis/test-quality.md:38` "**Recording a check the linter owns.**"
2. The files read from `master` before checkout: `ai/tasks/analysis/test-quality.md:53` "Read these from `master` before you check anything out".
3. The spec sentence to align: `product/specs/pull-request-review.md:9` "The project's lint rules own the checks that need no judgment".

## Implementation steps

1. **Task.** In `ai/tasks/analysis/test-quality.md`, extend item 8 under "Forbidden" for requirements 1 to 4, and add the lint configuration to the reading list in Step 1 for requirements 4 and 5. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Spec.** In the "Test-quality review" section of `product/specs/pull-request-review.md`, replace the sentence about lint rules with wording that states requirements 1 to 5. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- The other entry in `product/backlog/pull-request.md`.
- `ai/guidelines/test-standards.md`, which already leaves to the linter anything a lint rule can decide.
- `ai/tasks/feature/review-pull-request.md`, which `product/plans/complete/test-standards-and-quality-review.md` forbids editing.
- The test lint itself.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then `npm run lint:agents`, which must report no errors.
2. List the rules that `testLint` in `eslint.test-lint.mjs` applies and match each to item 8. A rule that neither the list, the preset, nor the clause about the project's configuration covers means the edit is incomplete.
3. Read item 8 as a reviewer of a project with no lint configuration. The nine checks and the preset's checks must still be dropped, and nothing may tell the reviewer to stop.
4. Read the spec sentence beside item 8 and confirm the two agree.
