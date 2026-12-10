# Reinstall the complex-feature orchestrator's dependencies before its local check gate when the branch changed them

**Complexity: 1/10** — no production code lines or files, 8 requirements, 0 test scenarios (p=3.13)

## Goal

The complex-feature orchestrator prepares its own workspace once, on `master`, in Step 0 item 5, and afterwards only resynchronizes its checkout as harness children push. Each subplan now builds in its child's own fresh clone, which installs the branch's dependencies there, so nothing ever brings the orchestrator's `node_modules` up to the branch. When a subplan adds or upgrades a package, the Step 10 `pr-check-gate` runs the branch's code against `master`'s installed modules and fails with missing or mismatched modules. The orchestrator then launches `fix-build.md` children that find nothing wrong in their correctly installed clones, and after three recovery sequences reports a delivered feature as blocked. Recording the commit the workspace was installed at, and rerunning the same audited install before the gate whenever the branch's manifest or lockfile differs from it, makes the local gate test the branch's own dependency tree.

## Requirements

1. Step 0 item 5 records the commit the workspace was prepared at as the prepared SHA. From the backlog entry: "In `ai/tasks/feature/build-a-complex-feature.md` Step 0 item 5, record the commit SHA the workspace was prepared at."
2. Before running `$janissary/scripts/run.mjs pr-check-gate --quiet`, Step 10 item 3 compares the prepared SHA with `HEAD` for `package.json` and `package-lock.json` with `git diff --quiet <prepared SHA> HEAD -- package.json package-lock.json`. From the backlog entry: "before running `$janissary/scripts/run.mjs pr-check-gate --quiet`, run `git diff --quiet <prepared SHA> HEAD -- package.json package-lock.json`".
3. When that comparison reports a difference, the orchestrator reruns Steps 2 and 3 of `ai/tasks/workspace/prepare-workspace.md` on the checked-out PR branch, its lockfile audit included. From the backlog entry: "when it reports a difference, rerun Steps 2 and 3 of `ai/tasks/workspace/prepare-workspace.md` on the checked-out PR branch, its lockfile audit included".
4. A failed audit or install stops the run as blocked rather than running the gate. From the backlog entry's Proposal Risk: "through the same audited preparation it already runs", and Step 0 item 5's existing "Stop if its required audit or preparation fails."
5. After the reinstall, the orchestrator confirms the tree is still clean; if the install rewrote `package-lock.json`, it restores the file and stops as blocked. From the backlog entry: "then confirm the tree is still clean, restoring `package-lock.json` and stopping as blocked if the install rewrote it".
6. After a successful reinstall, the PR head becomes the new prepared SHA, so a later recovery pass compares against it. From the backlog entry: "Record the PR head as the new prepared SHA so a later recovery pass compares against it."
7. When the comparison reports no difference, the orchestrator installs nothing and runs the gate as before. From the backlog entry's verification: "one that does not is left alone".
8. `ai/tasks/feature/build-a-feature.md` is unchanged. From the backlog entry: "Leave `ai/tasks/feature/build-a-feature.md` alone, since a standalone builder installs in its own workspace as it implements."

## Design decisions

- Compare against the recorded prepared SHA rather than against `master` or the previous head, because the orchestrator's `node_modules` match exactly the commit it last installed at (Assumption 1), and both a subplan's package change and a conflict rebase that pulls a `master` package change move the branch away from it (Assumption 4).
- Reuse `prepare-workspace.md` Steps 2 and 3 rather than writing a new install sequence, matching how the harness-delegation guideline already has children install a branch (Assumption 3). Those steps carry the lockfile audit, `npm install --ignore-scripts`, and the native rebuilds, so the reinstall keeps the same supply-chain gate and skips the same lifecycle scripts.
- Place the check inside Step 10 item 3, immediately before the gate, so it runs on every recovery sequence after any resynchronization item 2 performed (Assumption 2). The orchestrator runs no other local tooling against the branch, so no earlier step needs it.
- Update the prepared SHA only after a successful, clean reinstall, so a blocked reinstall never records a tree that was not installed.
- Add one sentence to `product/specs/pull-request-review.md` "Final complex-feature recovery" describing the reinstall, since that section owns the local validation behavior (Assumption 5).

## Preserved behavior

None found

## Assumptions

1. Step 0 item 5 prepares the orchestrator's own workspace once, on `master`: `ai/tasks/feature/build-a-complex-feature.md:50` "Execute `ai/tasks/workspace/prepare-workspace.md` yourself, in full.", and `ai/tasks/workspace/prepare-workspace.md` Step 1 "Run `git checkout master` to switch to the primary branch."
2. Step 10 item 3 runs the gate on the orchestrator's checkout after item 2's resynchronization: `ai/tasks/feature/build-a-complex-feature.md:182` "Run `$janissary/scripts/run.mjs pr-check-gate --quiet` for the current head to verify local typecheck, lint, and tests".
3. Children install the branch in their own clones: `ai/guidelines/harness-delegation.md` "Tell the child how to set up" item 5 "Unless the named branch is `master`, rerun Steps 2 and 3 of `prepare-workspace.md` on the checked-out branch.", and Step 4 launches every subplan as such a child at `ai/tasks/feature/build-a-complex-feature.md:89` "launch `ai/tasks/feature/build-a-feature.md` as a harness child".
4. Between Step 0 and Step 10 the orchestrator only resynchronizes: `ai/tasks/feature/build-a-complex-feature.md:9` "After each child that pushed, resynchronize your own checkout with the branch's remote head", which fast-forwards or resets per `ai/guidelines/harness-delegation.md` "Resynchronize your checkout" and never installs.
5. The spec section that owns local validation: `product/specs/pull-request-review.md:49` "Before completion, the feature's published head is checked for conflicts with its primary branch, local validation failures, and failing GitHub checks."

## Existing functionality

1. `ai/tasks/workspace/prepare-workspace.md` Steps 2 and 3 audit the lockfile, run `npm install --ignore-scripts`, and rebuild `esbuild`, `node-pty`, and `unrs-resolver`; reused unchanged for the reinstall.
2. Step 0 item 5's "Stop if its required audit or preparation fails. Confirm the tree is clean afterward." at `ai/tasks/feature/build-a-complex-feature.md:50` is the existing stop-and-clean-tree pattern the reinstall mirrors.

## Implementation steps

1. In `ai/tasks/feature/build-a-complex-feature.md` Step 0 item 5, after confirming the tree is clean, record `git rev-parse HEAD` as the prepared SHA, the commit whose dependencies the workspace now has installed. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `ai/tasks/feature/build-a-complex-feature.md` Step 10 "Repair conflicts and failing checks" item 3, before the gate: run `git diff --quiet <prepared SHA> HEAD -- package.json package-lock.json`. A zero exit installs nothing. A nonzero exit reruns Steps 2 and 3 of `prepare-workspace.md` on the checked-out PR branch, its lockfile audit included, stopping as blocked if the audit or install fails; then confirms `git status --porcelain` prints nothing, and if the install rewrote `package-lock.json`, restores it with `git checkout -- package-lock.json` and stops as blocked; otherwise records `HEAD` as the new prepared SHA. Then the gate runs as before. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/pull-request-review.md` "Final complex-feature recovery", add one sentence: before local validation, when the branch's package manifest or lockfile changed since the workflow's own checkout last installed dependencies, it reinstalls them through the same audited preparation, and an install that fails or rewrites the lockfile stops the run as blocked. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes: the edits are to `ai/tasks/feature/build-a-complex-feature.md` and `product/specs/pull-request-review.md`, and `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files. Verify by reading them.

## Out of scope

- Changing `ai/tasks/feature/build-a-feature.md`, `ai/tasks/workspace/prepare-workspace.md`, or the harness-delegation guideline.
- Reinstalling at any step other than Step 10 item 3; no earlier step runs local tooling against the branch.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `ai/tasks/feature/build-a-complex-feature.md` Step 0 item 5 and Step 10 item 3 together with `ai/tasks/workspace/prepare-workspace.md` Steps 2 and 3. Confirm that a branch whose `package.json` or `package-lock.json` differs from the prepared SHA is audited and reinstalled before `pr-check-gate` runs, that one which does not differ installs nothing, that a lockfile rewritten by the install is restored and stops the run, and that a later recovery sequence compares against the updated prepared SHA. The edit is incomplete if the gate can run against `master`'s `node_modules` after a subplan changed the lockfile, or if the reinstall skips the audit.
