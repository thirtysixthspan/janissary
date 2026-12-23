# Move the pull request review into a task module

**Complexity: 3/10** — 16 edited prompt and guideline files, ~58 added lines, 4 requirements, no test scenarios (p=4.82)

## Goal

"reorganize the review-pull-request.md task into a module". The pull request review and its eight dimension tasks are spread over `ai/tasks/feature/` and `ai/tasks/analysis/`, and the task picker offers each dimension as if it were a task of its own. This subplan puts them in one directory, `ai/tasks/feature/review-pull-request/`, which the picker shows as one task.

This is subplan 3 of 4 of `product/plans/complete/task-modules.md`. It depends on `task-modules-1-list-modules.md`, which lists a module as one task, and `task-modules-2-title-module-runs.md`, which titles its runs with its directory name. Both land first, so the picker and the `agent` command already understand a module when the review becomes one.

## Requirements

1. The review module is `ai/tasks/feature/review-pull-request/`, holding `task.md`, `completeness.md`, `description-fidelity.md`, `functionality-gaps.md`, `plan-fidelity.md`, `security.md`, `shared.md`, `technical-debt.md`, `test-quality.md`, and `user-interface.md` (user answer: "Under feature/, no forwarding file").
2. Neither `ai/tasks/feature/review-pull-request.md` nor `ai/tasks/analysis/` remains (user answer: "no forwarding file").
3. Each dimension's task file can still be run directly by path, judging the checked-out branch and printing its findings (user answer: "Each review dimension can run on its own"). It is a prompt, so it is checked by hand and not by a test.
4. The review and its dimension tasks still read their instructions from `master`, at the module's new paths, and never from the branch under review (user answer: "The review follows master's instructions, not the branch's"). They are prompts, so this is checked by hand and not by a test.

## Design decisions

- **The whole move is one commit,** so no reference is ever broken: the moves, every reference update, the relative-link fixes, and the agent guidance spec edit.
- **References between module files use the full project path wherever a file is opened** (user answer: "Full paths wherever a file is opened"). A mention that only names a sibling dimension, such as "belongs to `security.md`", stays as it is.
- **Every mention of `review-pull-request.md` by name becomes `ai/tasks/feature/review-pull-request/task.md`,** because `task.md` alone doesn't say which task is meant. That includes the text of the two links in `test-pull-request.md`, whose destination becomes `review-pull-request/task.md`.
- **Text that names the folder `ai/tasks/analysis/` names the module instead.** It appears twice in the review, in line 3 of `shared.md`, and in the no-install setup of `harness-delegation.md`. Each sentence stays true with `task.md` in the same folder, so only the path changes: the first three are about the dimension tasks, which the review and `shared.md` list by name, and the review itself installs nothing either.
- **No other wording changes.** Completed plans, research reports, and the changelog keep the old paths as a record of their time.

## Preserved behavior

None found

## Assumptions

1. The review falls back to the installation for each of its own task files that `master` lacks: `ai/tasks/analysis/shared.md:35` "When `master` has no copy, read the installation's at `$janissary/<path>`".
2. The `analysis/` paths in `src/tasks.test.ts` are synthetic fixtures and not references to the folder: `src/tasks.test.ts:156` `writeTask(root, 'analysis/shared.md')`.

## Existing functionality

1. The agent lint checks that every path to a Markdown file cited under `ai/` exists: `agent-lint/src/rules/missing-task-reference/rule.ts:149` `id: 'missing-task-reference'`. It skips a bare file name and a folder path, and it accepts a `$janissary/` path that exists only in the installation, which still has the old files. Only the search under [Verification](#verification) finds those.
2. The agent lint checks that every relative link resolves: `agent-lint/src/rules/broken-relative-link/rule.ts:108` `id: 'broken-relative-link'`.

## Implementation steps

1. **Move the review into its module,** in one commit so no reference is ever broken. Build command: `$janissary/scripts/run.mjs check-diff`. It runs no check on Markdown files, so `npm run lint:agents` and the search under [Verification](#verification) must also pass before the commit.
   - Move `ai/tasks/feature/review-pull-request.md` to `ai/tasks/feature/review-pull-request/task.md` and all nine files of `ai/tasks/analysis/` beside it with `git mv`. That leaves an empty `ai/tasks/analysis/` directory on disk, which the picker would still list, so remove it.
   - Replace the old paths in the ten moved files, in `build-a-feature.md`, `build-a-complex-feature.md`, `test-pull-request.md`, and `work-pull-request-issue.md` under `ai/tasks/feature/`, and in `ai/guidelines/harness-delegation.md` and `ai/guidelines/shared-memory.md`.
   - Fix the relative links in the moved files, which sit one folder deeper: in `task.md`, the two links to the harness delegation guideline and the link to `work-pull-request-issue.md`; in `security.md`, the link to `improve-security.md`; in `technical-debt.md` and `test-quality.md`, the link to the test standards. Fix the two links to the review in `test-pull-request.md`.
   - Update the “Shared instruction templates” section of `product/specs/agent-guidance.md`, which says the review's shared rules sit in a folder of tasks. They now sit in the review's module. Only the section's last sentence changes, `product/specs/agent-guidance.md:9` "The rules the pull request analysis tasks share are kept that way."

While this change is under review, `master` and the installation still hold the review only at its old path, but the branch's copy of the delegation guideline names the new one. Every review of this pull request launched after this commit, those of later subplans and of the full pull request included, must therefore name `ai/tasks/feature/review-pull-request.md` in both its command and its `context`, or the reviewer finds no copy on `master` and stops. The branch has no file at that path any more, and that's expected, because the `context` makes the reviewer read `master`'s copy before it opens the task.

## UI design

1. The task picker's list. `review-pull-request` keeps its place under `feature`, between `research-a-feature` and `screen-shot-feature`, with no chevron and no marker, and the `analysis` folder is gone. No component changes.

## Tests

None. This subplan changes only files under `ai/` and one spec, and the testing practices rule out tests of the `ai/` tree. It is checked by the agent lint and by reading.

## Out of scope

- A forwarding file at the review's old path.
- Changing how the review chooses between `master` and the installation, file by file.
- Turning any other task into a module.
- User documentation that cites the review's old path, which `update-documentation.md` owns.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error. A missing task reference or broken link means a path was missed. The lint already prints warnings, and they don't fail it. If it stops because `talisman` is missing, run `npm ci --prefix agent-lint --ignore-scripts` first.
2. Search `ai/`, `AGENTS.md`, `src/`, and `product/specs/` for `tasks/analysis` and `review-pull-request.md`. Any hit is a missed reference.
3. Start a scratch instance from this checkout's own build on this repository, because an older installation would still list its `analysis` folder. Then open the task picker and expand `feature`. `review-pull-request` must appear once, as a task with no chevron, and there must be no `analysis` folder. Picking it must insert `execute ./ai/tasks/feature/review-pull-request/task.md`.
4. Read `task.md` and one dimension file in the new module. Every path they tell a reader to open must exist, and every instruction to read from `master` must name the module's new path.
5. After the change is on `master`, run `execute ./ai/tasks/feature/review-pull-request/security.md` on a branch at least one commit ahead of `origin/master`. It must print a result that starts with `Dimension: security` and change no file.
