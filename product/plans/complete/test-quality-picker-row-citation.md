# Cite the code that hides the extension in the test-quality description

**Complexity: 1/10** — 3 requirements, 0 production files, no test scenarios (p=2.56)

## Goal

Resolve the pull request #2690 finding "The task picker step in the description's "How to verify" section names no proof for its claim that the row hides the file extension." The claim is true, but the only code the step names keeps the extension, so a reader who follows it can't confirm the label they are told to expect.

## Requirements

1. Step 4 under "How to verify" in the description, "The task picker offers the task", names the code path and line that hides the extension ("The label comes from `web/src/pickers/TaskPicker.tsx`, which strips a trailing `.md` when it renders a file row").
2. The same step names the test that pins the label ("the test "renders task items without the .md extension" in `web/src/pickers/TaskPicker.test.tsx` pins it").
3. The step's existing citation of `walk` gains the line it lacks ("The only code it names is `walk` in `src/tasks.ts`, given without a line").

## Design decisions

- Add one sentence directly after the claim it proves, so each citation sits beside its own claim. The claim itself is accurate and stays as written (Assumptions 1 and 2).
- Point `walk` at the line that recurses, because that is what makes the new task appear without being named (Assumption 3).
- Leave the picker, its spec, and its tests alone, because they already agree (Assumptions 1, 2, and 4).
- Edit the description after the push, so it never describes work that isn't on the branch.

## Preserved behavior

1. The task picker keeps hiding the `.md` extension on file rows and must never start showing it. Pinned by "renders task items without the .md extension" in `web/src/pickers/TaskPicker.test.tsx`.

## Assumptions

1. The picker strips the extension when it renders a file row: `web/src/pickers/TaskPicker.tsx:38` "row.name.replace(/\.md$/, '')".
2. A test asserts both halves, that the short name is shown and the full name is not: `web/src/pickers/TaskPicker.test.tsx:34` "renders task items without the .md extension".
3. The task lister recurses into every folder under `ai/tasks/`: `src/tasks.ts:26` "...walk(path.join(dir, dirent.name), relPath, depth + 1, source)".
4. The spec promises the same label: `product/specs/task-picker.md:173` "Each file row displays its name with the `.md` extension hidden".

## Existing functionality

None found

## Implementation steps

1. **Backlog.** Remove the resolved entry from `product/backlog/pull-request.md`. It is the last one, so restore the file to the exact content of `ai/shared/pull-request-backlog-template.md`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Description.** After the push, edit the "Expect" line of step 4. After its first sentence, add one that names line 38 of `web/src/pickers/TaskPicker.tsx` and the test in `web/src/pickers/TaskPicker.test.tsx`. In the sentence about `walk`, add line 26. Apply the full body with `gh pr edit --body-file`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. The existing test named under "Preserved behavior" already covers the row label.

## Out of scope

- The picker, its spec, and its tests.
- Every other step and section of the description, and the title, which the entry doesn't name.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Open each cited line and test and confirm it shows what the step says. A citation that lands on other code means the line number is wrong.
3. Compare the description before and after the edit. Exactly one line may differ, the "Expect" line of step 4. Any other difference means the edit went too far.
4. Compare `product/backlog/pull-request.md` with the copy on `master`. Any difference means the skeleton wasn't restored.
