# Let a sound single-example test meet the wrong-implementation standard

**Complexity: 1/10** — 5 requirements, 1 changed line in 1 agent file, no test scenarios (p=3.29)

## Goal

Resolve the pull request #2690 finding "The "Rejects a wrong implementation" standard says a test breaks it by passing against a hard-coded behavior, which is true of almost every sound single-example test." The standard asks for one plausible wrong version that fails the test, but its next sentence counts a test as broken when any one of three wrong versions passes. Reviewers can reach opposite verdicts on the same sound test, and each false finding costs a repair run.

## Requirements

1. A test breaks the standard only when every plausible wrong version of the code would pass it, which is the exact opposite of the opening sentence ("Its next sentence sets a different bar").
2. A test with one fixed example meets the standard, even though code that returns that example's literal answer would pass it ("it breaks the standard as written even though it rejects many wrong versions").
3. The standard keeps its name, its opening sentence, and its meaning, "at least one plausible wrong version of the code would fail the test" (requirement 1 of `product/plans/complete/test-standards-and-quality-review.md`).
4. The standard keeps one sentence on what breaks it and one on what looks similar but is fine, in prose with no code block (requirement 2 of the same plan).
5. The review spec says how the review treats a single-example test.

## Design decisions

- The "breaks" sentence becomes the negation of the opening sentence, so a case that satisfies one can't also fail the other. Its example is a save test that checks only the text it passed in, because nothing the save does can make that assertion fail.
- The example isn't a test with no assertion or an assertion that never runs, because the lint layer and the test runner own those (Assumption 3).
- The "fine" sentence names the single fixed example, the case the old wording condemned, and keeps the reason that neighboring tests can catch the other mistakes.
- `test-quality.md` and `improve-test-coverage.md` cite the standard without restating it (Assumptions 1 and 2), so neither needs an edit.

## Preserved behavior

None found

## Assumptions

1. The review judges one case at a time against every standard: `ai/tasks/analysis/test-quality.md:105` "Judge the case against every standard in `test-standards.md`".
2. The coverage task holds each new test to the standards: `ai/tasks/hygiene/improve-test-coverage.md:127` "Every test you write must meet the [Test standards]".
3. The test runner already fails a test that runs no assertion: `vitest.config.ts:20` "expect: { requireAssertions: true }".

## Existing functionality

1. The standard to reword: `ai/guidelines/test-standards.md:9` "**Rejects a wrong implementation.**"
2. The spec section that describes the standards: `product/specs/pull-request-review.md:9` "whether a test would catch a wrong implementation".

## Implementation steps

1. **Guideline.** In `ai/guidelines/test-standards.md`, replace the second and third sentences of *Rejects a wrong implementation*. Leave its name, its opening sentence, and the other thirteen standards as they are. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Spec.** In the "Test-quality review" section of `product/specs/pull-request-review.md`, add one sentence after the five areas that states requirements 1 and 2. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- The other entry in `product/backlog/pull-request.md`.
- The wording of the other thirteen standards.
- `ai/tasks/feature/review-pull-request.md`, which `product/plans/complete/test-standards-and-quality-review.md` forbids editing.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then `npm run lint:agents`, which must report no errors.
2. Read the reworded standard against two tests. A check that adding 2 and 3 gives 5 must meet it, because code that subtracts would fail. A save test that checks only its own input must break it. Any reading that gives another verdict means the edit is incomplete.
3. Confirm the guideline still has fourteen standards in five groups, and that `git diff` changes one line of it.
4. Read the spec sentence beside the standard and confirm the two agree.
