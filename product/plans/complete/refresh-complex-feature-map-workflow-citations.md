# Refresh complex feature-map workflow citations in the pull request

**Complexity: 1/10** — PR description and backlog bookkeeping, with zero production files, requirements, or test scenarios (p=1.578).

## Goal

Let reviewers of PR #2315 follow each complex-build example directly to the instructions it describes at the published PR head.

## Requirements

1. “Correct the complex-workflow citations in What, Behavior examples, and the seeding, build routes, and failed-seeder reading checks” against the published workflow.
2. Cite the actual “Step 0 seeder call” where the body describes pre-PR seeding, the original map key, or continuation after a failed seeder.
3. Cite “Step 2 identity reconciliation” where the body describes writing verified PR metadata to the map.
4. Cite “the focused and range review hooks where each is claimed.”
5. “Follow each revised reference from the published body after the edit.”
6. “Preserve accurate seeder, builder, spec, and separate create-count citations and leave the PR title intact.”

## Design decisions

- Retain the existing path-and-line citation format and replace only the affected complex-workflow line ranges.
- Re-read the PR body after pushing the repair commit and select line ranges from the published head. [Assumption 4](#assumptions)

## Preserved behavior

None found

## Assumptions

1. `ai/tasks/feature/build-a-complex-feature.md:49` saves the source plan path as the map key, says to “run it once,” and allows a later export after a seeder failure.
2. `ai/tasks/feature/build-a-complex-feature.md:64` confirms the PR's published head. Line 67 says “Reconcile one fact titled `feature-map identity pull-request opened-pr`”.
3. `ai/tasks/feature/build-a-complex-feature.md:116` delegates `scope: commit`, and line 119 delegates `scope: range` when the repair round changed production code.
4. `ai/tasks/feature/work-pull-request-issue.md:148` requires applying the description correction “after the push, never before.”

## Existing functionality

1. `ai/tasks/feature/build-a-complex-feature.md:13` says “Use this key throughout both routes,” with delegate scope rules at lines 15–21.
2. `ai/tasks/feature/build-a-complex-feature.md:106` checks deferred evidence “After the push and before focused review.”
3. `ai/tasks/feature/work-pull-request-issue.md:151` uses `gh pr edit <reference> --body-file ./temp/pr-body.md` to apply a scoped description correction.

## Implementation steps

1. Trace the affected paragraphs in the PR body to the seeding, plan move, PR confirmation, identity reconciliation, delegate scopes, and publication hooks in `ai/tasks/feature/build-a-complex-feature.md`. Note each old citation and the range that supports its claim. Verify with `$janissary/scripts/run.mjs check-diff`.
2. Promote this repair plan, remove the resolved citation entry from `product/backlog/pull-request.md`, and verify with `$janissary/scripts/run.mjs check-diff` before publishing the commit on the recorded PR head branch.
3. Read the live PR body after push. Apply only the affected citation replacements with the body-file command. Re-read the title and body, walk the checks below at the published head, and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Keep citations at the ends of the existing **What**, **Behavior examples**, and **How to verify** paragraphs. Use the same inline path and line range format in the GitHub description.

## Tests

This description-only repair uses reading checks.

- Follow the pre-PR seed and both build routes from Step 0 through the original key, plan move, and Step 2 identity write. Follow the deferred-evidence citation to the post-push verification. (Requirements 1–3.)
- Follow the build-routes checks to both Step 6 review dispatches, the aggregate review, the behavioral test, and the repair scope. Follow the failed-seeder references to the reason and continuation rule. (Requirements 1, 2, and 4.)
- Re-read the published title and body. Verify each changed range against the published workflow and compare all other text with the body before the edit. (Requirements 5 and 6.)

## Out of scope

- Application, workflow, spec, and help changes.
- The separate backlog entry about the source of the delegated lookup rules.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read the revised citations against `ai/tasks/feature/build-a-complex-feature.md` from the published PR head. The affected reading checks must reach the Step 0 seeder call and failure handling, Step 2 identity reconciliation, Step 5 evidence verification, and both Step 6 review hooks wherever the body describes them. Confirm the published body matches the intended citation edits and the live PR head matches the local commit.
