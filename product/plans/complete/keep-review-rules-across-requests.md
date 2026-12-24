# Keep a review service's rules across requests

**Complexity: 1/10** — no production code, 3 requirements, instruction and spec text only (p=2.56)

## Goal

A long-running pull request review reads the same task files and guidelines again for later requests. Each later message to a reviewer repeats the launch prompt's instruction to read them, and the service rereads whatever changed on `master`. The issue asks to stop this: "dont require pull request review sub agents to reload task files or ai guidance on subsequent review requests. These do not change across requests."

## Requirements

1. A service reviewer reads its rules for its first request and rereads none for a later one ("dont require pull request review sub agents to reload task files or ai guidance on subsequent review requests").
2. The service itself rereads no rule file for a later request, even when `master` moved ("These do not change across requests").
3. A service or reviewer whose conversation was compacted rereads all of its rules, from `master` or `$janissary` and never from the reviewed checkout.

## Design decisions

- The rules are fixed for the life of an agent's run. The rules commit and the record of changed rule files go away, because their only purpose was a reread.
- A later message to a reviewer leaves out the launch prompt's read instruction and says to reuse the text already read. It carries the compaction recovery source itself, since a compacted reviewer may remember nothing else.
- The fixed `rules:` text in the request line keeps its recovery instruction and adds that an uncompacted service rereads nothing.
- Only rules are kept. Files under review are still read at each request's head, including the branch's own copy of a rule file.
- A replacement or compacted agent can read a newer `master` than the others. That is accepted, because pinning a commit would add state that a compaction can lose.

## Preserved behavior

None found. The playbooks have no automated tests, by the testing practices. The Verification section covers the safety rules that must survive.

## Assumptions

1. A one-time review starts fresh reviewers and takes no later request, so only the service files change: `ai/tasks/feature/review-pull-request/task.md:204`, "Each starts fresh".
2. Callers link to the message definition and don't repeat it: `ai/guidelines/harness-delegation.md:111`, "the one definition of the messages".

## Existing functionality

1. Compaction recovery through the `rules:` field, `ai/guidelines/harness-delegation.md:124`, and the `Caller:` line, `ai/tasks/feature/review-pull-request/service.md:110`, "if your conversation was compacted".

## Implementation steps

First, in `ai/tasks/feature/review-pull-request/service.md`, replace the section on bringing rules up to date with one that keeps them, and change the later-request message. Next, change item 3 of “Work as a service reviewer” in `ai/tasks/feature/review-pull-request/shared.md`. Then update the fixed `rules:` text in `ai/guidelines/harness-delegation.md`. Last, update `product/specs/pull-request-review.md`. The build command for each step is `$janissary/scripts/run.mjs check-diff`.

## Tests

None. This changes only playbooks, a guideline, and a spec, and the testing practices rule out automated coverage of the `ai/` tree. The documents are verified by reading them.

## Out of scope

- Reading less of the files under review, which is a separate issue.
- One-time reviews, whose reviewers are always new.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the four edited files together and confirm three things: no passage still asks an uncompacted agent to reread a rule, every compaction path names `master` or `$janissary` and rules out the checkout, and no link points to the removed heading. A leftover mention of a rules commit or of changed rules would show the edit is incomplete.
