# State that the complex-feature orchestrator runs the feature-map seeder inline

**Complexity: 1/10** — no production code lines or files, 6 requirements, 0 test scenarios (p=2.95)

## Goal

`build-a-complex-feature.md` now says every step that runs another Janissary task runs as a harness child, and `ai/guidelines/harness-delegation.md` says running any `ai/tasks/` playbook is a harness launch. Step 0 item 6 still says only to "run" `create-a-feature-map.md` once, handing it the orchestrator's verified workspace preparation results, and the pull request's plan leaves the seeder out of its list of delegations that move to harness launches. An orchestrator that follows the blanket rule would launch the seeder in a fresh child clone, where the handed-off preparation results describe a different checkout, and the seeder would record identity and environment facts about the wrong workspace into the feature map every later delegate trusts. This fix settles the contradiction by keeping the seeder inline: the orchestrator executes it itself in its own prepared workspace, the playbook's delegation paragraph names both inline exceptions, and the guideline states the general exception that `prepare-workspace.md` already relies on.

## Requirements

1. `build-a-complex-feature.md` Step 0 item 6 says the orchestrator executes `create-a-feature-map.md` itself, in its own prepared workspace, and never delegates it. From the backlog entry: "say the orchestrator executes the seeder itself in its own prepared workspace, as item 5 does with prepare-workspace.md".
2. Step 0 item 6 gives the reason: the seeder's identity and environment facts describe the checkout it runs in, which must be the orchestrator's. From the backlog entry: "because the seeder's environment facts describe the orchestrator's checkout".
3. The "Delegate each work step to a harness child" paragraph names both inline exceptions, workspace preparation and the feature-map seeder, so "every step below" no longer reads as covering them. From the backlog entry: "name both inline exceptions, workspace preparation and the feature-map seeder".
4. `ai/guidelines/harness-delegation.md` "Choose the delegate" states the general exception that a task whose purpose is the caller's own workspace or session runs inline, in the caller's own checkout, rather than as a harness child. From the backlog entry: "add the general exception that a task whose purpose is the caller's own workspace or session runs inline".
5. The guideline names `prepare-workspace.md` and `create-a-feature-map.md` as examples of that exception, so its "always runs as a harness child" rule no longer contradicts either playbook's inline step.
6. The agent-guidance spec states that the complex-feature workflow seeds the feature map itself, in the workspace it prepared, rather than through a delegate.

## Design decisions

- Keep the seeder inline rather than delegating it, as the backlog entry proposes. The pull request's plan lists the delegations that move to harness launches and omits the seeder (Assumption 1), and the seeder records facts about the checkout it runs in (Assumption 2), so a child would record its throwaway clone.
- Word Step 0 item 6 after item 5's existing wording ("yourself", "never delegated") so the two inline steps read the same way (Assumption 3).
- Put the general exception in "Choose the delegate" as a qualification of the first bullet, since that bullet is the rule `prepare-workspace.md` already contradicts (Assumption 4). Leave the guideline's introduction alone: it already says an adopting playbook names which steps delegate.
- Extend the existing complex-feature paragraph in `product/specs/agent-guidance.md` "Shared agent memory", which already describes seeding the map after workspace preparation (Assumption 5).

## Preserved behavior

None found

## Assumptions

1. The pull request's plan lists the moved delegations without the seeder. `product/plans/complete/update-build-a-complex-featuremd-to-use-janissary-harness-command-when-delegating-work-from-one-janissary-task-to-another.md:20`: "these delegations move to `harness` launches: `decompose-plan.md`, `open-plan-pull-request.md`, `build-a-feature.md`, `review-pull-request.md`, `work-pull-request-issue.md`, `update-pull-request.md`, `test-pull-request.md`, `resolve-conflicts.md`, and `fix-build.md`".
2. The seeder records facts about its own checkout. `ai/tasks/feature/create-a-feature-map.md:9`: "Work from the current project checkout"; `ai/tasks/feature/create-a-feature-map.md:25`: "`identity` | Find the harness tab label and selected store ID, project root and workspace paths, current branch"; `ai/tasks/feature/create-a-feature-map.md:19`: "Use verified setup results in the caller's handoff, such as the lockfile audit and dependency installation, when they apply to this checkout."
3. Step 0 item 5 already runs workspace preparation inline. `ai/tasks/feature/build-a-complex-feature.md:50`: "Execute `ai/tasks/workspace/prepare-workspace.md` yourself, in full. It prepares your own workspace, so it is never delegated".
4. The guideline's rule is unconditional today. `ai/guidelines/harness-delegation.md:7`: "**A Janissary task always runs as a harness child.** Running any `ai/tasks/` playbook is a harness launch, never a native subagent."
5. The spec paragraph on seeding is `product/specs/agent-guidance.md:19`: "After workspace preparation, it seeds one feature map before opening the pull request."

## Existing functionality

1. Step 0 item 5's inline wording, `ai/tasks/feature/build-a-complex-feature.md:50` "so it is never delegated: a child would prepare only its own clone", is the model for item 6's sentence.
2. The delegation paragraph, `ai/tasks/feature/build-a-complex-feature.md:9` "Every step below that runs another Janissary task runs as a harness child", is extended in place.

## Implementation steps

All edits are prose in `ai/` and `product/specs/`; build command for each step: `$janissary/scripts/run.mjs check-diff`.

1. In `ai/guidelines/harness-delegation.md` "Choose the delegate", qualify the first bullet: a Janissary task runs as a harness child unless its purpose is the caller's own workspace or session, such as `prepare-workspace.md` preparing the caller's checkout or `create-a-feature-map.md` recording facts about it, in which case the caller executes it itself, since a child would act on its own clone.
2. In `ai/tasks/feature/build-a-complex-feature.md`, add to the "Delegate each work step to a harness child" paragraph a sentence naming the two inline exceptions, Step 0's workspace preparation and feature-map seeder, which the orchestrator executes itself in its own workspace. Rewrite Step 0 item 6 to say the orchestrator executes the resolved seeder itself, once, in its own prepared workspace, and never delegates it, because its identity and environment facts describe the checkout it runs in and a child would record its own clone.
3. In `product/specs/agent-guidance.md`, extend the complex-feature paragraph's seeding sentence to say the workflow seeds the map itself, in the workspace it prepared, rather than through a delegate.

## Tests

Documentation-only plan with no code changes: the edited files are under `ai/` and `product/specs/`, which get no automated tests per [Testing practices](../../../ai/guidelines/testing-practices.md#what-to-cover). Verify by reading the delegation paragraph, Step 0, and the guideline together.

## Out of scope

- `build-a-feature.md`'s inline task runs, such as `open-feature-pull-request.md`; its delegation statement covers only Steps 8 and 9.
- Changing the seeder task itself or how it reads the handoff.
- Other open backlog entries on this pull request.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `ai/guidelines/harness-delegation.md` "Choose the delegate", the "Delegate each work step to a harness child" paragraph, and Step 0 of `ai/tasks/feature/build-a-complex-feature.md` together and confirm: the delegation paragraph names workspace preparation and the seeder as inline exceptions; Step 0 items 5 and 6 both say the orchestrator executes the task itself and never delegates it; and the guideline's first bullet carves out tasks whose purpose is the caller's own workspace or session, naming both. A seeder step that only says "run", or a guideline rule still stated without exception, shows the edit is incomplete.
