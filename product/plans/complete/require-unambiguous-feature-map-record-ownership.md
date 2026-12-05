# Require unambiguous feature-map record ownership

**Complexity: 3/10** — 3 executable task files, 5 behavioral requirements, and 10 reading scenarios (p=4.82).

## Goal

Require each feature-map record to identify one producer and one source plan before anyone uses it as evidence or reconciles it in shared memory. A filtered export can return notes that mention another map, so ownership needs a check before matching facts by title.

## Requirements

1. Define the “canonical ownership header” as an exact `Producer:` line followed by the exact `Plan:` line for the active map at the start of the record body.
2. Require “exactly one `Producer:` and one `Plan:` field” throughout the record body, including when a later field repeats the original value.
3. Keep “the legacy format without `SHA:` readable” when its ownership and scope match.
4. Apply the “shared match rule on every export” before using evidence or choosing a record to update. Preserve each consumer's existing producer restrictions.
5. Leave a “note with ambiguous ownership” out of both maps and preserve its stored record, including during seeder cleanup.

## Design decisions

- Define and link one ownership rule in the seeder's record format. Keep the provenance and fact text after the ownership header. This follows the producer-then-plan order in the current format and preserves pre-SHA records.
- Check header position and exact values, then count ownership fields throughout the body. Count indented field lines too. This closes the case where a later field appears to assign the note to another producer or plan.
- Filter ownership before checking refs or matching titles. The seeder and the orchestrator's PR identity write each reconcile only their own producer's records. Builders and read-only delegates continue to read the existing set of three recognized producers.

## Preserved behavior

1. A filtered export returns full records. It must never fall back to search snippets or stop at the search hit limit. Keep `returns every match with its full content when there are more than 50` in `src/memory/actions.test.ts` passing.
2. Export does not create a missing store. Keep `does not create the store on an export call for a well-formed id` in `src/memory/actions.test.ts` passing.

## Assumptions

1. `ai/tasks/feature/create-a-feature-map.md:36` lists `Producer: create-a-feature-map` before `Plan:` and describes the optional `SHA:` line separately from ownership.
2. `ai/tasks/feature/build-a-feature.md:60` recognizes `create-a-feature-map`, `build-a-feature`, and `build-a-complex-feature` as feature-map producers.
3. `ai/tasks/feature/build-a-complex-feature.md:61` limits the PR identity write to a “match owned by this producer”.

## Existing functionality

1. `ai/tasks/feature/create-a-feature-map.md:37` filters full-text results before matching by `exact title`. Use this step to define record ownership for all readers.
2. `ai/tasks/feature/build-a-feature.md:131` takes a “fresh filtered export” before writing deferred standalone facts. Apply Step 2a ownership matching to those results too.
3. `ai/tasks/feature/build-a-complex-feature.md:13` already refers delegated map lookups to Step 2a, and `ai/tasks/feature/build-a-complex-feature.md:92` uses the builder's record rules for published deferred facts.

## Implementation steps

1. Define the two-line header and rejection conditions in `ai/tasks/feature/create-a-feature-map.md`. Apply them before reconciling or retiring seeded records. Verify with `$janissary/scripts/run.mjs check-diff`.
2. Link the same ownership rule from Step 2a in `ai/tasks/feature/build-a-feature.md` and apply that filter when choosing write candidates, including after standalone publication. Verify with `$janissary/scripts/run.mjs check-diff`.
3. Apply Step 2a's filter in `ai/tasks/feature/build-a-complex-feature.md` for delegated reads, the PR identity write, and the published deferred write batch. Use the canonical format for new PR identity records. Verify with `$janissary/scripts/run.mjs check-diff`.
4. Describe the ownership and legacy-read rules in `product/specs/agent-guidance.md` and the seeder's reconciliation boundary in `product/specs/task-picker.md`. Verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

The executable workflows and specs are Markdown. Verify through reading checks of the three task files and their linked rules, following `ai/guidelines/testing-practices.md`.

- Read a seeded record whose first two lines are `Producer: create-a-feature-map` and `Plan: product/plans/ready/alpha.md`, followed by the fact with no `SHA:`. Confirm it is eligible in plan Alpha if its refs verify (requirements 1, 3, and 4).
- Read a worker record for Alpha with `Producer: build-a-feature` followed by the Alpha plan line, a `SHA:` line, and the fact. Confirm it is eligible for builder and delegate reads, and stays outside the seeder's reconciliation candidates (requirements 1 and 4).
- Read a canonical `build-a-complex-feature` PR identity record with no `SHA:`. Confirm the orchestrator can reconcile it for Alpha and that a valid header for the same title owned by another producer cannot supply the ID for that write (requirements 1, 3, and 4).
- Add `Plan: product/plans/ready/beta.md` below the Alpha header. Separately add an indented second `Producer:` line to an Alpha record and repeat the check with an identical duplicate field. Confirm the applicable readers reject each record and all reconciliation paths leave its ID and contents untouched (requirements 2, 4, and 5).
- Read a note with `Producer:` and `Plan:` lines that appear only after an introduction, then read a record with either header line missing. Confirm the results stay out of the map even when the full-text filter returns them (requirements 1, 4, and 5).

## Out of scope

- Memory tool, storage, and record migration changes.
- The other findings recorded for this pull request.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read the seeder, the standalone builder's initial and deferred exports, and the complex builder's delegate, identity, and deferred export paths with the updated specs. Walk all five cases in Tests. A note admitted to either plan based on a later ownership field, an ambiguous record selected for any write or removal, or an eligible legacy record rejected solely because it lacks `SHA:` means the repair is incomplete.
