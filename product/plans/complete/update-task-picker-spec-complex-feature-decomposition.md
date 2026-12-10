# Describe the delegated plan decomposition in the task picker spec

**Complexity: 1/10** — spec prose only: 0 production lines, 0 production files, 7 requirements (p=3.04)

## Goal

The task picker spec still says the complex-feature workflow runs plan decomposition without preparing the workspace and that the caller publishes the improved ready plans. On this branch the workflow launches decomposition as a harness child that prepares its own fresh workspace in place of the task's preparation step, skips plan selection, and on the workflow's instruction makes and pushes the single plan commit itself, which the workflow then confirms before opening the pull request. A later edit checked against the stale spec could drop the child's commit override and leave the workflow with no plan commit on the feature branch. Rewriting the spec's decomposition paragraphs to match keeps the spec an accurate reference for that step.

## Requirements

1. The spec says the complex-feature workflow runs decomposition of a source plan rated 6 to 10 as a delegated child in a fresh workspace that the child prepares for itself in place of the task's own preparation step. From the issue: "the orchestrator now launches decomposition as a harness child that runs the guideline's full workspace setup in place of the task's own preparation step".
2. The spec says the delegated decomposition skips plan selection. From the proposal: "skips plan selection".
3. The spec says that, on the workflow's instruction, the delegated decomposition commits the improved ready subplans and the source plan's move to the completed plans as one commit on the feature branch and pushes it. From the proposal: "commits the improved ready subplans and the source plan's move to the completed plans as one commit on the feature branch and pushes it".
4. The spec says the workflow confirms that commit before it opens the pull request. From the proposal: "with the workflow confirming that commit before it opens the pull request".
5. The spec keeps the statement that the decomposition task on its own writes no code and makes no commits or pull requests. From the proposal: "keep the statement that the task on its own writes no code and makes no commits".
6. The spec no longer says the caller publishes the plans or that the delegated decomposition skips workspace preparation. From the proposal's verification: "confirming the spec no longer says the caller publishes the plans or that the delegated decomposition skips workspace preparation".
7. The spec keeps saying the workflow applies its own implementation limits and does not send subplans back for resplitting when complexity grows, since `build-a-complex-feature.md` still owns those limits.

## Design decisions

- Change only the two `planning/decompose-plan.md` paragraphs that describe its commit rule and its callers in `product/specs/task-picker.md`, as the proposal directs; the playbooks already carry the behavior (Assumptions 1–4).
- Qualify the no-commit sentence with "on its own" rather than removing it, so the standalone rule stays stated and the delegated exception reads as an override of it (Assumption 4).
- Describe the setup in user-visible terms (installs dependencies, checks out the feature branch at the head the workflow named) without naming the guideline or any file path, per the spec convention in `work-pull-request-issue.md` Step 5 (Assumption 3).

## Preserved behavior

None found. The change is spec prose only; no application behavior or test is involved.

## Assumptions

1. `ai/tasks/feature/build-a-complex-feature.md:58` launches decomposition as a child: "launch `ai/tasks/planning/decompose-plan.md` as a harness child on the feature branch at the head SHA recorded in Step 0 item 7".
2. `ai/tasks/feature/build-a-complex-feature.md:60-64` gives the child three overrides — skip "`Step 0 — Prepare the workspace` and `Step 1 — Pick the plan`" with "The guideline's workspace setup replaces Step 0"; "make Step 2's single plan commit on the feature branch, overriding the task's no-commit rule" and "push to the feature branch"; report "that commit's full SHA as the envelope's `Head SHA`" — and after the terminal event the workflow requires "the reported `Head SHA` to be the feature branch's remote head" and confirms "the commit adds exactly the reported subplans".
3. `ai/guidelines/harness-delegation.md:41-47` "Tell the child how to set up" runs `prepare-workspace.md` in full, checks out the named branch, confirms "`git rev-parse HEAD` equals the named head SHA", unshallows, and reruns the dependency install on the branch.
4. `ai/tasks/planning/decompose-plan.md:3` keeps the standalone rule: "you change no source code, make no commits, and open no pull request".
5. `ai/tasks/feature/build-a-complex-feature.md:70` Step 2 item 1: "For a decomposed plan, the decomposition child already made and pushed this commit in Step 1; confirm it rather than committing again", and item 2 opens the PR only after that.

## Existing functionality

1. `product/specs/task-picker.md:70` "It writes no code and makes no commits or pull requests." — the sentence to qualify.
2. `product/specs/task-picker.md:72` "The caller publishes the resulting improved ready plans and applies its own implementation limits" — the paragraph to rewrite; its resplitting clause is reused as is.

## Implementation steps

1. In `product/specs/task-picker.md` "Decomposing a plan", change the last sentence of the third paragraph to say the task on its own writes no code and makes no commits or pull requests. Rewrite the fourth paragraph: run on its own it prepares the workspace first; the complex-feature workflow runs it as a delegated child for a source plan rated 6 to 10, in a fresh workspace the child prepares itself (installing dependencies and checking out the feature branch at the head the workflow named) in place of the task's preparation, without picking a plan again; on the workflow's instruction the child commits the improved ready subplans and the source plan's move to the completed plans as one commit on the feature branch, pushes it, and reports it; the workflow confirms that commit is the branch head and holds exactly the reported subplans and the unchanged move before opening the pull request; the workflow applies its own implementation limits and does not send subplans back for resplitting. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes; no automated tests. Verify the spec by reading it against the playbooks as described under Verification.

## Out of scope

- Any change to `build-a-complex-feature.md`, `decompose-plan.md`, or `harness-delegation.md`.
- Other spec paragraphs describing the complex-feature workflow's later steps.
- `documentation/user-documentation/` and `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the rewritten "Decomposing a plan" paragraphs in `product/specs/task-picker.md` beside `ai/tasks/feature/build-a-complex-feature.md` Step 1 (its three overrides and the confirmation after the terminal event) and Step 2 item 1, and beside `ai/guidelines/harness-delegation.md` "Tell the child how to set up". Confirm the spec states the child's own workspace setup, the skipped plan selection, the single pushed plan commit, and the workflow's confirmation before the pull request opens, and that it no longer says the caller publishes the plans or that the delegated run skips workspace preparation. Any remaining "caller publishes" or "without preparing the workspace" wording for the delegated run shows the edit is incomplete.
