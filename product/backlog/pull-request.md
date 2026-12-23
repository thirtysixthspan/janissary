<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The task picker step in the description's "How to verify" section names no proof for its claim that the row hides the file extension.

Severity: 2/10, Risk: 1/10

Step 4 under "How to verify" in the pull request description, "The task picker offers the task", expects a `test-quality` row "with the `.md` extension hidden". The only code it names is `walk` in `src/tasks.ts`, given without a line. That function lists every folder and keeps the extension in each row's name, so it proves the task is listed and not how the row is labeled. The label comes from `web/src/pickers/TaskPicker.tsx`, which strips a trailing `.md` when it renders a file row, and the test "renders task items without the .md extension" in `web/src/pickers/TaskPicker.test.tsx` pins it. The claim itself is true. The review task requires each expected result in that section to name the code path and line or the test assertion that proves it. `product/plans/complete/test-quality-picker-row-description.md` corrected the label and cites both files, but its edit to the description left the citation out.

A reader who follows the step's citation finds rows named with the extension and can't confirm the expected label from it. The same step already described the label wrongly once, and a later edit could do so again with nothing in the text to check it against.
