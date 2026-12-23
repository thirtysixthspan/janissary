<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The description's "Screenshots" section says which command the task picker inserts, but names no code or test that proves it.

Severity: 1/10, Risk: 1/10

The "Screenshots" section of the pull request description says that in the Janissary repository the picker "inserts `execute ./ai/tasks/analysis/test-quality.md`, which opens the working tree's copy". The claim is true, but the section cites nothing for it. The review rules in `ai/tasks/feature/review-pull-request.md` ask each claim in that section to name the code path and line, or the test assertion, that proves it. The command is built on line 49 of `web/src/pickers/useTaskPicker.ts`, and the test "pickTask inserts execute ./ai/tasks/<path> at the cursor and closes without submitting" in `web/src/pickers/useTaskPicker.test.ts` asserts it. `product/specs/task-picker.md` says that only the Project section shows in the Janissary repository. Step 4 under "How to verify" cites code and a test for the row's label, but not for the inserted command.

A reader can't check the claim from the description, and it is the reason given for editing a picked command by hand. If the picker's command changes later, nothing in the description points to the code that made the advice true.
