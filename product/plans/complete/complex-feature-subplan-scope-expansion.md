# Let a complex feature's subplan expand its scope when that is needed to unblock it

**Complexity: 2/10** — 13 requirements in one edited playbook, ~8 added lines, no tests (p=4.21)

## Goal

The backlog asks that "when building a complex feature with multiple plans, scope may be expanded when necessary to unblock development." Today `ai/tasks/feature/build-a-complex-feature.md` Step 4 override 4 forbids it: "Do not expand a subplan's planned file scope or resplit it. If its plan no longer covers the required implementation, preserve the work and report the scope mismatch as a blocker." A subplan can't always predict every file it needs, such as a caller that has to change to stay green or a helper the plan missed. When that happens the whole feature run stops, even though the missing work is small and belongs to the subplan. This change lets the build subagent widen the subplan's scope as far as needed to unblock it. It records the widening in the subplan plan first, the way `work-pull-request-issue.md` already does. It still never pulls in work a later subplan owns or that the feature excludes.

## Requirements

1. When a subplan's planned files don't cover a change needed to deliver its own requirements, the build subagent may expand the subplan's scope ("scope may be expanded when necessary to unblock development").
2. When a subplan's planned files don't cover a change needed for its own green `check-diff`, the build subagent may expand the subplan's scope.
3. The expansion is limited to what is necessary to unblock the subplan ("when necessary").
4. The subagent updates the subplan plan before it edits any file the plan didn't name, naming each added file and why it is needed.
5. An expansion never delivers behavior that a later subplan's `Requirements` own.
6. An expansion never delivers behavior the plan's `Out of scope` list excludes from the feature.
7. When the only way to unblock the subplan needs work a later subplan owns or work the feature excludes, the subagent preserves the work and reports the scope mismatch as a blocker.
8. A subplan is still never resplit.
9. An expanded subplan keeps its recorded complexity rating and is not rerated.
10. The build subagent reports each expansion, with the files added and the reason.
11. The orchestrator's check before publication accepts working-tree changes the updated subplan plan covers.
12. The single-plan route applies the same expansion rule to its sole source-plan work unit, keeping its 1–5 rating.
13. The final report carries an `Expanded:` line naming each expanded work unit and its added files, or `none`.

## Design decisions

- **Override 4 is rewritten, not removed.** It already overrides `build-a-feature.md` Forbidden 1 ("If you discover the plan missed a file, stop and report"), so the new wording names that rule and replaces its stop with a plan-first expansion. Every other child constraint stays in force under the orchestration rule "apply only the explicit overrides below and retain every other child constraint".
- **Plan first, then code.** This mirrors `work-pull-request-issue.md` Forbidden 1, "update the plan first — do not silently expand scope", so both feature-delivery tasks treat scope the same way. The updated subplan plan ships in the subplan's implementation commit, so the focused review and the final update see what was added.
- **The boundary is the feature, not the file list.** An expansion may touch any file the subplan needs. It may not take on another subplan's requirements or excluded behavior. Those stay blockers because pulling them forward would break the decomposition's order and the Step 6 decline rules, which depend on later subplans still owning their work.
- **No rerating and no resplit.** The decomposition rule "the final rating is preserved and no subplan is resplit" still holds. Rerating mid-build would reopen the 7+ cutoff for a subplan that is already partly built.
- **The pre-publication check reads the updated plan.** Step 4's closing check "its working tree changes are limited to the planned work" now counts the subplan plan as updated, so a recorded expansion isn't flagged as stray work.
- **The spec records the rule.** `product/specs/pull-request-review.md` "Staged reviews for complex features" describes how subplans are built, so it gains the expansion rule. The user documentation doesn't describe the old blocker, so it isn't changed.

## Preserved behavior

None found

## Assumptions

1. The rule being replaced is `ai/tasks/feature/build-a-complex-feature.md:67` "Do not expand a subplan's planned file scope or resplit it."
2. The single-plan route applies only overrides 2 and 3, from `ai/tasks/feature/build-a-complex-feature.md:69` "Apply overrides 2 and 3 above unchanged, preserve the plan's 1–5 rating and scope".
3. The orchestrator's pre-publication check is `ai/tasks/feature/build-a-complex-feature.md:71` "its working tree changes are limited to the planned work before publication".
4. The child rule override 4 overrides is `ai/tasks/feature/build-a-feature.md:178` "If you discover the plan missed a file, stop and report".
5. The final report shape is `ai/tasks/feature/build-a-complex-feature.md:148` "Declined:".
6. The spec section describing subplan builds is `product/specs/pull-request-review.md:27` "### Staged reviews for complex features".

## Existing functionality

1. The plan-first scope rule this change mirrors: `ai/tasks/feature/work-pull-request-issue.md:29` "update the plan first — do not silently expand scope".
2. The Step 6 decline rule that defines a later subplan's and the feature's ownership: `ai/tasks/feature/build-a-complex-feature.md:84` "Compare each entry's proposal with the current subplan's `Out of scope` list".
3. The orchestration rule that limits child overrides: `ai/tasks/feature/build-a-complex-feature.md:25` "apply only the explicit overrides below".

## Implementation steps

1. `ai/tasks/feature/build-a-complex-feature.md`:
   - Step 4 override 4: keep the plans with the delivered work and the no-resplit rule. State that this overrides `build-a-feature.md` Forbidden 1. Allow the subagent to expand the subplan's scope only as far as needed to deliver its own requirements and reach a green `check-diff`. It updates the subplan plan before editing any file it didn't name, naming each added file and why, and doesn't rerate. Keep the scope-mismatch blocker for an expansion that would deliver a later subplan's requirements or behavior the `Out of scope` list excludes.
   - Single-plan paragraph: apply overrides 2, 3, and 4, and keep the 1–5 rating and the scope, except as override 4 expands it.
   - Step 4 report paragraph: the subagent reports each expansion with its files and reason, and the orchestrator checks the working tree against the subplan plan as updated.
   - Step 10 report: add an `Expanded:` line after `Declined:`.
   Build command: `$janissary/scripts/run.mjs check-diff`.
2. `product/specs/pull-request-review.md` "Staged reviews for complex features": add the expansion rule and its limits.

## UI design

None. The change is to an agent playbook and a spec, and adds no application UI.

## Tests

This plan changes no application behavior and introduces no code. Every change is to an agent playbook and a spec, and the plan template says tests of documentation should not be introduced, so no tests are added. Existing playbook tests, such as `scripts/re-review-production-code.test.mjs`, which reads `build-a-complex-feature.md`, must keep passing under `check-diff`.

## Out of scope

- Changing `build-a-feature.md` Forbidden 1 for standalone feature builds, which still stop and report a missed file.
- Expanding scope during review or test repairs, which `work-pull-request-issue.md` already governs.
- Changing decomposition, rerating, or resplitting rules in `decompose-plan.md`.
- User documentation, which doesn't describe the old blocker.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.

Then do a reading-based check. Read `ai/tasks/feature/build-a-complex-feature.md` Step 4 and confirm that override 4 no longer says "Do not expand a subplan's planned file scope". It should allow a plan-first expansion limited to the subplan's own requirements and green checks, still forbid resplitting and rerating, and still report a blocker for work owned by a later subplan or excluded by `Out of scope`. Confirm that the single-plan paragraph applies override 4 and that the Step 10 report has an `Expanded:` line. Read `product/specs/pull-request-review.md` "Staged reviews for complex features" and confirm it states the same rule and limits. If either file still makes every missed file a blocker, the change wasn't made correctly.
