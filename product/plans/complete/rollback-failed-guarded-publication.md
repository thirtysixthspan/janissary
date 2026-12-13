# Roll back a rejected guarded research commit and abort a failed guarded rebase

**Complexity: 3/10** — 35 production lines in 1 file for the rollback and abort wrappers, 5 requirements and 3 scenarios (p=4.44).

## Goal

Make the guarded research publication stops match the outcomes the research workflow already reports. A commit created from the guarded staging index but then rejected by post-commit verification must not strand `master` at that rejected commit, and a guarded rebase that does not complete must not strand the checkout mid-rebase. The saved report and backlog work stays in the working tree when no verified commit is installed, and the original verified commit stays at `HEAD` when its rebase fails.

## Requirements

1. Roll back a rejected guarded commit to the recorded base: record the created commit immediately after the guarded `git commit` in `commitResearch`, and wrap the post-commit parent, tree, and staging-index verification and verified-index installation so that any failure before the index is installed attempts a compare-and-swap `update-ref` of `refs/heads/master` back to the recorded base only while `HEAD` still equals that created commit.
2. Preserve work on a rollback and keep the original failure visible: the rollback preserves the worktree and the untouched real index, rethrows the original error, appends any rollback failure to that error, and leaves no index lock behind.
3. Do not roll back once the verified index is installed: a failure after `installed` is set leaves the verified commit in place, because no later step in that guarded section can reject it.
4. Abort a guarded rebase that does not complete: wrap only the rebase call in `pushResearch` so a failed rebase runs `git rebase --abort`, restoring the pre-rebase verified commit on `master` before the original error is reported, leaving no rebase state, a clean status, and the remote unchanged.
5. Keep a completed rebase when a later push fails: a rebase that completes keeps the rebased commit at `HEAD` for the existing after-commit recovery, and its later push failure is not treated as a failed rebase.

## Design decisions

- Move `master` back with `git update-ref refs/heads/master <base> <created>` rather than `git reset --hard`, because the compare-and-swap form only succeeds while the branch still points at the created commit and it touches neither the worktree nor the real index (Requirement 1, Assumption 3).
- Record the created commit with `git rev-parse HEAD` immediately after the guarded commit and before any post-commit check, so the rollback target exists even when the first post-commit assertion is the one that fails (Requirement 1, Assumption 1).
- Put the try/catch around only the post-commit verification and installation already inside the index-locked section, and set `installed` only after the verified index has replaced the real index, so the existing `finally` lock and scratch cleanup still runs in every outcome (Requirements 1–3, Assumption 2).
- Append a rollback or abort failure detail to the original error instead of replacing it, so the reported stop reason stays the rejection that caused the cleanup (Requirement 2).
- Wrap only the `git rebase` call in `pushResearch`, leaving the surrounding `verifyOutgoing` calls and the leased push untouched, so a completed rebase followed by a rejected push keeps the rebased commit (Requirement 5, Assumption 4).
- Prove the rebase failure with a failing `prepare-commit-msg` hook configured after the guarded commit rather than a failing signing program or a `pre-commit` hook, because the test fixture forces unsigned commits through `GIT_CONFIG_COUNT` and the rebase sequencer runs `prepare-commit-msg` when it recreates the commit while a `pre-commit` hook alone does not stop that replay (Requirement 4).

## Preserved behavior

1. A successful guarded run still commits and publishes the exact approved report and backlog together in one commit on `master`; the regression to avoid is the rollback wrapper rejecting, rewriting, or losing a valid commit. Pinned by “commits and publishes the exact report and backlog together” in `scripts/pr-commit-research.test.mjs:123`.
2. A guarded publication rejected by the remote still leaves the verified commit at local `HEAD`, leaves the remote head at the base, and publishes that same commit once the remote accepts writes again; the regression to avoid is a rejected push displacing, rewriting, or losing the verified local commit. Pinned by “retries a rejected publication with the same verified commit once the remote accepts writes” in `scripts/pr-commit-research.test.mjs:140`.
3. A guarded push still rebases over unrelated remote work and re-verifies the single outgoing commit, and still refuses when the remote changed an approved research path; the regression to avoid is the rebase wrapper aborting a completed rebase or publishing unverified content. Pinned by “rebases over unrelated remote work and verifies the single outgoing commit” in `scripts/pr-commit-research.test.mjs:203` and “refuses to rebase over a remote change to an approved path” in `scripts/pr-commit-research.test.mjs:216`.
4. Ordinary Quick Commit mode still stages all working-tree changes into one commit; the regression to avoid is the guarded rollback leaking into the unguarded path. Pinned by “continues to stage all changes in ordinary Quick Commit mode” in `scripts/pr-commit-research.test.mjs:226`.

## Assumptions

1. The guarded commit moves `master` before its result is verified: `scripts/pr-commit-research.mjs:96` runs `git(['commit', ...message], env)` against the staging index, and `:98` reads `rev-parse HEAD` only after that commit returns.
2. The real index is replaced only at install time: `scripts/pr-commit-research.mjs:102` writes the staging index to the held lock file and `:103` runs `renameSync(lock, index)`, with `installed = true` at `:104`.
3. The branch ref the guard holds is `refs/heads/master`: `scripts/pr-commit-research.mjs:5` declares `const ref = 'refs/heads/master'`, and `:18` requires `HEAD` to be that symbolic ref.
4. The rebase and the push are separate steps in `pushResearch`: `scripts/pr-commit-research.mjs:145` runs `git rebase` onto the upstream, `:146` records the new `parent`, and `:153` pushes that commit under a lease.
5. The workflow's stop reports already assume these end states: `product/specs/task-picker.md:86` says a before-commit stop reports that “`HEAD` is still the recorded base” and a verified commit “is preserved unchanged”; `ai/tasks/research-a-product-question.md:72` says the same for the pre-commit stop.

## Existing functionality

1. `commitResearch` in `scripts/pr-commit-research.mjs:70` already holds the real index lock, stages into a scratch index, verifies the staged tree before committing, and cleans the lock and scratch directory in its `finally` at `:106`; the rollback wraps the existing post-commit block at `:97` instead of adding a new staging path.
2. `assertHead` in `scripts/pr-commit-research.mjs:17` and `singleParent` at `:59` are the post-commit checks the wrapper guards, and `commitTree` at `:66` supplies the tree comparison the rejected commit fails.
3. `pushResearch` in `scripts/pr-commit-research.mjs:130` already re-verifies the outgoing commit, fetches and rebases only over remote work that leaves approved paths unchanged, and pushes under a lease at `:153`; only the rebase call at `:145` gains the abort wrapper.
4. The disposable-repo test suite already builds a bare remote and a local clone in `scripts/pr-commit-research.test.mjs:32`, rejects pushes with a remote `pre-receive` hook at `:141`, and installs a local `pre-commit` hook at `:191`; the new scenarios reuse those mechanisms.

## Implementation steps

1. In `commitResearch` in `scripts/pr-commit-research.mjs`, record the created commit immediately after the guarded commit, wrap the post-commit parent, tree, and staging-index verification and verified-index installation in a catch that, while the index is not installed and `HEAD` still equals the created commit, attempts the compare-and-swap `update-ref` back to the recorded base, appends any rollback failure to the original error, and rethrows it. Run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`) as the build command for this step.
2. In `pushResearch` in the same file, wrap only the rebase call so a rebase that does not complete runs `git rebase --abort` before the original error is rethrown, appending any abort failure, and leave the completed-rebase and push paths unchanged. Run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`) as the build command for this step.
3. Add the two scenarios in the Tests section to `scripts/pr-commit-research.test.mjs`, keeping the existing rejected-push retry scenario passing unchanged. Run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`) as the build command for this step.
4. Update the publication-stop paragraphs in the “Researching a product question” subsection of `product/specs/task-picker.md` so the before-commit stop states that a post-commit rejection is rolled back to the recorded base and a failed rebase is aborted back to the verified commit, matching Requirements 1–5. Run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`) as the build command for this step.

## Tests

In `scripts/pr-commit-research.test.mjs`, against the existing disposable bare remote and clone:

1. A pre-commit hook that writes an extra file and stages it into the guarded index makes `--research` fail, with the post-commit verification error reported, `HEAD` back at the recorded base, the real index bytes unchanged, the remote head unchanged, no index lock left, and the approved report and backlog edits still in the working tree (Requirements 1 and 2).
2. A failing `prepare-commit-msg` hook configured after the guarded commit makes `--push-research` fail while rebasing over unrelated remote work, with `HEAD` at the original verified commit, no `rebase-merge` or `rebase-apply` state left, a clean status, no index lock, and the remote head still at the unrelated upstream commit (Requirement 4).
3. The existing “retries a rejected publication with the same verified commit once the remote accepts writes” scenario at `scripts/pr-commit-research.test.mjs:140` still publishes the same verified commit once the remote accepts writes, covering Requirement 5 and Preserved behavior 2.

## Out of scope

- Rolling back after the verified index is installed, or changing what counts as a verified commit.
- Changing stage approval, the index lock, the scratch index, the leased push, or the three-attempt push loop.
- Cleaning up a rollback or abort that itself fails beyond appending its failure to the original error; the created commit object or rebase state then remains visible for manual inspection and nothing is silently pushed.
- Ordinary Quick Commit mode, the research playbooks, help pages, and anything under `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`), then run the focused server-project test file for the guarded publication script and confirm the two new scenarios pass and the preserved scenarios at `scripts/pr-commit-research.test.mjs:123`, `:140`, `:203`, `:216`, and `:226` still pass.
2. Confirm by reading the two new scenarios that the first proves `HEAD` at the base with the real index and remote unchanged and no lock left (Requirements 1 and 2), and the second proves `HEAD` at the original verified commit with no rebase state, a clean status, and the remote unchanged (Requirement 4); a failure of either assertion before the fix is the visible regression this plan removes.
