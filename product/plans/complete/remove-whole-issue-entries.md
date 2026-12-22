# Remove a fixed issue's whole backlog entry

**Complexity: 1/10** — ~3 replaced lines in 1 playbook file, 2 requirements (p=2.95)

## Goal

`ai/tasks/work-an-issue.md` tells an agent to remove only the fixed issue's line from `product/backlog/issues.md`. That file accepts Problem Items and Change Items, which have scores and paragraphs beneath the bullet, so following the instruction would leave those behind. Make the task remove the whole entry.

## Requirements

1. Step 7 removes the fixed issue's entry from its bullet through its last paragraph. From the user's request to fix the same single-line problem in `work-an-issue.md`.
2. The fifth forbidden rule permits removing that whole entry and nothing else.

## Design decisions

- **Use the wording `fix-a-bug.md` already uses.** Both tasks remove one entry from a backlog of item types, so they describe it the same way.
- **The report names the summary bullet.** An entry can now be several paragraphs, and the bullet is its identity.

## Preserved behavior

None found

## Assumptions

1. The issues backlog accepts entries with several paragraphs: `product/backlog/issues.md:3`, "Accepts Problem Items and Change Items."

## Existing functionality

1. The wording to reuse: `ai/tasks/fix-a-bug.md:173`, "Remove it whole: from its `*` bullet through its last paragraph, plus the blank lines that separated it from the next entry."

## Implementation steps

1. Update the fifth forbidden rule, Step 7, and the report's `Issue` line in `ai/tasks/work-an-issue.md`.
2. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so there are no new or changed tests. Verify the document by reading it.

## Out of scope

- How the task selects an issue.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Read `ai/tasks/work-an-issue.md` and confirm that no instruction still limits the removal to one line.
