# Share Git process handling and honor worktree cancellation
**Complexity: 4/10** — About 49 added lines, six requirements and 12 scenarios (p=5.243)

## Goal

Give clones and worktree adds one process lifecycle. A cancelled sync workspace must stop before the next setup step and leave its path available for another attempt.

## Requirements

1. “Start Git clones and Git worktrees through one cancellable child-process helper” so both report the first nonempty error line when captured and the exit code otherwise.
2. “Remove the sparse clone option that nothing uses” so a clone finishes with its Git child.
3. “Remember a cancel that arrives before the add has started” so a pending ref lookup cannot start an add after cancellation.
4. “Add cases for a cancel before, during and after the add” and stop the running add on cancellation.
5. “After it has finished” means cancellation during setup must prevent readiness, trust and scratch creation.
6. “The same cleanup a failed add gets” must remove the worktree through Git and leave the path reusable.

## Design decisions

- Give the helper the Git arguments, optional environment, stderr policy and operation name. Keep URL checks and credentials in the clone caller.
- Check the cancellation flag after each awaited stage. Let a running add finish closing before cleanup, and let an outstanding sparse checkout settle before removing its directory.
- Reuse the failed provisioning cleanup for every cancellation stage. Keep the worktree's separate sparse checkout under assumption 1.

## Preserved behavior

1. A cancelled clone must reject with `git clone cancelled.` even when Git exits on a signal. Keep “kills the clone on cancel and rejects” passing.
2. A missing repository must yield Git's first error line when captured. Keep “rejects with git's first stderr line when stderr is kept” passing.
3. Discarded stderr must yield the exit code. Keep “rejects with the exit code when stderr is ignored” passing.
4. A GitHub token must stay out of arguments and the clone config. Keep “hands a GitHub token to git through the environment only” passing.
5. Shallow workspaces must retain every branch. Keep “creates a shallow clone that still fetches every branch” passing.
6. Sync must still check out only the product tree at the remote tip. Keep “provisions a detached product-only worktree of the project repository” passing.
7. A failed add must leave a usable path. Keep “cleans up a failed add so a later attempt can provision fresh” passing.

## Assumptions

1. `src/workspace/worktree.ts:95` runs “sparse-checkout” independently of clone options.
2. `src/workspace/clone-depth.ts:12` supplies “allBranches” and depth. Only the clone test sets the sparse option.
3. `src/workspace/manager.ts:215` calls “pending.cancel()” on shutdown. The sync workspace is shared across editors.

## Existing functionality

1. `src/git/clone.ts:58` provides “firstLine” for trimmed stderr.
2. `src/workspace/worktree.ts:52` provides “removeWorktree” for Git registration, trust and directory cleanup.
3. `src/workspace/worktree.ts:14` provides “startRef” with a local fallback.

## Implementation steps

1. Extract `startCancellableGit` into `src/git/cancellable.ts`. Route `startGitClone` and `startAdd` through it and remove the unused option from `GitCloneOptions` and its test fixture. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/workspace/worktree.ts`, record cancellation in `provisionSyncWorktree` and check it at the ref, add and checkout boundaries. Reuse the cleanup path and report `git worktree add cancelled.`. Run `$janissary/scripts/run.mjs check-diff`.
3. Add the three cancellation cases below and run `$janissary/scripts/run.mjs check-diff`.
4. Update `product/specs/editor-tab.md` with the cancellation and retry behavior. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

1. In `src/git/clone.test.ts`, drop the sparse case. Run the existing success, error, cancellation, shallow clone, URL and credential cases for requirements 1 and 2.
2. In `src/workspace/worktree.test.ts`, cancel as soon as provisioning starts and verify no add starts for requirement 3.
3. In the same file, cancel a real add as it starts for requirement 4. Require the cancellation message and a clean target.
4. Cancel during sparse checkout after Git registers the worktree for requirements 5 and 6. Verify removal from Git's worktree list and successful provisioning at the same path.

## Out of scope

Changes to sync scheduling, clone transport, credentials or the product paths selected by sync.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a disposable local repository, call `provisionSyncWorktree`, cancel immediately and await readiness. Expect `git worktree add cancelled.` and no sync entry in `git worktree list`. Repeat without cancelling and verify the product checkout appears. A successful first attempt or a blocked retry indicates a regression.
