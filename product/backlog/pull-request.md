<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No push case makes staging or committing fail, so the cannot-stage, cannot-check and cannot-commit errors are never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers error and empty cases*: `pushDemos` in `scripts/demo-video/repository.mjs` throws distinct errors when `git add` fails, when `git diff --cached` fails, and when `git commit` fails, each entering the same restore-and-rethrow path as a failed push. In `scripts/demo-video/repository.test.mjs` the only mid-flow failure case breaks the push itself (origin set to a nonexistent bare path) and asserts the cannot-push message with the clone restored; the fake runner returns configured results for ls-remote, push and clone but executes staging and committing for real, and no case makes add, diff or commit fail (for example via an index lock or a signing configuration), whose promised results are the staged, check and commit messages respectively with the clone restored and nothing pushed. Ignoring a failed `git add` (which then reads as nothing staged) or a failed `git commit` (after which pushing the old HEAD succeeds) passes every case.
A staging or commit failure from a locked index, a rejecting hook or a signing setup would be reported as nothing to push or even as a successful push, while the waiting narration never reaches the demo repository and the user is told the opposite.

