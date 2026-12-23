# Cite the code behind the picked command in the test-quality description

**Complexity: 1/10** — 3 requirements, 0 production files, no test scenarios (p=2.56)

## Goal

Resolve the pull request #2690 finding "The description's "Screenshots" section says which command the task picker inserts, but names no code or test that proves it." The claim is true, and it is the reason the section gives for editing a picked command by hand. A reader should be able to check it from the description.

## Requirements

1. The "Screenshots" section names the code path and line that builds the inserted command ("The command is built on line 49 of `web/src/pickers/useTaskPicker.ts`").
2. The section names the test that asserts the command ("the test "pickTask inserts execute ./ai/tasks/<path> at the cursor and closes without submitting" in `web/src/pickers/useTaskPicker.test.ts` asserts it").
3. The section says what makes the row a Project task in the Janissary repository ("`product/specs/task-picker.md` says that only the Project section shows in the Janissary repository").

## Design decisions

- Add the citations at the end of the section's paragraph, directly after the claim and the advice that rests on it. The existing sentences are accurate and stay as written (Assumptions 1 to 4).
- Cite the line in `src/tasks.ts` that drops the built-in copy as well as the spec, because the review rules ask for a code line or a test assertion and the spec is neither (Assumption 3).
- Put the test's name in code formatting. It contains `<path>`, which GitHub would treat as an HTML tag and hide in plain prose.
- Leave the picker, its spec, and its tests alone, because they already agree (Assumptions 1 to 4).
- Edit the description after the push, so it never describes work that isn't on the branch.

## Preserved behavior

1. The task picker keeps inserting the relative `./ai/tasks/` command for a Project task and must never insert the installed path for one. Pinned by "pickTask inserts execute ./ai/tasks/<path> at the cursor and closes without submitting" in `web/src/pickers/useTaskPicker.test.ts`.

## Assumptions

1. A Project task inserts the relative path: `web/src/pickers/useTaskPicker.ts:49` `` `execute ./ai/tasks/${path}` ``.
2. A test asserts that command: `web/src/pickers/useTaskPicker.test.ts:52` "toHaveBeenCalledWith('execute ./ai/tasks/feature/work-pull-request-issue.md')".
3. A built-in task is dropped when the project has a file at the same path: `src/tasks.ts:68` "!projectFiles.has(row.path)".
4. The spec promises the same result: `product/specs/task-picker.md:183` "shows only the Project section".

## Existing functionality

1. Step 4 under "How to verify" in the description already cites a line and a test for the row's label. The new sentences follow its form. Its source is `web/src/pickers/TaskPicker.tsx:38` "row.name.replace(/\.md$/, '')".

## Implementation steps

1. **Backlog.** Remove the resolved entry from `product/backlog/pull-request.md`. It is the last one, so restore the file to the exact content of `ai/shared/pull-request-backlog-template.md`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Description.** After the push, add two sentences to the end of the "Screenshots" paragraph. The first names line 49 of `web/src/pickers/useTaskPicker.ts` and the test in `web/src/pickers/useTaskPicker.test.ts`. The second names line 68 of `src/tasks.ts` and the spec. Apply the full body with `gh pr edit --body-file`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. The existing test named under "Preserved behavior" already covers the inserted command.

## Out of scope

- The picker, its spec, and its tests.
- Every other section of the description, and the title, which the entry doesn't name.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Open each cited line and test and confirm it shows what the section says. A citation that lands on other code means the line number is wrong.
3. Compare the description before and after the edit. Exactly one line may differ, the "Screenshots" paragraph. Any other difference means the edit went too far.
4. Compare `product/backlog/pull-request.md` with the copy on `master`. Any difference means the skeleton wasn't restored.
