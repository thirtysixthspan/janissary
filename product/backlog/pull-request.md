<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The test-quality task's title search prints the rows of a one-line parameterized test, so the reviewer sees expected values before reading the requirements.

Severity: 2/10, Risk: 2/10

In aggregate scope, Step 3 of `ai/tasks/analysis/test-quality.md` promises that "you read no test body, parameter row, or assertion ahead of the requirements". The search it gives asks for a pattern that "starts where a test case opens and stops at the end of its title". When a table is written on one line, its rows sit between those two points, so `-o` prints them with the title. Running such a pattern on `web/src/harness/HarnessTab.test.tsx` prints the labels "Memory store has not been created yet." and "Connect to the harness to open its memory store.", which the test uses to find its element. On `src/file-write/filesystem.test.ts` it prints the exact text each row writes. Requirement 1 of `product/plans/complete/test-quality-requirements-first.md` says Step 3 lists cases "without reading a test's body, parameter rows, or assertions", and its first assumption, that a pattern ending at the title shows no assertion, was checked on one file. The "Test-quality review" section of `product/specs/pull-request-review.md` makes the same promise.

A reviewer who has already seen a wrong expected value in a row can read the requirement as agreeing with it, which is the bias this order of reading exists to prevent. The task, the spec, and the description would go on promising an order that one-line tables don't get.
