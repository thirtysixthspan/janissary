# Add a completeness dimension to the pull request review

**Complexity: 4/10** — ~75 added lines, 8 edited files, 8 requirements (p=5.03)

## Goal

"completeness is a better dimension name, but it should check variant coverage". Many recent fix titles describe a behavior that worked in one form and not in another, such as locally but not on a remote host, or with one harness but not the next. No review dimension asks about that.

## Requirements

1. `ai/tasks/analysis/completeness.md` asks whether a change holds in every variant of the behavior it touches, and returns its findings in the shared result format.
2. A variant is a form the behavior exists in: where it runs, what provides it, how it's triggered, what it acts on, or which copy of the code handles it.
3. The reviewer finds the variants in the code, so no project has to list them.
4. A difference is a finding only when the diff caused it and nothing says it's intended.
5. `review-pull-request.md` launches the task in every scope, next to the others.
6. The report and the commit message name `completeness` with the other dimensions.
7. Each of the related analysis tasks says what belongs to completeness and what stays its own.
8. The task also runs on its own against the checked-out branch, like the others.

## Design decisions

- **The name is `completeness`, and variant coverage is what it checks.** The user chose both. The task doesn't check callers, documentation, or configuration in general, which plan fidelity partly covers.
- **It runs in `commit` and `range` scopes too.** It needs no promises. `build-a-complex-feature.md` already declines a finding whose remedy belongs to a later subplan.
- **A missed variant counts on the changed file it follows from.** Its own file is often outside the diff, and the shared format has lines only for files in the diff.

## Preserved behavior

- **The other six dimensions find what they found before.** Negative assertion: no finding moves out of a dimension, except a missed variant. It's checked by reading, because `ai/` files have no automated tests.

## Assumptions

1. The task picker lists the new task without a code change, because it lists every task file that isn't shared: `src/tasks.ts` `listTasks`.
2. The build workflows read only `not reviewed` from the `Findings:` line, so another count breaks nothing: `ai/tasks/feature/build-a-feature.md`, "A review can leave a dimension unreviewed".

## Existing functionality

1. The rules every analysis task follows: `ai/tasks/analysis/shared.md`.
2. The closest dimension: `ai/tasks/analysis/functionality-gaps.md`, which asks about the states of one path.
3. The task table, the report, and the commit message: `ai/tasks/feature/review-pull-request.md`, Steps 3, 5, and 7.

## Implementation steps

1. Write `completeness.md`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add it to `review-pull-request.md` and `shared.md`, and update the ownership rules in the functionality-gaps, technical-debt, plan-fidelity, and security tasks. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/pull-request-review.md` and `documentation/user-documentation/workflows/pull-request-review.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- A lifecycle and concurrency dimension.
- A list of Janissary's own variants.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`, which must report no errors.
2. Search the review task, its spec, and its documentation page for `six` and `four`. No hit may count the dimensions.
