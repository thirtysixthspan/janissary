# State the test-quality review's whole linter exclusion in its pull request description

**Complexity: 1/10** — 6 requirements, no production files or test scenarios (p=2.95)

## Goal

Resolve the pull request #2690 finding "The pull request description lists nine checks the test-quality review leaves to the linter, and leaves out the wider exclusion the task now applies." The description still describes item 8 under "Forbidden" as it was first written. Since then the item has gained two wider exclusions, and its conditional has been narrowed. A reviewer who approves from the description doesn't learn that the project's lint configuration decides what the review may record, and step 7 of "How to verify" would pass an edit that drops the newer text.

## Requirements

1. The description names the preset exclusion: anything else the recommended preset of `@vitest/eslint-plugin` reports ("It also excludes anything else the recommended preset of `@vitest/eslint-plugin` reports, such as a promise assertion that is never awaited").
2. The description names the project's own exclusion: anything checked by a rule that the project's lint configuration turns on for test files, read from `master` ("anything checked by a rule the project's own lint configuration turns on for test files").
3. The excluded conditional is an `if` statement written directly in the test callback, in both places (caller's decision: "the excluded conditional is now only an `if` statement written directly in the test callback").
4. The description says that every exclusion covers only the forms its check reports, and that branching none of them reports is still judged (caller's decision: "every exclusion covers only the forms its check reports").
5. Step 7 of "How to verify" expects each part of item 8, so dropping one fails the step ("a later edit that drops it would still pass the step").
6. The other eight named checks stay in both places ("The nine checks the description names are accurate", apart from the conditional in requirement 3).

## Design decisions

- Only the paragraph that starts "The linter keeps what it already decides" and step 7 change. The finding names no other text.
- The paragraph says which exclusions hold in a project without the lint rule, because the named checks and the preset's do, and the project's own rules can't (Assumption 1).
- Step 7 lists the parts of item 8 separately, so a reader can tick each one off.
- Neither place counts the checks or the preset's rules. A count goes stale when the list or the plugin changes.
- The task and the spec stay as they are, because they already agree with each other (Assumptions 1 and 3).

## Preserved behavior

None found

## Assumptions

1. Item 8 holds the named checks, the preset, the project's own rules, and the limit on all three: `ai/tasks/analysis/test-quality.md:38` "Every exclusion in this item covers only the forms its check reports."
2. The task reads the project's lint configuration from `master`: `ai/tasks/analysis/test-quality.md:61` "The project's lint configuration, with any file of the project's own that it imports, for Forbidden 8."
3. The spec states the same rule: `product/specs/pull-request-review.md:9` "It also leaves out whatever else the project's own lint configuration on the primary branch checks in test files."
4. The guideline asks for none of these checks: `ai/guidelines/test-standards.md:5` "anything a lint rule can decide is left to the linter".

## Existing functionality

1. The wording to summarize: `ai/tasks/analysis/test-quality.md:38` "**Recording a check the linter owns.**"

## Implementation steps

1. **Description.** After the push, replace the paragraph and step 7 in the description of pull request #2690 so that they meet requirements 1 to 6. Leave every other paragraph and the title as they are. No file in the repository changes for this step, so `$janissary/scripts/run.mjs check-diff` covers only this plan and the backlog.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the description is verified by reading.

## Out of scope

- Any edit to `ai/tasks/analysis/test-quality.md`, `ai/guidelines/test-standards.md`, or `product/specs/pull-request-review.md`.
- Every other paragraph and verification step of the description.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Compare the description before and after the edit. Any difference outside the named paragraph and step 7 is a failure.
3. Follow the new step 7 against item 8 under "Forbidden" in `ai/tasks/analysis/test-quality.md`. A part of the item that the step doesn't mention, or a check that the step names and the item doesn't, means the edit is wrong.
4. Read the new paragraph beside item 8. A sentence that excludes every conditional, or that leaves out the preset or the project's own rules, means the edit is incomplete.
