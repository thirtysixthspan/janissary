# Leave the review memory alone once it is filled

**Complexity: 1/10** — 3 requirements, ~3 added lines in 1 edited agent file, no test scenarios (p=3.15)

## Goal

"once filled, the memory should not be changed or checked by the review task." The pull request review reads its memory back after filling it, and compares it again before each relaunch. Both checks go, so the memory is written once and then only read by the reviewers.

## Requirements

1. After the last fact is recorded, the review never reads, compares, changes, or replaces the review memory ("should not be changed or checked by the review task").
2. A relaunched reviewer gets the same memory as the first attempt (follows from requirement 1).
3. A reviewer still learns how many records to expect, and stops when it can't read them all.

## Design decisions

- **The record count comes from the `record` calls.** Each one answers with the new record's ID, so the review knows how many it made without an export (see [Assumptions](#assumptions) 1).
- **The export before the first record stays.** It confirms that the ID is new, and nothing has been filled yet.
- **A reviewer that couldn't read the memory is still relaunched with the facts in its launch prompt.** That neither checks nor changes the memory.

## Preserved behavior

None found

## Assumptions

1. A successful `record` answers with an ID: `product/specs/agent-memory.md:33` "answers `{\"id\":<n>}`".

## Existing functionality

1. The steps to change: `ai/tasks/feature/review-pull-request.md`, "Fill the review memory" and "Accept or relaunch each result".

## Implementation steps

1. In `ai/tasks/feature/review-pull-request.md`, replace the read-back with the rule in requirement 1, and remove the check before a relaunch. Update "Review memory" in `product/specs/pull-request-review.md` to match. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- How reviewers read and trust the memory.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`, which must report no errors.
2. Search `review-pull-request.md` for `export`. The only hits must be the check that a new ID is unused and the reviewer's own call.
