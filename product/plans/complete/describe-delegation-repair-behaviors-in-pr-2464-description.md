# Describe the delegation behaviors the review repairs added in PR 2464's description

**Complexity: 1/10** — no production code lines or files, 7 requirements, 0 test scenarios (p=3.04)

## Goal

The "What" section of pull request #2464's description summarizes what the new `ai/guidelines/harness-delegation.md` and the two feature playbooks do, but the summary stops at the original plan's scope. Later review repairs added behaviors a reviewer should weigh: a delegated conflict resolution may force-push the branch and the caller then hard-resets its checkout onto it, review and test children skip the shared dependency install, every child deepens its shallow clone, the complex orchestrator reinstalls dependencies before its local check gate, and a standalone feature build now stops as blocked outside a harness tab. A reviewer who judges the delegation design from the description would approve a branch-rewrite exception and a destructive reset without being told they exist. This fix edits only the pull request body so it names each of those behaviors, anchored to the guideline or playbook section that delivers it.

## Requirements

1. The second "What" paragraph names the sanctioned rewrite in "Hand the work back": only `resolve-conflicts.md`'s rebase, pushed through `pr-rebase` with `--force-with-lease`, which `update-pull-request.md` Step 2 also reaches through its conflict subagent. From the backlog entry: "add the sanctioned rewrite in 'Hand the work back'".
2. The second "What" paragraph names the "Resynchronize your checkout" rule: the caller fast-forwards with `git pull --ff-only`, and after a sanctioned rewrite runs `git reset --hard origin/<branch>` only on a clean checkout still at the launch head. From the backlog entry: "the 'Resynchronize your checkout' rule that fast-forwards with `git pull --ff-only` and, after a sanctioned rewrite, runs `git reset --hard origin/<branch>` only on a clean checkout still at the launch head".
3. The second "What" paragraph names the no-install setup in "Tell the child how to set up" that review children (`review-pull-request.md` Forbidden 8) and test children (`test-pull-request.md` Forbidden 6) get. From the backlog entry: "the no-install setup in 'Tell the child how to set up' that review children … and test children … get".
4. The second "What" paragraph names the guarded `git fetch --unshallow origin` every child runs. From the backlog entry: "the guarded `git fetch --unshallow origin` every child runs".
5. One sentence says `build-a-complex-feature.md` records a prepared SHA in Step 0 item 5 and, in Step 10 item 3, reruns Steps 2 and 3 of `prepare-workspace.md` before `pr-check-gate` when `package.json` or `package-lock.json` changed since then. From the backlog entry: "Add one sentence saying `ai/tasks/feature/build-a-complex-feature.md` records a prepared SHA …".
6. One sentence says `build-a-feature.md` Step 0 now stops as blocked when the `harness` tool or `JANISSARY_HARNESS` is missing, unless a calling task's handoff skips its Steps 8 and 9. From the backlog entry: "one sentence saying `ai/tasks/feature/build-a-feature.md` Step 0 now stops as blocked …".
7. Every other paragraph of the body, every existing sentence, and the title stay exactly as written, and the added sentences cite only section names that exist on the branch. From the backlog entry: "leave every other paragraph byte-for-byte. Verify by diffing the applied body against the original, confirming only the added sentences differ, and confirming with `git grep -n` that every section name they cite exists on the branch."

## Design decisions

- Edit the pull request body only and change no code, test, spec, or playbook, as the backlog entry says ("Change no code, test, spec, or playbook").
- Add new sentences inside the second "What" paragraph rather than rewriting its existing list sentence, so a diff shows only insertions and every existing sentence stays byte-for-byte (Requirement 7).
- Place the four guideline sentences after the existing list sentence, and the two playbook sentences after "Both playbooks point at it rather than restating it.", so the guideline's rules sit together and the playbook-specific behaviors follow the statement that the playbooks point at the guideline.
- Anchor each added claim by naming the guideline section in quotes or the playbook step and item number, matching how the existing Proof lines name a function or test (Assumptions 1 to 6).
- Leave out commit counts and SHAs, per Step 8 item 5 of this task.

## Preserved behavior

None found

## Assumptions

1. The sanctioned rewrite is in "Hand the work back". `ai/guidelines/harness-delegation.md:51` "Today that is `resolve-conflicts.md`'s rebase onto `master`, pushed through `$janissary/scripts/run.mjs pr-rebase` with `--force-with-lease`, which `update-pull-request.md` Step 2 also reaches through its conflict subagent."
2. The resynchronization rule fast-forwards, then resets only a clean checkout at the launch head. `ai/guidelines/harness-delegation.md:84` "Run `git pull --ff-only origin <branch>`." and `ai/guidelines/harness-delegation.md:87` "Run `git reset --hard origin/<branch>`", gated by item 3's "confirm `git status --porcelain` prints nothing and `git rev-parse HEAD` equals the head SHA you launched that child from".
3. The no-install setup covers review and test children. `ai/guidelines/harness-delegation.md:47` "Today's examples are `review-pull-request.md` Forbidden 8, which forbids installing at all, and `test-pull-request.md` Forbidden 6".
4. Every child deepens a shallow clone. `ai/guidelines/harness-delegation.md:44` "When `git rev-parse --is-shallow-repository` prints `true`, run `git fetch --unshallow origin`."
5. The orchestrator records a prepared SHA and reinstalls before the gate. `ai/tasks/feature/build-a-complex-feature.md:50` "Record `git rev-parse HEAD` as the prepared SHA" and `ai/tasks/feature/build-a-complex-feature.md:182` "Run `git diff --quiet <prepared SHA> HEAD -- package.json package-lock.json`. … rerun Steps 2 and 3 of `ai/tasks/workspace/prepare-workspace.md`".
6. The standalone builder stops as blocked. `ai/tasks/feature/build-a-feature.md:33` "Steps 8 and 9 launch harness children, so first confirm the `harness` tool is available and `JANISSARY_HARNESS` is set, unless a calling task's handoff skips both steps."
7. The second "What" paragraph to extend begins "The rules live once in a new guideline, `ai/guidelines/harness-delegation.md`:" and contains "Both playbooks point at it rather than restating it."

## Existing functionality

1. `gh pr edit --body-file` with a body written to `./temp/pr-body.md`, as `ai/tasks/feature/work-pull-request-issue.md` Step 8 item 5 prescribes, replaces the body wholesale, so the revised body is built from the current one read with `gh pr view --json body`.

## Implementation steps

No repository file other than this plan and the branch backlog changes; build command: `$janissary/scripts/run.mjs check-diff`.

1. After the fix commit is pushed, read the current body with `gh pr view 2464 --json body`.
2. In the second "What" paragraph, after the sentence listing what the guideline covers, insert sentences naming the guarded unshallow fetch and the no-install setup ("Tell the child how to set up"), the sanctioned rewrite ("Hand the work back"), and the fast-forward and guarded hard reset ("Resynchronize your checkout").
3. After "Both playbooks point at it rather than restating it.", insert one sentence on `build-a-complex-feature.md` Step 0 item 5 and Step 10 item 3, and one on `build-a-feature.md` Step 0.
4. Write the full body to `./temp/pr-body.md`, apply it with `gh pr edit 2464 --body-file ./temp/pr-body.md`, and compare the applied body with the original to confirm only the inserted sentences differ.

## Tests

Description-only plan with no code changes: no automated tests apply. Verify by reading the applied body against `ai/guidelines/harness-delegation.md` "Tell the child how to set up", "Hand the work back", and "Resynchronize your checkout", `ai/tasks/feature/build-a-complex-feature.md` Step 0 item 5 and Step 10 item 3, and `ai/tasks/feature/build-a-feature.md` Step 0.

## Out of scope

- The other branch-backlog entries, including scoping the guideline's harness-child rule and the relaunch recovery rule.
- Any code, test, spec, playbook, help, or documentation change.
- Every other section of the description, including "Behavior examples" and "How to verify".

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the PR body with `gh pr view 2464 --json body` and confirm the second "What" paragraph names the unshallow fetch, the no-install setup for review and test children, the sanctioned `pr-rebase` rewrite, and the fast-forward and guarded reset, and that the playbook sentences name the prepared-SHA reinstall and the standalone builder's blocked stop. Compare the applied body with the original and confirm every removed-or-changed line count is zero, with only inserted text. Run `git grep -n` for each cited section name and step. A body that omits any of the six behaviors, alters an existing sentence, or cites a section that doesn't exist shows the edit is incomplete.
