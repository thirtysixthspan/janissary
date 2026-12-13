# Correct stale source-evidence line anchors in the pull request description

**Complexity: 1/10** — 0 production lines, 0 production files, 6 requirements, 0 test scenarios, 0 new units (p=2.95).

## Goal

Correct the pull request description's stale source-evidence lines so a reviewer following each anchor lands on the quoted playbook, spec, or code text that supports the claim beside it. The round-2 leftover-recognition and publication-stop insertions shifted nearly every cited line in `ai/tasks/research-a-product-question.md` and `product/specs/task-picker.md`, while the quoted text sits several lines later.

## Requirements

1. Every Evidence line under both Behavior examples, the Screenshots claim, and numbered How to verify items 1 to 10 cites a line at the pushed head that carries the quoted text or the named topic: in `ai/tasks/research-a-product-question.md` the branch guard, the exact-match preference, the empty-queue stop, the read-only evidence boundary, the insufficient-evidence stop, the five report sections, the provisional and final filename allocation and refresh target, the no-entry backlog approval, the boundary-conflict outcome, the printed report path, the publication preflight, and the before-commit and after-commit reports; in the Researching a product question subsection and Picker sections of `product/specs/task-picker.md` the empty-queue message, the evidence-or-save preservation, the backlog-conflict stop, the one-commit publication, the publication-stop reports, the listing of markdown files in each picker section, and the picker opener.
2. Change only the line numbers inside Evidence lines, keeping every claim, outcome, the title, and the screenshot link exactly as written.
3. Re-verify rather than assume the unchanged anchors in `ai/tasks/workspace/quick-commit.md`, `src/tasks.ts`, and `web/src/pickers/useTaskPicker.test.ts`.
4. Confirm the pinned screenshot file is still the image at `product/screenshots/2534/research-task-picker.png`.
5. Apply the description correction only after the branch push, from `./temp/pr-body.md` with `gh pr edit --body-file`, and diff against the captured body to confirm only Evidence lines changed, mechanically printing each cited line beside its quote at the final head.
6. Remove only the resolved first entry from `product/backlog/pull-request.md`, preserving every other entry byte-for-byte, move this plan to `./product/plans/complete/`, and leave pull request 2534 open.

## Design decisions

- Recompute each cited line from the quoted text at the current head instead of applying a uniform shift, because the insertions shifted different files by different amounts and some anchors sit before any insertion.
- Change only Evidence-line line numbers, because the entry names stale anchors only and every claim and outcome remains accurate.
- Re-verify the anchors in files the insertions did not touch, because an unchanged number is a finding to check, not an assumption to carry.
- Apply the body correction after the push, because the description is a live artifact and must not describe anchors for a head that is not yet on the branch.

## Preserved behavior

1. The research playbook, task-picker spec, Quick Commit playbook, task discovery code, and picker client keep their current behavior byte-for-byte; the regression that must never occur is an edit to any of them in service of a description-only correction. The representative existing test is `pickTask inserts execute ./ai/tasks/<path> at the cursor and closes without submitting` in `web/src/pickers/useTaskPicker.test.ts:40`, which must keep passing unchanged.

## Assumptions

1. The live pull request body is the source to correct (`gh pr view 2534 --json body`, “Evidence: title-derived filename”).
2. The pinned screenshot link names commit `2af59ecb73471524b95326920478484e407346a0` and the file `product/screenshots/2534/research-task-picker.png` is still a PNG image.

## Existing functionality

1. `ai/tasks/feature/work-pull-request-issue.md:148` defines the after-push description-correction step and the `./temp/pr-body.md` body-file flow.
2. `ai/tasks/research-a-product-question.md:21` (“look for the first exact match in `## ready`”) and `product/specs/task-picker.md:60` (“No ready research questions”) are the texts several Evidence lines quote.
3. `src/tasks.ts:13` (`dirent.name.endsWith('.md')`) and `src/tasks.ts:64` (`export function listTasks`) are the discovery anchors the Screenshots evidence cites.

## Implementation steps

1. Write this plan, rate it, and move it from `./product/plans/draft/` to `./product/plans/ready/`. Run `$janissary/scripts/run.mjs check-diff` as the build command for this step.
2. Recompute every Evidence-line citation at the current head by searching each quoted fragment in `ai/tasks/research-a-product-question.md`, `product/specs/task-picker.md`, `ai/tasks/workspace/quick-commit.md`, `src/tasks.ts`, and `web/src/pickers/useTaskPicker.test.ts`, and confirm the screenshot file is a PNG. Run `$janissary/scripts/run.mjs check-diff` as the build command for this step.
3. Move this plan to `./product/plans/complete/` and remove only the resolved first entry from `product/backlog/pull-request.md`, preserving the second entry byte-for-byte. Run `$janissary/scripts/run.mjs check-diff` as the build command for this step.
4. Commit and push to `feature/research-product-question`, then capture the live body, write the revised body to `./temp/pr-body.md` with only Evidence-line numbers changed, apply it with `gh pr edit --body-file`, and diff against the captured body. Run `$janissary/scripts/run.mjs check-diff` as the build command for this step.

## Tests

No automated tests cover pull request description wording, and none may assert `ai/` tree content. The mechanical printed check in Verification, plus the body diff, is the verification for this documentation-only correction.

## Out of scope

- Editing any completed plan, which is a historical record anchored at its own head.
- Changing any claim, outcome, title, screenshot link, playbook, spec, script, or test behavior.
- Working any other entry in `product/backlog/pull-request.md`.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` after each step.
2. Mechanically print each cited line beside its quote at the final pushed head and confirm every Evidence citation carries the quoted text or named topic; confirm the screenshot file begins with the PNG signature.
3. Diff the revised body against the captured live body and confirm only Evidence-line line numbers changed, then confirm pull request 2534 is still open at the pushed head.
