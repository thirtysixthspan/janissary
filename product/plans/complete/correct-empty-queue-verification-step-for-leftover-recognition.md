# Correct the empty-queue verification step for leftover recognition

**Complexity: 2/10** — 0 production lines, 0 production files, 7 requirements, 3 scenarios, 0 new units (p=3.56).

## Goal

Correct step 4 of pull request 2534's How to verify section so the empty-queue fixture produces the outcome it expects. The step currently tells a verifier to remove the remaining ready question in the scratch project without committing that removal, but the research playbook now treats an uncommitted removal of the recorded base's first ready bullet as an eligible leftover, so a blank run researches that question instead of printing the no-ready message. Committing and pushing the removal to the disposable scratch remote leaves a clean tree whose recorded base has an empty ready section, which is the state the empty-queue stop actually describes.

## Requirements

1. Step 4's Do instruction removes the remaining ready entry, commits and pushes that backlog change to the disposable scratch remote, and only then submits `execute ./ai/tasks/research-a-product-question.md` without an argument, so the tree is clean and the recorded base has an empty ready section before the blank invocation (entry proposal: “removes the remaining ready entry and commits and pushes that backlog change to the disposable scratch remote, leaving a clean tree whose recorded base has an empty ready section before the blank invocation is submitted” in `product/backlog/pull-request.md:13`).
2. Step 4's Expect outcome stays unchanged: the exact message `No ready research questions in product/backlog/research.md. Pass a question or add one under ready.` with no report and no commit.
3. Step 4's Evidence line cites the empty-queue selection text in `ai/tasks/research-a-product-question.md` and the task-picker spec's empty-queue sentence together with the leftover-recognition and eligibility text in the same playbook and the leftover paragraph of the Researching a product question subsection in `product/specs/task-picker.md`, so a reader can see why a committed empty queue stops while an uncommitted removal of the base's first ready bullet is instead recognised and researched (entry proposal: “Update step 4's Evidence line to cite the empty-queue selection text and the task-picker spec's empty-queue sentence together with the leftover-recognition and eligibility text” in `product/backlog/pull-request.md:13`).
4. No playbook, spec, script, or test behaviour changes: leftover recognition remains the intended recovery from a before-commit publication stop, and `ai/tasks/research-a-product-question.md`, `product/specs/task-picker.md`, and the guarded publication scripts stay byte-for-byte unchanged.
5. In a disposable scratch project, the amended fixture form prints the exact no-ready message and creates no report or commit, and the contrasting uncommitted form, where the working tree is the recorded base with its first ready bullet removed and nothing committed, follows the leftover path at selection instead of the empty-queue stop.
6. Only step 4 and its Evidence line change in the pull request body. The correction is applied after the branch push with `gh pr edit --body-file` from `./temp/pr-body.md`, every other paragraph and the title stay exactly as written, and the changed paragraphs carry no change-set statistics or commit SHAs.
7. The sole resolved entry is removed from `product/backlog/pull-request.md` and, with no entries remaining, the file is restored to the exact master comment-and-heading skeleton. This plan moves to `./product/plans/complete/` and pull request 2534 is left open.

## Design decisions

- Make the fixture commit its removal rather than changing the playbook's leftover recognition, because recognition is the intended recovery from a before-commit publication stop and the committed form is the state whose recorded base genuinely has an empty ready section.
- Keep the Expect outcome word for word, because the exact message and the no-report, no-commit result are still what a committed empty queue produces; only the fixture preparation leading to it was wrong.
- Extend step 4's Evidence line with the leftover recognition shape, the blank-run eligibility and precedence rule, and the spec's leftover paragraph, because those are the texts that explain the contrast between the committed form that stops and the uncommitted form that is recognised and researched.
- Change nothing in the repository except this plan and the drained backlog file, because the defect is in the live pull request description's fixture recipe, not in the workflow it describes.
- Apply the body correction only after the branch push and verify it by diffing against the captured body, because the description is a live artifact and must not describe relief that is not yet on the branch.

## Preserved behavior

1. A guarded research run still commits and publishes the exact approved report and backlog together, and leftover recognition still lets a same-form rerun publish a predecessor's leftover report and removal together; the regression that must never occur is the description correction altering that behaviour. Pinned by `commits and publishes the exact report and backlog together` in `scripts/pr-commit-research.test.mjs:123`, which must keep passing unchanged.
2. The research playbook still prints the exact no-ready message for a committed empty queue and still recognises an eligible uncommitted leftover removal; the regression that must never occur is an edit to the playbook or spec in service of a description-only correction. No automated test pins the playbook's selection text, which the testing practices exclude from automated coverage, so Requirement 5's scratch checks cover it.

## Assumptions

1. `ai/tasks/research-a-product-question.md:22` stops a blank run with the exact no-ready message when the ready section is empty or missing and no recognised entry is eligible (“If that section is empty or missing, or the backlog does not exist, and no recognised entry is eligible, stop with `No ready research questions in product/backlog/research.md. Pass a question or add one under ready.`”).
2. `ai/tasks/research-a-product-question.md:15` remembers a leftover only when the working-tree bytes are exactly the base bytes with one ready or development bullet deleted (“the working-tree bytes are exactly the base bytes with one top-level bullet line under `ready` or `development` deleted and no other byte changed”), so a committed removal, where the working tree equals the recorded base, remembers no leftover.
3. `ai/tasks/research-a-product-question.md:17` makes a remembered first ready bullet eligible for a blank run and gives it precedence over the working-tree lookup (“it is eligible only when that bullet is the first nonempty top-level bullet under `ready` in the base bytes” and “a blank run selects it even when the working-tree `ready` section now begins with another question or is empty”).
4. `product/specs/task-picker.md:60` states the same empty-queue outcome (“Blank input with no ready question reports `No ready research questions in product/backlog/research.md. Pass a question or add one under ready.`”) and `product/specs/task-picker.md:82` states the leftover rule (“recognises a leftover only when the working-tree queue is exactly the base queue with one bullet under `ready` or `development` removed and no other byte changed” and “when a blank run would have selected it as the first `ready` question in the base”).
5. The live pull request body is the source to correct (`gh pr view 2534 --json body`), and step 4 today reads “Remove the remaining ready question in the scratch project and submit” with an Evidence line citing only `ai/tasks/research-a-product-question.md:22` and `product/specs/task-picker.md:60`.

## Existing functionality

1. `ai/tasks/research-a-product-question.md:15` (`check for a leftover removal`) and `ai/tasks/research-a-product-question.md:17` (blank-run eligibility and precedence) are the recognition mechanism the amended fixture avoids by committing, and the Evidence line now cites them.
2. `ai/tasks/research-a-product-question.md:22` (`stop with` the no-ready message) and `product/specs/task-picker.md:60` (`Blank input with no ready question reports`) are the empty-queue texts the Expect outcome rests on.
3. `product/specs/task-picker.md:82` (`a same-form rerun can finish that prepared work`) is the spec's leftover paragraph, the spec-side citation for the contrast.
4. `ai/tasks/feature/work-pull-request-issue.md:148` (“apply it now — after the push, never before”) defines the after-push description-correction procedure and the `./temp/pr-body.md` body-file flow this fix follows.

## Implementation steps

1. Write this plan to `./product/plans/draft/`, rate it with `ai/tasks/planning/rate-plan-complexity.md`, insert the complexity line, and move it to `./product/plans/ready/` with plain `mv`. Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet` as the build commands for this step.
2. Verify Requirement 5 in a disposable scratch project under `temp/` with a sibling disposable bare remote: build a backlog whose base has one ready question, then run the committed form (remove that question, commit and push to the disposable remote, confirm a clean tree and an empty ready section in the recorded base) and apply the playbook's Step 1 selection to a blank invocation, and separately run the contrasting uncommitted form (base unchanged in the commit, working tree missing exactly that first ready bullet) through the same selection. Remove the scratch project afterward. Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet` as the build commands for this step.
3. Move this plan from `./product/plans/ready/` to `./product/plans/complete/` with plain `mv` and remove the sole entry from `product/backlog/pull-request.md`, restoring the exact master skeleton. Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet` as the build commands for this step.
4. Commit with `$janissary/scripts/run.mjs pr-commit` and push to `feature/research-product-question` with the bounded rebase-and-retry policy. Only after the push, capture the live body, write the revised body to `./temp/pr-body.md` amending only step 4's Do instruction and its Evidence line, apply it with `gh pr edit --body-file`, and diff against the captured body. Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet` as the build commands for this step.

## Tests

This is a pull request description correction with no production code change, and the testing practices forbid automated coverage of `ai/` tree wording, so no automated tests are added or changed. Verify by the manual scratch checks in Requirement 5 and by reading the documents:

- Committed empty queue: in the disposable scratch project, after the removal is committed and pushed and the tree is clean, a blank invocation reaches the empty-queue stop at `ai/tasks/research-a-product-question.md:22`, prints the exact no-ready message, and creates no report under `product/research/` and no commit (Requirements 1, 2, and 5).
- Uncommitted leftover contrast: with the same base committed but the first ready bullet removed only in the working tree, Step 1 at `ai/tasks/research-a-product-question.md:15` remembers the leftover and `ai/tasks/research-a-product-question.md:17` makes it the blank run's selected entry ahead of the empty working-tree ready section, so the run follows the leftover path instead of printing the no-ready message (Requirements 3, 4, and 5).
- Body preservation: diff the captured pull request body before the correction against `./temp/pr-body.md` and confirm only step 4's Do instruction and Evidence line changed, with the title untouched and no change-set statistics or SHAs in the new text (Requirement 6).

## Out of scope

- Any change to the research playbook, task-picker spec, guarded publication scripts, tests, help pages, or the `documentation/` trees: leftover recognition is intended behaviour and the defect is only the description's fixture recipe.
- Executing either scratch scenario in the reviewed checkout or against its real remote; every scratch write, commit, and push stays inside the disposable scratch project and its sibling disposable bare remote.
- Every other paragraph of the pull request description, its title, and merging or closing the pull request.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet` after each step.
2. In the disposable scratch project, confirm the committed form prints the exact no-ready message with no report and no commit, and the uncommitted form is recognised and selected under `ai/tasks/research-a-product-question.md:15` and `:17` instead of stopping; confirm `ai/tasks/research-a-product-question.md`, `product/specs/task-picker.md`, and `scripts/pr-commit-research.mjs` are unchanged.
3. Diff the revised body against the captured live body and confirm only step 4 and its Evidence line changed, then confirm pull request 2534 is still open at the pushed head and `product/backlog/pull-request.md` matches the exact master skeleton byte-for-byte.
