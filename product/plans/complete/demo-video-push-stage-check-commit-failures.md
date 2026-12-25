# Pin push staging, staged-check and commit failures restoring the clone

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 3 requirements and 3 scenarios (p=3.07)

## Goal

`demo-video push` must restore the `demos/` clone to its starting commit, clean, with nothing pushed and the waiting files still in `temp/`, when staging the copied files fails, when checking the staged diff fails, or when committing the staged files fails — and must say which of those steps failed. `pushDemos` in `scripts/demo-video/repository.mjs` already throws a distinct error for each of those steps and enters the same restore-and-rethrow path as a failed push. The gap named by the sole pull-request backlog entry is missing discrimination: in `scripts/demo-video/repository.test.mjs` the only mid-flow failure cases break the push itself and assert the cannot-push message with the clone restored, while the fake runner returns configured results for `ls-remote`, `push` and `clone` but executes staging, checking and committing for real, so no case makes `git add`, `git diff --cached` or `git commit` fail. Ignoring a failed `git add` (which then reads as nothing staged) or a failed `git commit` (after which pushing the old HEAD succeeds) passes every case today, while a staging or commit failure from a locked index, a rejecting hook or a signing setup would be reported as nothing to push or even as a successful push and the waiting narration would never reach the demo repository. Adding one case per step discriminates each distinct error, so those wrong versions fail the suite.

## Requirements

1. When `git add` fails in `pushDemos`, it throws the existing cannot-stage message for the demo, restores the clone to its starting SHA clean with the copied destination gone, makes no push call, leaves the bare remote unchanged, and leaves the waiting clip in `temp/demos/<name>/narration/`. (Backlog entry: "No push case makes staging or committing fail, so the cannot-stage, cannot-check and cannot-commit errors are never discriminated.")
2. When `git diff --cached` fails in `pushDemos`, it throws the existing cannot-check message for the demo, restores the clone to its starting SHA clean with the copied destination gone, makes no push call, leaves the bare remote unchanged, and leaves the waiting clip in `temp/demos/<name>/narration/`.
3. When `git commit` fails in `pushDemos`, it throws the existing cannot-commit message for the demo, restores the clone to its starting SHA clean with the copied destination gone, makes no push call, leaves the bare remote unchanged, and leaves the waiting clip in `temp/demos/<name>/narration/`.

## Design decisions

- Make no production change unless a new case fails against the current code: `pushDemos` in `scripts/demo-video/repository.mjs` already checks each of `add`, `diff --cached` and `commit` with `succeeded` and throws its own message before the shared catch restores the clone, so the entry names missing coverage, not missing behavior.
- Extend the fake runner in `scripts/demo-video/repository.test.mjs` with configured failure results for the `add`, `diff` and `commit` git calls, mirroring the existing configured `push` result and `cloneFails` flag, and leave every other git call executing for real through the existing fallback, so copy, status, restore and the bare remote all stay real while exactly one mid-flow step fails per case.
- Add the three cases to the push describe block in `scripts/demo-video/repository.test.mjs` beside the existing failed-push cases, each reusing their shape: a bare remote, a shallow clone of it, one in-use waiting clip absent from the clone, the starting SHA and bare head recorded first, and a runner with `realPush` plus exactly one of the new failure options, asserting the exact step message, the starting SHA, a clean status, no copied destination in `demos/`, no push call, the bare remote unchanged, and the waiting clip still in `temp/` with its content.
- State the rule explicitly in `product/specs/demo-videos.md` in its pushing section, beside the existing failed-push sentence: a failure to stage, to check the staged files, or to commit likewise restores the clone clean at its starting commit, pushes nothing, leaves the waiting files in `temp/`, and exits non-zero naming that step. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. A failed push copying a clip absent from the clone still restores the clone to its starting commit, clean, with no clip in `demos/`, the bare remote unchanged and the waiting clip in `temp/`; the representative existing test is 'restores the clone and fails when the push fails, leaving the waiting files in temp/' in `scripts/demo-video/repository.test.mjs`, and it guards against the new cases being satisfied by a restore that only handles stage, check or commit failures.
2. A waiting clip is still committed and pushed to the bare remote containing only that path, with the narration-only subject, and one push call is recorded; the representative existing test is 'commits and pushes an in-use waiting clip with no captions waiting, containing only that path' in `scripts/demo-video/repository.test.mjs`, and it guards against the new failure options leaking into the successful path.
3. A second run whose waiting files are identical to the committed ones still makes no commit and no push and reports `nothing to push`; the representative existing test is 'makes no commit and no push on a second run whose waiting files are identical' in `scripts/demo-video/repository.test.mjs`, and it guards against a staging failure being reported through the empty-diff path in reverse: a real empty staged diff still returns quietly while a failed `add` or `diff` now throws.

## Assumptions

1. `scripts/demo-video/repository.mjs:368` settles the staging failure, in `"if (!succeeded(gitIn(demosDirectory, ['add', '--', ...relativePaths], env, run))) {"` throwing `"Can't stage the waiting files for ${name} in demos/."` at `:369`.
2. `scripts/demo-video/repository.mjs:371` settles the staged-check failure, in `"const staged = gitIn(demosDirectory, ['diff', '--cached', '--name-only', '--', ...relativePaths], env, run);"` with `"if (!succeeded(staged)) throw new Error(\`Can't check the staged files for ${name} in demos/.\`);"` at `:372`.
3. `scripts/demo-video/repository.mjs:382` settles the commit failure, in `"if (!succeeded(gitIn(demosDirectory, ['commit', '--quiet', '--message', subject], env, run))) {"` throwing `"Can't commit the waiting files for ${name} in demos/."` at `:383`.
4. `scripts/demo-video/repository.mjs:355` settles the shared restore, in `"const restoreClone = () => {"` running `reset --hard` to the starting SHA and removing only non-preexisting copied files, entered from the catch at `:389`.
5. `scripts/demo-video/repository.test.mjs:77` settles the fake runner, in `"function makeRunner(config = {}) {"`, with the configured push result at `:87` `"if (args.includes('push')) {"`, the `cloneFails` flag at `:93`, and the real-git fallback at `:106` `"return realGit(args, options);"`.

## Existing functionality

1. `scripts/demo-video/repository.mjs:305` `pushDemos` is the single push path; pin its stage, check and commit failure results in place instead of changing it.
2. `scripts/demo-video/repository.test.mjs:77` `makeRunner` already returns configured results for selected git calls while executing the rest for real, so adding configured `add`, `diff` and `commit` failures beside the `push` and `cloneFails` handling reuses the established seam at the runner boundary.
3. `scripts/demo-video/repository.test.mjs:125` `makeBareRemote` and `:148` `cloneInto` already seed a bare remote and clone it shallow into `demos/`, and `:766` `waitingClip` already writes a waiting clip under `temp/demos/example/narration/`; reuse all three unchanged.
4. `product/specs/demo-videos.md:41` already states that a failed push restores the clone clean and leaves the waiting files in `temp/`; add the stage, check and commit sentence there beside it.

## Implementation steps

1. In `scripts/demo-video/repository.test.mjs`, extend `makeRunner` with configured failure results for the `add`, `diff` and `commit` git calls and add the three cases named in the Tests section to the push describe block beside the existing failed-push cases. If a new case fails against the current logic, fix the corresponding `succeeded` check in `pushDemos` in `scripts/demo-video/repository.mjs` minimally so that step's failure throws its existing message into the shared restore. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/demo-videos.md`, add beside the failed-push sentence in the pushing section that a failure to stage, to check the staged files, or to commit likewise restores the clone clean at its starting commit, pushes nothing, leaves the waiting files in `temp/`, and exits non-zero naming that step. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/repository.test.mjs`: a staging-failure case beside 'restores the clone and fails when the push fails, leaving the waiting files in temp/' — a shallow clone, an in-use waiting clip, and a runner whose `add` call fails, so `pushDemos` throws the exact cannot-stage message while the clone is back at its starting SHA and clean, the copied destination is gone, no push call is recorded, the bare remote is unchanged, and the waiting clip remains in `temp/` (requirement 1); ignoring the failed `add` reads as an empty staged diff and returns `nothing-to-push`, failing the case.
- `scripts/demo-video/repository.test.mjs`: a staged-check-failure case with a runner whose `diff` call fails, asserting the exact cannot-check message and the same restored clone, absent destination, no push call, unchanged bare remote, and waiting clip in `temp/` (requirement 2); ignoring the failed `diff` reads its empty stdout as an empty staged diff and returns `nothing-to-push`, failing the case.
- `scripts/demo-video/repository.test.mjs`: a commit-failure case with a runner whose `commit` call fails, asserting the exact cannot-commit message and the same restored clone, absent destination, no push call, unchanged bare remote, and waiting clip in `temp/` (requirement 3); ignoring the failed `commit` pushes the old HEAD successfully, failing the case.
- The preserved-behavior tests named above must keep passing unchanged, in particular the existing failed-push case and the successful in-use-clip push case, confirming the new runner options default to today's real-git behavior.

## Out of scope

- Changing the `succeeded` checks, error messages, restore logic, copy order, staged paths, commit subject or push transport in `pushDemos`: the current logic already states the promised per-step behavior, and the entry names only the missing discrimination.
- Making the failures with a real index lock, rejecting hook or signing configuration: the runner's configured-result seam already discriminates each `succeeded` branch deterministically, and a locked index would also obstruct the restore's own reset.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Mutation checks: temporarily ignore the failed `add` in `pushDemos`, run `npm --silent run check:diff -- --quiet`, and confirm exactly the new staging-failure case fails; restore it. Temporarily ignore the failed staged `diff` the same way and confirm exactly the new staged-check case fails; restore it. Temporarily ignore the failed `commit` the same way and confirm exactly the new commit-failure case fails; restore it and confirm the check is green. The change is incomplete if ignoring any one of the three failures passes its case.
