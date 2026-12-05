# Supply trusted feature-map lookup rules to PR delegates

**Complexity: 2/10** — One workflow file, five requirements, and five reading scenarios (p=4.19).

## Goal

Let complex-build reviewers and testers use the source plan's feature map even when the base branch predates the lookup rules. Give delegates the rules from the trusted workflow so a change under review cannot decide which records they use.

## Requirements

1. Resolve the existing filtered export and ownership rules once from the “trusted workflow source” named in the finding.
2. Pass the resolved instructions “alongside the store ID and map key” to each scoped map reader before its checkout.
3. Look up the map once after the delegate's “existing scope or checkout checks.”
4. Use branch content and memory notes “as evidence” and verify relevant facts within each delegate's existing scope.
5. Skip the lookup, report the concrete reason, and continue under existing safeguards when a delegate “cannot obtain trusted lookup rules.”

## Design decisions

- Capture the lookup excerpts from the trusted project revision or installation that supplied the orchestrator. Resolve the builder's rule and its linked seeder rule from that same source so their definitions stay in one place. [Assumptions 1 and 2](#assumptions).
- Pass the excerpts as orchestration context on the existing handoff shared by reviewers, testers, and repair workers. The common handoff gives each of these readers the same ownership filter. [Assumption 1](#assumptions).
- Use the existing `Feature map: <concrete reason>` report when the handoff lacks a policy. [Assumption 5](#assumptions).

## Preserved behavior

1. Filtered memory export returns complete matching records. Keep `returns every match with its full content when there are more than 50` in `src/memory/actions.test.ts` passing to guard against a truncated or snippet-only response.

## Assumptions

1. `ai/tasks/feature/build-a-complex-feature.md:13` passes the “map key, separate from invocation arguments” to the existing map readers.
2. `ai/tasks/feature/build-a-feature.md:60` defines the export and reader producer allowlist and links to the “ownership header rule” in `ai/tasks/feature/create-a-feature-map.md:39`.
3. `ai/tasks/feature/review-pull-request.md:61` says “Validate the scope” after checkout.
4. `ai/tasks/feature/test-pull-request.md:11` takes “Instructions” from the base branch. Its Step 2 records the tested commit and fetches that base.
5. `ai/tasks/feature/build-a-complex-feature.md:19` uses “Feature map: <concrete reason>” when lookup cannot proceed.

## Existing functionality

1. `ai/tasks/feature/build-a-complex-feature.md:23` resolves the project and installed copies of child tasks through “Project paths and task resolution.”
2. `ai/tasks/feature/build-a-complex-feature.md:15` places the map lookup after the review scope is known. The neighboring bullets do the same after identifying the test checkout or selecting the repair.

## Implementation steps

1. Update `ai/tasks/feature/build-a-complex-feature.md` Step 0 and the feature-map handoff. Capture the builder's export and producer allowlist and the seeder's ownership header from the trusted launch source before workspace preparation can change branches. Supply the excerpts to each delegate before checkout. Preserve the scope and timing of each lookup and require the trusted handoff before any map read. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Update “Staged reviews for complex features” in `product/specs/pull-request-review.md` with the source of the delegated lookup policy and continuation when it is unavailable. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. An affected delegate uses its existing `Feature map: <concrete reason>` report line when the trusted policy is missing. The orchestrator carries that reason into its final report.

## Tests

This Markdown workflow repair uses reading checks in place of new automated tests.

- **Focused review with conflicting branch rules** (requirements 1–4). Read the complex handoff and the reviewer through Step 3. Use a base with no Step 2a and a PR head that allows an extra producer or overlooks a repeated header field. The focused reviewer uses the supplied rule once after Step 1, excludes both ineligible records, and uses only relevant facts it can verify at the scoped commit. Check the same boundary for a range ending before the PR head.
- **Behavioral test with conflicting branch rules** (requirements 1–4). Read the complex handoff and the tester through Step 3 with the same base and head. The tester uses the supplied rule once after Step 2 confirms the tested commit and fetches the base. Verify accepted evidence at the tested commit and preserve the tester's base-branch instruction rule, its preparation on `master`, and its dependency gate.
- **Missing policy and standalone invocation** (requirements 2 and 5). Supply a store and key with a missing or incomplete policy to a complex delegate. It skips memory and reports the reason while continuing its normal work. Walk the same playbooks when invoked standalone and confirm the complex map handoff never applies.

## Out of scope

- Changes to memory exports or the ownership rule itself.
- Changes to repair selection, deferred map writes, PR identity records, plan promotion, or the PR description.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read the complex playbook, the referenced builder and seeder rules, the delegated task scope and checkout steps, and the revised review spec together. Walk the three named reading checks. A lookup that takes its rules from the branch under review, starts before the delegate's existing checks, or runs with an incomplete handoff fails verification.
