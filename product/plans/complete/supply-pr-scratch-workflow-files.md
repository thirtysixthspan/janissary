# Supply the shared workflow files required by the pull request’s scratch verification setup

**Complexity: 2/10** — 6 requirements and 4 manual scratch scenarios with zero production-code changes (p=3.54).

## Goal

Make the PR 2534 description’s Setup recipe self-contained, so a verifier who follows it into a fresh scratch project can actually run `research-a-product-question` to question selection and publication. Today the recipe copies only the research playbook and the research backlog, leaving the playbook’s relative link to the shared agent guidance and its executed Quick Commit link unresolved in the scratch project, so the run can stop before it starts.

## Requirements

1. The Setup recipe copies every mandatory shared workflow input the Project task needs into the scratch project at the same project-relative paths: the playbook’s shared agent guidance, the Quick Commit workflow it executes, and Quick Commit’s commit-conventions guideline (entry: “Supply the shared workflow files required by the pull request’s scratch verification setup”; proposal: “Correct the description’s Setup recipe so the Project task in `ai/tasks/research-a-product-question.md` can resolve `ai/shared/agents.md`, `ai/tasks/workspace/quick-commit.md`, and the latter’s conventions under `ai/guidelines/`”).
2. The Setup recipe pins the shared script runner to the pull request head checkout and to the disposable scratch checkout, so the guarded research publication mode runs the branch runner against the scratch project and its disposable remote instead of a master installation’s runner or the real repository (proposal: “the shared script runner targets the disposable checkout and remote”).
3. In a fresh scratch directory built from the corrected recipe, every mandatory linked input resolves: each relative link the research playbook instructs the agent to follow, and each relative link in Quick Commit that the guarded research run follows, points at a file present in the scratch project (proposal: “In a fresh scratch directory, verify all mandatory linked inputs resolve”).
4. In that fresh scratch directory, the task picker lists `research-a-product-question` as a Project task from the scratch project’s `ai/tasks/` tree (proposal: “the picker lists the Project task”).
5. Only the Setup recipe paragraphs of the pull request description change. Every other paragraph stays byte-for-byte as authored, the title is untouched, and the corrected paragraphs carry no change-set statistics or commit SHAs (work-pull-request-issue Step 8 item 5).
6. The resolved backlog entry is removed whole from `product/backlog/pull-request.md`, every other entry stays byte-for-byte unchanged, and this plan is promoted to `product/plans/complete/` as the record of the fix.

## Design decisions

- Copy exactly the mandatory closure the guarded research run follows: `ai/shared/agents.md` (the playbook’s first instruction), `ai/tasks/workspace/quick-commit.md` (the workflow Step 5 executes), and `ai/guidelines/conventional-commits.md` (the conventions Quick Commit Step 1 points the commit subject at). Quick Commit’s introduction also links the merge and open-PR workflows, but the research run never executes those paths, and copying them would pull in their own further mandatory links; they stay out of the recipe.
- State the runner pinning inside the existing “Open the scratch project…” Setup paragraph rather than adding a new section: launch the harness from this pull request’s head checkout so `$janissary` resolves to that checkout’s `scripts/run.mjs`, because guarded research mode (`--research` dispatching to `pr-commit-research.mjs`) exists only on this branch. A master installation’s runner misreads `--research` as a commit subject. The harness still runs with the scratch project as its working directory on `master`, whose only `origin` is the disposable bare remote, which is what makes the runner act on the disposable checkout and remote.
- Keep the correction inside the Setup recipe’s existing copy sentence and open-the-project paragraph. The other three recorded backlog entries concern different paragraphs and outcomes, so no other description text moves.
- Change no playbook, spec, help, or code file. The defect is in the description’s fixture recipe, not in the workflow it describes; `product/specs/task-picker.md` already documents the research behavior the recipe exercises. The only repository changes this fix ships are this plan and the resolved backlog entry’s removal, with the description correction applied on GitHub after the push.

## Preserved behavior

1. The task picker continues to list every `.md` file under a project’s `ai/tasks/` tree, recursing into subdirectories, as Project rows; a scratch project carrying `ai/tasks/research-a-product-question.md` therefore lists the task. The regression that must never occur is the corrected recipe stopping the picker from finding the playbook. `src/tasks.test.ts` (“recurses into a non-special subdirectory, listing it as a dir row followed by its children”) pins this and must keep passing.
2. Guarded research publication continues to commit and push only the approved report and backlog paths, in the repository the harness is working in. The regression that must never occur is the corrected recipe’s runner pinning sending the guarded commit or push anywhere other than the scratch checkout’s disposable remote. `scripts/pr-commit-research.test.mjs` (“refuses a local master that moved since the approvals were captured”) pins the guard and must keep passing.

## Assumptions

1. `ai/tasks/research-a-product-question.md:3` instructs the agent to “Read [the shared agent guidance](../shared/agents.md)”, which resolves to `ai/shared/agents.md` from the playbook’s directory and dangles in a scratch project that does not copy it.
2. `ai/tasks/research-a-product-question.md:66` says to “Execute [Quick Commit](workspace/quick-commit.md) in guarded research mode”, which resolves to `ai/tasks/workspace/quick-commit.md` and likewise dangles under the current recipe.
3. `ai/tasks/workspace/quick-commit.md:18` sends the commit subject to “[Conventional Commits 1.0.0](../../guidelines/conventional-commits.md)”, which resolves to `ai/guidelines/conventional-commits.md`, the conventions input Requirement 1 supplies.
4. `scripts/pr-commit.sh:14` dispatches `--research` and `--push-research` to `pr-commit-research.mjs`, a dispatch this branch adds; a master installation’s `pr-commit` has no such dispatch and treats `--research` as the commit subject, which is why Requirement 2 pins `$janissary` to the head checkout.
5. `scripts/run.mjs:11` derives the scripts directory from the runner’s own location, so the `$janissary` root the harness was launched with selects which runner version executes; `scripts/pr-commit-research.mjs:9` runs plain `git` in the inherited working directory, so running from the scratch checkout root targets the disposable checkout and its `origin`.
6. `src/tasks.ts:13` walks `.md` files recursively and `src/tasks.ts:64` lists tasks from the project working directory first, so a scratch project containing `ai/tasks/research-a-product-question.md` lists the Project task in its picker (Requirement 4).

## Existing functionality

1. `ai/tasks/research-a-product-question.md:3` (`Read [the shared agent guidance](../shared/agents.md)`) and `ai/tasks/research-a-product-question.md:66` (`Execute [Quick Commit](workspace/quick-commit.md) in guarded research mode`) are the two mandatory links the current Setup recipe leaves unresolved; Requirement 1 closes both by copying their targets.
2. `ai/tasks/workspace/quick-commit.md:18` (`following [Conventional Commits 1.0.0](../../guidelines/conventional-commits.md)`) is Quick Commit’s conventions input, copied under Requirement 1 so the guarded subject composition resolves in scratch.
3. `ai/tasks/workspace/quick-commit.md:39` and `ai/tasks/workspace/quick-commit.md:59` are the guarded `--research` commit and `--push-research` commands Requirement 2’s runner pinning makes runnable against the scratch project.
4. `src/tasks.ts:64` (`listTasks(projectDir = process.cwd(), …)`) is the picker discovery Requirement 4 verifies in scratch, pinned by `src/tasks.test.ts`.
5. `scripts/pr-commit-research.mjs:70` (`commitResearch`) is the guard whose approved-paths-only staging Requirement 4’s scratch publication exercises end to end, pinned by `scripts/pr-commit-research.test.mjs`.

## Implementation steps

1. Write this plan, rate it with `ai/tasks/planning/rate-plan-complexity.md`, and move it from `./product/plans/draft/` to `./product/plans/ready/`. Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet` as the build commands.
2. Build a fresh scratch verification project under `temp/` from this branch’s head using the corrected recipe: a `master` checkout with a sibling disposable bare remote as its only `origin`, carrying `ai/tasks/research-a-product-question.md`, `product/backlog/research.md`, `ai/shared/agents.md`, `ai/tasks/workspace/quick-commit.md`, `ai/guidelines/conventional-commits.md`, and the `src/response.js` fixture, with the Setup table’s backlog entries committed and pushed to the disposable remote. Confirm the mandatory linked inputs from Requirements 1 and 3 resolve, that the scratch `ai/tasks/` tree lists the Project task under Requirement 4, and that a guarded research publication run through this checkout’s runner from the scratch root commits only the approved paths and pushes only to the disposable remote under Requirements 2 and 4, leaving this checkout’s head and status unchanged. Remove the scratch project afterward. Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet` as the build commands.
3. Move this plan from `./product/plans/ready/` to `./product/plans/complete/` and remove the resolved entry whole from `./product/backlog/pull-request.md`, preserving every other entry byte-for-byte. Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet` as the build commands.
4. Commit with `$janissary/scripts/run.mjs pr-commit` and push to `feature/research-product-question` with the bounded rebase-and-retry policy, then correct only the Setup recipe paragraphs in the PR description (Requirements 1 and 2) via `gh pr edit --body-file ./temp/pr-body.md`, preserving every other paragraph exactly with no change-set statistics or SHAs, and confirm the PR is still open at the pushed head.

## Tests

This is a pull request description correction with no production code change, and the testing guidelines forbid automated coverage of `ai/` file wording, so no automated tests are added or changed. Verify by a manual fresh-scratch walkthrough under `temp/`, built from this branch’s head, removed afterward:

- Old-recipe contrast: a scratch project built with only the two files the current recipe copies leaves `../shared/agents.md` and `workspace/quick-commit.md` unresolved, reproducing the recorded defect (Requirements 1 and 3).
- Corrected-recipe closure: with the three additional files copied at their project-relative paths, every mandatory relative link target exists in the scratch project (Requirements 1 and 3).
- Picker listing: the scratch project’s `ai/tasks/` tree contains `research-a-product-question.md` where `src/tasks.ts` discovery walks `.md` files, so the picker lists it as a Project task (Requirement 4; Preserved behavior 1).
- Runner targeting: the guarded `--research` commit and `--push-research` push, run through this checkout’s runner with the scratch root as working directory, land only on the disposable remote, commit only the approved report and backlog paths, and leave this checkout’s head and working tree unchanged; the recipe’s runner pinning is what keeps a master runner, which would treat `--research` as a subject, out of the scratch run (Requirements 2 and 4; Preserved behavior 2).

## Out of scope

The other three recorded pull-request backlog entries (rejected-push verification, marking scratch commands as static-review evidence, and anchoring examples to source evidence) and every other paragraph of the PR description; any change to the research playbook, Quick Commit, the task picker, specs, help pages, or the `documentation/` trees; the PR title; and adding change-set statistics or SHAs to the corrected paragraphs.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet`. Diff the pull request body before and after the correction and confirm only the Setup recipe’s copy sentence and open-the-project paragraph changed, with the title untouched and no statistics or SHAs introduced. In the fresh scratch project, confirm the mandatory links resolve, the picker source lists the Project task, and the guarded publication reaches only the disposable remote while this checkout stays unchanged; a dangling mandatory link, a missing picker row, or a commit landing anywhere but the disposable remote shows the correction is incomplete.
