<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The test-quality review says it never records a check the linter owns, but its list of those checks leaves out promise assertions that are never awaited, which the test lint already reports.

Severity: 3/10, Risk: 3/10

The "Test-quality review" section of `product/specs/pull-request-review.md` says the project's lint rules own the checks that need no judgment and "the review never records one of those". `ai/guidelines/test-standards.md` says "anything a lint rule can decide is left to the linter". In `ai/tasks/analysis/test-quality.md`, item 8 under "Forbidden" turns that into a closed list of nine checks, and the only lint-related reason Step 6 gives for dropping a candidate is that it is "one of the linter's checks in Forbidden 8". `eslint.test-lint.mjs` applies the Vitest plugin's whole recommended preset, which goes further than the list. The preset's `vitest/valid-expect` reports a promise assertion that isn't awaited where it is made, and the case "an assertion awaited later" in `src/eslint-test-lint.test.ts` pins that. A test whose `rejects` or `resolves` assertion is never awaited can pass whatever the code does, so it misses *Rejects a wrong implementation*, and nothing in the task tells the reviewer to drop it. The Goal of `product/plans/complete/test-standards-and-quality-review.md` limits the work to "nothing a deterministic check decides", and its requirement 6 quotes the user asking for "no overlap" with the lint plan, whose first requirement is the full preset. `product/plans/complete/wrong-implementation-standard-wording.md` also treats "an assertion that never runs" as belonging to the lint layer and the test runner.

A review can record a violation that lint already reports, and the severity scale puts a test that can't fail at 8 or higher, so the duplicate lands near the top of the scale and costs a repair run. Two reviewers can also disagree on the same test, one following the spec's "never" and the other following the task's list.


* The task picker step in the description's "How to verify" section names no proof for its claim that the row hides the file extension.

Severity: 2/10, Risk: 1/10

Step 4 under "How to verify" in the pull request description, "The task picker offers the task", expects a `test-quality` row "with the `.md` extension hidden". The only code it names is `walk` in `src/tasks.ts`, given without a line. That function lists every folder and keeps the extension in each row's name, so it proves the task is listed and not how the row is labeled. The label comes from `web/src/pickers/TaskPicker.tsx`, which strips a trailing `.md` when it renders a file row, and the test "renders task items without the .md extension" in `web/src/pickers/TaskPicker.test.tsx` pins it. The claim itself is true. The review task requires each expected result in that section to name the code path and line or the test assertion that proves it. `product/plans/complete/test-quality-picker-row-description.md` corrected the label and cites both files, but its edit to the description left the citation out.

A reader who follows the step's citation finds rows named with the extension and can't confirm the expected label from it. The same step already described the label wrongly once, and a later edit could do so again with nothing in the text to check it against.
