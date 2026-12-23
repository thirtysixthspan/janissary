# Add a user interface dimension to the pull request review

**Complexity: 4/10** — ~95 added lines, 7 edited files, 8 requirements (p=5.03)

## Goal

"add a user interface dimension". Many recent fix titles are about focus, keyboard use, scrolling, or selection, and no review dimension asks about them.

## Requirements

1. `ai/tasks/analysis/user-interface.md` asks whether a person can see, understand, and operate what a change adds or alters on screen, and returns its findings in the shared result format.
2. It checks feedback, keyboard use, focus, place and input, pointer handling, fit, words, access, and consistency with the nearest existing interface.
3. It returns only what the code proves, and never a matter of taste.
4. A file that changes nothing on screen reads `no interface to judge`. When every file does, the report says `interface none to judge`.
5. `review-pull-request.md` launches the task in every scope, next to the others.
6. The report and the commit message name the dimension with the others.
7. Each of the related analysis tasks says what belongs to the user interface and what stays its own.
8. The task also runs on its own against the checked-out branch, like the others.

## Design decisions

- **The reviewer decides whether there is an interface to judge.** The caller doesn't filter by path, because the folders differ between projects and server code can change what a screen shows.
- **The report shows `interface`.** The other labels are one short word too.
- **It doesn't replace the browser test.** A review never runs the app, so anything that needs a rendered screen stays with `test-pull-request.md`.
- **The nearest existing interface is the standard.** Most projects have no written interface guideline, and this works in any of them.

## Preserved behavior

- **The other seven dimensions find what they found before.** Negative assertion: no finding moves out of a dimension, except one about what a person sees or does on screen. It's checked by reading, because `ai/` files have no automated tests.
- **A file no reviewer judged doesn't count as covered.** Negative assertion: `no interface to judge` never makes a file covered, just as `no tests to judge` doesn't.

## Assumptions

1. The task picker lists the new task without a code change, because it lists every task file that isn't shared: `src/tasks.ts` `listTasks`.

## Existing functionality

1. The rules every analysis task follows: `ai/tasks/analysis/shared.md`.
2. The result for a diff with nothing to judge: `no tests to judge` in `ai/tasks/analysis/test-quality.md` and `ai/tasks/feature/review-pull-request.md`.
3. The browser test of a pull request: `ai/tasks/feature/test-pull-request.md`.

## Implementation steps

1. Write `user-interface.md`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add it to `review-pull-request.md` and `shared.md`, and update the ownership rules in the functionality-gaps, completeness, and technical-debt tasks. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/pull-request-review.md` and `documentation/user-documentation/workflows/pull-request-review.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- A written interface guideline for Janissary.
- Changes to the browser test.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`, which must report no errors.
2. Search the review task, its spec, and its documentation page for `seven` and `five`. No hit may count the dimensions.
