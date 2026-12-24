# State the review service's blocked policy only in the delegation guideline

**Complexity: 1/10** — ~6 added lines, 3 playbook and guideline files, 2 requirements (p=3.37)

## Goal

The delegation guideline owns what a caller does with a blocked review and how a blocker stops the review service. Both feature builds write that policy out again, so a later change can miss a copy and leave the builds disagreeing. The guideline should state it once, and each build should point there and add only its own part.

## Requirements

1. The retry of a blocked review and the order for stopping on a blocker are stated only in "Run a review service". Entry: "A later change to the retry count, the head to retry at, or the stopping order has to be made in the guideline and in each build paragraph."
2. Each build still visibly stops the service on every path that ends the build, and keeps its own consequence. Entry: "The builds' own parts are only what stops afterwards".

## Design decisions

- Each blocked paragraph becomes a short pointer that still says to stop the service, so a reader of the build alone sees it.
- The guideline's stop rule gains "preserve the pull request and its backlog", because only the builds said so for a blocked repair ([Assumptions](#assumptions) 1).
- "A blocked answer" names a second block as a blocker that ends the build, so the stopping order has one home, in the stop rule.
- The complex build keeps its rule that a wrong-scope review isn't sent again, because the guideline doesn't cover scope.

## Preserved behavior

None found

## Assumptions

1. Before this change the guideline's preserve rule covered only a repeated blocked review, at `ai/guidelines/harness-delegation.md:131` "If that is blocked too, stop the service, preserve the pull request and its backlog, and report the blocker."
2. An adopting playbook doesn't repeat the guideline, at `ai/guidelines/harness-delegation.md:3` "and doesn't restate them".

## Existing functionality

1. The retry rule, at `ai/guidelines/harness-delegation.md:131` "**A blocked answer** leaves the service running."
2. The stop rule, at `ai/guidelines/harness-delegation.md:140` "**Stop it when no review is left.**".

## Implementation steps

1. In `ai/guidelines/harness-delegation.md`, make the stop rule cover every blocker that ends the build, and have "A blocked answer" rely on it. Run `$janissary/scripts/run.mjs check-diff`.
2. In `ai/tasks/feature/build-a-feature.md`, shorten the closing blocked paragraph of Step 8 to a pointer. Run `$janissary/scripts/run.mjs check-diff`.
3. In `ai/tasks/feature/build-a-complex-feature.md`, do the same for the "Use one review service for every review" paragraph and the closing blocked paragraphs of Steps 6 and 9. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

None. The change is playbook and guideline text only, and is verified by reading it.

## Out of scope

- What a blocked review does. `product/specs/pull-request-review.md` already describes it, and it doesn't change.
- The other entries in the pull request backlog, including whether a review blocked by a push should be repeated.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read both builds from the first review to the last, with "Run a review service" open. Every path that ends the build must say to stop the service. A build paragraph that still gives the retry count, the head to retry at, or the stopping order means the edit is incomplete.
