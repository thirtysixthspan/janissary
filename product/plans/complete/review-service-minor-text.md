# Correct seven minor points in the review service text

**Complexity: 2/10** — ~6 changed lines, 2 guideline and playbook files, 8 requirements (p=4.02)

## Goal

The review service works as planned, but two passages in its files and five in the pull request description can mislead a reader. The delegation guideline puts the service's 24-hour rule between a one-time review's shorter deadline and the reason for it, and rules for running reviewers are stated in three files. This fix gives each rule one home and makes the description match the files.

## Requirements

1. The one-hour reason in "Use this guideline as a fallback" follows directly from the rule it explains. Entry: "'Its own hour' now reads as the service's".
2. The rules for how a service runs its reviewers are stated only in "Run the reviewers" of the service file, and the other files point there. Entry: "the reviewer-running rules are split across three files".
3. "Run a review service" says which exceptions it owns and where the others are. Entry: "these exceptions sit outside it and it doesn't mention them".
4. The description says that a compacted agent rereads all of its rules. Entry: "the description overstates rereading only changed rules".
5. The description and its second verification step say that only later requests reset the clone. Entry: "says the first request resets the clone".
6. The description stops the service only when the repeated review is blocked too, and says that an unexplained push ends the build without a repeat. Entry: "omits the condition for stopping after a repeated blocked review". Caller's instruction: "Include that exception".
7. The description names the shared reviewer rules that were loosened. Entry: "omits the loosened shared reviewer rules".
8. The description says that the feature map is handed over once. Entry: "omits the one-time feature-map handoff".

## Design decisions

- Pointers replace the repeated rules instead of removing every mention, because implementation steps 2 and 4 of `product/plans/complete/pull-request-review-service-mode.md` ask for a mention at each place.
- The pointers name the section of the service file, so a changed deadline, route, or attempt limit is edited in one place ([Assumptions](#assumptions) 1).
- The description is corrected after the push, so it never describes text that isn't on the branch.

## Preserved behavior

None found

## Assumptions

1. The review module already states the route, deadline, attempt limit, and checkout in full, at `ai/tasks/feature/review-pull-request/service.md:47` "**Every reviewer is a harness child, whatever your own harness can start.**", `:57` "`timeoutMs: 86400000`, in place of the twelve minutes", and `:71` "A reviewer has three attempts for each request", and at `ai/tasks/feature/review-pull-request/shared.md:36` "Run `git checkout --detach '<head>'`".
2. A one-time review keeps its own shorter deadline, at `ai/tasks/feature/review-pull-request/task.md:205` "Set `timeoutMs: 720000`, twelve minutes".

## Existing functionality

1. The full reviewer rules, at `ai/tasks/feature/review-pull-request/service.md:45` "## Run the reviewers".
2. The blocked and unexplained-push rules, at `ai/guidelines/harness-delegation.md:133` "**A blocked answer** leaves the service running."

## Implementation steps

1. In `ai/guidelines/harness-delegation.md`, put the one-hour reason back beside its rule, replace the reviewer rules in the fallback and no-install sections with pointers to the service file, and say in "Run a review service" which exceptions it owns. Run `$janissary/scripts/run.mjs check-diff`.
2. In Step 3 of `ai/tasks/feature/review-pull-request/task.md`, replace the two service passages with pointers. Run `$janissary/scripts/run.mjs check-diff`.
3. After the push, correct the description's What section and verification steps 2 and 6. This step changes no file, but `$janissary/scripts/run.mjs check-diff` must already be green.

## Tests

None. The change is playbook and guideline text and a description, and is verified by reading it.

## Out of scope

- Any change to how a service or a one-time review behaves.
- The functional spec, which already describes this behavior.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read the fallback section and confirm that the one-hour reason directly follows the rule for a one-time review, before the service's deadline is mentioned.
3. Search `ai/guidelines/harness-delegation.md` and `ai/tasks/feature/review-pull-request/task.md` for a reviewer deadline of 24 hours, a reviewer checkout by SHA, or a per-request attempt limit. Finding one means a rule still has a second home. The 24-hour deadline in "Run a review service" is the service's own and stays.
4. Read the description beside "Take a request", "Bring your rules up to date", and "A blocked answer". Each corrected sentence must agree with them.
