# Run decompose-plan's subplan improvement passes in parallel subagents

**Complexity: 3/10** — 12 requirements, ~25 added playbook lines in 1 file, no new units (p=4.39)

## Goal

`decompose-plan.md` Step 5 runs `improve-plan.md` inline, one subplan at a time, inside the decomposition run. Each pass reads the subplan's code, edits only its own draft, and rates it by formula, so the passes are independent work that serializes for no reason and fills the decomposing agent's context with every subplan's reconnaissance. The issue asks that "decompose-plan should delegate plan improvement to subagents in parallel rather than running inline." This change makes Step 5 hand each subplan's improvement to its own fresh subagent, launches them all at once, and keeps the decomposing agent responsible for validating the results, reconciling the subplans with each other, and promoting them in dependency order.

## Requirements

1. Step 5 delegates each subplan's improvement pass to its own fresh native subagent, and launches the subagents for every subplan concurrently rather than one after another ("delegate plan improvement to subagents in parallel rather than running inline").
2. Each subagent executes `ai/tasks/planning/improve-plan.md` with its subplan's exact draft path as the target, skipping that task's `Step 0 — Prepare the workspace` and `Step 1 — Pick the plan`, and completes its improvement, quantitative rating, and verification steps.
3. Each subagent's brief names: its subplan's exact draft path; the source plan's path; every subplan's file name in build order with its dependencies; the Step 2 requirements and edge cases assigned to its subplan; that sibling subagents are editing the other drafts at the same time, so it may read them for context but never edits them; that it edits only its own draft, makes no commit, moves no plan, and installs nothing; and that it returns `improve-plan.md`'s Step 6 report.
4. Before launching, the decomposing agent captures the working-tree state as the baseline. After every subagent returns, it verifies against that baseline that the only changes are the run's own subplan drafts: no tracked file changed and no other file appeared.
5. The decomposing agent validates each result before accepting it: the report names that subplan's draft path, and the draft carries a `**Complexity: N/10**` line under its title. A subagent that fails, returns no report, or leaves the draft without a complexity line is relaunched as a fresh subagent for that subplan alone, at most twice. When the third attempt also fails, the task stops, preserves the drafts and the source plan where they are, and reports the concrete blocker, which the task's existing "a child task that cannot complete" stop already allows.
6. When the harness offers no subagent delegation, the decomposing agent runs each improvement pass itself in dependency order, exactly as Step 5 does today, rather than stopping.
7. After all passes are accepted, the decomposing agent checks the subplans against each other: every API, symbol, file, or behavior a subplan says it uses from an earlier subplan must match what that earlier improved subplan delivers. For each mismatch, it reruns improvement for the dependent subplan in a fresh subagent whose brief names the mismatch and treats the earlier subplan as settled, then rechecks. A mismatch still present after two reruns of that subplan is a blocker reported as in Requirement 5.
8. The existing per-subplan checks stay with the decomposing agent: each improved subplan remains within source scope, keeps its assigned requirements and edge cases, depends only on earlier subplans, and carries its final quantitative rating, and the agent records initial and final ratings for the report.
9. Promotion from `draft/` to `ready/` happens only after every subplan passed Requirements 4, 5, 7, and 8, and moves the subplans in dependency order, recording each exact ready path.
10. Step 6 item 1's gap fill reruns improvement for the extended subplan through Step 5's delegated path, as a single fresh subagent.
11. The `Allowed` section names the Step 5 subagent delegation.
12. The task-picker spec's decomposition section describes the parallel delegated improvement and the inline fallback in place of "runs each subplan's improvement pass directly within the decomposition run, in dependency order".

## Design decisions

- Use native subagents, not harness children. `decompose-plan.md` does not link `ai/guidelines/harness-delegation.md`, and that guideline says a non-adopting playbook "keeps the delegation its own text prescribes, native subagents included", even when it runs as a harness child (Assumption 1). Harness children would each need a pushed branch, while this task makes no commits on its own.
- Parallel passes are safe in one shared checkout because each pass edits only its own untracked draft (Assumptions 2 and 3), so no two subagents write the same file.
- Keep `improve-plan.md` and `rate-plan-complexity.md` unchanged. Their own verification already accepts other untracked plan files (Assumption 3); the brief tells each subagent about concurrent siblings instead.
- Cross-subplan reconciliation replaces the ordering guarantee that sequential, dependency-ordered improvement gave implicitly: a parallel pass on a later subplan cannot see the earlier subplan's improvements, so the decomposing agent checks the seams afterward (Requirement 7).
- Retry and fallback follow the pattern `find-user-documentation-gaps.md` already uses for parallel subagents: retry or replace a failed subagent, and perform the work directly when delegation is unavailable (Existing functionality 1).
- Bound retries at two relaunches per subplan, so a run that cannot improve a subplan stops with a blocker instead of looping.

## Preserved behavior

None found. The decomposition playbook's rules are prose read by an agent; no automated test pins them.

## Assumptions

1. `ai/guidelines/harness-delegation.md:7` lets a non-adopting playbook use native subagents: "A playbook that doesn't adopt this guideline keeps the delegation its own text prescribes, native subagents included."
2. `ai/tasks/planning/decompose-plan.md:57` writes every subplan as a new draft: "Write a complete draft plan for every subplan to `./product/plans/draft/<source-name>-<N>-<slug>.md`".
3. `ai/tasks/planning/improve-plan.md:94` verifies with "confirm the **only** modified file is the plan (untracked plan files: confirm nothing else changed)", and `ai/tasks/planning/rate-plan-complexity.md:128` uses the same wording.
4. `ai/tasks/planning/decompose-plan.md:69` currently runs the pass inline and in order: "Process subplans strictly in dependency order. For each subplan, capture the current working-tree state as the baseline, then open `ai/tasks/planning/improve-plan.md` and execute it within this run".
5. `product/specs/task-picker.md:70` describes the inline pass: "the task runs each subplan's improvement pass directly within the decomposition run, in dependency order."

## Existing functionality

1. `ai/tasks/research/find-user-documentation-gaps.md:86` already runs independent evaluations in concurrent subagents with parent-side validation, retry, and a direct fallback: "Subagents may evaluate independently and concurrently" and "If delegation is unavailable, perform the evaluations directly rather than stopping". Mirror its wording for Requirements 5 and 6.
2. `ai/tasks/feature/plan-a-new-feature.md:66` shows how a playbook briefs a fresh subagent with the facts it needs: "Delegate `ai/tasks/feature/research-a-feature.md` to a fresh subagent and wait for its result. Pass it ...". Follow it for Requirement 3's brief.

## Implementation steps

1. Edit `ai/tasks/planning/decompose-plan.md`. Add the Step 5 delegation to the `Allowed` paragraph (Requirement 11). Rewrite Step 5 so it captures the baseline, launches one fresh subagent per subplan concurrently with the Requirement 3 brief, validates and retries per Requirement 5, falls back per Requirement 6, verifies against the baseline per Requirement 4, reconciles per Requirement 7, applies the existing per-subplan checks per Requirement 8, and only then promotes in dependency order per Requirement 9. Keep the existing "Accept the quantitative rating improvement records honestly" rule. In Step 6 item 1, say the rerun goes through Step 5's delegated path for that subplan alone (Requirement 10). Leave Forbidden 6 and the report shape unchanged. Run `$janissary/scripts/run.mjs check-diff`; it must stay green.
2. Edit `product/specs/task-picker.md` line 70's paragraph to describe the parallel delegated improvement, validation and retry, the inline fallback, and the cross-subplan reconciliation in user-visible prose (Requirement 12). Run `$janissary/scripts/run.mjs check-diff`; it must stay green.

## Tests

Documentation-only plan with no code changes: no automated tests. Verify the documents by reading them, as Verification describes.

## Out of scope

- Changes to `improve-plan.md`, `rate-plan-complexity.md`, or `build-a-complex-feature.md`.
- Correcting the task-picker spec's existing "1 to 4" target and stop-on-5 wording, which already disagrees with the task's 1–5 target; this change edits only the improvement sentence.
- User documentation: `documentation/user-documentation/command-bar/tasks.md` says only that the task "rates and improves each one", which stays true.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes. Then read `ai/tasks/planning/decompose-plan.md` Step 5 and confirm it launches all improvement subagents concurrently, lists every brief item in Requirement 3, bounds retries at two relaunches, falls back to inline passes without delegation, reconciles subplans before promotion, and promotes only after all checks. Read Step 6 item 1 and confirm the gap rerun uses the delegated path. Read `product/specs/task-picker.md`'s "Decomposing a plan" section and confirm it no longer says improvement runs directly within the run in dependency order. Any remaining "within this run" or "strictly in dependency order" wording for the improvement pass shows the edit is incomplete.
