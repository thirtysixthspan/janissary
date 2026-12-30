# Separate review from testing in script reference repair plans
**Complexity: 1/10** — 0 production files, 0 production requirements and 0 test scenarios (p=1.578)

## Goal

The first entry in PR 2857 says “The later repair plans give verification commands without limiting execution to a trusted disposable checkout.” Give readers a way to check the evidence in each of the 16 plans without running branch code or changing their review checkout.

## Requirements

1. “Distinguish read-only review from trusted disposable testing” with separate headings in every affected Verification section.
2. “Retain verification evidence” by tying each expected result to its source, fixture, test or published example.
3. Limit execution and temporary edits to a separate trusted disposable checkout, including the grouped plan's “Remove the scratch file” step.
4. Apply the same standard to this plan as requested by “ensure your own plan follows the same standard”.

## Design decisions

- Match the two headings in the completed feature plan so readers can recognize the same boundary in each repair.
- Keep the original test inputs, expected results and failure conditions. Use current assertion names and fixture positions so reviewers can find the evidence after later repairs.
- Keep the published examples available for comparison in both review plans. The first backlog entry concerns the plans themselves.

## Preserved behavior

None found

## Assumptions

1. The root command builds the CLI before linting, as shown by `package.json:29` at `npm run build:agent-lint`.
2. The runner launches the first existing candidate, as shown by `scripts/run.mjs:23` at `find(existsSync)`.
3. The shared checker skips NUL-bearing candidates before Git sees them, as shown by `agent-lint/src/fs/missing-references.ts:142` at `token.includes('\0')`.

## Existing functionality

1. Use the headings in `product/plans/complete/missing-script-reference-lint-rule.md:155` at `Read-only review` and line 165 at `Testing in a trusted disposable checkout`.
2. Use the rule's fixture assertions in `agent-lint/src/rules/missing-script-reference/rule.test.ts:182` at `Script not found: check-dif` to trace a missing runner name.
3. Use the collision tests in `scripts/script-listing.test.mjs:74` at `runs only publish.mjs when publish.sh also exists` to trace actual script selection.

## Implementation steps

1. Revise only Verification in the following completed plans under `product/plans/complete/`. Give each a read-only evidence trail followed by its original checks scoped to a separate trusted disposable checkout. Run `$janissary/scripts/run.mjs check-diff` there.

- `assigned-node-imports.md`, `check-custom-script-extensions.md`, `cover-node-print-script-reference.md`, `exclude-nul-from-git-ignore-queries.md`
- `linear-node-evaluation-scan.md`, `linear-runner-period-trim.md`, `missing-nested-runner-name-test.md`, `read-only-script-reference-review.md`
- `runner-command-prefix-coverage.md`, `runner-execution-order.md`, `runner-gitignore-candidate-coverage.md`, `script-reference-ampersand-boundaries.md`
- `script-reference-ending-tests.md`, `script-reference-prose-apostrophes.md`, `script-reference-review-repairs.md`, `script-reference-runner-scan.md`

2. Promote this plan and restore the empty PR backlog from the shared template after checking that the selected entry is the only one. Run `$janissary/scripts/run.mjs check-diff` in the trusted disposable checkout.

## Tests

This is a documentation-only repair. Read all 16 revised sections and this plan for requirements 1–4. Check the original examples against the named tests and compare the rest of each plan with the prior revision.

## Out of scope

Application behavior, test code, specs, help and the PR description.

## Verification

### Read-only review

Read the 16 plans listed above and this plan alongside the completed feature plan. Keep the review checkout untouched and run no commands there. Compare each plan with its previous revision. Only Verification should differ in the 16 plans. Trace the claims to the cited tests and fixtures. For example, the nested runner case must still name `e2e/gone.mjs` once at column 20 and the collision cases must still distinguish `publish.mjs` from `publish.sh`. A missing example, an instruction to execute or edit during review, or a testing step that permits use of the review checkout fails the check.

### Testing in a trusted disposable checkout

Run checks only in a separate, trusted disposable checkout with dependencies prepared. Keep all scratch files and temporary edits there and discard the checkout afterwards, including if interrupted.

Run `$janissary/scripts/run.mjs check-diff` and expect exit 0. Read the plans against the feature plan and the original backlog entry. Confirm that each testing section restricts execution to this checkout and preserves the original checks. Compare the drained backlog with `ai/shared/pull-request-backlog-template.md`. Any missing heading, lost proof or difference in the empty backlog fails verification.
