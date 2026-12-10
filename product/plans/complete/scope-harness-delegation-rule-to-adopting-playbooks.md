# Scope the harness-delegation guideline's harness-child rule to the playbooks that adopt it

**Complexity: 1/10** — no production code lines or files, 9 requirements, 0 test scenarios (p=3.20)

## Goal

`ai/guidelines/harness-delegation.md` says running any `ai/tasks/` playbook is a harness launch and never a native subagent, and its up-front gate stops a run as blocked when the `harness` tool is missing. Every agent reads every guideline as binding. But this pull request's plan left `update-pull-request.md`'s conflict, build-repair, and screenshot delegations as native subagents, and `plan-a-new-feature.md` still hands its research to a fresh subagent. So the guideline contradicts both playbooks. The worst case is an update child launched by a feature workflow: following the guideline, it could launch its screenshot pass as a harness child whose uncommitted images vanish with that child's clone, launch nested conflict or build children its own resynchronization was never written for, or stop as blocked. Scoping the guideline's rules to the playbooks that adopt it, as the plan intended, removes the contradiction without touching either playbook.

## Requirements

1. The guideline's opening paragraph says its rules bind a playbook that adopts the guideline, and that a playbook adopts it by linking it. From the backlog entry: "reword the first bullet of 'Choose the delegate' so it governs a playbook that adopts the guideline".
2. The first bullet of "Choose the delegate" says that in an adopting playbook a Janissary task runs as a harness child unless its purpose is the caller's own workspace or session. From the backlog entry: "in such a playbook a Janissary task runs as a harness child unless its purpose is the caller's own workspace or session".
3. The guideline says a playbook that does not adopt it keeps the delegation its own text prescribes. From the backlog entry: "a playbook that does not adopt the guideline keeps the delegation its own text prescribes".
4. That statement holds even when the non-adopting playbook itself runs as a harness child of an adopting one. From the backlog entry's Existing Risk: "An update child launched by either feature playbook reads the binding guideline and either launches its screenshot pass as a harness child ... or stops as blocked".
5. The guideline names today's non-adopting delegations as examples, not as a list to maintain: `update-pull-request.md` Step 2 (`resolve-conflicts.md` and `fix-build.md`), `update-pull-request.md` Step 8 (`screen-shot-feature.md`, whose uncommitted image changes must land in the caller's own tree), and `plan-a-new-feature.md` Step 2b (`research-a-feature.md`). From the backlog entry: "Name today's non-adopting delegations as examples rather than as a list to maintain".
6. "Stop when the tool is unavailable" says it applies to a playbook that adopts the guideline, keeping both exact blocked status texts. From the backlog entry: "Make the 'Stop when the tool is unavailable' section say it applies to a playbook that adopts the guideline."
7. The no-native-subagent-fallback sentence covers only a Janissary task an adopting playbook delegates.
8. The `#stop-when-the-tool-is-unavailable`, `#resynchronize-your-checkout`, and `#tell-the-child-how-to-set-up` anchors that both feature playbooks link keep resolving.
9. The pull request updating spec states that an update keeps its merge-blocker and screenshot handoffs in its own workspace even when a feature workflow runs the update as a delegate in a fresh workspace.

## Design decisions

- Scope the whole "Choose the delegate" section with a lead sentence, not only its first bullet. Its third bullet ("Other work uses a harness child when isolation helps") would otherwise still tell `update-pull-request.md` to isolate its file-editing conflict repair ([Assumption 3](#assumptions)).
- Define adoption as linking the guideline. `build-a-complex-feature.md` and `build-a-feature.md` both link it, and no other playbook does ([Assumption 5](#assumptions)), so the test is concrete and needs no list.
- Keep every heading unchanged so the playbooks' anchor links keep resolving ([Assumption 6](#assumptions)).
- Leave `build-a-complex-feature.md`, `build-a-feature.md`, `update-pull-request.md`, and `plan-a-new-feature.md` unchanged. The first two already adopt the guideline by linking it, and converting the last two is outside this pull request's plan ([Assumption 7](#assumptions)).
- Extend the "Merge blockers come first" section of `product/specs/pull-request-updating.md` with one sentence. Neither `pull-request-review.md` nor `pull-request-updating.md` states the rule as universal ([Assumption 8](#assumptions)), but the updating spec is where a reader learns what an update hands off, so it is where the delegated-update case belongs.

## Preserved behavior

None found

## Assumptions

1. The opening paragraph states the rule for every playbook step. `ai/guidelines/harness-delegation.md:3`: "A playbook step that runs another Janissary task runs as a harness child".
2. The first bullet forbids native subagents for any playbook. `ai/guidelines/harness-delegation.md:7`: "Running any `ai/tasks/` playbook is a harness launch, never a native subagent."
3. The third bullet asks for isolation for file-editing work. `ai/guidelines/harness-delegation.md:9`: "Launch one when the work edits files, needs a clean tree".
4. The gate is unconditional. `ai/guidelines/harness-delegation.md:13`: "Check the tool and your own harness before anything else" and "There is no native-subagent fallback for a Janissary task."
5. Only the two feature playbooks link the guideline. `git grep -l harness-delegation -- ai` lists `ai/tasks/feature/build-a-complex-feature.md` and `ai/tasks/feature/build-a-feature.md`, for example `ai/tasks/feature/build-a-feature.md:33`: "stop as [Harness delegation](../../guidelines/harness-delegation.md#stop-when-the-tool-is-unavailable) directs".
6. The playbooks link the anchors `#stop-when-the-tool-is-unavailable` (`ai/tasks/feature/build-a-feature.md:33`), `#resynchronize-your-checkout` (`ai/tasks/feature/build-a-complex-feature.md:9`), and `#tell-the-child-how-to-set-up` (`ai/tasks/feature/build-a-feature.md:156`).
7. The plan kept `update-pull-request.md`'s delegations native. `product/plans/complete/update-build-a-complex-featuremd-to-use-janissary-harness-command-when-delegating-work-from-one-janissary-task-to-another.md:131`: "`update-pull-request.md`'s own delegations (`resolve-conflicts.md`, `fix-build.md`, `screen-shot-feature.md`). Not selected as a scope extra; they stay native subagents."
8. The specs scope delegation to feature workflows. `product/specs/pull-request-review.md:25`: "a feature workflow that delegates confirms both that it can launch delegates"; `product/specs/pull-request-updating.md` "Merge blockers come first": "handed to the conflict-resolution workflow in a fresh agent".
9. The non-adopting delegations. `ai/tasks/feature/update-pull-request.md:65`: "Each repair goes to a fresh subagent. Run them one at a time and never concurrently, because they share this checkout."; `ai/tasks/feature/update-pull-request.md:143`: "Tell it it was called by another task, so it leaves its image changes uncommitted."; `ai/tasks/feature/plan-a-new-feature.md:66`: "Delegate `ai/tasks/feature/research-a-feature.md` to a fresh subagent".

## Existing functionality

1. The guideline's opening paragraph already says "A playbook that adopts them names which steps delegate" (`ai/guidelines/harness-delegation.md:3`). The scoping builds on that existing notion of adoption.
2. The own-workspace exception in the first bullet (`ai/guidelines/harness-delegation.md:7`, "The one exception is a task that acts on the caller's own checkout") stays as it is inside the scoped bullet.

## Implementation steps

All edits are prose in `ai/` and `product/specs/`. Build command for each step: `$janissary/scripts/run.mjs check-diff`.

1. In `ai/guidelines/harness-delegation.md`, reword the opening paragraph so the rules bind a playbook that adopts the guideline by linking it. Add a lead paragraph to "Choose the delegate" saying a playbook that doesn't adopt the guideline keeps the delegation its own text prescribes, native subagents included, even when that playbook itself runs as a harness child of one that does, and naming today's examples: `update-pull-request.md` Step 2 and Step 8, and `plan-a-new-feature.md` Step 2b. Reword the first bullet so it governs an adopting playbook.
2. In the same file, make "Stop when the tool is unavailable" apply to a playbook that adopts the guideline, keep both blocked status texts verbatim, scope the no-fallback sentence to a Janissary task that playbook delegates, and say a non-adopting playbook runs no such check.
3. In `product/specs/pull-request-updating.md` "Merge blockers come first", add one sentence saying an update keeps these handoffs and its screenshot handoff in its own workspace even when a feature workflow runs the update as its own delegate in a fresh workspace.

## Tests

Documentation-only plan with no code changes. The edited files are under `ai/` and `product/specs/`, which get no automated tests per [Testing practices](../../../ai/guidelines/testing-practices.md#what-to-cover). Verify by reading.

## Out of scope

- Converting `update-pull-request.md`'s or `plan-a-new-feature.md`'s delegations to harness children.
- Any edit to `build-a-complex-feature.md` or `build-a-feature.md`.
- Other open entries in this pull request's backlog.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `ai/guidelines/harness-delegation.md` beside `ai/tasks/feature/update-pull-request.md` Steps 2 and 8 and `ai/tasks/feature/plan-a-new-feature.md` Step 2b, and confirm no sentence in the guideline forbids the native subagents those steps prescribe or makes them stop as blocked without the `harness` tool. Then read `ai/tasks/feature/build-a-complex-feature.md` and `ai/tasks/feature/build-a-feature.md` and confirm both still read as bound by every rule they link, and that each anchor they link still matches an unchanged heading. A sentence that still says "any `ai/tasks/` playbook" without the adoption scope, or a gate that still reads as unconditional, shows the edit is incomplete.
