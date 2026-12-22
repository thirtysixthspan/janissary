# Point structured-entry citations at the backlog guideline's item types

**Complexity: 2/10** — ~8 replaced lines across 8 playbook and guideline files, 4 requirements, no new units (p=4.14)

## Goal

`ai/guidelines/backlog.md` no longer has a "Structured entries" section. Its "Item types" section now describes what a backlog entry is. Five tasks still tell an agent to follow the removed section, and three other passages describe entries in terms of it. Point them all at "Item types" so that every one of these references resolves.

## Requirements

1. Every task that cites the "Structured entries" section of `ai/guidelines/backlog.md` cites "Item types" instead. From the work item: "update all ai files with outdated references to Structured entries. it should be the item types section."
2. `ai/tasks/fix-a-bug.md` no longer says the guideline describes the structured flavor. It names the item type a bug entry belongs to and credits the five-part form to `find-bugs.md`.
3. `ai/tasks/feature/work-pull-request-issue.md` no longer says the guideline defines a structured format. It refers to the item types and credits the form to `review-pull-request.md`.
4. The Change Item description in `ai/guidelines/backlog.md` describes the five-part form without using "structured entry" as a term the guideline defines.

## Design decisions

- **Only the section name changes in the five citations.** Each task owns its template, scales, and worked example, and the guideline says a task's own playbook wins where the two differ, so the five-part templates stay as they are.
- **Descriptive uses of "structured" stay.** Phrases such as "the structured format Step 4 defines" and "the summary line of a structured entry" refer to a template in the same task, so they still resolve.

## Preserved behavior

None found

## Assumptions

1. The item types section exists under the cited name: `ai/guidelines/backlog.md:16`, `## Item types`.
2. A task's template takes precedence over the guideline: `ai/guidelines/backlog.md:3`, "the playbook wins".
3. Bug entries are Problem Items: `product/backlog/bugs.md:3`, "Accepts Problem Items."

## Existing functionality

1. The citation sentence form to keep, with only the section name replaced: `ai/tasks/research/find-technical-debt.md:80`, "Read `ai/guidelines/backlog.md` in full and follow the “Structured entries” section at this point."

## Implementation steps

1. Replace the cited section name in `ai/tasks/research/find-bugs.md`, `ai/tasks/research/find-technical-debt.md`, `ai/tasks/research/find-react-organization-debt.md`, `ai/tasks/feature/review-pull-request.md`, and `ai/tasks/feature/test-pull-request.md`.
2. Reword the entry description in Step 1 of `ai/tasks/fix-a-bug.md`, the entry-removal item in Step 7 of `ai/tasks/feature/work-pull-request-issue.md`, and the last sentence under "Change Item" in `ai/guidelines/backlog.md`.
3. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so there are no new or changed tests. Verify the documents by reading them.

## Out of scope

- The citations of the "Queue entries", "Single-bullet entries", and "Prose entries" sections, which were removed from the guideline in the same edit. The work item names only "Structured entries".
- The five-part templates, scales, and worked examples in the writing tasks.
- Completed plans and the changelog, which record history.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Search `ai/` for "Structured entries" and confirm there are no matches. A remaining match shows the edit is incomplete.
3. Read each edited passage and confirm that the section it cites exists in `ai/guidelines/backlog.md`.
