# Separate read-only script reference review from disposable testing
**Complexity: 1/10** — 0 production files, 0 production requirements and 0 test scenarios (p=1.578)

## Goal

Let a reviewer assess the eleven completed plans named in PR 2857 without executing checkout code or changing files. Keep the original checks reproducible for someone testing a trusted copy.

## Requirements

1. Address “execute checkout code” by giving each plan a read-only route from its example to the implementation and assertions.
2. Address “alter files during verification” by restricting every command and temporary edit to a separate trusted disposable checkout, including the rename and two deliberate regressions.
3. Preserve the evidence behind “Run `npm run lint:agents` from the repository root” and each plan’s inputs, comparisons, expected results, failure signals and cleanup.

## Design decisions

- Put review evidence first in each Verification section. The PR review workflow requires inspection without execution.
- Keep the original checks under a local testing heading in each plan so the restriction travels with the instructions.
- Use the eleven files named in the finding. The earlier description repair covers a separate review entry.

## Preserved behavior

None found

## Assumptions

1. The review workflow at `ai/tasks/feature/review-pull-request/task.md:83` says “This review never builds, lints, tests, or runs the app.”
2. The root command in `package.json:29` invokes `build:agent-lint` before the CLI, so even the clean check needs a trusted checkout.

## Existing functionality

1. Match inputs in `agent-lint/src/rules/missing-script-reference/fixtures/main.md:22` containing `check-dif` to the assertions in `rule.test.ts`.
2. Trace the candidate choices through `agent-lint/src/fs/missing-references.ts:153` and `firstMismatch` for the hint and missing-script examples.
3. Use `agent-lint/src/rules/missing-script-reference/rule.ts:73` and `scriptReferences` to connect the scanner and the path filters.

## Implementation steps

1. Update Verification in `missing-script-reference-lint-rule.md`, `runner-name-case-hint-tests.md` and the nine named `script-reference-` plans in `product/plans/complete/`. Pair the fixture assertions with the corresponding scanner or resolver. For example, line 59 retains only the later missing path. Keep the existing tests and manual checks under the trusted checkout restriction. Run `$janissary/scripts/run.mjs check-diff`.
2. Compare each section with the original, then promote the repair plan and remove only the first backlog entry. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

This documentation-only repair needs no new tests. Read the affected sections and compare each example with the cited source and test. Check that a reviewer can explain the expected findings without running the checkout.

## Out of scope

Lint behavior, test changes, the PR description and other backlog entries.

## Verification

### Read-only review

Compare the eleven sections named in the first entry of `product/backlog/pull-request.md` at the starting head with their revised versions. Check that the read-only text points to evidence and every command and edit falls under the disposable checkout heading. A lost input, expected result, comparison, cleanup step or unrestricted command fails the review. Confirm the remaining backlog matches the original byte for byte.

### Testing in a trusted disposable checkout

Run `$janissary/scripts/run.mjs check-diff` only in a separate trusted disposable repair workspace. The diff checker selects no checks for these Markdown changes, so the comparison above verifies the repair.
