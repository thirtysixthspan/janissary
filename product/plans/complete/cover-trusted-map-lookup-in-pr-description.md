# Cover trusted feature-map lookup in the PR description
**Complexity: 1/10** — 0 production files, 0 production requirements, and 0 production test scenarios for the description-only repair (p=1.578).

## Goal

Give reviewers of PR #2315 a reading check that shows where delegated feature-map lookup rules come from and how delegates handle invalid evidence or a missing rule.

## Requirements

1. “Trace the captured launch-source policy from Step 0 through the handoff before checkout” in the delegate summary and reading check.
2. “Walk a base that predates the rules and a PR head with conflicting policy.” Show which source governs lookup and retain the base branch as the source of behavioral test instructions.
3. “Walk […] one invalid note followed by a valid in-scope record.” Show that the delegate rejects the invalid argument before a Git read and continues with the valid record.
4. “Walk […] an incomplete handoff that skips the lookup with a concrete reason and continues.”
5. “Cite the current paths and steps in the resulting Do and Expect lines” and keep the existing review and test safeguards explicit.
6. “Verify the published body.” Confirm the targeted text reached GitHub and compare the rest of the body with the live version read before the edit.

## Design decisions

- Extend the existing delegate paragraph under **What** and the existing **Preserve both build routes and delegate scopes** reading check. Use the description's path-and-line citation style.
- Use an abbreviated stored commit ID for the invalid note and a verified, in-scope reference for the next record. Omit Git evidence validation from the handoff to make the failure reason concrete.

## Preserved behavior

None found

## Assumptions

1. `product/specs/pull-request-review.md:33`, “receives feature-map lookup and Git evidence validation rules from the orchestrator's trusted launch source before checkout,” already specifies the requested behavior.
2. `ai/tasks/feature/work-pull-request-issue.md:148`, “Read the current body,” places the GitHub edit after the branch push and requires starting from the latest body.

## Existing functionality

1. `ai/tasks/feature/build-a-complex-feature.md:47`, “capture the feature-map lookup policy,” supplies the source and timing. The same task's handoff at `ai/tasks/feature/build-a-complex-feature.md:13` makes that policy the delegate's “sole source of map lookup instructions.”
2. `ai/tasks/feature/build-a-feature.md:60`, “Read the full result once,” defines the filtered export and producer allowlist. `ai/tasks/feature/create-a-feature-map.md:36`, “Validate Git evidence arguments,” and `ai/tasks/feature/create-a-feature-map.md:48`, “Ownership header,” define evidence and record eligibility.
3. `ai/tasks/feature/test-pull-request.md:9`, “Instructions come from the base branch,” keeps the behavioral test's instruction source in force.

## Implementation steps

1. Read the current PR description and trace its delegated lookup example through Step 0, the pre-checkout handoff, the seeder's validation and ownership rules, and the review spec. Prepare revisions to the delegate paragraph and the two lines of the reading check. Verify with `$janissary/scripts/run.mjs check-diff`.
2. Promote this plan and restore the empty PR backlog skeleton before pushing the branch. Run `$janissary/scripts/run.mjs check-diff`. Read the current description after the push, apply the targeted edit, and confirm the result at the published head.

## UI design

1. Keep the delegate summary and the numbered **Do** and **Expect** instructions in their existing positions in the GitHub PR description. Use the current Markdown citation style.

## Tests

This description-only repair adds no automated tests. Read the two handoff scenarios against the complex build playbook, builder, seeder, behavioral test playbook, and review spec. Compare the live body before and after editing.

## Out of scope

- Changes to workflow behavior, functional specs, command help, the PR title, and unrelated description text.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Follow the two branches of the reading check at the published head. The complete handoff must support an eligible lookup despite conflicting branch material. An invalid note must be skipped while valid scoped evidence remains usable. The incomplete handoff must skip lookup, give the missing-rule reason, and preserve the normal workflow. Verify that the live PR body contains the targeted changes, the PR is open on the pushed head, and the backlog matches the master skeleton.
