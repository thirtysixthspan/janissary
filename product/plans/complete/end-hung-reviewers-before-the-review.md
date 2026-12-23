# End a hung reviewer before the review that launched it

**Complexity: 2/10** — 5 requirements, 2 edited agent files, ~8 added lines, no test scenarios (p=3.79)

## Goal

"A reviewer that hangs on the harness-child route outlives the delegated review that launched it, so the finished reviewers' findings are lost." The review and its harness-child reviewers all get a one-hour deadline, and each one counts from its own launch, so a reviewer always expires after the review does. After this change a hung reviewer times out early enough for the review to relaunch it twice, give up on its dimension, and still check and push what the other reviewers found.

## Requirements

1. A harness-child reviewer that hangs times out while a delegated review still has time to act on it ("a reviewer started partway through the review always expires after the review does").
2. A first launch and two relaunches that all hang end inside the review's own one-hour deadline, with time left to check, record, and push the finished reviewers' findings ("the review never reaches its first relaunch, let alone the third failure that marks a dimension unfinished").
3. A reviewer that reaches its deadline counts as a failed run and is relaunched under the existing limit of two.
4. The delegation guideline lets a playbook that links it as a fallback set a shorter deadline, so the review's limit doesn't contradict the guideline's one hour.
5. The spec says that a reviewer launched as a harness child has a time limit and what happens when it runs out.

## Design decisions

- **Each reviewer launch gets twelve minutes, `timeoutMs: 720000`.** Three attempts take at most 36 minutes, because the reviewers run at the same time and each attempt has its own deadline. That leaves 24 of the review's 60 minutes for the checkout, the promise list, and the brief before the launch, and for the check, the commit, and the push after it. Fifteen minutes would leave 15 for all of that, which is too little for a review with many findings. See [Assumptions](#assumptions) 1 and 2.
- **The limit is the same on every launch and relaunch, and for a review nobody delegated.** One number needs no clock reading and no check for whether the review is itself a child.
- **A failed child is relaunched when its event arrives.** Holding a relaunch until the other reviewers finish would spend the time the limit saves.
- **The limit of two relaunches stays.** The completed plan `split-pull-request-review-into-analysis-tasks.md` sets it for every route.
- **The guideline states the principle and the review states the number.** `ai/guidelines/harness-delegation.md` already leaves the relaunch limit to a fallback playbook. The deadline joins it, and the one hour stays the rule for playbooks that adopt the guideline.

## Preserved behavior

None found

## Assumptions

1. A run's deadline is fixed when its launch is received, and a pause doesn't extend it: `src/harness/delegation/run-service.ts:64` "The deadline is an instant computed once from receipt".
2. The build workflows launch the review with a one-hour deadline: `ai/guidelines/harness-delegation.md:40` "`timeoutMs: 3600000`, a one-hour deadline."
3. A run that reaches its deadline settles as `timed_out` and its child is stopped: `src/harness/delegation/run-lifecycle.ts:167` "private expire(record: RunRecord): void".
4. Files under `ai/` get no automated tests: `ai/guidelines/testing-practices.md:7` "Do not add automated test coverage of files in the repository's `ai/` tree."

## Existing functionality

1. The `timeoutMs` launch field, which takes any deadline up to 24 hours: `src/harness/delegation/admission.ts:7` "A launch may ask for at most a day."
2. The relaunch and unfinished-dimension rules: `ai/tasks/feature/review-pull-request.md:181` "After a third failure the dimension is **unfinished**."
3. The fallback rule that already leaves the relaunch limit to the playbook: `ai/guidelines/harness-delegation.md:15` "It also sets its own limit on relaunches."

## Implementation steps

1. **Delegation guideline.** In `ai/guidelines/harness-delegation.md`, extend "Use this guideline as a fallback" so the playbook may set a shorter deadline, and must when it can itself run as a delegated child, because it has to outlast every attempt it allows. Point the `timeoutMs` launch field at that exception. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Review task.** In Step 3 of `ai/tasks/feature/review-pull-request.md`, add the twelve-minute deadline and its arithmetic to the harness-children route, along with relaunching a failed child when its event arrives. Name a timeout among the failed runs in "Accept or relaunch each result". No step changes its number or what it owns. Build command: `$janissary/scripts/run.mjs check-diff`.
3. **Spec.** In `product/specs/pull-request-review.md`, describe the time limit under "Unreviewed dimensions". Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- The other entry in `product/backlog/pull-request.md`, which is repaired separately.
- A time limit on the subagent route. The entry covers only harness children, and `timeoutMs` is a field of the `harness` tool.
- The one-hour deadline of the review itself, and any change to `src/harness/delegation/`.
- The items the completed plan `split-pull-request-review-into-analysis-tasks.md` lists as out of scope.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. Then run `npm ci --prefix agent-lint --ignore-scripts` and `npm run lint:agents`, which must report no errors.
2. Read Step 3 of `ai/tasks/feature/review-pull-request.md` beside "Use this guideline as a fallback" and "Launch fields" in `ai/guidelines/harness-delegation.md`. Only one deadline may apply to a reviewer child. If the guideline still reads as requiring one hour for it, the edit is incomplete.
3. Follow a delegated review on paper with one reviewer that hangs on all three attempts, first launched ten minutes into the review. The third timeout comes at about minute 46, and the review must then go on to the check, the commit, and the push with about 14 minutes left.
