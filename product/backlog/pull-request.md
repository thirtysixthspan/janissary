<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No push-failure case overwrites an already-committed clip, so the restore guard for pre-existing files is never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers boundaries*: `pushDemos` in `scripts/demo-video/repository.mjs` records `preexisting` for each copied file and `restoreClone` resets to the starting SHA then removes only copied files that were not pre-existing. In `scripts/demo-video/repository.test.mjs`, 'restores the clone and fails when the push fails, leaving the waiting files in temp/' copies a clip absent from the clone (preexisting false) and asserts the failed push leaves HEAD restored, a clean status and no clip in `demos/`; no case overwrites a clip already committed in the clone with different waiting content and then fails the push, whose promised result is the committed file still present with its committed content and a clean status. Removing the preexisting guard so restore deletes every copied file after the reset passes every case.
A failed push that overwrote a committed clip would leave the clone missing that narration file and dirty, so the demo in `demos/` is damaged by the very failure path meant to leave it untouched until a later pull or manual reset repairs it.


* No push case makes staging or committing fail, so the cannot-stage, cannot-check and cannot-commit errors are never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers error and empty cases*: `pushDemos` in `scripts/demo-video/repository.mjs` throws distinct errors when `git add` fails, when `git diff --cached` fails, and when `git commit` fails, each entering the same restore-and-rethrow path as a failed push. In `scripts/demo-video/repository.test.mjs` the only mid-flow failure case breaks the push itself (origin set to a nonexistent bare path) and asserts the cannot-push message with the clone restored; the fake runner returns configured results for ls-remote, push and clone but executes staging and committing for real, and no case makes add, diff or commit fail (for example via an index lock or a signing configuration), whose promised results are the staged, check and commit messages respectively with the clone restored and nothing pushed. Ignoring a failed `git add` (which then reads as nothing staged) or a failed `git commit` (after which pushing the old HEAD succeeds) passes every case.
A staging or commit failure from a locked index, a rejecting hook or a signing setup would be reported as nothing to push or even as a successful push, while the waiting narration never reaches the demo repository and the user is told the opposite.

