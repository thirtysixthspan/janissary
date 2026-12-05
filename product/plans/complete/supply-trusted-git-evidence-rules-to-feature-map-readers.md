# Supply trusted Git evidence rules to feature-map readers

**Complexity: 2/10** — One executable workflow, five requirements, and six reading scenarios (p=4.16).

## Goal

Give complex-build reviewers, behavioral testers, and repair delegates the Git evidence rules they need to verify a feature-map note in the correct tree, even when the base branch predates those rules.

## Requirements

1. Capture “Validate Git evidence arguments” in Step 0 from the same trusted launch source as the ownership rules.
2. Include the validation rules in “the one read-only lookup handoff” for review, behavioral test, and repair delegates before checkout.
3. Require each delegate to “validate repository operands before Git reads” within its existing effective scope. Valid literal paths remain eligible for verification in that scope.
4. “Skip each invalid fact” and continue verifying other eligible facts.
5. “Report incomplete trusted policy and continue without a map lookup” when the trusted Git validation rules are unavailable.

## Design decisions

- Extend the existing handoff with the seeder's validation section from the captured launch source. Keep the validation rules in that section and pass the instructions themselves in the handoff. [Assumptions 1–3](#assumptions).
- Apply the validation to each eligible fact before its Git reads. Use the delegate's existing verification tree, task scope, and lookup timing. [Assumption 4](#assumptions).
- Treat missing validation instructions as an incomplete lookup policy and use the existing failure report. [Assumption 5](#assumptions).

## Preserved behavior

1. Filtered memory export returns full records. Keep `returns every match with its full content when there are more than 50` in `src/memory/actions.test.ts` passing to guard against truncation to search snippets or a search hit limit.

## Assumptions

1. `ai/tasks/feature/build-a-complex-feature.md:47` captures instructions from the “trusted source that supplied this playbook at launch” before workspace preparation.
2. `ai/tasks/feature/build-a-feature.md:60` defines the filtered export and permitted producers and links to the “ownership header rule”.
3. `ai/tasks/feature/create-a-feature-map.md:36` defines “Validate Git evidence arguments” for commits, paths, and symbols. The same file defines the ownership header.
4. `ai/tasks/feature/build-a-complex-feature.md:15` names the effective review scope, and the next two bullets place behavioral test and repair lookups after their existing checks. `ai/tasks/feature/test-pull-request.md:9` takes test instructions from the PR base.
5. `ai/tasks/feature/build-a-complex-feature.md:21` reports `Feature map: <concrete reason>` when a lookup is skipped or fails.

## Existing functionality

1. `ai/tasks/feature/build-a-complex-feature.md:13` sends the existing trusted lookup policy with the store ID and plan key before checkout. Extend that handoff.
2. `ai/tasks/feature/build-a-feature.md:61` already applies “Git evidence argument rules” before repository commands. Reuse the same seeder guidance for delegate reads.

## Implementation steps

1. Expand Step 0 and the feature-map handoff in `ai/tasks/feature/build-a-complex-feature.md`. Retain the seeder's Git validation rules with the ownership rules, require delegates to apply them to map evidence, and skip only the affected fact when evidence is invalid or unresolved. Use the existing lookup failure path when the rules cannot be supplied. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Update “Staged reviews for complex features” in `product/specs/pull-request-review.md` with the delegate evidence validation requirement and its failure behavior. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. When trusted validation instructions are missing, use the existing `Feature map: <concrete reason>` line in the affected delegate's report. Carry the concrete reason into the final complex-build report.

## Tests

This Markdown repair uses manual reading checks. In each delegate path below, walk a base without the validation rules and a PR head with conflicting rules. Give the delegate an eligible record with a malformed evidence ID followed by an eligible record with a valid literal path such as `docs/example [draft].md`. Confirm the delegate skips the invalid fact before a Git read that would use that value, keeps reading other facts, and checks the exact path in the task's tree.

- **Commit review** (requirements 1–4). Follow review Step 1 and verify the valid note at the chosen commit. Keep plan refs and promises outside the scope.
- **Range review** (requirements 1–4). End the range before the PR tip and verify the valid note at the range endpoint. Keep plan refs and promises outside the scope.
- **Aggregate review** (requirements 1–4). Verify relevant evidence at the checked-out PR head and trace the normal promise passes.
- **Behavioral test** (requirements 1–4). Verify the note at the recorded tested commit after Step 2. Follow the base branch's preparation, startup, and teardown rules where the test task requires them.
- **Repair** (requirements 1–4). Confirm the target branch and select the fix before the lookup. Verify the valid note within that fix's scope.
- **Incomplete policy** (requirement 5). Remove the validation instructions from the supplied policy. Check that the delegate reports the reason, skips the export, and continues the original task.

## Out of scope

- Changes to the seeder, builder, validation algorithm, ownership rules, memory tools, deferred map writes, and standalone review, test, or repair behavior.
- Changes to the PR description or unrelated backlog entries.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and walk all six reading checks against the complex-build handoff, the seeder's validation rules, the delegate scope and checkout steps, and the revised review spec. A delegate that takes policy from the PR head, exports before its scope checks, reads invalid operands, or loses the next valid in-scope fact fails verification.
