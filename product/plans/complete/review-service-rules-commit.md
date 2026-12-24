# Reread review service rules from the commit they were last read at

**Complexity: 1/10** — ~4 added lines, 1 playbook file, 4 requirements (p=3.36)

## Goal

A review service follows `master`'s rules on every request, but it decides what to reread by comparing `origin/master` before and after the current request's fetch. When an earlier blocked request or a push retry already moved `origin/master`, the changed rules are never reread. The service should compare with the commit its rules are current with instead.

## Requirements

1. The review agent keeps the `master` commit its rules are current with, starting from the one it read them at before the first request's own fetch. Entry: "no such baseline is kept for the review agent itself".
2. A later request rereads every rule file that changed between that commit and the current `origin/master`, whichever fetch moved the ref. Entry: "whose fetch can also update `origin/master` between two requests".
3. A request blocked before the reread leaves that commit as it was, so the next request still rereads the changes. Entry: "The request is answered as blocked before the reread step is reached".
4. When that commit equals `origin/master` and the conversation wasn't compacted, nothing is reread. Entry: "Otherwise reread nothing".

## Design decisions

- `service.md` calls the baseline the rules commit. The first request sets it, and only a finished reread advances it.
- The first request notes it before Step 1 of `task.md` fetches again ([Assumptions](#assumptions) 1 and 2). A rule file read after that fetch can be reread once more than needed, which is harmless.
- The rule stays in `service.md` alone. The reviewers' own baseline there already works and doesn't change.

## Preserved behavior

None found

## Assumptions

1. The agent fetches `master` before it reads its rules, at `ai/tasks/feature/review-pull-request/task.md:9` "Run `git fetch origin master` before you read any other file this task names".
2. The first request fetches `master` again, at `ai/tasks/feature/review-pull-request/task.md:67` "Then run `git fetch origin master`".

## Existing functionality

1. The reread step to correct, at `ai/tasks/feature/review-pull-request/service.md:41` "Bring your rules up to date".

## Implementation steps

1. In `ai/tasks/feature/review-pull-request/service.md`, note the rules commit at the start of the first request, drop the note from item 2 of "Take a request", and compare with the rules commit in "Bring your rules up to date". Run `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/pull-request-review.md`, say that the service rereads what changed since it last brought its rules up to date, even after a blocked request. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

None. The change is playbook and spec text only, and is verified by reading it.

## Out of scope

- The reviewers' reread rule and the other entries in the pull request backlog.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read `service.md` for a request that fetches a moved `master` and is then blocked, followed by a repeat. The repeat must reread the changed files. Read it again for a push retry that moves `origin/master` between two requests. An instruction that still compares with a SHA noted at the start of the current request means the edit is incomplete.
