# Group review findings scored 3 or lower

**Complexity: 1/10** — ~3 added lines, 3 edited files, 2 requirements (p=3.25)

## Goal

"move to 3 or lower to merge". An aggregate pull request review groups findings whose severity and risk are both 2 or lower. The limit rises to 3, so more minor findings share one entry and one repair.

## Requirements

1. An aggregate review groups the findings whose `Severity` and `Risk` are both 3 or lower.
2. A finding with either score at 4 or higher keeps its own entry.

## Design decisions

- **The new limit matches the severity scale.** `ai/tasks/analysis/shared.md` calls 1 to 3 "Cosmetic or contained".
- **The rule that merges findings one fix would resolve doesn't change.** It has no score limit.

## Preserved behavior

- **The risk bar works on whole entries.** Negative assertion: no build workflow has to split a grouped entry. The entry carries its highest risk, so an entry at risk 3 stays through run 3 and is removed whole from run 4 on. It's checked by reading, because `ai/` files have no automated tests.

## Assumptions

None

## Existing functionality

1. The limit: "Group minor findings" in `ai/tasks/feature/review-pull-request.md`.

## Implementation steps

1. Change the limit in `review-pull-request.md`, `product/specs/pull-request-review.md`, and `documentation/user-documentation/workflows/pull-request-review.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- The risk bar in the build workflows.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`, which must report no errors.
2. Search the three files for `2 or lower`. There must be no hits.
