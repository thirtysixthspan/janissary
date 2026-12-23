<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The description's task picker check expects a row reading `test-quality.md`, but the picker hides the extension and shows `test-quality`.

Severity: 2/10, Risk: 2/10

Step 4 under "How to verify" in the pull request description, "The task picker offers the task", says "Expect: The directory expands and shows `test-quality.md`." `web/src/pickers/TaskPicker.tsx` strips a trailing `.md` from every file row before rendering it, and the "Listing" section of `product/specs/task-picker.md` says each file row "displays its name with the `.md` extension hidden". The test "renders task items without the .md extension" in `web/src/pickers/TaskPicker.test.tsx` pins that. The step cites `walk` in `src/tasks.ts` as its proof, which shows that the file is listed but not how its row is labeled. The application is right and the description is wrong.

Someone following the step literally sees a different label from the one promised, and a behavioral test run can record a failure against a picker that works as specified.
