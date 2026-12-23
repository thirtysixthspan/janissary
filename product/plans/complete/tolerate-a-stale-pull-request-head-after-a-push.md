# Tolerate a stale pull request head after a push

**Complexity: 1/10** — 4 requirements, 1 edited agent file, ~4 changed lines, no test scenarios (p=3.36)

## Goal

"The review stops as blocked when it starts right after a push, because GitHub reports the pull request's old head for a few seconds and the published-head check reads it only once." On this pull request, `gh pr view` still gave the previous head a second or two after `git push` succeeded, and the new one about ten seconds later. A build workflow stops when its review is blocked, so this delay alone can end a build. After this change the review allows for the delay wherever it compares the pull request's head.

## Requirements

1. When the head read before the launch differs from the recorded `HEAD`, the review reads it again for a short, bounded time and stops only if it still differs ("Make the first check tolerate the delay with a short, bounded re-read before it stops").
2. After the reviewers finish, a matching head isn't accepted from a read so early that it could miss a push made just before ("a match could be a stale read of a push made seconds earlier").
3. After Step 5's push, Step 6 allows for the same delay ("give it the same tolerance if the same words can cover it").
4. The spec says that the review allows for the delay ("Update the spec only if what a user sees changes").

## Design decisions

- **The first check re-reads only on a mismatch, every 10 seconds and at most three times.** The delay seen was about ten seconds, so 30 seconds leaves room. A match goes on at once. A real mismatch, such as an unpublished local commit, still stops the review.
- **The second check waits once and doesn't re-read.** It is read no sooner than 30 seconds after the last reviewer finished. A mismatch there is real, because the first check already saw the recorded head, so it stops the review at once. A match read too early isn't safe. When findings are recorded, the retry of Step 5's rejected push would pull the unseen commit in, and when none are, nothing later compares the head. See [Assumptions](#assumptions) 1 and 2.
- **Step 6 links to the first check's rule.** Both wait for a head that is expected to arrive, so one rule covers them and its numbers live in one place.
- **No step is added, and no step changes its number or what it owns**, as the completed plan `split-pull-request-review-into-analysis-tasks.md` requires.
- **The spec gains one sentence.** A user who starts a review right after a push now sees a short wait where the review used to stop as blocked.

## Preserved behavior

None found

## Assumptions

1. A rejected push is retried after a pull, which would take in a commit nobody reviewed: `ai/shared/git.md:19` "run `git pull --rebase`, resolve any conflicts preserving both sides, and retry the push".
2. Step 6 compares the head only after a push: `ai/tasks/feature/review-pull-request.md:275` "when Step 5 pushed, that `headRefOid` matches `git rev-parse HEAD`".
3. `git ls-remote origin` showed the new head at once but can't replace the read: `ai/tasks/feature/review-pull-request.md:190` "it prints nothing for a pull request from a fork".
4. A delegated review has time for the waits: `ai/tasks/feature/review-pull-request.md:169` "which leaves 24 for the work before the launch and for checking and pushing the findings".
5. Files under `ai/` get no automated tests: `ai/guidelines/testing-practices.md:7` "Do not add automated test coverage of files in the repository's `ai/` tree."

## Existing functionality

1. The check before the launch: `ai/tasks/feature/review-pull-request.md:164` "Then confirm that `gh pr view <number> --json headRefOid` gives that same SHA".
2. The check after the reviewers finish: `ai/tasks/feature/review-pull-request.md:190` "still gives the `HEAD` you recorded".
3. The check after the push: `ai/tasks/feature/review-pull-request.md:275` "Confirm the state is `OPEN`".

## Implementation steps

1. **Review task.** In `ai/tasks/feature/review-pull-request.md`, add the bounded re-read to the first paragraph of "Launch the reviewers", the wait to the `headRefOid` item in "Confirm the checkout", and a link to the re-read in Step 6. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Spec.** In `product/specs/pull-request-review.md`, add one sentence to the first paragraph of "Separate reviewers". Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- The other tasks that compare `headRefOid` after a push, such as `update-pull-request.md` and `work-pull-request-issue.md`.
- The pull request description, because this fix makes no sentence in it wrong.
- A push that GitHub takes longer than 30 seconds to show.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. Then run `npm ci --prefix agent-lint --ignore-scripts` and `npm run lint:agents`, which must report no errors.
2. Follow a review on paper that starts two seconds after a push, with a head that turns current after ten seconds. It must launch its reviewers. With a head that never matches, it must stop after the third re-read.
3. Follow a review whose last reviewer pushes from another worktree just before it returns. The read in "Confirm the checkout" must come late enough to show the new head and stop the review.
4. Read Step 6. Its link must land on the section that holds the re-read rule.
