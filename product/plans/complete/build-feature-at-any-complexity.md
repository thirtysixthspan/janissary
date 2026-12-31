# Let build-a-feature accept ready plans at any complexity
**Complexity: 1/10** — 2 requirements and 5 manual scenarios with no application code changes (p=3.01)

## Goal

Let a user build a ready plan even when its rating is 7/10 or higher. Today the builder stops on a named plan at that rating and also stops when every ready plan rates that high.

## Requirements

1. To “update build-a-feature to remove complexity limits”, accept a named ready plan at any rating, even when a simpler plan is available.
2. To “remove complexity limits”, select the lowest-rated ready plan when no plan is named, including when all ratings are 7/10 or higher.

## Design decisions

- Keep the rating for ordering and reporting. The issue changes eligibility and the existing selection rule already defines how to break ties.
- Apply the same eligibility to a delegated build. The staged workflow hands the builder an exact plan and retains its own decomposition rules.

## Preserved behavior

None found

## Assumptions

1. The backlog names the ordinary builder. The staged workflow in `ai/tasks/feature/build-a-complex-feature.md:32` still uses “decompose all planned behavior once” for plans rated 6–10.
2. Ready plans carry a rating under the title as specified by “The complexity line” in `ai/guidelines/plan-template.md:13`.

## Existing functionality

1. Reuse “lowest” and the alphabetical tie break in `ai/tasks/feature/build-a-feature.md:43` for automatic selection.
2. Keep “State your pick and its complexity” in `ai/tasks/feature/build-a-feature.md:45` so the user sees the selected plan and rating.

## Implementation steps

1. In `ai/tasks/feature/build-a-feature.md`, remove the complexity stop from the introduction, forbidden list and both selection branches. A lone 7/10 plan proceeds to Step 2. Run `$janissary/scripts/run.mjs check-diff`.
2. Update `product/specs/pull-request-review.md` to describe selection and remove the obsolete cutoff for improved subplans. Clarify the existing builder description in `documentation/user-documentation/command-bar/tasks.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The builder announces the plan and its rating in the existing one-sentence selection report. The empty list and missing named plan retain their existing stop messages.

## Tests

The change edits an executable prompt and its descriptions. Review the instructions manually under the repository rule for task files. Check a named 10/10 plan alongside a 1/10 plan, a lone 7/10 plan, an automatic tie at 8/10, an empty directory and a missing named plan.

## Out of scope

Plan scoring, staged decomposition, standalone repair eligibility and the review cycle.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then read the builder through Step 2 alongside the staged handoff, review spec and task guide. Trace `execute ./ai/tasks/feature/build-a-feature.md zod-params-schemas.md` and the same invocation without a name against the current ready list. Both should select the 7/10 plan and proceed to reading it. A stop based on its rating fails the check. With two 8/10 plans the alphabetically first name wins. A missing named plan or an empty list stops before implementation.
