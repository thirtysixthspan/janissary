# Make script reference verification safe for read-only review
**Complexity: 1/10** — 0 production files, 0 production requirements and 0 test scenarios (p=1.578)

## Goal

Give reviewers of PR 2857 a way to check the examples against the source and tests without running branch code or changing their checkout.

## Requirements

1. “Distinguish read-only review from optional execution” by giving reviewers a way to trace the expected results without running commands.
2. Limit the commands to “a trusted disposable checkout” outside the review workspace.
3. “Avoid instructions to overwrite or delete files in a review checkout” by using fresh inputs for the optional runs.
4. “Keep the verification examples and their proof” for all ten cases.

## Design decisions

- Replace the setup under How to verify with a read-only path and an optional execution path. Keep the original cases together so both paths use the same evidence.
- Give each optional run a separate input file so the reader can compare the results without reusing a file.

## Preserved behavior

None found

## Assumptions

1. The root config enables the rule at error severity in `agent-lint.config.json:7` under `missing-script-reference`.
2. The fixture assertions select findings by line through `atLines` in `agent-lint/src/rules/missing-script-reference/rule.test.ts:36`.

## Existing functionality

1. Use `resolveEnabled` in `agent-lint/src/run-cli.ts:134` to trace rule selection for a single input.
2. Use `scriptReferences` in `agent-lint/src/rules/missing-script-reference/rule.ts:73` to follow the path and name checks.
3. Use the example inputs in `agent-lint/src/rules/missing-script-reference/fixtures/main.md:22` and the corresponding assertion in `agent-lint/src/rules/missing-script-reference/rule.test.ts:174` to check the missing runner name.

## Implementation steps

1. Draft the replacement setup for PR 2857. Point reviewers to the fixture, assertions and CLI exit logic. Put the install, build and new input files under optional execution in a separate trusted checkout. Run `$janissary/scripts/run.mjs check-diff`.
2. Compare the proposed body with the live description. Record the completed plan and remove only the first entry in `product/backlog/pull-request.md`. Run `$janissary/scripts/run.mjs check-diff` before publication.
3. After pushing the plan and backlog change, apply the setup to the latest PR body and read it back. Use `$janissary/scripts/run.mjs check-diff` for the branch check.

## Tests

This description-only change needs no new tests. Read the two review paths and compare all ten inputs, expectations and proof paragraphs with the original.

## Out of scope

The lint rule, fixtures, functional spec, help pages, feature plan and other review entries.

## Verification

### Read-only review

Read the evidence without running commands or changing files in the review checkout.

Read the published How to verify section of PR 2857 alongside `agent-lint/src/rules/missing-script-reference/rule.test.ts`, its `fixtures/main.md` and `agent-lint/src/run-cli.ts`. Check that a reviewer can trace the missing runner name and the empty extension list through the assertions. The repair is incomplete if read-only review requires execution or file edits, if optional execution can use the review checkout, or if a case or its proof disappears.

The ten examples retain their inputs, expected results and proof. Fixture line 22 places `check-dif` at column 20. The four characters in `Run ` shift it to column 24 in step 3. The empty-list row passes `[]` to `runWithRuleSetting` and `configError` expects exit 2, empty standard output and one error on standard error.

### Testing in a trusted disposable checkout

Run checks only in a separate, trusted disposable checkout with dependencies prepared. Keep the review checkout read-only. Keep all scratch files and temporary edits in the disposable checkout and discard it after testing, including if interrupted.

Run `$janissary/scripts/run.mjs check-diff`. For optional execution, follow the published How to verify section in this disposable checkout only. Match all ten inputs and expected results to their proof paragraphs, including the missing runner name and empty extension list.
