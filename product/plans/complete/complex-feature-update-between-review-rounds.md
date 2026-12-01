# docs(tasks): update the pull request between complex-feature review rounds

**Complexity: 1/10** — no production code, 0 files, 9 documentation requirements (p=3.20)

## Goal

`ai/tasks/feature/build-a-complex-feature.md` follows a round of review repairs with another review as soon as the backlog drains: a resolution review in Step 6, another full-PR review in Step 9. The description, canonical plan, specs, and help still describe the code as it stood before the repairs, so the next review reads stale text beside changed code and can record findings that are only drift. Run `ai/tasks/feature/update-pull-request.md` after each drained round of review repairs and before the next review, so every follow-up review sees a pull request whose text matches its code.

## Requirements

1. Step 6 runs the update after a round of review repairs: "after a round of fixes triggered by a pull request review, update-pull-request.md is called".
2. In Step 6, the update runs before the resolution review: "before another round of review is conducted".
3. Step 9 runs the update after a round of full-PR review repairs: "after a round of fixes triggered by a pull request review, update-pull-request.md is called".
4. In Step 9, the update runs before the next full-PR review: "before another round of review is conducted".
5. The update runs only when another review will follow; a drained round that ends the cycle, because its repairs changed no production code, triggers no extra update, since the issue ties the update to "before another round of review".
6. An in-cycle update leaves the recorded review-range base valid, so the resolution review's `scope: range` still names commits on the branch.
7. An in-cycle update during Step 6 leaves the subplan plans in place, so later declines can still read each subplan's `Requirements` and `Out of scope` list.
8. The opening paragraph and the orchestration rules state the update-before-re-review rule.
9. The functional spec `product/specs/pull-request-review.md` states that the pull request is updated after each round of review repairs and before the next review.

## Design decisions

- The update runs only on the branch where a follow-up review is already going to run: after the production-code check in Step 6 item 4 and Step 9 item 3 decides another review is due. This keeps the existing skip rules intact (Requirement 5).
- The production-code check and Step 9's description check run before the update, against the repair range as it stood when the backlog drained. The update commits only plans, specs, help, the backlog skeleton, and screenshots, none of which is production code (Assumption 3), so it cannot change that decision.
- In Step 6, the range head SHA is recorded after the update is published, so the resolution review's range includes the update commit. That commit carries no production code, so the review adds no code to examine.
- An in-cycle update skips `update-pull-request.md` Step 2 (merge blockers). A conflict resolution there rebases with `--force-with-lease` (Assumption 4), which would rewrite the recorded head SHA the range review starts from. Step 10 already owns conflict and CI recovery for the finished feature, and Step 8's update still runs its Step 2 in full.
- During Step 6, the in-cycle update folds and removes only the fix plans `work-pull-request-issue.md` added. It leaves every subplan plan, ready or completed, in place, because Step 8 owns folding the subplans into the canonical plan (Assumption 5) and Step 6 item 2 reads subplan plans to decline findings.
- The in-cycle update is delegated to a fresh subagent with the recorded PR number, like every other step, and its other safeguards (no source edits, no merge, clean tree) stay.
- The behavioral test cycle is not a review, so its retest loop is unchanged; it already ends with its own update.

## Preserved behavior

1. A focused resolution review is skipped when a drained round changed no production code; no update and no resolution review run in that case. Pinned by `scripts/re-review-production-code.test.mjs` "no longer runs every focused resolution review unconditionally".
2. Re-review stays gated on production code changes, with `git diff --name-only <recorded head SHA>..<current PR head SHA>` as the check; the update must not be counted as a reason to re-review. Pinned by `scripts/re-review-production-code.test.mjs` "gates re-review on production code changes in %s".
3. The non-production path list (`./product/`, `help/`, `documentation/`, and the PR description) is unchanged; the update must not widen or narrow it. Pinned by `scripts/re-review-production-code.test.mjs` "names the paths that are not production code in %s".

## Assumptions

1. Step 6 records the range head and decides the resolution review after the drain: "Once the backlog is empty, read the current PR head SHA and record it as the range head SHA before delegating" at `ai/tasks/feature/build-a-complex-feature.md:86`.
2. Step 9 decides another full review after the drain: "After the backlog drains, decide whether another full review runs" at `ai/tasks/feature/build-a-complex-feature.md:112`.
3. The update commits only allowed description files: "Every line must name a file the Allowed list covers: the own plan, a deleted fix plan, a file in `./product/specs/`, a help page under `help/`, `./product/backlog/pull-request.md`, or a PNG under `./product/screenshots/<number>/`" at `ai/tasks/feature/update-pull-request.md` Step 9 item 1.
4. The update's merge-blocker step can rewrite history: "the rebase a delegated `resolve-conflicts.md` pushes through `pr-rebase`'s `--force-with-lease`" at `ai/tasks/feature/update-pull-request.md` Forbidden 9.
5. Step 8 owns folding subplans: "Its Step 4 treats every completed subplan plan the way it treats a fix plan: it folds the subplan into the canonical plan and removes the subplan file" at `ai/tasks/feature/build-a-complex-feature.md:102`.
6. Step 4 override 3 currently says the orchestrator updates the full PR only in Steps 8 and 9: "updates and reviews the full PR in Steps 8 and 9" at `ai/tasks/feature/build-a-complex-feature.md:66`.

## Existing functionality

1. The update task itself, delegated by PR number: "Delegate `ai/tasks/feature/update-pull-request.md` to a fresh subagent with the recorded PR number" at `ai/tasks/feature/build-a-complex-feature.md:102`.
2. The production-code gate that decides whether a follow-up review runs: "Re-review only when the repairs changed production code" at `ai/tasks/feature/build-a-complex-feature.md:22`.

## Implementation steps

1. `ai/tasks/feature/build-a-complex-feature.md`:
   - Opening paragraph: add that, after each round of review repairs and before any follow-up review, the pull request is updated.
   - `Orchestration rules`: add one bullet stating the in-cycle update rule, when it runs (only when a follow-up review is due), its two overrides (skip `update-pull-request.md` Step 2; in Step 6 fold only fix plans and leave subplan plans in place), and that it runs before the follow-up review.
   - Step 4 override 3: say the orchestrator also runs in-cycle updates before follow-up reviews in Steps 6 and 9.
   - Step 6 item 4: after the production-code check decides a resolution review runs, delegate the in-cycle update, confirm it published and the PR is still open, then record the range head SHA and delegate the resolution review.
   - Step 9 item 3: when another full review is due, delegate the in-cycle update first, confirm it published, then run the full review.
   Build command: `$janissary/scripts/run.mjs check-diff`.
2. `product/specs/pull-request-review.md`, `### Staged reviews for complex features`: add that after each round of review repairs, when another review follows, the pull request is updated first. Build command: `$janissary/scripts/run.mjs check-diff`.
3. `documentation/user-documentation/workflows/pull-request-review.md`, `### How a complex feature is staged` says the workflow "does one update for the whole feature at the end", which the in-cycle updates contradict. Correct that sentence and add a short paragraph under `### Focused reviews and resolution reviews` saying the pull request is updated before each follow-up review. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

None. The change touches a task playbook and a spec; it has no user interface surface.

## Tests

This plan changes no application behavior and introduces no code, so no tests are added. The existing pin tests in `scripts/re-review-production-code.test.mjs` must keep passing under `$janissary/scripts/run.mjs check-diff`.

## Out of scope

- `build-a-feature.md`'s own review cycle; the issue names only the complex-feature playbook.
- Changes to `update-pull-request.md`, `review-pull-request.md`, or `work-pull-request-issue.md`; the overrides live in the orchestrator.
- The behavioral test/repair cycle, which is not a review and already ends with an update.
- `help/`, which does not describe this cycle.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`; it must pass.
2. Read `ai/tasks/feature/build-a-complex-feature.md`. Confirm that Step 6 item 4 delegates `update-pull-request.md` after the production-code check and before recording the range head SHA and delegating the resolution review; that Step 9 item 3 delegates the update before any repeated full review; that neither runs the update when the round changed no production code; and that the orchestration rules name both overrides. A resolution or full review that can start right after a drain with no update between, or an update that runs its merge-blocker step mid-cycle, means the change was not made correctly.
3. Read `product/specs/pull-request-review.md` under "Staged reviews for complex features" and confirm it says the pull request is updated after each round of review repairs and before the next review.
