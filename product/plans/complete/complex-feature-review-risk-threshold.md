# fix(tasks): address only increasingly risky findings in later complex-feature review rounds

**Complexity: 3/10** — ~20 added playbook lines, 1 file edited, 6 requirements (p=4.57)

## Goal

`build-a-complex-feature.md` works every finding a review records, so each later review round of the same cycle can send the orchestrator back to repair low-risk items the earlier rounds already judged not worth working. The issue asks that "when the work of a subplan is reviewed and the items come back, only items of existing risk greather than or equal to the review run number are addressed. The others are removed from the backlog. This way, only increasingly risky items are addressed in later review rounds." This fix gives each review cycle a run number and has the orchestrator remove every finding whose `Existing Risk` score is below that number before any repair starts, so each later round works a smaller, riskier set and the cycle converges.

## Requirements

1. Each review cycle counts its reviews: the first review of a cycle is run 1, and each later review in the same cycle is the next number: "the review run number".
2. After a review finishes, the orchestrator removes every backlog entry whose `Existing Risk` score is below the run number before any repair starts: "items of existing risk greather than or equal to the review run number are addressed. The others are removed from the backlog."
3. Every entry whose `Existing Risk` score is at or above the run number is worked, one at a time in file order, as before: "only items of existing risk greather than or equal to the review run number are addressed."
4. A removed entry is deleted whole, from its lead `*` bullet through its `Proposal` paragraph, and the removal is committed and pushed with the other backlog-only declines of that round.
5. An entry whose `Existing Risk` score cannot be read is kept and worked, so a malformed entry is never dropped silently.
6. The final report names each entry removed for a risk below the run number, with the run number, beside the entries declined for a later subplan or as out of scope.

## Design decisions

- A cycle is one subplan's focused review plus its resolution reviews (Step 6), or the full-PR review plus its follow-up reviews (Step 9). The counter resets to 1 at the start of each cycle, because each cycle begins with a fresh backlog and a first review that must keep everything: with the risk scale running 1–10, run 1 removes nothing. The issue speaks of a subplan's review rounds; the full-PR cycle has the identical convergence loop, so it takes the same rule.
- The risk compared is `Existing Risk`, the first of the two risk scores in the entry format `review-pull-request.md` records, because the issue names "existing risk". `Proposal Risk` and `Severity` are not compared.
- The removal happens in the orchestrator, in the same step and the same commit as the existing decline of later-subplan and out-of-scope entries (Step 6 item 2), rather than in `review-pull-request.md`. That keeps the review task unchanged and standalone reviews unaffected.
- The behavioral test cycle is not a review round. Its findings are reproduced failures and are all repaired, so the threshold does not apply to it.
- The "Declined" report line already lists removed entries; it gains the below-threshold case rather than a new line.

## Preserved behavior

1. Behavior: findings in `./product/backlog/pull-request.md` at or above the threshold are still repaired one at a time in file order. Negative assertion: no repair batches or reorders entries. Test: `scripts/re-review-production-code.test.mjs` "gates re-review on production code changes in %s".
2. Behavior: a re-review still runs only when the repairs changed production code. Negative assertion: removed entries do not by themselves cause or skip a re-review, which the production-code check alone decides. Test: `scripts/re-review-production-code.test.mjs` "no longer runs every focused resolution review unconditionally".

## Assumptions

1. Every review entry carries an `Existing Risk: <N>/10` paragraph on a 1–10 scale, per `ai/tasks/feature/review-pull-request.md:210` "Existing Risk: <N>/10 - <one sentence>".
2. Step 6 item 2 already removes whole entries and commits only the backlog, per `ai/tasks/feature/build-a-complex-feature.md:85` "Remove each entry whose proposal delivers behavior a later subplan owns".
3. Step 9 item 2 reads the backlog and records the head SHA before the first repair, per `ai/tasks/feature/build-a-complex-feature.md:112` "Before the first repair, record the PR head SHA".

## Existing functionality

1. The decline mechanism to extend: `ai/tasks/feature/build-a-complex-feature.md:85` "decline every entry that belongs to a later subplan".
2. The report's declined line: `ai/tasks/feature/build-a-complex-feature.md:149` "Declined:".
3. Playbook-wording tests under `scripts/`: `scripts/re-review-production-code.test.mjs:15` "describe('the re-review production code rule'".

## Implementation steps

1. `ai/tasks/feature/build-a-complex-feature.md`: add a "Review run number and risk threshold" orchestration rule stating requirements 1, 2, 5 and the cycle reset. Extend Step 6 item 2 so the decline pass also removes entries below the run number (using the focused review as run 1 and each resolution review in item 4–5 as the next number), keeping the single backlog-only commit. Extend Step 9 item 2 the same way for the full-PR cycle, before the head SHA is recorded and description-correction entries are noted. Extend the `Declined:` report line. Build command: `$janissary/scripts/run.mjs check-diff`.
2. `scripts/review-risk-threshold.test.mjs`: pin the rule's wording in the task. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/pull-request-review.md` ("Staged reviews for complex features") and `documentation/user-documentation/workflows/pull-request-review.md` ("Focused reviews and resolution reviews") to describe the run number and threshold. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

None. The change is to an agent playbook; no user interface surface changes.

## Tests

`scripts/review-risk-threshold.test.mjs`, mirroring `scripts/re-review-production-code.test.mjs`:

- The task defines the run number per cycle and its reset (Requirement 1).
- The task removes entries whose `Existing Risk` is below the run number before repairs, in both Step 6 and Step 9 (Requirements 2, 4).
- The task keeps entries at or above the number and entries whose risk cannot be read (Requirements 3, 5).
- The `Declined:` report line names risk-threshold removals (Requirement 6).

## Out of scope

- `review-pull-request.md`, `work-pull-request-issue.md`, and `update-pull-request.md` are unchanged.
- `build-a-feature.md` is unchanged; the issue names only the complex-feature task.
- The behavioral test cycle keeps repairing every finding.
- The second issue in the backlog (question tool duplicating "Other") is not touched.

## Verification

`$janissary/scripts/run.mjs check-diff`

Reading check: open `ai/tasks/feature/build-a-complex-feature.md` and confirm Step 6 item 2 and Step 9 item 2 both remove entries with `Existing Risk` below the cycle's run number, the focused or first full review is run 1, entries with unreadable risk are kept, and the `Declined:` line names threshold removals. A task that still works every recorded entry in later rounds, or applies the threshold to the first review, was not changed correctly.
