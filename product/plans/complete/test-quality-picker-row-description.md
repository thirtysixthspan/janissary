# Correct the task picker row named in the test-quality description

**Complexity: 1/10** — 3 requirements, 0 production files, no test scenarios (p=2.56)

## Goal

Resolve the pull request #2690 finding "The description's task picker check expects a row reading `test-quality.md`, but the picker hides the extension and shows `test-quality`." The picker works as specified and the description is wrong, so someone following the step could record a failure against correct behavior.

## Requirements

1. Step 4 under "How to verify" in the description, "The task picker offers the task", expects a row reading `test-quality` ("the picker hides the extension and shows `test-quality`").
2. The step says the `.md` extension is hidden, so a reader who knows the file name doesn't take the shorter label for a mistake ("sees a different label from the one promised").
3. Every other sentence of the description, and the title, stays exactly as it is.

## Design decisions

- Replace only the first sentence of the step's "Expect" line. The sentence after it, about `walk` in `src/tasks.ts`, is accurate (Assumption 3) and stays.
- Leave the picker alone, because the spec and a test both pin the hidden extension (Assumptions 1 and 2).
- Edit the description after the push, so it never describes work that isn't on the branch.

## Preserved behavior

1. The task picker keeps hiding the `.md` extension on file rows and must never start showing it to match the old description. Pinned by "renders task items without the .md extension" in `web/src/pickers/TaskPicker.test.tsx`.

## Assumptions

1. The picker strips the extension when it renders a file row: `web/src/pickers/TaskPicker.tsx:38` "row.name.replace(/\.md$/, '')".
2. The spec promises the same: `product/specs/task-picker.md:173` "Each file row displays its name with the `.md` extension hidden".
3. The task lister recurses into every folder under `ai/tasks/`: `src/tasks.ts:26` "...walk(path.join(dir, dirent.name), relPath, depth + 1, source)".

## Existing functionality

None found

## Implementation steps

1. **Backlog.** Remove the resolved entry from `product/backlog/pull-request.md`. It is the last one, so restore the file to the exact content of `ai/shared/pull-request-backlog-template.md`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Description.** After the push, replace "The directory expands and shows `test-quality.md`." with "The directory expands and shows a `test-quality` row, with the `.md` extension hidden." Apply the full body with `gh pr edit --body-file`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. The existing test named under "Preserved behavior" already covers the row label.

## Out of scope

- The picker, its spec, and its tests, which already agree with each other.
- Every other step and section of the description, which the entry doesn't name.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Compare the description before and after the edit. Exactly one line may differ, the "Expect" line of step 4. Any other difference means the edit went too far.
3. Compare `product/backlog/pull-request.md` with the copy on `master`. Any difference means the skeleton wasn't restored.
