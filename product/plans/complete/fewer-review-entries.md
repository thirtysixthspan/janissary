# Record fewer, fuller entries from a pull request review

**Complexity: 3/10** — ~37 added lines, 4 edited files, 9 requirements (p=4.68)

## Goal

The user asked for three improvements after two trial reviews of #2708: "Merge findings that one fix would resolve", "Group minor findings", and "Tell reviewers to load the memory tool first". Both trials recorded one bare `--since` error twice, and four of the second trial's 14 entries scored 2/10 for both severity and risk. Each entry costs its own repair run.

## Requirements

1. The review merges findings that one fix would resolve, even when different reviewers returned them or they break different promises.
2. Findings that each need their own change stay separate, even when they share a file or function.
3. A merged finding keeps every promise, path, and test its parts named, and the higher of each score.
4. An aggregate review writes the findings whose `Severity` and `Risk` are both 2 or lower as one Problem Item, placed last. A single minor finding stays an ordinary entry.
5. The grouped entry's description names every finding in it, its evidence keeps everything the reviewers named, and its scores are the highest among them.
6. `commit` and `range` reviews group nothing.
7. A later review treats each finding in a grouped entry as already recorded.
8. The report counts each finding under its own dimension and says how many were grouped.
9. A reviewer loads the `memory` tool first when its harness hasn't loaded it yet.

## Design decisions

- **Only the review groups, never a reviewer.** Each analysis task still returns every finding on its own, so the checks on its result don't change.
- **`commit` and `range` reviews are left out.** `build-a-complex-feature.md` declines whole entries whose remedy belongs to a later subplan. A grouped entry that mixed subplans couldn't be declined correctly.
- **The threshold is 2 for both scores.** A finding with low severity and higher risk still gets its own entry.
- **The tool-loading instruction returns.** The user had it removed earlier and has now chosen to put it back, because every reviewer in both trials had to load the tool.

## Preserved behavior

- **Every finding that survives the check is recorded.** Negative assertion: grouping drops no finding and none of its evidence. It's checked by reading, because `ai/` files have no automated tests.
- **The risk bar works on whole entries.** Negative assertion: no build workflow has to split an entry. A grouped entry's risk is at most 2, so run 3 and later remove it whole.

## Assumptions

1. `build-a-feature.md` and `build-a-complex-feature.md` read only `not reviewed` and `nothing recorded — review incomplete` from the report, so a new line breaks nothing: `ai/tasks/feature/build-a-feature.md`, "A review can leave a dimension unreviewed".

## Existing functionality

1. The merge rule, the dedupe, the entry format, and the report: `ai/tasks/feature/review-pull-request.md`, Steps 3, 4, 5, and 7.
2. The memory call and the rules for writing a finding: `ai/tasks/analysis/shared.md`.
3. The repair task selects an entry by title, paraphrase, or position: `ai/tasks/feature/work-pull-request-issue.md`, item 3 of its entry selection.

## Implementation steps

1. Update `review-pull-request.md` and `shared.md` for requirements 1 to 9. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Update `product/specs/pull-request-review.md` and `documentation/user-documentation/workflows/pull-request-review.md` to match. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- A time limit for a stalled reviewer, and scored examples for each dimension.
- Regrouping entries that earlier reviews recorded.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`, which must report no errors.
2. Apply the rules on paper to the second trial's 14 findings. The two bare `--since` findings merge into one, which leaves three minor findings in one grouped entry, for 11 new entries in all.
