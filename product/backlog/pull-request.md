<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The "Rejects a wrong implementation" standard says a test breaks it by passing against a hard-coded behavior, which is true of almost every sound single-example test.

Severity: 5/10, Risk: 5/10

In `ai/guidelines/test-standards.md`, the standard opens with "At least one plausible wrong version of the code would fail the test", which matches requirement 1 of `product/plans/complete/test-standards-and-quality-review.md`. Its next sentence sets a different bar: "It breaks when the test would still pass with the behavior it covers removed, inverted, or hard-coded." Any one of the three is enough to break it. A test with one fixed input and one literal expected value, such as a check that adding 2 and 3 gives 5, always passes against code that returns that literal, so it breaks the standard as written even though it rejects many wrong versions. The sentence after that says "A test that catches only one kind of mistake is fine, because its neighbors can catch the others", which contradicts the hard-coded condition. `ai/tasks/analysis/test-quality.md` Step 5 judges each case on its own against every standard, and `ai/tasks/hygiene/improve-test-coverage.md` Step 5 requires every new test to meet them, so both apply the sentence to single cases. `ai/guidelines/testing-practices.md` rules out automated tests of files under `ai/`, so nothing else checks the wording.

Two reviewers can read the same sound test and reach opposite verdicts. One reading fills the pull request backlog with findings against ordinary example tests, each costing a repair run, and pushes test writers to add redundant cases that the "Each case adds something" standard then counts against them.


* The description's task picker check expects a row reading `test-quality.md`, but the picker hides the extension and shows `test-quality`.

Severity: 2/10, Risk: 2/10

Step 4 under "How to verify" in the pull request description, "The task picker offers the task", says "Expect: The directory expands and shows `test-quality.md`." `web/src/pickers/TaskPicker.tsx` strips a trailing `.md` from every file row before rendering it, and the "Listing" section of `product/specs/task-picker.md` says each file row "displays its name with the `.md` extension hidden". The test "renders task items without the .md extension" in `web/src/pickers/TaskPicker.test.tsx` pins that. The step cites `walk` in `src/tasks.ts` as its proof, which shows that the file is listed but not how its row is labeled. The application is right and the description is wrong.

Someone following the step literally sees a different label from the one promised, and a behavioral test run can record a failure against a picker that works as specified.
