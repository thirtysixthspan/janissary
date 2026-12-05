# Run subplan improvement directly during decomposition

**Complexity: 1/10** — Playbook and spec wording only, with no production files, requirements, or test scenarios to count (p=1.578).

## Goal

Have the decomposition task run its own improvement passes so it can finish on a harness without delegation tools.

## Requirements

1. “Update decompose-plan.md to remove any mention of using subagents.” The decomposition task executes each improvement pass within the current run.

## Design decisions

- Run `improve-plan.md` directly for each exact draft path in dependency order. Follow the same child-task pattern decomposition already uses for quantitative rating.
- Capture the working-tree state immediately before each pass and use it to verify that the pass edits only its selected draft.

## Preserved behavior

None found

## Assumptions

1. `ai/tasks/planning/decompose-plan.md:69` says “this task has already prepared the workspace and selected the target” when an improvement pass starts.
2. `ai/tasks/planning/improve-plan.md:94` says “confirm the **only** modified file is the plan”, so a pass needs a baseline when decomposition has already created other drafts.

## Existing functionality

1. `ai/tasks/planning/decompose-plan.md:63` says “once per subplan with that subplan as the target”. Reuse that direct invocation pattern for improvement.
2. `ai/tasks/planning/improve-plan.md:86` says “execute every step in order” for its quantitative rating pass. Reuse the existing improvement task through its verification and final rating.

## Implementation steps

1. Update Step 5 of `ai/tasks/planning/decompose-plan.md` to run the improvement task in the current run, using the exact draft path and skipping its preparation and selection steps. Keep the per-pass working-tree comparison before promotion. For example, when the first of two drafts is improved, the second draft must compare equal to its state before the pass. Build command `$janissary/scripts/run.mjs check-diff`.
2. Update the “Decomposing a plan” section of `product/specs/task-picker.md` to describe improvement within the decomposition run. Build command `$janissary/scripts/run.mjs check-diff`.

## Tests

This change updates a playbook and its spec. Verify both by reading them.

## Out of scope

- Delegation in workflows that call the decomposition task.
- Complexity thresholds, coverage rules, and promotion rules.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read the full decomposition playbook and its spec. Confirm the playbook has no subagent references and directs each improvement pass to use the exact draft path, skip preparation and selection, and verify its edits against the pre-pass baseline before promotion. Check that the spec describes the same ownership and dependency order.
