# Write findings as plain backlog item types

**Complexity: 4/10** — ~120 added lines across 9 playbook and guideline files, 9 requirements, no new units (p=5.23)

## Goal

Five tasks record findings in a custom five-part layout (`Existing Bug`/`Debt`/`Issue`, `Existing Risk`, `Proposal Risk`, `Proposal`) that `ai/guidelines/backlog.md` no longer defines. Each task should write the backlog item type closest to its findings, with that type's fields and nothing added, so a reader needs to learn only the four types in the guideline.

## Requirements

Each requirement comes from the work item: "the five tasks should be updated to use the backlog types closest to their custom types and remove any customization".

1. `find-bugs.md` records each bug as a Problem Item.
2. `review-pull-request.md` records each finding as a Problem Item.
3. `test-pull-request.md` records each failure as a Problem Item.
4. `find-technical-debt.md` records each finding as a Change Item.
5. `find-react-organization-debt.md` records each finding as a Change Item.
6. None of the five tasks defines its own template, labels, or extra scores. Each keeps only the scale its type's scores need, guidance on what to put in each field, and a worked example in the type's layout.
7. Tasks that read these entries use the item type's fields: `fix-a-bug.md`, `work-pull-request-issue.md`, and `build-a-complex-feature.md`, whose risk bar compares `Risk`.
8. The readers still handle entries already written in the older layout.
9. The specs and user documentation that describe the custom layout describe the item types.

## Design decisions

- **The backlog headers decide the type.** `bugs.md` accepts only Problem Items and `technical-debt.md` only Change Items. `pull-request.md` accepts three types, and a review or test finding is a problem with evidence, so it is a Problem Item.
- **A Problem Item carries no fix.** The guideline says its evidence states what *is*, not what should be done about it. The likely fix and the `Execute ./ai/tasks/feature/work-pull-request-issue.md` opening are dropped. The repair tasks already write their own plan, and the user documentation gives the command.
- **The playbook sentence stays in debt entries.** `resolve-technical-debt.md` runs a hygiene playbook only when an entry contains that sentence. It is an instruction inside the change plan, so it fits the Change Item unchanged.
- **Scales stay with the tasks.** The guideline leaves each type's scales to the writing task. Severity differs by task and stays there. The risk and complexity scales are the same wherever they are used, so they move to `ai/shared/specs.md`, replacing its two sections about `Proposal Risk`, which lose their last callers.

## Preserved behavior

None found

## Assumptions

1. The accepted types are set by each backlog's header: `product/backlog/bugs.md:3`, "Accepts Problem Items."; `product/backlog/technical-debt.md:3`, "Accepts Change Items."
2. Existing entries are never migrated: `ai/guidelines/backlog.md:14`, "Never migrate an existing entry."
3. Only the five tasks and their readers use the old labels. No code under `src/`, `web/src/`, or `scripts/` parses them.

## Existing functionality

1. The type definitions to cite: `ai/guidelines/backlog.md:16`, `## Item types`.
2. The shared module that holds the scales: `ai/shared/specs.md:5`, `## Proposal Risk`.
3. The complexity threshold the new scale matches: `ai/tasks/resolve-technical-debt.md:46`, "1 = trivial, localized change; 10 = a rewrite touching architecture across many files".

## Implementation steps

1. Replace the two sections in `ai/shared/specs.md` with "Risk scale" and "Complexity scale".
2. In each of the five tasks, replace the entry-format section and every other mention of the old layout, including the dedupe, evidence-append, self-check, and report steps.
3. Update `ai/tasks/fix-a-bug.md`, `ai/tasks/feature/work-pull-request-issue.md`, and `ai/tasks/feature/build-a-complex-feature.md` to read the new fields, with a short note for older entries.
4. Remove the five-part sentence from `ai/guidelines/backlog.md`.
5. Update `product/specs/agent-guidance.md`, `product/specs/pull-request-review.md`, `product/specs/pull-request-testing.md`, and `product/specs/task-picker.md`.
6. Update `documentation/user-documentation/command-bar/tasks.md`, `documentation/user-documentation/workflows/pull-request-review.md`, and `documentation/user-documentation/workflows/testing-a-pull-request.md`.
7. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so there are no new or changed tests. Verify the documents by reading them.

## Out of scope

- Rewriting entries already in a backlog.
- The other research tasks that cite removed guideline sections: "Queue entries", "Single-bullet entries", and "Prose entries".

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then `npm run lint:agents`, and confirm there is no error-severity finding.
2. Search `ai/`, `product/specs/`, and `documentation/` for `Existing Bug`, `Existing Debt`, `Existing Issue`, `Existing Risk`, `Proposal Risk`, and `five-part`. The only matches should be the notes about older entries. Any other match shows the edit is incomplete.
3. Read each worked example against its type's template in `ai/guidelines/backlog.md` and confirm that the fields and their order match.
