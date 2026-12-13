# Guard research publication against late edits

**Complexity: 5/10** — About 195 added script lines, 8 requirements, and 14 test scenarios (p=5.63).

## Goal

Close the gap between the research task's working-tree preflight and Quick Commit so a report and any selected backlog removal ship together with only the changes the run approved.

## Requirements

1. Require the research run's original `master` base for publication (“takes the expected base”).
2. Refuse an existing staged edit and preserve the caller's index (“stop on … an index mismatch and preserve unrelated changes”).
3. Refuse an unexpected working-tree edit detected after preflight (“a different-path edit after preflight”).
4. Check the exact intended bytes of the report and any backlog edit before accepting staged contents (“including edits arriving on an allowed path”).
5. Stop safely on staging failure (“stop on a staging error”).
6. Publish one verified research commit, including an exact backlog removal when selected (“the normal report and removal still ship together”).
7. Verify the outgoing commit and path contents again if the remote advances and the commit is rebased (“verify the commit and outgoing range before push and after any rebase”).
8. Retain stage-all Quick Commit for existing callers (“preserve the existing Quick Commit defaults for other callers”).

## Design decisions

- Capture Git's raw blob ID from each intended write before applying it. A late edit must never be the source of its own approval.
- Reserve the live index using Git's index lock and use a temporary copy for explicit path staging. Verify both the exact worktree bytes and the Git blob and mode that will be committed. Install the verified index after the commit succeeds.
- Use the regular Git commit flow in the temporary index, including configured commit hooks and signing. Recheck the resulting commit and index before releasing the lock. Reject any changed parent, staged tree, or commit tree.
- Give guarded publication an immutable commit source. Rebase only a single verified commit onto a descendant of the original remote base, and check both its exact patch and each approved final file after a rebase. Require the advertised remote ref to match the verified parent at push time. Comment on this direct-parent check where the lease enforces the fast-forward.

## Preserved behavior

None found

## Assumptions

1. `ai/tasks/research-a-product-question.md:7` limits this workflow to `master` and `:40` saves the report before removing a selected entry.
2. `scripts/pr-commit.sh:17` uses `git add -A` for the existing invocation. Guarded mode is opt-in.

## Existing functionality

1. `ai/tasks/research-a-product-question.md:46` already captures and checks the working tree and index for unrelated edits. Keep the preflight for early reporting.
2. `ai/tasks/workspace/quick-commit.md:46` defines the existing push-and-rebase workflow and report. Keep its default and use the same report for guarded calls.
3. `scripts/git-fixture.mjs` provides `git`, `gitEnv`, and `commitFiles` for isolated Git tests.

## Implementation steps

1. Add guarded commit and push dispatch to `scripts/pr-commit.sh` and implement the guarded flow in `scripts/pr-commit-research.mjs`. Stage only the approved report and, when selected, the backlog edit. Refuse a dirty index, unexpected worktree changes, an invalid base, a staging error, and an unexpected staged tree. Verify the commit on each push attempt, including after a safe rebase. An unexpected local change leaves publication stopped with the reason. Run `$janissary/scripts/run.mjs check-diff`.
2. Wire exact write approvals into `ai/tasks/research-a-product-question.md` and describe guarded commit and push in `ai/tasks/workspace/quick-commit.md`. Record the observable refusal and publication outcomes in `product/specs/task-picker.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Keep the existing harness report path and backlog result. Use the Quick Commit branch, commit, and push report on success. On refusal, explain the publication check that failed and identify whether a verified commit remains local.

## Tests

- In `scripts/pr-commit-research.test.mjs`, run the actual script runner against temporary Git checkouts and bare remotes. Check a moved local base (Requirement 1), an unrelated staged change and an in-progress merge (2), an unrelated late worktree change before staging and after staging (3), and a late edit to each approved path (4).
- Check failure on an ignored report and the continued presence of the backlog edit in the working tree (5). Verify a clean report and backlog publication, a report-only publication, and a removal when the report already matches (6).
- Verify that a rebase over an unrelated remote change still publishes a single approved commit and that an intervening remote edit to the same report blocks publication (7). Verify existing stage-all behavior (8).
- Read the changed playbook steps and verify their guarded command arguments and stop conditions against the script. Automated tests exercise the script with synthetic data.

## Out of scope

Path confinement during evidence reads, read-only evidence rules, credential screening, concurrent report identity and backlog saves, pre-removal ignore checks, recovery guidance for a later invocation, and the PR description findings remain separate backlog entries.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In the disposable Git fixtures, approve an exact report and backlog edit and then introduce staged, unrelated worktree, and same-path changes in separate runs before guarded commit. Expect a refusal, unchanged remote, and preserved edits each time. Without interference, expect one commit on the bare remote containing exactly the approved changes. Read the research and Quick Commit playbook steps to confirm they pass the intended digests captured before saving and stop after a guard failure.
