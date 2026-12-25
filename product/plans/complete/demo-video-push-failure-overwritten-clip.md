# Pin failed push preserving an overwritten committed clip

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 1 requirement and 1 scenario (p=2.32)

## Goal

`demo-video push` must leave an already-committed narration clip in place, with its committed content and a clean clone, when a waiting clip overwrites that committed file and the push then fails. `pushDemos` in `scripts/demo-video/repository.mjs` already records `preexisting` for each copied file and its `restoreClone` resets to the starting SHA then removes only copied files that were not pre-existing. The gap named by the pull-request backlog entry is missing discrimination: in `scripts/demo-video/repository.test.mjs`, 'restores the clone and fails when the push fails, leaving the waiting files in temp/' copies a clip absent from the clone (`preexisting` false) and asserts the failed push leaves HEAD restored, a clean status and no clip in `demos/`; no case overwrites a clip already committed in the clone with different waiting content and then fails the push. Removing the preexisting guard so restore deletes every copied file after the reset passes every case today, while a failed push that overwrote a committed clip would leave the clone missing that narration file and dirty. Adding one case that overwrites a committed clip discriminates the guard, so that wrong version fails the suite.

## Requirements

1. When a waiting clip overwrites a clip already committed in `demos/<name>/narration/` with different content and the push then fails, `pushDemos` throws the existing cannot-push message naming the failed push and the waiting files remaining in `temp/`, restores the clone to its starting SHA clean, leaves the committed clip present with its committed content, leaves the bare remote unchanged, and leaves the waiting clip's different content in `temp/demos/<name>/narration/`. (Backlog entry: "No push-failure case overwrites an already-committed clip, so the restore guard for pre-existing files is never discriminated.")

## Design decisions

- Make no production change unless the new case fails against the current code: `pushDemos` in `scripts/demo-video/repository.mjs` already records `preexisting` at copy time and `restoreClone` already removes only non-preexisting copied files after resetting to the starting SHA, so the entry names missing coverage, not missing behavior.
- Add the case to the push describe block in `scripts/demo-video/repository.test.mjs` beside 'restores the clone and fails when the push fails, leaving the waiting files in temp/', reusing its failure shape: a bare remote holding the clip already committed, a shallow clone of it, a waiting clip with different content, and the clone's `origin` set to a nonexistent bare path so the real push fails and `pushDemos` enters its restore-and-rethrow path.
- Read the committed content from the clone before overwriting it and assert that exact content afterwards, together with the starting SHA, a clean status, the unchanged bare remote, and the waiting file's different content in `temp/`, because a restore that deletes every copied file after the reset would leave the committed clip missing and the status dirty, failing those assertions while the existing absent-clip case still passes.
- State the rule explicitly in `product/specs/demo-videos.md` in its pushing section, beside the existing failed-push sentence that already promises any overwritten file is restored: when a waiting clip overwrites a committed clip and the push fails, the committed clip remains with its committed content and the clone is clean. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. A failed push copying a clip absent from the clone still restores the clone to its starting commit, clean, with no clip in `demos/`, the bare remote unchanged and the waiting clip in `temp/`; the representative existing test is 'restores the clone and fails when the push fails, leaving the waiting files in temp/' in `scripts/demo-video/repository.test.mjs`, and it guards against the new case being satisfied by a restore that keeps every copied file.
2. A waiting clip is still committed and pushed to the bare remote containing only that path, with the narration-only subject; the representative existing test is 'commits and pushes an in-use waiting clip with no captions waiting, containing only that path' in `scripts/demo-video/repository.test.mjs`, and it guards against the new case being satisfied by refusing to overwrite a committed or waiting file.
3. The second backlog entry about staging, checking and committing failures stays untouched in `product/backlog/pull-request.md`; no existing push case is edited or weakened.

## Assumptions

1. `scripts/demo-video/repository.mjs:335` settles that each waiting clip copy records whether its destination already exists, in `"preexisting: pathExists(committedPath)"`, with the same recording for a waiting captions file at `:348`.
2. `scripts/demo-video/repository.mjs:355` settles the restore guard, in `"if (!copy.preexisting) rmSync(copy.destination, { force: true });"` inside `restoreClone`, after the `reset --hard` to the starting SHA at `:356`, entered from the catch at `:390`.
3. `scripts/demo-video/repository.mjs:385` settles the failed-push error the new case asserts, in `"Can't push ${name} to the demo repository. The waiting files remain in temp/demos/${name}/."`.
4. `scripts/demo-video/repository.test.mjs:872` settles that the existing failed-push case copies an absent clip, in `"const remote = makeBareRemote(['README.md', 'example/script.md']);"`, sets the failing origin at `:879`, and asserts no clip in `demos/` at `:885`.

## Existing functionality

1. `scripts/demo-video/repository.mjs:305` `pushDemos` is the single push path; pin its overwritten-clip restore result in place instead of changing it.
2. `scripts/demo-video/repository.test.mjs:125` `makeBareRemote` already seeds a bare remote from a file list, so including `example/narration/<clip>` in that list commits the clip the new case overwrites; `cloneInto` at `:148` then clones it shallow into `demos/`.
3. `scripts/demo-video/repository.test.mjs:766` `waitingClip` already writes a waiting clip under `temp/demos/example/narration/`; reuse it with content different from the committed content.
4. `scripts/demo-video/repository.test.mjs:77` `makeRunner` with `realPush` already runs real git pushes through the local bare mapping, and the existing failed-push case breaks the push by pointing `origin` at a nonexistent path; mirror that shape so the failure is a real push failure after copy, stage and commit.
5. `product/specs/demo-videos.md:41` already states that a failed push restores the clone clean with any overwritten file restored; add the committed-clip sentence there beside it.

## Implementation steps

1. In `scripts/demo-video/repository.test.mjs`, add the overwritten-committed-clip failed-push case to the push describe block beside the existing failed-push case, as named in the Tests section. If the new case fails against the current logic, fix the restore guard in `pushDemos` in `scripts/demo-video/repository.mjs` minimally so a pre-existing destination is kept with its committed content after the reset. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/demo-videos.md`, add beside the failed-push sentence in the pushing section that a waiting clip overwriting an already-committed clip is left with its committed content, and the clone clean, when the push fails. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/repository.test.mjs`: a new case beside 'restores the clone and fails when the push fails, leaving the waiting files in temp/' — the bare remote holds `example/narration/<clip>` committed, the clone is shallow from it, a waiting clip with different content is written to `temp/`, the clone's `origin` is set to a nonexistent bare path, and the push throws the exact cannot-push message while the clone is back at its starting SHA and clean, the committed clip is present with its pre-overwrite committed content, the bare remote is unchanged, and the waiting clip's different content remains in `temp/` (requirement 1); a restore that deletes every copied file after the reset leaves the committed clip missing and the status dirty, failing the case.
- The preserved-behavior tests named above must keep passing unchanged, in particular the existing absent-clip failed-push case and the successful in-use-clip push case.

## Out of scope

- Changing the restore logic, copy order, stage, commit, push transport or error messages in `pushDemos`: the current logic already states the promised overwritten-clip behavior, and the entry names only the missing discrimination.
- The second pull-request backlog entry about staging, checking and committing failures, which stays in `product/backlog/pull-request.md` untouched.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Mutation check: temporarily remove the preexisting guard in `restoreClone` in `scripts/demo-video/repository.mjs` so restore deletes every copied file after the reset, run `npm --silent run check:diff -- --quiet`, and confirm exactly the new overwritten-committed-clip case fails while the existing absent-clip failed-push case still passes; restore the guard and confirm the check is green. The change is incomplete if deleting every copied file passes the new case.
