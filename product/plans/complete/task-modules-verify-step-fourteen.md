# Correct the last verification step of the task modules pull request

**Complexity: 1/10** — no production code, 0 files, 3 requirements (p=2.56)

## Goal

Make step 14 of How to verify in the description of pull request #2717 work as written. The step checks that a project module hides the built-in module at the same path. Today it closes the Janissary `feature` folder that step 4 opened, so a tester sees no built-in tasks. They can record a false failure, or pass the step without checking anything.

## Requirements

1. Step 14 leaves the `feature` folder open in both sections, whether or not either folder was open before. From the backlog entry: “At step 14 the Janissary `feature` folder is therefore already open, and the click closes it.”
2. Step 14 names a built-in task the tester must see in the open Janissary folder, so a closed folder can't pass. From the backlog entry: “a collapsed folder shows no tasks at all”.
3. Every other part of the description stays byte for byte as it was.

## Design decisions

- Tell the tester to click `feature` in a section only if it isn't already open, and say how an open folder looks. This works after steps 1 to 13 and after a page reload, so the step doesn't depend on what the tester did before (assumptions 1 to 3).
- Say that the Janissary folder may still be open from step 4, so the tester knows why the two sections can differ.
- Correct the description and leave the code alone. The picker keeps expanded folders between openings on purpose.

## Preserved behavior

1. Clicking a folder row still toggles it, and the picker must never start ignoring a click on an open folder to suit this step. Pinned by “visibleTasks hides a directory's children until toggleTaskDir expands it” in `web/src/pickers/useTaskPicker.test.ts`.

## Assumptions

1. Only a toggle changes which folders are open: `web/src/pickers/useTaskPicker.ts:60`, `const toggleTaskDir = useCallback(`. Opening the picker sets only the index and the open flag: `web/src/pickers/useTaskPicker.ts:41`, `const openTaskPicker = useCallback(`.
2. The state belongs to a hook the app mounts once, so it survives closing the picker: `web/src/App.tsx:116`, `const pickers = usePickerOverlays({`.
3. An open folder's chevron points down: `product/specs/task-picker.md:177`, “Directory rows show a caret-icon chevron indicating their expand state”.
4. Step 13 opens the picker with the `tasks` command and leaves it open, which is why step 14 starts with Escape. It never clicks `feature`.

## Existing functionality

1. Step 4 of How to verify already names `research-a-feature` as a row of the Janissary `feature` folder. Step 14 can use the same row.

## Implementation steps

Remove the resolved entry from `product/backlog/pull-request.md`, move this plan to `product/plans/complete/`, and run `$janissary/scripts/run.mjs check-diff`. Then commit and push. After the push, read the live description, replace only the Do and Expect lines of step 14, and apply the result with `gh pr edit --body-file`. The corrected step reads:

```
Do: Press Escape. Outside the app, create `ai/tasks/feature/review-pull-request/task.md` in the scratch project. Wait two seconds, type `tasks`, and press Enter. In each section, click `feature` only if it isn't already open. An open folder's chevron points down, and clicking the folder would close it. The **Janissary** one may still be open from step 4.
Expect: **Project** lists `review-pull-request` under `feature`. The **Janissary** `feature` folder still lists its other tasks, such as `research-a-feature`, and has no `review-pull-request`.
```

The test citation at the end of the Expect line stays.

## Tests

None. This changes only a pull request description, a plan, and a backlog file, so it is verified by reading.

## Out of scope

- Any change to the picker, its tests, or its spec, including a test for a folder that stays open after the picker closes.
- The other two entries in `product/backlog/pull-request.md`, and the other description corrections the last one lists.
- The pull request title and screenshots.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the live description with `gh pr view 2717 --json body` and compare it with the copy taken before the edit. Only the two lines of step 14 should differ. Any other difference means the edit is wrong. Read steps 4, 13, and 14 in order and confirm that the Janissary `feature` folder is open at the end of step 14.
