# Block a review whose push is rejected by a stranger's commit

**Complexity: 1/10** — ~5 added lines, 1 playbook file, 4 requirements (p=3.40)

## Goal

A review service that finds the branch advanced when it pushes its findings pulls, rebases onto the new commit, and pushes again. It then reports that head as its own, so the build accepts a commit nobody accounted for. Only the service pushes to the branch while a request runs, so the rejection itself proves a foreign commit. The service should stop there and say so.

## Requirements

1. A service whose push is rejected because the remote branch advanced doesn't pull, rebase, or push again. Entry: "runs `git pull --rebase` and pushes again".
2. It answers that request with the fixed `unexplained push` reason, so the build ends. Entry: "A commit from someone other than the build, pushed in that window, is taken into the build's checkout and built on without being reported".
3. That answer holds the unpushed findings in full, as after any other failed push.
4. A push that fails for another reason, such as the network, keeps its retries.

## Design decisions

- The rule goes in "A blocked request" in the service file, beside the fixed reason and the failed push rule it uses. `task.md` and `ai/shared/git.md` don't change, so a one-time review stays as it is.
- The caller gets no new check. A service can no longer report a head that holds a foreign commit, a blocked answer with the fixed reason already ends the build, and a commit that lands after the service's push already fails "Account for the head first" ([Assumptions](#assumptions) 3).
- "Take a request" loses its step for a rebase in progress, because no request can leave one behind now. Its reset still covers a branch that a pull request update rewrote. "Bring your rules up to date" stays, because other fetches still move `origin/master`.

## Preserved behavior

None found

## Assumptions

1. Step 5 takes its retry from a shared section, at `ai/tasks/feature/review-pull-request/task.md:323` "follow the “Retry a rejected push” section".
2. The push script retries a failed push by itself and never pulls, at `scripts/pr-push-branch.sh` "for attempt in 1 2 3".
3. `Head SHA:` in a service's answer is the service's own push, at `ai/tasks/feature/review-pull-request/service.md:112` "describe this request's own push".

## Existing functionality

1. The fixed reason, at `ai/tasks/feature/review-pull-request/service.md:118` "**An unexplained push has a fixed reason.**"
2. The failed push rule, at `ai/tasks/feature/review-pull-request/service.md:120` "give the Step 7 report, then every backlog entry you couldn't push, in full".
3. The caller's side, at "Run a review service" in `ai/guidelines/harness-delegation.md` "that is an unexplained push too, even if the head now looks right".

## Implementation steps

1. In `ai/tasks/feature/review-pull-request/service.md`, add the rejected push rule under "A blocked request", name it as a case of the fixed reason, and remove the `git rebase --abort` step from "Take a request". Run `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/pull-request-review.md`, describe the behavior under "Review service". Run `$janissary/scripts/run.mjs check-diff`.

## Tests

None. The change is playbook and spec text only, and is verified by reading it.

## Out of scope

- A one-time review's retry of a rejected push, including one that a build gets from a review task that doesn't know `service:`.
- A repair or another delegate that rebases onto a foreign commit when it pushes.
- The other entry in the pull request backlog.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read Step 5 of `ai/tasks/feature/review-pull-request/task.md`, then "A blocked request" in `service.md` and "A blocked answer" in `ai/guidelines/harness-delegation.md`. A commit pushed between "Confirm the checkout" and the service's push must end the build, with the findings in the answer and the report. A network failure must still be retried, and must lead to one repeat of the review if it lasts. A path where the service pulls before it pushes again means the edit is incomplete.
3. Confirm that `ai/tasks/feature/review-pull-request/task.md` and `ai/shared/git.md` aren't in the diff.
