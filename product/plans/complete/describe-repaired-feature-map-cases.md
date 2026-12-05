# Describe the repaired feature-map cases in the pull request

**Complexity: 1/10** — PR description and backlog bookkeeping, with no executable files or production behavior changes (p=1.578).

## Goal

Give reviewers of PR #2315 examples they can trace against the published feature-map instructions for record ownership and standalone seeding from a plan with local edits.

## Requirements

1. “Update the existing description's feature-map summary” to cover ambiguous ownership and committed evidence for standalone seeding.
2. Add a Do and Expect example “checking that a record with repeated or misplaced ownership fields is excluded and preserved.” Cite the seeder and builder rules that determine the outcome.
3. Add a Do and Expect example using “a readable dirty plan with an independently verifiable committed contract, a local-only candidate, and existing matches.” Show that the committed contract can be written with a SHA and that the local-only candidate leaves its existing matches intact.
4. “Verify every new description anchor against the published playbooks.” Preserve the title and the rest of the description as required by the repair workflow.

## Design decisions

- Extend the existing standalone-seeding and reconciliation examples so reviewers can trace the new cases alongside the original inputs.
- Apply the body edit after the repair commit has reached the open pull request. Use the published content to check the references before applying the edit. [Assumption 4](#assumptions)

## Preserved behavior

None found

## Assumptions

1. `ai/tasks/feature/create-a-feature-map.md:21` verifies “each Git-backed claim and its repository references against that commit.”
2. `ai/tasks/feature/create-a-feature-map.md:39` says “Missing, misplaced, or repeated fields make the record ineligible.” Line 42 says “Preserve every existing match for a candidate skipped because it lacks committed support.”
3. `ai/tasks/feature/build-a-feature.md:60` keeps only records that pass the ownership check “for evidence or reconciliation.”
4. `ai/tasks/feature/work-pull-request-issue.md:148` says “apply it now” after the push.

## Existing functionality

1. `product/specs/task-picker.md:102` already states that “A readable plan qualifies even when it has local edits or is untracked.” Use that spec to verify the standalone example.
2. `ai/tasks/feature/work-pull-request-issue.md:151` uses `gh pr edit <reference> --body-file ./temp/pr-body.md` for a narrow correction to the existing body.

## Implementation steps

1. Prepare the focused edits to the feature-map summary and the existing standalone-seeding and reconciliation examples. Check the wording against **Verify the facts** and **Reconcile the map** in `ai/tasks/feature/create-a-feature-map.md`, Step 2a in `ai/tasks/feature/build-a-feature.md`, and **Creating a feature map** in `product/specs/task-picker.md`. Verify with `$janissary/scripts/run.mjs check-diff`.
2. Promote this plan and restore the empty `product/backlog/pull-request.md` skeleton. Verify with `$janissary/scripts/run.mjs check-diff`, then publish the repair commit on the verified PR head branch.
3. Read the current GitHub body after the push. Apply the prepared edits with the existing body-file command. Re-read the published title, body, and head. Verify with `$janissary/scripts/run.mjs check-diff` and the reading checks below.

## UI design

1. Keep the existing GitHub description layout. Place the concise rules in **Summary** and the detailed reading checks under the existing **Happy paths** examples. These are prose edits to the existing body.

## Tests

This is a description-only repair. Verify it with three reading checks.

- Trace a record with a repeated field and a record with misplaced ownership fields through the seeder's reconciliation and builder's Step 2a. Both records are ineligible as evidence and matches and their stored records are preserved. (Requirements 1 and 2.)
- Trace a standalone invocation using a readable plan with local edits. The independently verified contract can be written with the evidence SHA. A proposed contract location supported only by local edits leaves its matching records intact. (Requirements 1 and 3.)
- Compare the GitHub title and body before and after the edit, and read each new reference at the published head. (Requirement 4.)

## Out of scope

- Application behavior, playbook changes, and changes to the functional specs and help pages.
- Other PR body paragraphs and the PR title.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read the cited seeder, builder, and task-picker sections at the published head. Follow the three reading checks against the GitHub description. The repair is incomplete if a check lacks a current reference, an ambiguous record can serve as evidence or be changed, local-only evidence can change an existing match, or the title or unrelated body text differs.
