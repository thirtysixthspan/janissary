# Score the test-quality worked example's data loss on the shared risk scale

**Complexity: 1/10** — 4 requirements, 1 changed line in 1 agent file, no test scenarios (p=3.16)

## Goal

Resolve the pull request #2690 finding "The worked example in the test-quality task gives a risk of 4 to a weakness that would let a rename overwrite the user's file, which the shared risk scale rates 8 or higher." Agents copy a worked example more readily than they apply a table, so a low score there would push findings about tests that guard user data below findings that matter less.

## Requirements

1. The worked example's `Risk` score falls in the 8–10 band, because its risks paragraph describes data loss ("That is data loss, and nothing in the example says the file can be recovered").
2. The example's `Severity` stays at 5/10 ("The severity fits the task's own scale, because a plausible bug would slip through and the test can still fail").
3. The example still follows the Problem Item format, the standard it cites, and the exclusions in Forbidden 8 (caller's instruction: "check that the finished example agrees with every rule of the task").
4. The review spec says how the review scores the risk of a weak test that guards the user's data.

## Design decisions

- The score changes and the risks paragraph stays. A milder consequence would also make the two agree, but it would drop the case the finding is about, a test that guards user data.
- The score is 8, the lowest in its band. The scale reaches 8 when a failure is catastrophic even if it isn't likely, and the example makes the loss possible without making it likely.

## Preserved behavior

None found

## Assumptions

1. Data loss belongs to the top band: `ai/shared/specs.md:13` "Likely, or catastrophic when it happens: data loss, silent corruption".
2. The task scores risk on that scale: `ai/tasks/analysis/test-quality.md:167` "Score `Risk` on the “Risk scale” in `ai/shared/specs.md`."
3. Severity 5 fits the task's own scale: `ai/tasks/analysis/test-quality.md:164` "A plausible bug in promised behavior would slip through." The example's test would still fail if the rename stopped rejecting, so it isn't a test that can't fail.
4. The example breaks the standard it cites: `ai/guidelines/test-standards.md:17` "It breaks when an unrelated failure would satisfy it, such as a typo in the test's own setup."
5. No linter check owns the example's weakness. The recommended preset of `@vitest/eslint-plugin` has no rule about an error assertion that names no error, and `eslint.test-lint.mjs` doesn't turn on `require-to-throw-message`.

## Existing functionality

1. The score to change: `ai/tasks/analysis/test-quality.md:174` "Severity: 5/10, Risk: 4/10".
2. The spec sentence to extend: `product/specs/pull-request-review.md:15` "Severity has its own scale".

## Implementation steps

1. **Task.** In the worked example under Step 7 of `ai/tasks/analysis/test-quality.md`, change the risk score from 4 to 8. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Spec.** In the "Test-quality review" section of `product/specs/pull-request-review.md`, add one sentence after the severity scale for requirement 4. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- The two scales themselves, and the rest of the example's text.
- The pull request description, which doesn't mention the example or its scores.
- `ai/tasks/feature/review-pull-request.md`, which `product/plans/complete/test-standards-and-quality-review.md` forbids editing.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then `npm run lint:agents`, which must report no errors.
2. Read the example beside the severity table, the shared risk scale, the Problem Item format in `ai/guidelines/backlog.md`, *Checks which error* in `ai/guidelines/test-standards.md`, and Forbidden 8. Any disagreement means the edit is incomplete.
3. Confirm that `git diff` changes one line of the task, and that the spec sentence agrees with the shared risk scale.
