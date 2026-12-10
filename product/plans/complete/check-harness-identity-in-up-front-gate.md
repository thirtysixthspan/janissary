# Check JANISSARY_HARNESS in the up-front harness delegation gate

**Complexity: 1/10** — no production code lines or files, 10 requirements, 0 test scenarios (p=3.27)

## Goal

`ai/guidelines/harness-delegation.md` has two conditions that stop a delegating playbook as blocked: the `harness` tool is unavailable, or `JANISSARY_HARNESS` is unset so the caller can't name its own harness. Only the first sits in the guideline's before-anything-else check and in the feature playbooks' up-front gates. The second sits in the launch rules, so `build-a-complex-feature.md` reaches it only at its first launch, after Step 0 has prepared the workspace, run the feature-map seeder, and pushed an empty feature branch, and `build-a-feature.md` reaches it only in Step 8, after implementing and opening the pull request. A caller on a far host running an older Janissary, or a session started outside a harness tab, then leaves a stray pushed branch or an open, unreviewed pull request behind. Moving the variable check into the same up-front gate makes such a caller stop before it changes anything.

## Requirements

1. The guideline's "Stop when the tool is unavailable" section checks both conditions before anything else, including workspace preparation: the `harness` tool's availability and whether `JANISSARY_HARNESS` is set. From the backlog entry: "move the `JANISSARY_HARNESS` unset stop from 'Run the caller's own harness, model, and effort' into 'Stop when the tool is unavailable', so the guideline's before-anything-else check covers both conditions".
2. The unset-variable stop keeps its exact status text `Status: blocked — JANISSARY_HARNESS is unset, so the caller's harness is unknown` and changes nothing. From the backlog entry: "keep the exact status text".
3. The tool-unavailable stop keeps its exact status text `Status: blocked — the Janissary harness tool is unavailable (no janissary MCP server, or no harness tool on it)`.
4. The "Run the caller's own harness, model, and effort" section keeps a one-line back-reference to the up-front check in place of the moved stop. From the backlog entry: "Leave a one-line back-reference in the original section."
5. The `#stop-when-the-tool-is-unavailable` anchor that both playbooks link to still resolves. From the backlog entry: "Keep the section heading, or update the `#stop-when-the-tool-is-unavailable` anchor links in both playbooks if it changes."
6. `build-a-complex-feature.md`'s "Delegate each work step to a harness child" paragraph confirms both the tool and `JANISSARY_HARNESS` before Step 0 prepares the workspace. From the backlog entry: "update the 'Delegate each work step to a harness child' paragraph".
7. `build-a-complex-feature.md`'s sentence before Step 0 item 1 checks both conditions before any workspace preparation. From the backlog entry: "and the sentence before Step 0 item 1 so the gate checks both the tool and the variable".
8. `build-a-feature.md` Step 0 checks both conditions before preparing the workspace. From the backlog entry: "In ai/tasks/feature/build-a-feature.md Step 0, do the same for its pre-preparation check".
9. `build-a-feature.md` Step 0 keeps its "unless a calling task's handoff skips both steps" exception for both conditions. From the backlog entry: "keep its 'unless a calling task's handoff skips both steps' exception".
10. The pull request review spec states that a delegating feature workflow confirms, before preparing its workspace, that it can delegate and knows its own harness, and otherwise stops as blocked without changing anything.

## Design decisions

- Keep the heading "Stop when the tool is unavailable" unchanged so the two playbook anchor links keep resolving without edits to the link targets (Assumption 3). The section's first sentence names both checks, so the heading's narrower wording doesn't hide the second.
- Move the stop sentence verbatim into the gate section rather than rewording it, so its status text stays exact (Assumption 1).
- In the playbooks, refer to the guideline's blocked statuses rather than restating either status text, matching how they already defer to the guideline for the tool check (Assumption 2).
- In `build-a-feature.md`, put both checks under the one existing "unless a calling task's handoff skips both steps" clause, since the variable is only needed by the same Steps 8 and 9 launches the tool is (Assumption 2).
- Extend the existing delegated-workspace paragraph of `product/specs/pull-request-review.md` "Review cycle after building a feature" rather than adding a subsection, since that paragraph already describes how a feature workflow's delegations start (Assumption 4).

## Preserved behavior

None found

## Assumptions

1. The unset-variable stop lives in the launch rules today. `ai/guidelines/harness-delegation.md:17`: "If `JANISSARY_HARNESS` is unset, you can't tell which harness you are, so report `Status: blocked — JANISSARY_HARNESS is unset, so the caller's harness is unknown` and stop."
2. Both playbooks gate only on the tool today. `ai/tasks/feature/build-a-complex-feature.md:42`: "Before item 1, confirm the `harness` tool is available."; `ai/tasks/feature/build-a-feature.md:33`: "Steps 8 and 9 launch harness children, so first confirm the `harness` tool is available, unless a calling task's handoff skips both steps."
3. Both playbooks link the gate by its anchor: `ai/tasks/feature/build-a-complex-feature.md:42` and `ai/tasks/feature/build-a-feature.md:33` both cite "harness-delegation.md#stop-when-the-tool-is-unavailable".
4. The spec paragraph on delegated workspaces is `product/specs/pull-request-review.md:25`: "Each review, repair, and update that a feature workflow delegates starts in a fresh workspace".

## Existing functionality

1. The guideline's up-front gate section, `ai/guidelines/harness-delegation.md:11` "## Stop when the tool is unavailable", is extended to cover the variable.
2. The complex-feature delegation paragraph, `ai/tasks/feature/build-a-complex-feature.md:9` "Before Step 0 prepares the workspace, confirm the `harness` tool is available", is extended in place.

## Implementation steps

All edits are prose in `ai/` and `product/specs/`; build command for each step: `$janissary/scripts/run.mjs check-diff`.

1. In `ai/guidelines/harness-delegation.md`, rewrite the "Stop when the tool is unavailable" section so its first sentence checks the tool and `JANISSARY_HARNESS` before anything else, keeps the tool stop's status text, and adds the moved unset-variable stop with its exact status text. In "Run the caller's own harness, model, and effort", replace the stop sentence with a one-line back-reference to that section.
2. In `ai/tasks/feature/build-a-complex-feature.md`, change the "Delegate each work step to a harness child" paragraph's gate sentence and the sentence before Step 0 item 1 so both confirm the tool and `JANISSARY_HARNESS`, stopping with the guideline's matching blocked status.
3. In `ai/tasks/feature/build-a-feature.md` Step 0, change the pre-preparation check to confirm both, keeping the "unless a calling task's handoff skips both steps" exception.
4. In `product/specs/pull-request-review.md`, add one sentence to the delegated-workspace paragraph.

## Tests

Documentation-only plan with no code changes: the edited files are under `ai/` and `product/specs/`, which get no automated tests per [Testing practices](../../../ai/guidelines/testing-practices.md#what-to-cover). Verify by reading the three `ai/` files together.

## Out of scope

- Detecting a `JANISSARY_HARNESS` that is set but wrong; nothing here can.
- Checking `JANISSARY_MODEL` or `JANISSARY_EFFORT` up front; an unset model or effort is valid and means the harness default.
- Other open backlog entries on this pull request.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `ai/guidelines/harness-delegation.md`, `ai/tasks/feature/build-a-complex-feature.md`, and `ai/tasks/feature/build-a-feature.md` together and confirm: the guideline's gate section names both checks and both exact status texts before anything else; the launch section only refers back; the complex playbook's gate runs before Step 0 item 1 and therefore before `prepare-workspace.md`, the seeder, the branch push, and the pull request; the builder's gate runs before `prepare-workspace.md` and so before implementation and the pull request; and both anchor links still match the unchanged heading. A gate that names only the tool, or a stop left only in the launch section, shows the edit is incomplete.
